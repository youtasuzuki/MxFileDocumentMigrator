import { addEnumerations, t } from "mendix";
import { Get_And_Set_Feedback_NPE } from "./FeedbackModule.Get_And_Set_Feedback_NPE.js";

export const SUB_Feedback_GetOrCreate = {
  "name": "FeedbackModule.SUB_Feedback_GetOrCreate",
  "instructions": [
    {
      "type": "javaScriptActionCall",
      "label": "9a0c8020-dbce-4081-82a6-e1b535dd3184",
      "action": () => require("C:/github/MxFileDocumentMigrator/src/MxFileDocumentMigrator/javascriptsource/feedbackmodule/actions/JS_isStrictMode").JS_isStrictMode,
      "outputVar": "isStrictMode",
      "parameters": []
    },
    {
      "type": "switch",
      "label": "34ef7916-8b44-4ce6-b3b1-003fb2aa126d",
      "condition": {
        "type": "function",
        "name": "=",
        "parameters": [
          {
            "type": "variable",
            "variable": "isStrictMode"
          },
          {
            "type": "literal",
            "value": false
          }
        ]
      },
      "targets": {
        "true": "8de5b3a2-59ab-437d-80cd-a241678dac2a",
        "false": "ed09710c-faec-4ab9-8932-fd99ee777db0"
      }
    },
    {
      "type": "jump",
      "label": "ed09710c-faec-4ab9-8932-fd99ee777db0",
      "target": "c8ce7e9e-53a4-4af6-8510-33d5034d44c6"
    },
    {
      "type": "nanoflowCall",
      "label": "c8ce7e9e-53a4-4af6-8510-33d5034d44c6",
      "flow": () => Get_And_Set_Feedback_NPE,
      "parameters": [],
      "outputVar": "StrictModeFeedback"
    },
    {
      "type": "return",
      "label": "f4948b33-db48-45ed-940e-c0f57c97f071",
      "result": {
        "type": "variable",
        "variable": "StrictModeFeedback"
      },
      "resultKind": "object"
    },
    {
      "type": "tryCatch",
      "label": "8de5b3a2-59ab-437d-80cd-a241678dac2a",
      "catchTarget": "550bc485-3299-46a6-b68c-45b720fa3b5d",
      "body": [
        {
          "type": "javaScriptActionCall",
          "action": () => require("C:/github/MxFileDocumentMigrator/src/MxFileDocumentMigrator/javascriptsource/feedbackmodule/actions/GetStorageItemObject").GetStorageItemObject,
          "outputVar": "LocalFeedback",
          "parameters": [
            {
              "kind": "primitive",
              "value": {
                "type": "constant",
                "name": "FeedbackModule.LocalStorageKey"
              }
            },
            {
              "kind": "primitive",
              "value": {
                "type": "literal",
                "value": "FeedbackModule.Feedback"
              }
            }
          ]
        },
        {
          "type": "return",
          "result": {
            "type": "literal",
            "value": true
          },
          "resultKind": "primitive"
        }
      ]
    },
    {
      "type": "switch",
      "label": "d4ea7b5c-66a8-477f-8ea9-70df7f259de1",
      "condition": {
        "type": "function",
        "name": "!=",
        "parameters": [
          {
            "type": "variable",
            "variable": "LocalFeedback"
          },
          {
            "type": "literal",
            "value": null
          }
        ]
      },
      "targets": {
        "false": "6dce89e8-3964-45ff-bac2-06fe8c3ee3bf",
        "true": "670175c5-09ae-4e51-b0d9-e42775ffe58f"
      }
    },
    {
      "type": "return",
      "label": "670175c5-09ae-4e51-b0d9-e42775ffe58f",
      "result": {
        "type": "variable",
        "variable": "LocalFeedback"
      },
      "resultKind": "object"
    },
    {
      "type": "jump",
      "label": "6dce89e8-3964-45ff-bac2-06fe8c3ee3bf",
      "target": "1d24e6b6-4558-4f27-af4a-bb2af2854f4a"
    },
    {
      "type": "createObject",
      "label": "1d24e6b6-4558-4f27-af4a-bb2af2854f4a",
      "objectType": "FeedbackModule.Feedback",
      "outputVar": "NewFeedback"
    },
    {
      "type": "return",
      "label": "597edac8-4733-4b93-98c2-01e1ae872ee2",
      "result": {
        "type": "variable",
        "variable": "NewFeedback"
      },
      "resultKind": "object"
    },
    {
      "type": "jump",
      "label": "550bc485-3299-46a6-b68c-45b720fa3b5d",
      "target": "6dce89e8-3964-45ff-bac2-06fe8c3ee3bf"
    },
    {
      "type": "jump",
      "label": "6dce89e8-3964-45ff-bac2-06fe8c3ee3bf",
      "target": "1d24e6b6-4558-4f27-af4a-bb2af2854f4a"
    }
  ]
};
