require('dotenv').config();
const express = require('express');
const axios = require('axios');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(express.json());
app.use(cors());

/**
 * Formats Kenyan phone numbers into 254XXXXXXXXX structure required by OptimaPay
 */
function sanitizePhoneNumber(phone) {
  if (!phone) return null;
  let cleaned = String(phone).replace(/\D/g, '');

  if (cleaned.startsWith('0') && cleaned.length === 10) {
    return '254' + cleaned.substring(1);
  } else if ((cleaned.startsWith('7') || cleaned.startsWith('1')) && cleaned.length === 9) {
    return '254' + cleaned;
  }
  return cleaned;
}

// POST /pay route endpoint
app.post('/pay', async (req, res) => {
  try {
    const { phone, amount, reference, description } = req.body;

    // 1. Parameter Validation
    if (!phone || !amount) {
      return res.status(400).json({
        success: false,
        message: "Missing required parameters: 'phone' and 'amount' are required."
      });
    }

    const formattedPhone = sanitizePhoneNumber(phone);
    
    if (!formattedPhone || formattedPhone.length !== 12) {
      return res.status(400).json({
        success: false,
        message: "Invalid phone number format. Provide a valid Kenyan phone number (e.g. 0712345678 or 254712345678)."
      });
    }

    // 2. Prepare Payload
    const payload = {
      payment_account_id: parseInt(process.env.OPTIMAPAY_ACCOUNT_ID, 10),
      phone: formattedPhone,
      amount: parseFloat(amount),
      reference: reference || `REF_${Date.now()}`,
      description: description || "Payment process"
    };

    // 3. Trigger OptimaPay Bridge API
    const response = await axios.post(
      process.env.OPTIMAPAY_URL || 'https://optimapaybridge.co.ke/api/v2/stkpush.php',
      payload,
      {
        headers: {
          'X-API-Key': process.env.OPTIMAPAY_API_KEY,
          'X-API-Secret': process.env.OPTIMAPAY_API_SECRET,
          'Content-Type': 'application/json'
        },
        timeout: 15000
      }
    );

    // 4. Return API Success Response
    return res.status(response.status).json({
      success: true,
      message: "STK push triggered successfully",
      data: response.data
    });

  } catch (error) {
    // 5. Centralized Try-Catch Error Handling
    console.error("STK Push Trigger Error:", error.response?.data || error.message);

    if (error.response) {
      return res.status(error.response.status).json({
        success: false,
        message: error.response.data?.message || "OptimaPay API responded with an error.",
        errorDetails: error.response.data
      });
    }
    
    return res.status(500).json({
      success: false,
      message: "Failed to initiate payment. Internal server error.",
      error: error.message
    });
  }
});

// Health check endpoint
app.get('/', (req, res) => {
  res.send('Payment Server is up and running.');
});

// Bind to 0.0.0.0 for Render compatibility
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server listening on port ${PORT}`);
});
