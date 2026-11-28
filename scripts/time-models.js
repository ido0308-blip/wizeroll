// Times each Gemini model on the same small request, so the fastest can go first in api/advise.js.
// Run from the project root: node scripts/time-models.js
// Reads GEMINI_API_KEY from .env. One call per model, so it costs one call of each model's daily quota.

import { existsSync } from 'node:fs';

if (existsSync('.env')) process.loadEnvFile('.env');

const MODELS = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'];
const TIMEOUT_MS = 60000;

const body = {
  systemInstruction: { parts: [{ text: 'Pick the tags the customer text touches, from the list. Return JSON.' }] },
  contents: [{ role: 'user', parts: [{ text: 'Tags: ["floor", "height"]\n\nCustomer: My floor is tiles.' }] }],
  generationConfig: {
    responseMimeType: 'application/json',
    responseSchema: {
      type: 'OBJECT',
      properties: { matched_tags: { type: 'ARRAY', items: { type: 'STRING', enum: ['floor', 'height'] } } },
      required: ['matched_tags'],
    },
  },
};

if (!process.env.GEMINI_API_KEY) {
  console.error('GEMINI_API_KEY is missing. Add it to .env.');
  process.exit(1);
}

for (const model of MODELS) {
  const started = Date.now();
  let result;
  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    result = response.ok ? 'ok' : `HTTP ${response.status}`;
  } catch (error) {
    result = error.name === 'TimeoutError' ? `no answer in ${TIMEOUT_MS / 1000}s` : error.message;
  }
  console.log(`${model}: ${((Date.now() - started) / 1000).toFixed(1)}s, ${result}`);
}
