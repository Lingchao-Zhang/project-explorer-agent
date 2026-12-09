import { updateInvestigationState } from "./functions";
import { InvestigationStateType } from "../utils/utilTypes";
import { createInspectedQueryKey, generateProjectId, fileExists } from "../utils/utilsFunctions";
import { initialiseInvestigationState, loadInvestigationState, saveInvestigationState } from "../functions/investigationStateStorage"
import path from "node:path"

const projectRoot = path.resolve("/Users/lingchaozhang/Stampr/web")
const projectId = await generateProjectId(projectRoot)
const storageRoot = path.resolve("./src/storage/", "investigations", projectId)
const investigationStatePath = path.join(storageRoot, "investigation-state.json")
const fileIsExist = await fileExists(investigationStatePath)
const investigationState: InvestigationStateType = fileIsExist ? await loadInvestigationState(investigationStatePath): initialiseInvestigationState()

// console.log(investigationState)
// updateInvestigationState(investigationState, {
//     type: "inspectedFile",
//     filePath: "src/controllers/orderController.ts",
//     inspectedInfo: {
//         inspectedRanges: [
//             { startLine: 10, endLine: 24 },
//             { startLine: 25, endLine: 45 },
//             { startLine: 60, endLine: 80 }
//         ],
//         fullFileRead: false
//     }
// });

// updateInvestigationState(investigationState, {
//     type: "finding",
//     description: "The order service saves the order through the order model.",
//     relativePath: "src/services/orderService.ts",
//     startLine: 40,
//     endLine: 55
// });

// updateInvestigationState(investigationState, {
//     type: "inspectedQuery",
//     inspectedQuery: createInspectedQueryKey("createOrder", "src/controllers/orderController.ts")
// });

// updateInvestigationState(investigationState, {
//     type: "summary",
//     summary: {
//         objective: "Understand how an order is created.",
//         executionFlow: [
//             "The API request reaches orderRoutes.",
//         ],
//         openQuestions: [
//         ],
//         assumptions: [
//             "The order model probably handles database persistence, but this has not been verified."
//         ]
//     }
// });

