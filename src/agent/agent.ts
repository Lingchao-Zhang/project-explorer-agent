import Anthropic from "@anthropic-ai/sdk"
import "dotenv/config"
import { tools } from "./tools"
import { executeTools } from "../utils/toolExecutor"
import { MessageParam, ContentBlockParam } from "@anthropic-ai/sdk/resources/messages"
import { SYSTEM_PROMPT } from "./systemPrompt"
import path from "node:path"
import { InvestigationStateType, updateInfoType } from "../utils/utilTypes"
import { updateInvestigationState } from "../functions/functions"
import { createInspectedQueryKey } from "../utils/utilsFunctions"

const claudeAPIKey = process.env.ANTHROPIC_API_KEY || ""
const client = new Anthropic(
    {
        apiKey: claudeAPIKey
    }
)


const userQuestions:string[] = [
    `
    Trace how the application retrieves the details of a particular event. 
    Start from the function that fetches an event by its ID. Explain how the database query works, how the creator information is populated, and what data is returned. 
    Identify the relevant callers and record the execution flow and important source locations.
    `,
    `
    Based on the event detail retrieval flow we previously investigated, trace how the application retrieves related events for that same event. 
    Explain how the original event's category and organiser are used, how the query excludes the original event, and how the results are returned. 
    Reuse your previous findings where possible, inspect only additional code needed, and update the investigation summary.
    `,
    `
    In the related-events retrieval flow we previously investigated, what happens if the original event cannot be found in the database, or if its category or organiser information is missing?
    Trace the relevant execution path and inspect the necessary code to determine how these cases are handled. Check whether the function returns an empty result, throws an error, or behaves differently.
    Reuse your previous investigation findings and only inspect additional code where necessary. Distinguish confirmed behaviour from assumptions, and update the investigation summary with any new findings and unresolved questions.
    `
]
// initialize a investigation state instance for one user question(the whole loop process)
const investigationState: InvestigationStateType = {
    inspectedFiles: new Map<string, {inspectedRanges: Array<{startLine: number, endLine: number}>, fullFileRead: false}>(),
    inspectedQueries: new Set<string>(),
    findings: [],
    investigationSummary: { objective: "", executionFlow: [], openQuestions: [], assumptions: [] }
}
// retrieve project root path from command line.
const projectRootArgv = process.argv[2]

if(!projectRootArgv){
    throw new Error("Please provide a project root path!")
}

const projectRoot = path.resolve(projectRootArgv)
console.log(`Project Root: ${projectRoot}`)

const runAgent = async (
    projectRoot: string,
    investigationState: InvestigationStateType,
    claudeMessages: MessageParam[]
) => {
    // fileToolsCreator only needs to be initialised once
    const executeTool = executeTools(projectRoot, investigationState)
    
    /* agent loop
    Claude wants a tool -> Find the tool_use block -> Execute it 
    -> Add Claude's response + tool result to messages -> Loop again
    */
    while(true){
        const response = await client.messages.create(
            {
                model: "claude-haiku-4-5",
                max_tokens: 1024,
                system: SYSTEM_PROMPT,
                tools,
                messages: claudeMessages
            }
        )
    
        // if the reason that Claude stops is not requesting for tools, then exit the loop
        if(response.stop_reason !== "tool_use"){
            const answer = response.content.find(block => block.type="text")
            console.log(answer)
            break
        }
    
        // 1. save the Claude's request for tools use(ensure it knows the request in the next iteration)
        claudeMessages.push(
            {
                role:"assistant",
                content: response.content
            }
        )
    
        // 2. retrieve all tools that Claude reqeusts
        const toolUses = response.content.filter(block => block.type === "tool_use")
    
        // 3. map all tools reqeusted to the corresponding function, execute them and get results
        const toolsResults: ContentBlockParam[] = []
    
        for (const toolUse of toolUses){
            const toolInput: any = toolUse.input
            // context management test
            console.log("[TOOL CALL]", {
                toolName: toolUse.name,
                input: toolInput
            });
            
            // executeTool will be executed one or more time when agent is calling a tool
            const toolResult = await executeTool(toolUse.name, toolUse.input)
            if(toolUse.name === "read_file" && "relativePath" in toolResult){
                console.log("[READ FILE]", {
                    path: toolResult.relativePath,
                    requestedRange: {
                        startLine: toolInput.startLine ?? 1,
                        endLine: toolInput.endLine ?? toolResult.totalLines
                    },
                    returnedRange: {
                        startLine: toolResult.startLine ?? 1,
                        endLine: toolResult.endLine ?? toolResult.totalLines
                    },
                    totalLines: toolResult.totalLines,
                    truncated: toolResult.truncated
                });
                const currentInvestigatedRanges = investigationState.inspectedFiles.get(toolResult.relativePath) ? 
                investigationState.inspectedFiles.get(toolResult.relativePath)?.inspectedRanges : 
                []
                const inspectedFileUpdate: updateInfoType = {              
                        type: "inspectedFile",
                        filePath: toolResult.relativePath,
                        inspectedInfo: {
                            inspectedRanges: [
                                ...(currentInvestigatedRanges ?? []),
                                {
                                    startLine: toolResult.startLine ?? 1,
                                    endLine: toolResult.endLine ?? toolResult.totalLines
                                }
                            ],
                            fullFileRead: (toolResult.startLine === undefined && toolResult.endLine === undefined)
                            ||
                            (toolResult.startLine === 1 && toolResult.endLine === toolResult.totalLines)
                        }               
                } 
                updateInvestigationState(investigationState, inspectedFileUpdate)
            }
            
            if(toolUse.name === "search_files"){
                if("matches" in toolResult){
                    console.log("[SEARCH FILES]", {
                        query: toolInput.query,
                        matchCount: toolResult.matches ? toolResult.matches.length : 0,
                        files: toolResult.matches ? [...new Set(
                            toolResult.matches.map(match => match.relativePath)
                        )] : []
                    });
                }
                const updateInspectedQuery: updateInfoType = {
                    type: "inspectedQuery", 
                    inspectedQuery: createInspectedQueryKey(toolInput.query, toolInput?.relativePath)
                }
                updateInvestigationState(investigationState, updateInspectedQuery)
            }
            toolsResults.push(
                {
                    type: "tool_result",
                    tool_use_id: toolUse.id,
                    content: JSON.stringify(toolResult)
                }
            )
        }
    
        // 4. send the result back to Claude
        claudeMessages.push(
            {
                role: "user",
                content: toolsResults
            }
        )
    }
}

for(const userQuestion of userQuestions){
    console.log("current question:", userQuestion)
    const claudeMessages: MessageParam[] = [{ content: userQuestion, role: 'user' }]
    await runAgent(projectRoot, investigationState, claudeMessages)
}
