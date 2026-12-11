import { fileToolsCreator, recordFinding, recordSummary, updateInvestigationPlan } from "../functions/functions"
import { createToolError } from "./utilsFunctions"
import { InvestigationStateType } from "./utilTypes"

export const executeTools = (projectRoot: string, investigationState: InvestigationStateType) => {
    // fileToolsCreator only needs to be executed once
    const { listFiles, readFile, searchFiles, getProjectStructure } = fileToolsCreator(projectRoot)
    
    // return a function: executeTool
    return async (toolName: string, toolInput: any) => {
        switch(toolName){
            case "list_files":
                return listFiles(toolInput.relativePath)
            case "read_file":
                return readFile(toolInput.relativePath, toolInput.startLine, toolInput.endLine)
            case "search_files":
                return searchFiles(toolInput.query, toolInput.relativePath, toolInput.contextLineNumber, toolInput.maxResult)
            case "get_project_structure": 
                return getProjectStructure(toolInput.depth)
            case "record_finding":
                return recordFinding(investigationState, toolInput.description, toolInput.relativePath, toolInput.startLine, toolInput.endLine)
            case "record_summary":
                return recordSummary(investigationState, toolInput.objective, toolInput.executionFlow, toolInput.openQuestions, toolInput.assumptions)
            case "update_investigation_plan":
                return updateInvestigationPlan(investigationState, toolInput.objective, toolInput.tasks, toolInput.status)
            default:
                return createToolError(
                    "UNKNOWN_TOOL", 
                    `Unknown tool call: ${toolName}`, 
                    "Check the available tool definitions and call a tool using its exact registered name."
                )
        }   
    }
}