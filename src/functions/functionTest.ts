import assert from "node:assert";
import { updateInvestigationState, recordFinding, recordSummary } from "./functions";
import { InvestigationStateType } from "../utils/utilTypes";
import { createInspectedQueryKey } from "../utils/utilsFunctions";

/*
    Test for updateInvestigationState
 */
const investigationState: InvestigationStateType = {
    inspectedFiles: new Map<string, {inspectedRanges: Array<{startLine: number, endLine: number}>, fullFileRead: false}>(),
    inspectedQueries: new Set<string>(),
    findings: [],
    investigationSummary: { objective: "", executionFlow: [], openQuestions: [], assumptions: [] }
}

// // Test A: inspectedFile type
// // case A1: add the inspectedFile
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
// console.log(investigationState.inspectedFiles.get("src/controllers/orderController.ts"))
// assert.deepStrictEqual(investigationState.inspectedFiles.get("src/controllers/orderController.ts")?.inspectedRanges, [{ startLine: 10, endLine: 45 }, { startLine: 60, endLine: 80 }])

// // case A2: update the inspectedFile
// updateInvestigationState(investigationState, {
//     type: "inspectedFile",
//     filePath: "src/controllers/orderController.ts",
//     inspectedInfo: {
//         inspectedRanges: [
//             { startLine: 10, endLine: 30 },
//             { startLine: 50, endLine: 70 }
//         ],
//         fullFileRead: false
//     }
// });
// console.log(investigationState.inspectedFiles.get("src/controllers/orderController.ts"))
// assert.deepStrictEqual(investigationState.inspectedFiles.get("src/controllers/orderController.ts")?.inspectedRanges, [{ startLine: 10, endLine: 45 }, { startLine: 50, endLine: 80 }])

// // Test B: findings
// updateInvestigationState(investigationState, {
//     type: "finding",
//     description: "The order controller validates the request before calling the order service.",
//     relativePath: "src/controllers/orderController.ts",
//     startLine: 15,
//     endLine: 32
// });
// console.log(investigationState.findings)
// assert.deepStrictEqual(investigationState.findings.length, 1)

// updateInvestigationState(investigationState, {
//     type: "finding",
//     description: "The order service saves the order through the order model.",
//     relativePath: "src/services/orderService.ts",
//     startLine: 40,
//     endLine: 55
// });

// console.log(investigationState.findings)
// assert.deepStrictEqual(investigationState.findings.length, 2)

// // Test C: inspected query
// updateInvestigationState(investigationState, {
//     type: "inspectedQuery",
//     inspectedQuery: createInspectedQueryKey("createOrder", "src/controllers/orderController.ts")
// });

// updateInvestigationState(investigationState, {
//     type: "inspectedQuery",
//     inspectedQuery: createInspectedQueryKey("orderService", "src/services/orderService.ts")
// });
// assert.deepStrictEqual(investigationState.inspectedQueries.size, 2)

// updateInvestigationState(investigationState, {
//     type: "inspectedQuery",
//     inspectedQuery: createInspectedQueryKey("orderService", "src/services/orderService.ts")
// });
// assert.deepStrictEqual(investigationState.inspectedQueries.size, 2)

// // Test D: summary
// updateInvestigationState(investigationState, {
//     type: "summary",
//     summary: {
//         objective: "Understand how an order is created.",
//         executionFlow: [
//             "The API request reaches orderRoutes.",
//             "orderRoutes delegates to orderController.",
//             "orderController validates the request.",
//             "orderController calls orderService."
//         ],
//         openQuestions: [
//             "How does orderService persist the order?",
//             "Does the API return the created order?"
//         ],
//         assumptions: [
//             "The order model probably handles database persistence, but this has not been verified."
//         ]
//     }
// });
// console.log(investigationState.investigationSummary)

/*
    Test for record finding
*/

// Test A: record one finding
// const resultA = recordFinding(
//     investigationState,
//     "The order controller validates the request before calling the order service.",
//     "src/controllers/orderController.ts",
//     15,
//     32
// );
// assert.deepStrictEqual(investigationState.findings.length, 1)
// assert.deepStrictEqual(resultA.findingsCount, 1)

// // Test B: record multiple findings
// recordFinding(
//     investigationState, 
//     "The order service saves the order through the order model.",
//     "src/services/orderService.ts",
//     40,
//     55
// );
// const resultB = recordFinding(
//     investigationState, 
//     "The order route uses the API through the order model.",
//     "src/services/orderRoute.ts",
//     12,
//     45
// );

// assert.deepStrictEqual(investigationState.findings.length, 3)
// assert.deepStrictEqual(resultB.findingsCount, 3)

// // Test C: record invalid finding
// recordFinding(
//     investigationState, 
//     "The",
//     "src/services/orderRoute.ts",
//     60,
//     45
// );

/*
    Test for record summary
*/

// Test A: record a summary
const resultSA = recordSummary(
    investigationState,
    "Understand how an order is created.",
    [
        "The client sends a POST request to /api/orders.",
        "The order route calls orderController.createOrder().",
        "The controller validates the request.",
        "The controller calls orderService.createOrder()."
    ],
    [
        "How is the order saved to the database?",
        "What response does the API return?"
    ],
    [
        "The order service is responsible for business logic."
    ]
);
assert.deepStrictEqual(resultSA.openQuestionsCount, 2)
// Test B: update a summary

const resultSB = recordSummary(
    investigationState,
    "Understand how an order is created.",
    [
        "The client sends a POST request to /api/orders.",
        "The order route calls orderController.createOrder().",
        "The controller validates the request.",
        "The controller calls orderService.createOrder().",
        "order saved to database process"
    ],
    [
        "What response does the API return?"
    ],
    [
        "The order service is responsible for business logic."
    ]
);
assert.deepStrictEqual(resultSB.openQuestionsCount, 1)
assert.deepStrictEqual(resultSB.executionFlowCount, 5)

// Test C: update a invalid/useless summary(reject)
const resultSC = recordSummary(
    investigationState,
    "Understand how an order is created.",
    [],
    [],
    []
);

assert.deepStrictEqual(resultSC.success, false)
console.log(investigationState.investigationSummary.executionFlow)