import fs from "node:fs/promises"
import path from "node:path"
import { investigationPlanStatus, InvestigationStateType, investigationSummaryType, investigationTaskType, updateInfoType } from "../utils/utilTypes"
import { createToolError, mergeRanges } from "../utils/utilsFunctions"

// define the type of file tree node
type fileTreeNode = {
    name: string,
    type: "file" | "directory",
    path: string,
    // file doesn't have children, and directory reachs explored depth limitation also doesn't have
    children?: fileTreeNode[]
}

// define the type of search query matching code snippet
type searchMatchCodeSnippet = {
    relativePath: string,
    lineNumber: number,
    snippet: string
}

// define an enforced max results number(compulsory)
const MAX_CODE_SNIPPET_RESULTS = 100

// define the max limitation of lines allowed to be read in a specified file
const MAX_READ_LINES = 200

// define the max limitation of file bytes
const MAX_FILE_BYTES = 50 * 1024
/*
    generate code snippet parameters:
    1. lines: matched file content array [linecode1, linecode2, ...]
    2. matchIndex: where the matched line is located in the lines
    3. contextLineNumber: the lines above/below the matched lines
*/  
const generateCodeSnippet = (
    lines: string[],
    matchIndex: number,
    contextLineNumber = 2
) => {
    // ensure startIndex won't extent out of the beginning of a file
    const startIndex = Math.max(0, matchIndex - contextLineNumber)

    // ensure endIndex won't extent out of the end of a file
    const endIndex = Math.min(lines.length, matchIndex + contextLineNumber + 1)

    const matchedSnippetLines = lines.slice(startIndex, endIndex)

    /* 
        .join("\n"): turns [linecode1, linecode2, ...](a string array) into 
        "linecode1
         linecode2
         linecode3
         ..."(a string)
    
    */
    return matchedSnippetLines.map((matchedLine, index) => {

        // the actual line number in the file(not index in array)
        const lineNumberInFile = startIndex + index + 1

        // highlight the matched line
        const marker = lineNumberInFile - 1 === matchIndex ? ">" : ""
        return `${marker}${lineNumberInFile} | ${matchedLine}`
    }).join("\n")
     
}

// The function helps avoid exposing absolute path to LLMs.
const projectPathResolver = (projectRoot: string, relativePath: string) => {
    const fullPath = path.resolve(projectRoot, relativePath)
    
    // Path Check: ensure the path is still within the project root path
    if(fullPath !== projectRoot && !fullPath.startsWith(`${projectRoot}${path.sep}`)){
        return createToolError(
            "PATH_OUTSIDE_PROJECT_ROOT",
            "The requested path is outside the project root.",
            "Use a relative path that points to a file or directory inside the project root."
        )
        // throw new Error("Path is outside the project root.")
    }

    return fullPath
}

/*
use factory mode: create all file functions inside one factory function.
Therefore, projectRoot only needs to be passed as parameter once(to the factory function)
*/

export const fileToolsCreator = (projectRoot: string) => {
    // used to explore a specific directory in given depth
    const listFiles = async (relativePath=".", depth = 1) => {
        if(!Number.isInteger(depth) || depth < 1){
            return createToolError(
                    "INVALID_DEPTH", 
                    "Depth must be a positive integer.", 
                    "Provide a positive integer for the directory traversal depth, such as 2 or 3."
                )
        }

        // a recursive function that read the directory based on depth
        const readDirectory = async (
            absoluteDirPath: string,
            relativeDirPath: string,
            currentDepth: number
        ) => {
            // read all files and directories under the absoluteDirPath
            const items = await fs.readdir(absoluteDirPath, { withFileTypes: true })

            // sort the item lists first to make the output clear
            items.sort((a,b) => {
                // sort by type first: dirctories come before files
                if(a.isDirectory() !== b.isDirectory()){
                    return a.isDirectory() ? -1 : 1
                }

                // sort alphabetically 
                return a.name.localeCompare(b.name)
            })
            
            // record all item nodes under a directory
            let readDirectoryResults: fileTreeNode[] = []

            for(const item of items){
                // skip the directories that includes huge unwanted files like node_modules
                if(item.name === "node_modules" || item.name === "public" || item.name === ".git" || item.isSymbolicLink())
                    continue 
                // absolute path passed to recursive call
                const absoluteItemPath = path.join(absoluteDirPath, item.name)
                // relative path recorded in the node
                const relativeItemPath = path.join(relativeDirPath, item.name)
                if(item.isDirectory()){
                    const directoryNode: fileTreeNode = {
                        name: item.name,
                        type: "directory",
                        path: relativeItemPath
                    }
                    // if current depth doesn't reach the allowed depth limitation, continue exploring
                    if(currentDepth < depth){
                        directoryNode.children = await readDirectory(absoluteItemPath, relativeItemPath, currentDepth + 1)
                    }
                    readDirectoryResults.push(directoryNode)
                } else if(item.isFile()){
                    readDirectoryResults.push({
                        name: item.name,
                        type: "file",
                        path: relativeItemPath
                    })
                }
            }
            return readDirectoryResults
        }
        
        const fullPath = projectPathResolver(projectRoot, relativePath)
        if(typeof fullPath === "string"){
            const stat = await fs.stat(fullPath)
            if (!stat.isDirectory()) {
                return createToolError(
                    "NOT_A_DIRECTORY",
                    `The specified path is not a directory: ${relativePath}`,
                    "Check whether the path points to a directory. If you intended to inspect a file, use the appropriate file-reading tool instead."
                )
            }
            return await readDirectory(fullPath, relativePath === "." ? "" : relativePath, 0)  
        }
        
        
            
    }

    // can return either the whole file content(if necessary) or just line range 
    const readFile = async (relativePath: string, startLine?: number, endLine?: number) => {
        const fullPath = projectPathResolver(projectRoot, relativePath)
        
        if(typeof fullPath === "string"){
            // Ensure only read file
            const stat = await fs.stat(fullPath)
            
            if(!stat.isFile()){
                return createToolError(
                    "INVALID_FILE_PATH",
                    `The provided path is a directory, not a file: ${relativePath}`,
                    "Use list_files to inspect this directory and identify the relevant file before calling read_file."
                )
            }

            // Avoid reading excessively large files into memory
            if(stat.size > 5 * 1024 * 1024){
                return createToolError(
                    "OVERSIZED_FILE",
                    `File: ${relativePath} is too large. Inspect a smaller section.`,
                    "Please inspect a smaller file."
                )
            }

            // read file -> split it into array -> read code and return lines range & other info
            const fileContent = await fs.readFile(fullPath, "utf8")

            // split file content in a string array: [linecode1, linecode2, ...]
            const fileContentArray = fileContent.split(/\r?\n/)
            
            // CaseA: no startLine and endLine provides 
            if(startLine === undefined && endLine === undefined){
                // caseA1: small file within limitation
                if(fileContentArray.length <= MAX_READ_LINES && stat.size <= MAX_FILE_BYTES){

                    // return file content directly
                    return {
                        relativePath,
                        totalLines: fileContentArray.length,
                        truncated: false,
                        fileContent
                    }
                }

                // caseA2: large file, provide feedback message to LLMs to let it specify start line and end line
                return {
                    relativePath,
                    totalLines: fileContentArray.length,
                    truncated: true,
                    message: "File is too large, please specify startLine and endLine"
                }
            
            } 

            // Case B: startLine and endLine are provided 
            else{
                const start = Math.max(1, startLine ?? 1)
                const end = Math.min(start + MAX_READ_LINES - 1, endLine ?? fileContent.length)

                // verify the line range is valid
                if(end < start){
                    return createToolError(
                        "INVALID_LINE_RANGE",
                        "The end line must be greater than or equal to the start line.",
                        "Check the requested line range and provide a valid start and end line."
                    )
                }

                const returnedFileLines = fileContentArray.slice(start - 1, end)
                                                        .map((lineContent, index) => {
                                                            return `${start + index} | ${lineContent}`
                                                        }).join("\n")
                return {
                    relativePath,
                    startLine: start,
                    endLine: end,
                    totalLines: fileContentArray.length,
                    fileContent: returnedFileLines,
                    truncated: start !== 1 || end !== fileContentArray.length
                }
            }
        }
    }

    // searchFiles return matching code snippets within acutal max result and total matched number
    /*
        searchFiles parameters:
        1. query: search query/keyword
        2. relativePath: relative path inside projectRoot
        3. contextLineNumber: the lines above/below the matched lines
        4. maxResult: how many matched code snippets will return(length of matchCodeSnippets)
    */ 
    
    const searchFiles = async (query: string, relativePath = "." , contextLineNumber = 2, maxResult = 20) => {
        let totalMatchedNumber = 0
        const matchCodeSnippets: searchMatchCodeSnippet[] = []
        // Math.min => ensure actual max result <= MAX_CODE_SNIPPET_RESULTS
        // Math.max => ensure actual max result >= 1
        const actualMaxResult = Math.max(1, Math.min(maxResult, MAX_CODE_SNIPPET_RESULTS))
        const fullPath = projectPathResolver(projectRoot, relativePath)

        /*
         There will be directories and files under the given path.
         Use a recursive function to handle different conditions
        */ 
        const searchDirectory = async (directoryPath: string) => {
            // stop searching after reaching compulsory max limitation
            if(totalMatchedNumber >= MAX_CODE_SNIPPET_RESULTS)
                return

            const items = await fs.readdir(directoryPath, { withFileTypes: true })

            for(const item of items){
                if(totalMatchedNumber >= MAX_CODE_SNIPPET_RESULTS)
                    break

                const itemPath = path.join(directoryPath, item.name)

                // if item is a directory
                if(item.isDirectory()){
                    // skip the directories that includes huge unwanted files like node_modules
                    if(item.name === "node_modules" || item.name === "public" || item.name === ".git" || item.isSymbolicLink())
                        continue
                    await searchDirectory(itemPath)
                } else{
                    try{
                        const fileContent = await fs.readFile(itemPath, "utf8")

                        // split file content in a string array: [linecode1, linecode2, ...]
                        const fileContentArray = fileContent.split(/\r?\n/)
                        // check whether the file contains the content that user queried
                        for (let i = 0; i < fileContentArray.length; i++){
                            if(totalMatchedNumber >= MAX_CODE_SNIPPET_RESULTS)
                                break
                            
                            const fileContentLine = fileContentArray[i]
                            if(fileContentLine.includes(query)){
                                if(matchCodeSnippets.length < actualMaxResult){
                                    const relativePath = path.relative(projectRoot, itemPath)
                                    const matchCodeSnippet = generateCodeSnippet(fileContentArray, i, contextLineNumber)
                                    matchCodeSnippets.push({
                                        relativePath,
                                        lineNumber: i + 1,
                                        snippet: matchCodeSnippet 
                                    })
                                }
                                totalMatchedNumber++
                            }
                        }
                    } catch {
                        // ignore binary or unreadable files
                    }
                }
            }

            
        }

        // handle the issue: claude may pass a file path accidently
        try {
            if(typeof fullPath === "string"){
                const stats = await fs.stat(fullPath);
    
                if (!stats.isDirectory()) {
                    return createToolError(
                        "NOT_A_DIRECTORY",
                        `The provided path "${relativePath}" is a file, but searchFiles expects a directory.`,
                        "Provide the parent directory, or use read_file to inspect the file directly."
                    )
                   
                }
                
                await searchDirectory(fullPath)

                // totalMatchedNumber will give the model information whether the returned match code snippets are all results or just partial due to max result limitation
                // Compared to return all results: reduce the amount of data sent back to Claude(save token)
                // Compared to only return results within limitation: give enough info to model whether the returned matches are all or just partial.
                return {
                    totalMatchedNumber,
                    returnMatchedNumber: matchCodeSnippets.length,
                    truncated: totalMatchedNumber > matchCodeSnippets.length,
                    matches: matchCodeSnippets
                }
            }
        } catch (error: any) {
            if (error.code === "ENOENT") {
                return createToolError(
                    "DIRECTORY_IS_NOT_FOUND",
                    `Directory not found: "${relativePath}".`,
                    "Please choose another directory relative path to inspect."
                )
            }

            throw error;
        }

    }

    // allow agent to get the project structure in the depth it needs to find information to answer the question
    const getProjectStructure = async (depth: number) => {
        return await listFiles(projectRoot, depth)
    }

    return{
        listFiles,
        readFile,
        searchFiles,
        getProjectStructure
    }
}

export const updateInvestigationState = (investigationState: InvestigationStateType, updateInfo: updateInfoType) => {
    switch (updateInfo.type){
        case "inspectedFile": 
            const existingInspectedInfo = investigationState.inspectedFiles.get(updateInfo.filePath) 
            // case 1: the file hasn't been inspected -> add the inspectedInfo
            // case 2: the file has been inspected, the inspected line ranges are different -> update the inspectedInfo
            const mergedInspectedRanges = existingInspectedInfo ? 
            mergeRanges([...existingInspectedInfo.inspectedRanges, ...updateInfo.inspectedInfo.inspectedRanges])
            : 
            mergeRanges(updateInfo.inspectedInfo.inspectedRanges)
            if("error" in mergedInspectedRanges)
                break
            else {
                investigationState.inspectedFiles.set(updateInfo.filePath, {
                    inspectedRanges: mergedInspectedRanges, 
                    fullFileRead: existingInspectedInfo ? 
                    (existingInspectedInfo.fullFileRead || updateInfo.inspectedInfo.fullFileRead)
                    :
                    updateInfo.inspectedInfo.fullFileRead
                })
                break
            }

        case "finding":
            investigationState.findings.push({
                description: updateInfo.description, 
                relativePath: updateInfo.relativePath, 
                startLine: updateInfo.startLine, 
                endLine: updateInfo.endLine
            })
            break

        case "inspectedQuery":
            investigationState.inspectedQueries.add(updateInfo.inspectedQuery)
            break

        case "summary":
            investigationState.investigationSummary = updateInfo.summary
            break

        case "plan":
            investigationState.investigationPlan = updateInfo.plan
            break
    }
    // console.log("[INVESTIGATION STATE]", {
    //     inspectedFiles: Object.fromEntries(
    //         [...investigationState.inspectedFiles.entries()].map(
    //         ([path, data]) => [
    //             path,
    //             {
    //                 inspectedRanges: data.inspectedRanges,
    //                 fullFileRead: data.fullFileRead
    //             }
    //         ]
    //         )
    //     ),
    //     inspectedQueries: [...investigationState.inspectedQueries],
    //     findingsCount: investigationState.findings.length
    // });
}

export const recordFinding = (
    investigationState: InvestigationStateType,
    description: string,
    relativePath: string,
    startLine: number,
    endLine: number
) => {

    // finding info validation check
    if(
        !description.trim() ||
        !relativePath.trim() ||
        !Number.isInteger(startLine) ||
        !Number.isInteger(endLine) ||
        startLine < 1 ||
        endLine < startLine
    ){
        return createToolError(
            "INVALID_FINDING_INFORMATION",
            "The finding information is invalid. Description and relative path must not be empty. Line numbers must be positive integers, and the end line must not precede the start line.",
            "Provide a non-empty description, a valid project-relative path, and a valid line range based on the inspected source code."
        )
    }
    const findingUpdate: updateInfoType = {
                type: "finding",
                description,
                relativePath,
                startLine,
                endLine
            }
    updateInvestigationState(investigationState, findingUpdate)
    return {
        success: true,
        message: "Investigation findings recorded.",
        findingsCount: investigationState.findings.length  
    }
}

export const recordSummary = (
    investigationState: InvestigationStateType,
    objective: string,
    executionFlow: string[],
    openQuestions: string[],
    assumptions: string[]
) => {
    const previousSummary = investigationState.investigationSummary
    // summary info validation check
    if(!objective.trim()){
        return createToolError(
            "INVALID_SUMMARY_INFORMATION",
            "The investigation summary objective cannot be empty.",
            "Provide a concise objective describing what the investigation is trying to understand."
        )
        
    }
    // special case (reject explicitly useless updated summary): if executionFlow of the previous summary is not empty, 
    // but the executionFlow & openQuestions & assumptions of the update summary are all empty
    // reject the update 
    if(previousSummary.executionFlow.length > 0 && (
        executionFlow.length === 0 && openQuestions.length === 0 && assumptions.length === 0
    )){
        return {
            success: false,
            message: "The new investigation summary is useless, update has been rejected."
        } 
    }
    const investigationSummary: updateInfoType = {
        type: "summary",
        summary: {
            objective,
            executionFlow,
            openQuestions,
            assumptions 
        }
    }

    updateInvestigationState(investigationState, investigationSummary)

    // console.log("[SUMMARY UPDATED]", {
    //     previousSummary,
    //     updatedSummary: investigationState.investigationSummary,
    // });
    return {
        success: true,
        message: "Investigation summary recorded.",
        executionFlowCount: investigationState.investigationSummary.executionFlow.length,
        openQuestionsCount: investigationState.investigationSummary.openQuestions.length 
    }
}

export const updateInvestigationPlan = (
    investigationState: InvestigationStateType,
    objective: string,
    tasks: investigationTaskType[],
    status: investigationPlanStatus
) => {
    if(!objective.trim()){
        return createToolError(
            "INVALID_INVESTIGATION_PLAN",
            "The investigation plan objective cannot be empty.",
            "Provide a clear investigation objective before creating or updating the plan."
        )
    }
    
    const investigationPlan: updateInfoType = {
        type: "plan",
        plan: {
            objective,
            tasks,
            status
        }
    }

    updateInvestigationState(investigationState, investigationPlan)

    return {
        success: true,
        message: "Investigation plan updated",
        tasksCount: investigationState.investigationPlan?.tasks.length
    }
}