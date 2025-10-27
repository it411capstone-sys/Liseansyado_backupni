const functions = require("firebase-functions");
const axios = require("axios");
const admin = require("firebase-admin");

// Initialize Firebase Admin SDK
admin.initializeApp();

// Use environment variables for the API token for better security.
// To set this, run: firebase functions:config:set sms.api_token="YOUR_IPROG_API_TOKEN"
const SMS_API_TOKEN = process.env.SMS_API_TOKEN;
const SMS_API_BASE_URL = "https://sms.iprogtech.com/api/v1/sms_messages";

/**
 * Sends an SMS message using the iProgTech SMS API.
 * This is a callable function, expecting `phoneNumber` and `message` in the data object.
 */
exports.sendIprogTechSMS = functions.https.onCall(
  {
    region: "us-central1",
    maxInstances: 5,
    timeoutSeconds: 60,
    secrets: ["SMS_API_TOKEN"], // Make sure the secret is available to the function
  },
  async (data, context) => {
    // 1. Authentication and Input Validation
    if (!context.auth) {
      throw new functions.https.HttpsError(
        "unauthenticated",
        "The function must be called while authenticated."
      );
    }

    const { phoneNumber, message } = data;

    if (!phoneNumber || !message) {
      throw new functions.https.HttpsError(
        "invalid-argument",
        'Missing required parameters: "phoneNumber" and "message".'
      );
    }

    // Check if the token is available from the environment configuration
    if (!SMS_API_TOKEN) {
      functions.logger.error("Configuration Error: SMS_API_TOKEN is not defined in environment secrets.");
      throw new functions.https.HttpsError(
        "internal",
        "SMS API Token is not configured on the server."
      );
    }

    try {
      // 2. Construct the request data object for axios
      const requestData = {
        api_token: SMS_API_TOKEN,
        phone_number: phoneNumber,
        message: message,
      };

      functions.logger.log(`Attempting to send SMS to: ${phoneNumber}`, { data: requestData });

      // 3. Make the POST request to the SMS API.
      // Axios will automatically serialize the object as multipart/form-data
      // when the header is set.
      const apiResponse = await axios.post(
        SMS_API_BASE_URL,
        requestData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        }
      );

      // 4. Log and return the successful response
      functions.logger.info("SMS API Response:", apiResponse.data);
      return {
        status: "success",
        message: "SMS sent successfully.",
        apiResponse: apiResponse.data,
      };

    } catch (error) {
      // 5. Handle errors
      if (axios.isAxiosError(error)) {
        functions.logger.error(
          "Axios Error calling SMS API:",
          {
            message: error.message,
            status: error.response?.status,
            data: error.response?.data
          }
        );

        let errorCode = "unavailable";
        let errorMessage = "Failed to communicate with the SMS service.";

        if (error.response?.status === 401) {
          errorCode = "unauthenticated";
          errorMessage = "Invalid API Token provided to the SMS service.";
        }

        throw new functions.https.HttpsError(errorCode, errorMessage, {
          status: error.response?.status,
          details: error.response?.data,
        });
      } else if (error.code) {
        // Re-throw existing HttpsErrors
        throw error;
      } else {
        // Handle unexpected errors
        functions.logger.error("Unexpected error in sendIprogTechSMS:", error);
        throw new functions.https.HttpsError("unknown", "An unexpected error occurred.");
      }
    }
  }
);
