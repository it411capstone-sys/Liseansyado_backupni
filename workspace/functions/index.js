
const functions = require('firebase-functions');
const axios = require('axios');

// Your SMS API details
const SMS_API_ENDPOINT = 'https://sms.iprogtech.com/api/v1/sms_messages';
const API_TOKEN = 'a5c66a5600491e89d5c099de1658c35c3b3902f5';

/**
 * Cloud Function to send an SMS via the third-party API.
 * It expects 'message' and 'phoneNumber' in the request body.
 */
exports.sendSms = functions.https.onRequest(async (req, res) => {
    // 1. Check for POST request method
    if (req.method !== 'POST') {
        return res.status(405).send('Method Not Allowed. Only POST is supported.');
    }

    // 2. Extract data from the request body
    const { message, phoneNumber } = req.body;

    if (!message || !phoneNumber) {
        return res.status(400).send('Missing required parameters: message and/or phoneNumber.');
    }
    
    // The SMS API expects the phone number format to be URL-encoded,
    // which the final axios request will handle, but the format of the
    // data must match the required URL parameters.
    const requestData = new URLSearchParams();
    requestData.append('api_token', API_TOKEN);
    requestData.append('message', message);
    requestData.append('phone_number', phoneNumber);

    try {
        // 3. Make the POST request to the SMS API
        const apiResponse = await axios.post(
            SMS_API_ENDPOINT,
            requestData,
            {
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded'
                }
            }
        );

        // 4. Send a success response back to the client
        // You might want to filter or log the apiResponse.data before sending.
        return res.status(200).json({
            status: 'success',
            api_data: apiResponse.data
        });

    } catch (error) {
        console.error('Error sending SMS:', error.message);
        
        // 5. Handle errors and send an error response
        let errorMessage = 'Failed to send SMS due to an external API error.';
        if (error.response) {
            // The request was made and the server responded with a status code 
            // that falls out of the range of 2xx
            errorMessage = `SMS API Error: ${error.response.status} - ${error.response.data.error || 'Unknown error'}`;
        }
        
        return res.status(500).json({
            status: 'error',
            message: errorMessage
        });
    }
});
