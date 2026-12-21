const Groq = require('groq-sdk');
const { GoogleGenerativeAI } = require('@google/generative-ai');

class AiProviderError extends Error {
  constructor(message, { statusCode = 502, code = 'AI_PROVIDER_ERROR', provider = null } = {}) {
    super(message);
    this.name = 'AiProviderError';
    this.statusCode = statusCode;
    this.code = code;
    this.provider = provider;
  }
}

const DEFAULT_GROQ_MODEL = 'llama-3.3-70b-versatile';
const DEFAULT_GEMINI_MODEL = 'gemini-flash-latest';
const FALLBACK_GEMINI_MODEL = 'gemini-flash-lite-latest';
const DEFAULT_TIMEOUT_MS = 45000;
const DEFAULT_MAX_RETRIES = 2;

const getConfig = () => ({
  groqApiKey: process.env.GROQ_API_KEY?.trim() || '',
  groqModel: process.env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL,
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
  geminiModel: process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL,
  timeoutMs: Number(process.env.AI_REQUEST_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS,
  maxRetries: Number.isFinite(Number(process.env.AI_MAX_RETRIES))
    ? Number(process.env.AI_MAX_RETRIES)
    : DEFAULT_MAX_RETRIES
});

const stripMarkdownFences = (text) =>
  text
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

const isRetryableError = (err) => {
  if (err?.code === 'AI_TIMEOUT') {
    return false;
  }
  const status = err?.status || err?.statusCode;
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  const msg = String(err?.message || '').toLowerCase();
  return msg.includes('rate limit') || msg.includes('econnreset');
};

const withTimeout = (promise, timeoutMs, providerName) => {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(
        new AiProviderError(`AI request timed out after ${timeoutMs}ms`, {
          statusCode: 504,
          code: 'AI_TIMEOUT',
          provider: providerName
        })
      );
    }, timeoutMs);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const callWithRetry = async (fn, maxRetries, providerName) => {
  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries && isRetryableError(err)) {
        const delayMs = 500 * Math.pow(2, attempt);
        await sleep(delayMs);
        continue;
      }
      break;
    }
  }

  if (lastError instanceof AiProviderError) {
    throw lastError;
  }

  const status = lastError?.status || lastError?.statusCode;
  if (status === 401 || status === 403) {
    throw new AiProviderError(`Invalid or unauthorized API key for ${providerName}.`, {
      statusCode: 502,
      code: 'AI_AUTH_ERROR',
      provider: providerName
    });
  }
  if (status === 429) {
    throw new AiProviderError('AI service rate limit reached. Please try again shortly.', {
      statusCode: 429,
      code: 'AI_RATE_LIMIT',
      provider: providerName
    });
  }
  if (status === 404) {
    throw new AiProviderError(`Configured AI model is unavailable on ${providerName}.`, {
      statusCode: 503,
      code: 'AI_MODEL_UNAVAILABLE',
      provider: providerName
    });
  }

  throw new AiProviderError('AI service is temporarily unavailable. Please try again later.', {
    statusCode: 502,
    code: 'AI_PROVIDER_FAILURE',
    provider: providerName
  });
};

const invokeGroq = async ({ systemPrompt, userPrompt, expectJson, temperature, maxTokens, config }) => {
  const client = new Groq({ apiKey: config.groqApiKey });

  const messages = [];
  if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
  messages.push({ role: 'user', content: userPrompt });

  const completion = await withTimeout(
    client.chat.completions.create({
      model: config.groqModel,
      messages,
      temperature,
      max_tokens: maxTokens,
      ...(expectJson ? { response_format: { type: 'json_object' } } : {})
    }),
    config.timeoutMs,
    'groq'
  );

  const text = completion?.choices?.[0]?.message?.content?.trim() || '';
  if (!text) {
    throw new AiProviderError('Groq returned an empty response.', {
      statusCode: 502,
      code: 'AI_EMPTY_RESPONSE',
      provider: 'groq'
    });
  }

  return {
    text,
    provider: 'groq',
    model: config.groqModel,
    usage: completion?.usage
      ? {
          promptTokens: completion.usage.prompt_tokens,
          completionTokens: completion.usage.completion_tokens,
          totalTokens: completion.usage.total_tokens
        }
      : null
  };
};

const invokeGemini = async ({ systemPrompt, userPrompt, expectJson, temperature, maxTokens, config }) => {
  const genAI = new GoogleGenerativeAI(config.geminiApiKey);
  const model = genAI.getGenerativeModel({
    model: config.geminiModel,
    generationConfig: {
      temperature,
      maxOutputTokens: maxTokens,
      ...(expectJson ? { responseMimeType: 'application/json' } : {})
    }
  });

  const combinedPrompt = systemPrompt ? `${systemPrompt}\n\n${userPrompt}` : userPrompt;
  const result = await withTimeout(model.generateContent(combinedPrompt), config.timeoutMs, 'gemini');
  const text = result?.response?.text()?.trim() || '';

  if (!text) {
    throw new AiProviderError('Gemini returned an empty response.', {
      statusCode: 502,
      code: 'AI_EMPTY_RESPONSE',
      provider: 'gemini'
    });
  }

  return {
    text,
    provider: 'gemini',
    model: config.geminiModel,
    usage: result?.response?.usageMetadata
      ? {
          promptTokens: result.response.usageMetadata.promptTokenCount,
          completionTokens: result.response.usageMetadata.candidatesTokenCount,
          totalTokens: result.response.usageMetadata.totalTokenCount
        }
      : null
  };
};

const parseAndValidateJson = (rawText, schema) => {
  const cleaned = stripMarkdownFences(rawText);
  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new AiProviderError('AI returned malformed JSON output.', {
      statusCode: 502,
      code: 'AI_INVALID_JSON'
    });
  }

  if (!schema) {
    return parsed;
  }

  const validation = schema.safeParse(parsed);
  if (!validation.success) {
    throw new AiProviderError('AI output failed schema validation.', {
      statusCode: 502,
      code: 'AI_SCHEMA_VALIDATION_FAILED'
    });
  }
  return validation.data;
};

/**
 * Generates an AI completion using Groq as primary and Gemini as optional fallback.
 * @param {object} options
 * @param {string} [options.systemPrompt]
 * @param {string} options.userPrompt
 * @param {boolean} [options.expectJson=false]
 * @param {import('zod').ZodTypeAny} [options.schema]
 * @param {number} [options.temperature=0.3]
 * @param {number} [options.maxTokens=1500]
 */
async function generateCompletion({
  systemPrompt = '',
  userPrompt,
  expectJson = false,
  schema = null,
  temperature = 0.3,
  maxTokens = 1500
}) {
  if (!userPrompt || !String(userPrompt).trim()) {
    throw new AiProviderError('Prompt cannot be empty.', {
      statusCode: 400,
      code: 'AI_EMPTY_PROMPT'
    });
  }

  const config = getConfig();
  const providers = [];

  if (config.groqApiKey) {
    providers.push({
      name: 'groq',
      run: () => invokeGroq({ systemPrompt, userPrompt, expectJson, temperature, maxTokens, config })
    });
  }
  if (config.geminiApiKey) {
    providers.push({
      name: 'gemini',
      run: () => invokeGemini({ systemPrompt, userPrompt, expectJson, temperature, maxTokens, config })
    });
    if (config.geminiModel !== FALLBACK_GEMINI_MODEL) {
      providers.push({
        name: 'gemini-lite',
        run: () =>
          invokeGemini({
            systemPrompt,
            userPrompt,
            expectJson,
            temperature,
            maxTokens,
            config: { ...config, geminiModel: FALLBACK_GEMINI_MODEL }
          })
      });
    }
  }

  if (providers.length === 0) {
    throw new AiProviderError(
      'No AI provider is configured. Set GROQ_API_KEY (or GEMINI_API_KEY) in server/.env.',
      { statusCode: 503, code: 'AI_NOT_CONFIGURED' }
    );
  }

  let lastError;
  for (const provider of providers) {
    try {
      const response = await callWithRetry(provider.run, config.maxRetries, provider.name);
      const data = expectJson || schema ? parseAndValidateJson(response.text, schema) : null;
      return {
        ...response,
        data
      };
    } catch (err) {
      lastError = err;
      // Log safe error summary without exposing API keys
      console.warn(`[AI Provider:${provider.name}] failed (${err.code || 'ERROR'}): ${err.message}`);
    }
  }

  throw lastError;
}

module.exports = {
  generateCompletion,
  AiProviderError
};
