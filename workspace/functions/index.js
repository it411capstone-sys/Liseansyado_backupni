
const functions = require('firebase-functions');
const axios = require('axios');
const admin = require('firebase-admin');

// Initialize Firebase Admin SDK (required for callable functions)
admin.initializeApp();

// IMPORTANT: Define the environment variables using process.env, which is compatible
// with both V1 and V2 functions, and is the standard way to access variables 
// in Cloud Functions V2 and Cloud Run.

// The variable name is set by your configuration command, typically SMS_API_TOKEN
// based on the configuration key `sms.api_token`.
const SMS_API_TOKEN = process.env.SMS_API_TOKEN; 

const SMS_API_BASE_URL = 'https://sms.iprogtech.com/api/v1/sms_messages';

/**
 * Sends an SMS message to a specified phone number using the external iProgTech SMS API.
 * This is a callable function.
 */
// Use the V2 function definition for better performance and easier scaling.
exports.sendIprogTechSMS = functions.https.onCall(
    // Optional: Specify region and increase memory/timeout if needed for production
    { 
        region: 'us-central1', 
        maxInstances: 5,
        timeoutSeconds: 60,
        // The SMS_API_TOKEN is pulled from the environment configuration during deployment.
    }, 
    async (data, context) => {
        
        // 1. Authentication and Input Validation
        if (!context.auth) {
            throw new functions.https.HttpsError('unauthenticated', 'The function must be called while authenticated.');
        }

        const { phoneNumber, message } = data;

        if (!phoneNumber || !message) {
            throw new functions.https.HttpsError('invalid-argument', 'Missing required parameters: "phoneNumber" and "message".');
        }

        // Check if the token is available
        if (!SMS_API_TOKEN) {
             functions.logger.error('Configuration Error: SMS_API_TOKEN is undefined.');
             throw new functions.https.HttpsError('internal', 'SMS API Token is not configured on the server. Please ensure environment variable SMS_API_TOKEN is set.');
        }

        try {
            const requestData = new URLSearchParams();
            requestData.append('api_token', SMS_API_TOKEN);
            requestData.append('message', message);
            requestData.append('phone_number', phoneNumber);

            functions.logger.log(`Attempting to send SMS to: ${phoneNumber}`);

            // 3. Make the POST request to the SMS API
            const apiResponse = await axios.post(
                SMS_API_BASE_URL,
                requestData,
                {
                    headers: {
                        'Content-Type': 'application/x-www-form-urlencoded'
                    }
                }
            );

            // 4. Log the result from the SMS gateway
            functions.logger.info('SMS API Response:', apiResponse.data);

            // 5. Check for successful status codes
            if (apiResponse.status === 200) {
                // The API documentation suggests checking the response body for specific success fields if available,
                // but for now, we rely on a 200 status.
                return { status: 'success', message: 'SMS sent successfully.', apiResponse: apiResponse.data };
            } else {
                // Treat non-200 status or failure response from API as a specific error
                functions.logger.error('SMS Gateway Non-200 Status:', apiResponse.status, apiResponse.data);
                throw new functions.https.HttpsError('internal', 'SMS Gateway returned a non-success status.', apiResponse.data);
            }

        } catch (error) {
            if (axios.isAxiosError(error)) {
                 // Handle HTTP/Network errors from the external API (e.g., 401 Unauthorized, 404 Not Found)
                 functions.logger.error('Axios Error calling SMS API:', error.message, error.response?.status, error.response?.data);
                 
                 let errorCode = 'unavailable';
                 let errorMessage = 'Failed to communicate with the SMS service.';
                 
                 if (error.response?.status === 401) {
                     errorCode = 'unauthenticated';
                     errorMessage = 'Invalid API Token provided to the SMS service.';
                 }

                 throw new functions.https.HttpsError(errorCode, errorMessage, { 
                     status: error.response?.status, 
                     details: error.response?.data 
                 });

            } else if (error.code) {
                 // Re-throw our custom HttpsErrors
                 throw error;
            } else {
                 // Handle unexpected errors
                 functions.logger.error('Unexpected error in sendIprogTechSMS:', error);
                 throw new functions.https.HttpsError('unknown', 'An unexpected error occurred.');
            }
        }
    }
);
