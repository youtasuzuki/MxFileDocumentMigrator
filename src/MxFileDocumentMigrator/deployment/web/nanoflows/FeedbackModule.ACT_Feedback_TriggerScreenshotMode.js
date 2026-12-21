import { addEnumerations, t } from "mendix";

export const ACT_Feedback_TriggerScreenshotMode = {
  "name": "FeedbackModule.ACT_Feedback_TriggerScreenshotMode",
  "instructions": [
    {
      "type": "closeForm",
      "label": "62112a19-d000-4efa-94a1-efc181523625"
    },
    {
      "type": "javaScriptActionCall",
      "label": "199a81d8-7dd4-4e39-8e1a-9123f11fcba1",
      "action": () => require("C:/github/MxFileDocumentMigrator/src/MxFileDocumentMigrator/javascriptsource/feedbackmodule/actions/JS_ToggleFeedbackScreenshotWidget").JS_ToggleFeedbackScreenshotWidget,
      "outputVar": "base64FromWidget",
      "parameters": []
    },
    {
      "type": "switch",
      "label": "844cfdcf-963f-4bd6-950a-47d2003fdefb",
      "condition": {
        "type": "function",
        "name": "!=",
        "parameters": [
          {
            "type": "variable",
            "variable": "base64FromWidget"
          },
          {
            "type": "literal",
            "value": "uploadCancelled"
          }
        ]
      },
      "targets": {
        "true": "4fd0192e-e458-436a-a9fb-9f11826f6fe4",
        "false": "5bcce11a-ae23-4d02-997c-33852bace812"
      }
    },
    {
      "type": "jump",
      "label": "5bcce11a-ae23-4d02-997c-33852bace812",
      "target": "dfbc7539-adba-48b8-9a27-122d7e7276c4"
    },
    {
      "type": "jump",
      "label": "dfbc7539-adba-48b8-9a27-122d7e7276c4",
      "target": "5b0ace09-4d88-4d09-95f7-fc1c537b1117"
    },
    {
      "type": "jump",
      "label": "5b0ace09-4d88-4d09-95f7-fc1c537b1117",
      "target": "40490172-3ed0-4f58-a448-05be895f59c7"
    },
    {
      "type": "openForm",
      "label": "40490172-3ed0-4f58-a448-05be895f59c7",
      "path": "FeedbackModule/ShareFeedback.page.xml",
      "params": {
        "name": "FeedbackModule/ShareFeedback.page.xml",
        "location": "modal",
        "resizable": true
      }
    },
    {
      "type": "return",
      "label": "0a2252e6-ff38-45c1-a186-e6c857a09950",
      "result": {
        "type": "literal",
        "value": null
      },
      "resultKind": "primitive"
    },
    {
      "type": "switch",
      "label": "4fd0192e-e458-436a-a9fb-9f11826f6fe4",
      "condition": {
        "type": "function",
        "name": "!=",
        "parameters": [
          {
            "type": "variable",
            "variable": "base64FromWidget"
          },
          {
            "type": "literal",
            "value": null
          }
        ]
      },
      "targets": {
        "true": "7c5322c1-128f-438b-b640-adec499c37d3",
        "false": "e50507ad-aa36-44c5-88af-7f4906b2e5f9"
      }
    },
    {
      "type": "return",
      "label": "e50507ad-aa36-44c5-88af-7f4906b2e5f9",
      "result": {
        "type": "literal",
        "value": null
      },
      "resultKind": "primitive"
    },
    {
      "type": "javaScriptActionCall",
      "label": "7c5322c1-128f-438b-b640-adec499c37d3",
      "action": () => require("C:/github/MxFileDocumentMigrator/src/MxFileDocumentMigrator/javascriptsource/feedbackmodule/actions/JS_isStrictMode").JS_isStrictMode,
      "outputVar": "isStrictMode",
      "parameters": []
    },
    {
      "type": "switch",
      "label": "1e5f40ad-cf1e-4e19-a099-8854fbec3b7e",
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
        "true": "bdc6c778-e667-4e24-9cf9-87f2ac294e8e",
        "false": "f97d806f-f883-47ca-96bd-b0b757c66b02"
      }
    },
    {
      "type": "jump",
      "label": "f97d806f-f883-47ca-96bd-b0b757c66b02",
      "target": "838a5bfc-4d03-4669-b867-5254854d9131"
    },
    {
      "type": "javaScriptActionCall",
      "label": "838a5bfc-4d03-4669-b867-5254854d9131",
      "action": () => require("C:/github/MxFileDocumentMigrator/src/MxFileDocumentMigrator/javascriptsource/feedbackmodule/actions/JS_SetSingleLocalStorageObjectItem").JS_SetSingleLocalStorageObjectItem,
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
            "type": "variable",
            "variable": "base64FromWidget"
          }
        }
      ]
    },
    {
      "type": "jump",
      "label": "661e1258-3643-49d8-8a92-9beed435f518",
      "target": "5b0ace09-4d88-4d09-95f7-fc1c537b1117"
    },
    {
      "type": "jump",
      "label": "5b0ace09-4d88-4d09-95f7-fc1c537b1117",
      "target": "40490172-3ed0-4f58-a448-05be895f59c7"
    },
    {
      "type": "changeObject",
      "label": "bdc6c778-e667-4e24-9cf9-87f2ac294e8e",
      "inputVar": "Feedback",
      "member": "ImageB64",
      "value": {
        "type": "variable",
        "variable": "base64FromWidget"
      }
    },
    {
      "type": "commitObjects",
      "operationId": "mvxZd9X1kVWKn5PJTF6NKQ",
      "inputVar": "Feedback"
    },
    {
      "type": "jump",
      "label": "5b0ace09-4d88-4d09-95f7-fc1c537b1117",
      "target": "40490172-3ed0-4f58-a448-05be895f59c7"
    }
  ]
};
