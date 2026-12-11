import { LineRange, ToolError } from "./utilTypes";
import fs from "node:fs/promises"
import crypto from "node:crypto"; 

export const createToolError = (
    error: string,
    message: string,
    suggestion: string
): ToolError => {
    return {
        success: false,
        error,
        message,
        suggestion
    };
}

export const mergeRanges = (
  ranges: LineRange[]
) => {
  // validate line ranges 
  for(const lineRange of ranges){
    if(!Number.isInteger(lineRange.startLine) || 
    !Number.isInteger(lineRange.endLine) || 
    lineRange.startLine < 1 || 
    lineRange.endLine < lineRange.startLine
    ){
      return createToolError(
        "INVALID_INSPECTED_RANGE",
        `Invalid line range: (${lineRange.startLine}, ${lineRange.endLine}).`,
        "Provide positive integer line numbers, ensuring the end line is greater than or equal to the start line."
      )
    }
  }
  if (ranges.length === 0) {
    return [];
  }

  // Sort ranges by their starting line.
  const sorted = [...ranges].sort(
    (a, b) => a.startLine - b.startLine
  );

  const merged: LineRange[] = [
    { ...sorted[0] }
  ];

  for (let i = 1; i < sorted.length; i++) {
    const current = sorted[i];
    const previous = merged[merged.length - 1];
    
    // merge overlapping or adjacent ranges
    if (current.startLine <= previous.endLine + 1) {
      previous.endLine = Math.max(
        previous.endLine,
        current.endLine
      );
    } else {
      // No overlap: add a new range.
      merged.push({ ...current });
    }
  }

  return merged;
}


export const createInspectedQueryKey = (query: string, relativePath?: string) => {
  return `${query}::${relativePath ?? "."}`
}

export const fileExists = async (filePath: string) => {
  try{
    await fs.access(filePath)
    return true
  } catch {
    return false
  }
}

export const generateProjectId = async (projectRoot: string) => {

  // Generate a SHA-256 hash
  return crypto
    .createHash("sha256")
    .update(projectRoot)
    .digest("hex");
}

