import { addEnumerations, t } from "mendix";
import { SUB_Feedback_ResetLocalStorage } from "./FeedbackModule.SUB_Feedback_ResetLocalStorage.js";

export const ACT_SubmitFeedback = {
  "name": "FeedbackModule.ACT_SubmitFeedback",
  "instructions": [
    {
      "type": "microflowCall",
      "label": "5ed08985-0816-432f-8337-8bb0614e32a0",
      "operationId": "IQDSva9/qVujXS09OXjLGw",
      "parameters": [
        {
          "name": "Feedback",
          "value": {
            "type": "variable",
            "variable": "Feedback"
          },
          "kind": "object"
        }
      ],
      "outputVar": "isValid"
    },
    {
      "type": "switch",
      "label": "c814c1e3-6066-4feb-bfaf-11ee5f513cfa",
      "condition": {
        "type": "variable",
        "variable": "isValid"
      },
      "targets": {
        "true": "600b9ceb-2d59-421e-a548-185c352a1644",
        "false": "3dfa97f5-db44-483b-9290-04c40acae886"
      }
    },
    {
      "type": "return",
      "label": "3dfa97f5-db44-483b-9290-04c40acae886",
      "result": {
        "type": "literal",
        "value": null
      },
      "resultKind": "primitive"
    },
    {
      "type": "microflowCall",
      "label": "600b9ceb-2d59-421e-a548-185c352a1644",
      "operationId": "d29Xhb3RbV2OroiUka1giw",
      "parameters": [
        {
          "name": "Feedback",
          "value": {
            "type": "variable",
            "variable": "Feedback"
          },
          "kind": "object"
        }
      ],
      "outputVar": "ResponseHelper"
    },
    {
      "type": "closeForm",
      "label": "6f13f975-37f9-4cbb-a755-d44c3aa3f9dc",
      "numberOfPagesToClose": {
        "type": "literalNumeric",
        "value": "1"
      }
    },
    {
      "type": "switch",
      "label": "de67fb6e-bbef-4bf6-94a9-f27f995c5929",
      "condition": {
        "type": "function",
        "name": "!=",
        "parameters": [
          {
            "type": "variable",
            "variable": "ResponseHelper"
          },
          {
            "type": "literal",
            "value": null
          }
        ]
      },
      "targets": {
        "true": "74de578f-3374-43af-82db-793752224bdc",
        "false": "64b420b7-32f3-4678-9682-468b0cb493db"
      }
    },
    {
      "type": "jump",
      "label": "64b420b7-32f3-4678-9682-468b0cb493db",
      "target": "e3af0e7e-5273-4996-b9ec-582ffffc41c2"
    },
    {
      "type": "openForm",
      "label": "e3af0e7e-5273-4996-b9ec-582ffffc41c2",
      "path": "FeedbackModule/PopupFailure.page.xml",
      "params": {
        "name": "FeedbackModule/PopupFailure.page.xml",
        "location": "modal",
        "resizable": false
      }
    },
    {
      "type": "return",
      "label": "d1a9caab-9466-4ec2-85b9-974823bd3b6a",
      "result": {
        "type": "literal",
        "value": null
      },
      "resultKind": "primitive"
    },
    {
      "type": "openForm",
      "label": "74de578f-3374-43af-82db-793752224bdc",
      "path": "FeedbackModule/PopupSuccess.page.xml",
      "params": {
        "name": "FeedbackModule/PopupSuccess.page.xml",
        "location": "modal",
        "resizable": false
      },
      "inputArgs": {
        "$Response": {
          "type": "variable",
          "variable": "ResponseHelper"
        }
      }
    },
    {
      "type": "nanoflowCall",
      "label": "d26352ad-74a1-4a7e-9b56-a410e0ed5661",
      "flow": () => SUB_Feedback_ResetLocalStorage,
      "parameters": [
        {
          "name": "Feedback",
          "value": {
            "type": "variable",
            "variable": "Feedback"
          },
          "kind": "object"
        }
      ]
    },
    {
      "type": "return",
      "label": "60b51c8d-bd31-42f8-b441-f72a4b8d28ba",
      "result": {
        "type": "literal",
        "value": null
      },
      "resultKind": "primitive"
    }
  ]
};
