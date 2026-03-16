require('dotenv').config();
const express = require('express');
const OpenAI = require('openai');

const app = express();
app.use(express.json());

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// La tua funzione per il calcolo del Modulo 10
function isValidVat(vat) {
  if (!vat) return false;
  vat = vat.toString().replace(/\s+/g, '').toUpperCase();
  if (vat.startsWith('IT')) vat = vat.slice(2);
  
  if (vat.length !== 11 || !/^\d{11}$/.test(vat)) return false;

  let sum = 0;
  for (let i = 0; i < 10; i++) {
    let digit = parseInt(vat[i], 10);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  const expectedCheckDigit = (10 - (sum % 10)) % 10;
  const actualCheckDigit = parseInt(vat[10], 10);
  return expectedCheckDigit === actualCheckDigit;
}

app.post('/extract/contact', async (req, res) => {
  const { text } = req.body;

  if (!text) {
    return res.status(400).json({ error: 'Fornisci un campo "text" nella richiesta.' });
  }

  try {
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: "Sei un assistente specializzato nell'estrarre contatti commerciali italiani da testi destrutturati o email. Se un dato manca, restituisci null."
        },
        {
          role: "user",
          content: text
        }
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "contact_extraction",
          strict: true,
          schema: {
            type: "object",
            properties: {
              person_name: { type: ["string", "null"], description: "Nome e cognome" },
              city: { type: ["string", "null"], description: "Città in Italia" },
              phone: { type: ["string", "null"], description: "Numero di telefono" },
              vat_number: { type: ["string", "null"], description: "Partita IVA estratta, solo numeri." },
              intent: { type: ["string", "null"], description: "Lo scopo del messaggio" }
            },
            required: ["person_name", "city", "phone", "vat_number", "intent"],
            additionalProperties: false
          }
        }
      }
    });

    const extractedData = JSON.parse(completion.choices[0].message.content);

    // Integriamo il tuo controllo matematico
    if (extractedData.vat_number) {
        extractedData.is_vat_valid = isValidVat(extractedData.vat_number);
    } else {
        extractedData.is_vat_valid = null;
    }

    res.json({
      success: true,
      extracted_data: extractedData
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Errore durante l\'estrazione dei dati.' });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Smart Contact Extractor API attiva su porta ${PORT}`);
});
