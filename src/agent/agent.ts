import Anthropic from "@anthropic-ai/sdk"
import "dotenv/config"
import { tools } from "./tools"
import { executeTools } from "../utils/toolExecutor"
import { MessageParam, ContentBlockParam } from "@anthropic-ai/sdk/resources/messages"
import { SYSTEM_PROMPT } from "./systemPrompt"
import path from "node:path"
import { InvestigationStateType, updateInfoType } from "../utils/utilTypes"
import { updateInvestigationState } from "../functions/functions"
import { createInspectedQueryKey, fileExists, generateProjectId } from "../utils/utilsFunctions"
import { initialiseInvestigationState, loadInvestigationState, saveInvestigationState } from "../functions/investigationStateStorage"

const claudeAPIKey = process.env.ANTHROPIC_API_KEY || ""
const client = new Anthropic(
    {
        apiKey: claudeAPIKey
    }
)


const userQuestions:string[] = [
    `
    I want to understand how a user profile page displays a user's threads and comments. 
    Please trace the execution flow from opening "/profile/[id]" to retrieving the user's data and displaying the appropriate content when switching between the different tabs.
    While investigating, also check whether there are any dependencies or unexpected behaviours related to user onboarding, authentication, or missing user information that could affect how the profile page works. 
    If you discover something relevant that is not covered by your original investigation plan, adjust the plan and investigate it as well.
    Please reuse the existing investigation state and plan.
    `
]
// retrieve project root path from command line.
const projectRootArgv = process.argv[2]

if(!projectRootArgv){
    throw new Error("Please provide a project root path!")
}

const projectRoot = path.resolve(projectRootArgv)
console.log(`Project Root: ${projectRoot}`)

const projectId = await generateProjectId(projectRoot)
const storageRoot = path.resolve("./src/storage/", "investigations", projectId)
const investigationStatePath = path.join(storageRoot, "investigation-state.json")

// check whether the current project has stored previous investigation state or not
const fileIsExist = await fileExists(investigationStatePath)
const investigationState: InvestigationStateType = fileIsExist ? await loadInvestigationState(investigationStatePath): initialiseInvestigationState()

const runAgent = async (
    projectRoot: string,
    investigationState: InvestigationStateType,
    claudeMessages: MessageParam[]
) => {
    // fileToolsCreator only needs to be initialised once
    const executeTool = executeTools(projectRoot, investigationState)
    const serializableInvestigationState = {
        inspectedFiles: Object.fromEntries(investigationState.inspectedFiles), 
        inspectedQueries: Array.from(investigationState.inspectedQueries),
        findings: investigationState.findings,
        investigationSummary: investigationState.investigationSummary
    } 
    const systemPromptWithInvestigationState = `
        ${SYSTEM_PROMPT}
        # Current Investigation State

        The following information was retrieved from the persistent
        investigation state of the current project.

        ${JSON.stringify(serializableInvestigationState, null, 2)}

        You MUST review and reuse this information before making
        any file-related tool calls.
    `
    /* agent loop
    Claude wants a tool -> Find the tool_use block -> Execute it 
    -> Add Claude's response + tool result to messages -> Loop again
    */
    while(true){
        const response = await client.messages.create(
            {
                model: "claude-haiku-4-5",
                max_tokens: 1024,
                system: systemPromptWithInvestigationState,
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
            // executeTool will be executed one or more time when agent is calling a tool
            const toolResult = await executeTool(toolUse.name, toolUse.input)
            if(toolResult && toolUse.name === "read_file" && "relativePath" in toolResult){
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

await saveInvestigationState(investigationState, investigationStatePath)
