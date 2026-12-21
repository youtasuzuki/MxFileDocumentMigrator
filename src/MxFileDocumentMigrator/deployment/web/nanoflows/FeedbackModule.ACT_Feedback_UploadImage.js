import { addEnumerations, t } from "mendix";

export const ACT_Feedback_UploadImage = {
  "name": "FeedbackModule.ACT_Feedback_UploadImage",
  "instructions": [
    {
      "type": "setVariable",
      "label": "a83fd9c9-8a21-4843-bdac-351d7dded2ea",
      "value": {
        "type": "literal",
        "value": ".gif,.png,.jpg,.jpeg"
      },
      "outputVar": "mimeTypes",
      "outputKind": "primitive"
    },
    {
      "type": "setVariable",
      "label": "df99fc7d-5377-4850-89b7-8e7a0de1d9c9",
      "value": {
        "type": "literalNumeric",
        "value": "5"
      },
      "outputVar": "fileUploadSize",
      "outputKind": "primitive"
    },
    {
      "type": "javaScriptActionCall",
      "label": "e451b045-25d7-49af-bced-5dedef7c81e8",
      "action": () => require("C:/github/MxFileDocumentMigrator/src/MxFileDocumentMigrator/javascriptsource/feedbackmodule/actions/JS_UploadAndConvertToFileBlobURL").JS_UploadAndConvertToFileBlobURL,
      "outputVar": "fileBlobURL",
      "parameters": [
        {
          "kind": "primitive",
          "value": {
            "type": "variable",
            "variable": "mimeTypes"
          }
        },
        {
          "kind": "primitive",
          "value": {
            "type": "variable",
            "variable": "fileUploadSize"
          }
        }
      ]
    },
    {
      "type": "switch",
      "label": "47590e8e-f7e6-439d-911c-90af99c1a40b",
      "condition": {
        "type": "function",
        "name": "!=",
        "parameters": [
          {
            "type": "variable",
            "variable": "fileBlobURL"
          },
          {
            "type": "literal",
            "value": "uploadCancelled"
          }
        ]
      },
      "targets": {
        "true": "401e1949-70c7-4b18-b860-0a6ff90ed1d8",
        "false": "d781abe2-6b1a-4254-a2e1-5c5d9e2cbcd0"
      }
    },
    {
      "type": "return",
      "label": "d781abe2-6b1a-4254-a2e1-5c5d9e2cbcd0",
      "result": {
        "type": "literal",
        "value": null
      },
      "resultKind": "primitive"
    },
    {
      "type": "switch",
      "label": "401e1949-70c7-4b18-b860-0a6ff90ed1d8",
      "condition": {
        "type": "function",
        "name": "!=",
        "parameters": [
          {
            "type": "variable",
            "variable": "fileBlobURL"
          },
          {
            "type": "literal",
            "value": null
          }
        ]
      },
      "targets": {
        "false": "9a6e5f1e-da95-4164-9fcf-bab1b3f5a00b",
        "true": "992049aa-8006-4192-aa5e-fdf30e877389"
      }
    },
    {
      "type": "switch",
      "label": "992049aa-8006-4192-aa5e-fdf30e877389",
      "condition": {
        "type": "function",
        "name": "!=",
        "parameters": [
          {
            "type": "variable",
            "variable": "fileBlobURL"
          },
          {
            "type": "literal",
            "value": "fileSizeNotAccepted"
          }
        ]
      },
      "targets": {
        "true": "23c1d39d-e102-40f2-9b92-30e192d967b5",
        "false": "d983ca70-d9a5-459d-843a-259ad620030b"
      }
    },
    {
      "type": "showMessage",
      "label": "d983ca70-d9a5-459d-843a-259ad620030b",
      "messageType": "error",
      "message": t([
        {
          "type": "literal",
          "value": "Maximum image size allowed is 5MB."
        }
      ]),
      "blocking": true
    },
    {
      "type": "return",
      "label": "d2155dd7-9fbd-473b-9238-1a5e8a9dde0a",
      "result": {
        "type": "literal",
        "value": null
      },
      "resultKind": "primitive"
    },
    {
      "type": "switch",
      "label": "23c1d39d-e102-40f2-9b92-30e192d967b5",
      "condition": {
        "type": "function",
        "name": "!=",
        "parameters": [
          {
            "type": "variable",
            "variable": "fileBlobURL"
          },
          {
            "type": "literal",
            "value": "fileTypeNotAccepted"
          }
        ]
      },
      "targets": {
        "false": "d19bd002-11ac-480d-b8bd-964c554b8195",
        "true": "f891f178-1686-4153-83d1-a2a4f8ec0bf1"
      }
    },
    {
      "type": "closeForm",
      "label": "f891f178-1686-4153-83d1-a2a4f8ec0bf1"
    },
    {
      "type": "javaScriptActionCall",
      "label": "44dba608-59b4-4912-9472-5e96fd0a10f4",
      "action": () => require("C:/github/MxFileDocumentMigrator/src/MxFileDocumentMigrator/javascriptsource/feedbackmodule/actions/JS_ToggleFeedbackAnnotateWidget").JS_ToggleFeedbackAnnotateWidget,
      "outputVar": "base64ImageFromWidget",
      "parameters": [
        {
          "kind": "primitive",
          "value": {
            "type": "variable",
            "variable": "fileBlobURL"
          }
        }
      ]
    },
    {
      "type": "changeObject",
      "label": "33a3d5d3-1de7-4b97-86fd-3ec597a5cd2d",
      "inputVar": "Feedback",
      "member": "ImageB64",
      "value": {
        "type": "variable",
        "variable": "base64ImageFromWidget"
      }
    },
    {
      "type": "commitObjects",
      "operationId": "LWCn+IaEn1qwPhf+MfvjvA",
      "inputVar": "Feedback"
    },
    {
      "type": "openForm",
      "label": "9454a7ed-ee96-4c18-b464-de6abe189914",
      "path": "FeedbackModule/ShareFeedback.page.xml",
      "params": {
        "name": "FeedbackModule/ShareFeedback.page.xml",
        "location": "modal",
        "resizable": true
      }
    },
    {
      "type": "javaScriptActionCall",
      "label": "a329ec91-2f2d-48af-8e72-a2a333fb025c",
      "action": () => require("C:/github/MxFileDocumentMigrator/src/MxFileDocumentMigrator/javascriptsource/feedbackmodule/actions/SetStorageItemObject").SetStorageItemObject,
      "parameters": [
        {
          "kind": "primitive",
          "value": {
            "type": "constant",
            "name": "FeedbackModule.LocalStorageKey"
          }
        },
        {
          "kind": "object",
          "value": {
            "type": "variable",
            "variable": "Feedback"
          }
        }
      ]
    },
    {
      "type": "javaScriptActionCall",
      "label": "111b9add-4baf-47cf-b40c-f57c59a4f3ba",
      "action": () => require("C:/github/MxFileDocumentMigrator/src/MxFileDocumentMigrator/javascriptsource/feedbackmodule/actions/JS_RevokeUploadedFileFromMemory").JS_RevokeUploadedFileFromMemory,
      "parameters": [
        {
          "kind": "primitive",
          "value": {
            "type": "variable",
            "variable": "fileBlobURL"
          }
        }
      ]
    },
    {
      "type": "return",
      "label": "e64c8d57-a6bc-4207-ab38-4f54ccb90ce0",
      "result": {
        "type": "literal",
        "value": null
      },
      "resultKind": "primitive"
    },
    {
      "type": "showMessage",
      "label": "d19bd002-11ac-480d-b8bd-964c554b8195",
      "messageType": "error",
      "message": t([
        {
          "type": "literal",
          "value": "Only images with format of .gif .jpg .jpeg .png are allowed"
        }
      ]),
      "blocking": true
    },
    {
      "type": "return",
      "label": "d63f159c-5224-4cc5-ab2c-36815dde1414",
      "result": {
        "type": "literal",
        "value": null
      },
      "resultKind": "primitive"
    },
    {
      "type": "showMessage",
      "label": "9a6e5f1e-da95-4164-9fcf-bab1b3f5a00b",
      "messageType": "error",
      "message": t([
        {
          "type": "literal",
          "value": "Upload failed, please try again."
        }
      ]),
      "blocking": true
    },
    {
      "type": "return",
      "label": "c2426d67-1b37-4d68-8c06-16cf4385e2e4",
      "result": {
        "type": "literal",
        "value": null
      },
      "resultKind": "primitive"
    }
  ]
};
