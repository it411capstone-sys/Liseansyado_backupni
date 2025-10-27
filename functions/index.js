const functions = require('firebase-functions');
const axios = require('axios');

// The base URL for the iProgTech Send SMS endpoint
const IPROG_SMS_URL = 'https://sms.iprogtech.com/api/v1/sms_messages';

/**
 * Sends an SMS message using the iProgTech API.
 * This is an HTTPS callable function.
 * @param {object} data - Contains { message: string, phoneNumber: string }
 * @param {object} context - Function call context (used for auth check)
 */
exports.sendIprogTechSMS = functions.https.onCall(async (data, context) => {
    // 1. (Optional but recommended) Security check: Ensure the user is logged in
    // if (!context.auth) {
    //     throw new functions.https.HttpsError('unauthenticated', 'Must be logged in to call this function.');
    // }

    const { message, phoneNumber } = data;

    // 2. Input validation
    if (!message || !phoneNumber) {
        throw new functions.https.HttpsError('invalid-argument', 'Message and phone number are required.');
    }
    
    // 3. Retrieve the API token securely from environment configuration
    const apiToken = functions.config().iprog.token;

    // 4. Construct the POST request payload (iProgTech supports query params)
    const url = `${IPROG_SMS_URL}?api_token=${apiToken}&message=${encodeURIComponent(message)}&phone_number=${phoneNumber}`;

    try {
        // 5. Execute the API call
        const response = await axios.post(url);
        
        // 6. Log the success and return the response to the client
        functions.logger.info('iProgTech SMS API Success:', response.data);
        return { 
            status: 'success', 
            message: 'SMS queued successfully', 
            apiResponse: response.data 
        };

    } catch (error) {
        // 7. Handle API errors and throw an HttpsError
        functions.logger.error('iProgTech SMS API Error:', error.response ? error.response.data : error.message);

        throw new functions.https.HttpsError(
            'internal', 
            'SMS sending failed due to an external API error.', 
            error.response ? error.response.data : error.message
        );
    }
});