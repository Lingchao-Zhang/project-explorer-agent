import { InvestigationStateType } from "../utils/utilTypes"
import fs from "node:fs/promises"
import path from "node:path"
import { fileExists } from "../utils/utilsFunctions"

// initialise a new investigationState
export const initialiseInvestigationState = () => {
    return {
        inspectedFiles: new Map<string, {inspectedRanges: Array<{startLine: number, endLine: number}>, fullFileRead: boolean}>(),
        inspectedQueries: new Set<string>(),
        findings: [],
        investigationSummary: { objective: "", executionFlow: [], openQuestions: [], assumptions: [] },
        investigationPlan: null
    }
}
// save the investigationState as a JSON file
export const saveInvestigationState = async (
    investigationState: InvestigationStateType, 
    filePath: string
) => {

    // 1. convert Map and Set entries into JSON-compatiable structures 
    const serializableInvestigationState = {
        inspectedFiles: Object.fromEntries(investigationState.inspectedFiles), 
        inspectedQueries: Array.from(investigationState.inspectedQueries),
        findings: investigationState.findings,
        investigationSummary: investigationState.investigationSummary,
        investigationPlan: investigationState.investigationPlan
    }

    // check whether the current file path exists or not
    // if not exists: create the empty file
    if(!await fileExists(filePath)){
        await fs.mkdir(path.dirname(filePath), {
            recursive: true
        })
    }

    // 3. serialise the investigationState and save the serialised investigationState into a JSON file
    await fs.writeFile(filePath, JSON.stringify(serializableInvestigationState, null, 2))
}

// load the investigationState from a JSON file
export const loadInvestigationState = async ( filePath: string ): Promise<InvestigationStateType> => {
    // 1. load the serialised investigationState from a JSON file
    const serialisedInvestigationState = await fs.readFile(filePath, "utf8")
    
    // 2. deserialised the investigationState
    const deserialisedInvestigationState = JSON.parse(serialisedInvestigationState)
    
    // 3. convert JSON-compatiable structures Map and Set entries into normal Map and Set
    return {
        inspectedFiles: new Map(Object.entries(deserialisedInvestigationState.inspectedFiles)), 
        inspectedQueries: new Set(deserialisedInvestigationState.inspectedQueries),
        findings: deserialisedInvestigationState.findings,
        investigationSummary: deserialisedInvestigationState.investigationSummary,   
        investigationPlan: deserialisedInvestigationState.investigationPlan
    }
}

