import type { Tool } from "@anthropic-ai/sdk/resources/messages";
export const tools: Tool[] = [
   {
    name: "list_files",
    description: `
      List files and directories within the project or a
      specified directory.

      Supports recursive directory listing with a configurable
      depth, allowing you to explore the contents of nested
      directories.

      Use this tool when you need to:
      - Discover which files and directories exist.
      - Explore the contents of a specific directory.
      - Find files that may be relevant to a user's question.
      - Understand the organisation of a particular directory.

      Use a shallow depth when you only need an overview.
      Increase the depth when you need to investigate
      nested directories.

      This tool returns file and directory information,
      not the actual file contents. Use read_file to inspect
      a file or get_project_structure to understand the
      overall project hierarchy.
    `,
    input_schema: {
      type: "object",
      properties: {
        relativePath: {
            type: "string",
            description: "relative path of a directory"
        }
      },
      required: ["relativePath"],
    },
  },
  {
    name: "read_file",
    description: `
      Read the contents of a specific file or a specified
      line range.

      Use this tool to inspect function implementations,
      understand their logic and identify dependencies.

      Particularly useful after search_files identifies
      a relevant function or class.
    `,
    input_schema: {
      type: "object",
      properties: {
        relativePath: {
            type: "string",
            description: "relative path of a file"
        },
        startLine: {
            type: "number",
            description: "starting line number (1-based)"
        },
        endLine: {
            type: "number",
            description: "ending line number (1-based)"
        }
      },
      required: ["relativePath"],
    },
  },
  {
    name: "search_files",
    description: `
      Search for text or identifiers in the project files.

      Use this tool to locate function definitions,
      function calls, classes, interfaces and types.

      Returns matching snippets, file paths and line numbers.

      Useful when tracing execution flows across files.
    `,
    input_schema: {
      type: "object",
      properties: {
        query: {
            type: "string",
            description: "search query"
        },
        relativePath: {
            type: "string",
            description: "relative path of to a DIRECTORY to search recursively. Must be a directory, not a file. If omitted, search from the project root."
        },
        contextLineNumber: {
            type: "number",
            description: "Lines shown around each match code"
        },
        maxResult: {
            type: "number",
            description: "Maximum number of matching lines returned"
        }
      },
      
      required: ["query", "relativePath"],
    },
  },
  {
    name: "get_project_structure",
    description: `
      Retrieve the directory and file hierarchy of the project
      starting from the project root.

      Returns a hierarchical representation of the project
      structure, showing directories and their contents.
      Supports configurable recursion depth.

      Use this tool when you need to:
      - Understand the overall organisation of a codebase.
      - Identify important directories and their relationships.
      - Locate potential entry points, configuration files,
        source directories or test directories.
      - Get an overview before investigating a particular
        feature or execution flow.

      Use a shallow depth for a high-level overview.
      Increase the depth when more detailed directory
      information is required.

      This tool provides structural information only.
      It does not explain what the files do or return
      their source code. Use search_files and read_file
      to investigate specific implementations.
    `,
    input_schema: {
      type: "object",
      properties: {
        depth: {
            type: "number",
            description: "maximum depth to traverse"
        }
      },
      required: ["depth"],
    },
    
  },
  {
    name: "record_finding",
    description: `
      Record a verified finding discovered during the current
      codebase investigation.

      Use this tool after inspecting a relevant file and
      identifying important information about its implementation,
      function behaviour, dependencies, or execution flow.

      Provide a concise description of the finding, the file's
      relative path, and the relevant start and end line numbers.

      Each finding should represent a specific observation
      supported by the inspected source code.

      When tracing execution flows, record important steps
      such as function responsibilities, function calls,
      data transformations, and interactions between files.

      Do not record assumptions or unverified conclusions
      as confirmed findings.

      Avoid recording duplicate findings that have already
      been documented in the current investigation.
    `,
    input_schema: {
      type: "object",
      properties: {
        description: {
          type: "string",
          description: "A concise description of the code's behaviour"
        },
        relativePath: {
          type: "string",
          description: "Relative path of the file"
        },
        startLine: {
          type: "number",
          description: "Starting line number (1-based)"
        },
        endLine: {
          type: "number",
          description: "Ending line number (1-based)"
        }
      },
      required: ["description", "relativePath", "startLine", "endLine"]
    }
  },
  
  {
    name: "record_summary",
    description: `
      Record or update the intermediate summary of the
      current codebase investigation.

      Use this tool when several files have been inspected
      or when important findings need to be preserved
      before continuing the investigation.

      Include verified findings, source locations,
      the execution flow discovered so far, unresolved
      questions and assumptions.

      Do not present unverified assumptions as facts.
    `,
    input_schema: {
      type: "object",
      properties: {
        objective: {
          type: "string",
          description: "The investigation objective."
        },
        executionFlow: {
          type: "array",
          items: { type: "string" }
        },
        openQuestions: {
          type: "array",
          items: { type: "string" }
        },
        assumptions: {
          type: "array",
          items: { type: "string" }
        }
      },
      required: [
        "objective",
        "executionFlow",
        "openQuestions",
        "assumptions"
      ]
    }
  },

  {
    name: "update_investigation_plan",
    description: `
      Create or update the current investigation plan.
      Use this tool before beginning code exploration.
      Update task statuses as the investigation progresses.
    `,
    input_schema: {
      type: "object",
      properties: {
        objective: {
          type: "string",
          description: "The investigation plan's objective."
        },
        tasks: {
          type: "array",
          items: { 
            type: "object",
            properties: {
              id: { type: "string" },
              description: { type: "string" },
              expectedEvidence: { type: "string" },
              status: {
                type: "string",
                enum: [
                  "pending",
                  "in_progress",
                  "completed",
                  "blocked"
                ]
              }
            },
            required: [
                "id",
                "description",
                "expectedEvidence",
                "status"
            ]
          }
        },
        status: {
          type: "string",
          enum: [
            "in_progress",
            "completed"
          ]
        },
        
      },
      required: [
        "objective", 
        "tasks", 
        "status"
      ]
    }
  },

  
];