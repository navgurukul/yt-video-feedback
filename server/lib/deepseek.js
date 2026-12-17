import fetch from 'node-fetch';
import https from 'node:https';
import { getPlatformIntegration, resolvePublicHttpsTarget } from './platform-integrations.js';

const DEFAULT_MODEL = 'deepseek-chat';
const REQUEST_TIMEOUT_MS = 90_000;

/** Calls the configured DeepSeek-compatible Chat Completions endpoint server-side. */
export async function generateRoadmapJson({ systemPrompt, userPrompt }) {
  const integration = await getPlatformIntegration('deepseek');
  if (!integration) {
    throw Object.assign(new Error('DeepSeek integration is not configured or enabled'), { status: 503 });
  }

  const endpoint = new URL('chat/completions', `${integration.baseUrl.replace(/\/+$/, '')}/`);
  const { address } = await resolvePublicHttpsTarget(endpoint.toString());
  const headers = { 'Content-Type': 'application/json' };
  if (integration.authType === 'bearer') headers[integration.authHeaderName || 'Authorization'] = `Bearer ${integration.secret}`;
  if (integration.authType === 'api_key_header') headers[integration.authHeaderName] = integration.secret;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const pinnedAgent = new https.Agent({
    lookup: (_hostname, options, callback) => {
      const opts = typeof options === 'object' && options !== null ? options : {};
      const done = typeof options === 'function' ? options : callback;
      if (opts.all) done(null, [{ address: address.address, family: address.family }]);
      else done(null, address.address, address.family);
    },
  });
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      agent: pinnedAgent,
      redirect: 'error',
      signal: controller.signal,
      body: JSON.stringify({
        model: integration.modelName || DEFAULT_MODEL,
        temperature: 0.2,
        max_tokens: 32000,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!response.ok) {
      const diagnostics = {
        401: 'DeepSeek rejected the saved API key. Replace it with a valid DeepSeek API key in Super Admin → Platform integrations.',
        403: 'DeepSeek denied this API key. Check that the key is active and has API access.',
        404: 'DeepSeek returned not found. Check that the base URL ends in /v1 and the model name is valid.',
        429: 'DeepSeek rate limit or quota reached. Check the account quota and try again later.',
      };
      const message = diagnostics[response.status] || `DeepSeek API request failed with HTTP ${response.status}`;
      throw Object.assign(new Error(message), { status: 502 });
    }
    const payload = await response.json();
    const content = payload?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) {
      throw Object.assign(new Error('Roadmap provider returned an empty response'), { status: 502 });
    }
    try { return JSON.parse(content); }
    catch { throw Object.assign(new Error('Roadmap provider returned invalid JSON'), { status: 502 }); }
  } catch (error) {
    if (error.name === 'AbortError') {
      throw Object.assign(new Error('Roadmap generation timed out. Please try again.'), { status: 504 });
    }
    if (error.status) throw error;
    throw Object.assign(new Error('Could not reach the configured roadmap provider'), { status: 502 });
  } finally {
    clearTimeout(timer);
    pinnedAgent.destroy();
  }
}