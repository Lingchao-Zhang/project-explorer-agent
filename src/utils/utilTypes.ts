
export type LineRange = {
  startLine: number;
  endLine: number;
}

export type inspectedFilesType = {
    inspectedRanges: LineRange[];
    fullFileRead: boolean;
}

export type findingType = {
    description: string;
    relativePath: string; 
    startLine: number;
    endLine: number;
}

export type investigationSummaryType = {
    // summary statement
    objective: string;
    
    // investigated execution flow so far
    executionFlow: string[];

    // unresolved questions still need to be investigated
    openQuestions: string[];

    assumptions: string[];
}
/*
define an type investigationStateType to record the details of inspected files & search queries,
findings and intermediate summary
*/

export type InvestigationStateType = {

    // key is relative file path
    inspectedFiles: Map<string, inspectedFilesType>

    // each element is "query::relativePath" string format e.g.: "authentication::auth.ts"
    inspectedQueries: Set<string>

    // findings found from the inspected files [file1Finding]
    findings: findingType[]
    
    investigationSummary: investigationSummaryType;
}

export type updateInfoType = {
    type: "finding",
    description: string, 
    relativePath: string, 
    startLine: number, 
    endLine: number
} | {
    type: "inspectedFile",
    filePath: string,
    inspectedInfo: inspectedFilesType
} | {
    type: "inspectedQuery",
    inspectedQuery: string
} | {
    type: "summary",
    summary: investigationSummaryType
}

