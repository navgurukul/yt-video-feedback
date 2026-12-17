import { pgPool } from '../db.js';
import { decryptSecret } from './crypto.js';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export const PLATFORM_INTEGRATIONS = [
  { key: 'deepseek', name: 'DeepSeek roadmap generation', description: 'Generates learner roadmaps.' },
  { key: 'project_analyzer', name: 'Project Analyzer', description: 'Analyzes learner project artifacts.' },
  { key: 'ai_interviewer', name: 'AI Interviewer', description: 'Runs interview practice sessions.' },
  { key: 'flowchart', name: 'Flowchart tool', description: 'Creates or analyzes learning flowcharts.' },
  { key: 'prompt_tool', name: 'Prompt tool', description: 'Supports prompt creation and practice activities.' },
];

function isPublicAddress(address) {
  if (isIP(address) === 4) {
    const [a, b] = address.split('.').map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 0 || b === 168)) ||
      (a === 198 && (b === 18 || b === 19 || b === 51)) ||
      (a === 203 && b === 0));
  }
  if (isIP(address) === 6) {
    const normalized = address.toLowerCase();
    return /^2[0-9a-f]{3}:/i.test(normalized) && !normalized.startsWith('2001:db8:');
  }
  return false;
}

/** Resolve a configured HTTPS hostname and reject private/reserved destinations. */
export async function resolvePublicHttpsTarget(value) {
  const parsed = new URL(value);
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash || isIP(parsed.hostname)) {
    throw new Error('Configured API URL must be a public HTTPS URL without embedded credentials or query parameters');
  }
  let addresses;
  try { addresses = await lookup(parsed.hostname, { all: true, verbatim: true }); }
  catch { throw new Error('Configured API hostname could not be resolved'); }
  if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new Error('Configured API hostname must resolve only to public IP addresses');
  }
  return { url: parsed, address: addresses[0] };
}

/** Load a configured integration for trusted server-side tool adapters only. */
export async function getPlatformIntegration(integrationKey) {
  const result = await pgPool.query(
    `SELECT integration_key, base_url, enabled, auth_type, auth_header_name, model_name, secret_encrypted
       FROM platform_integrations WHERE integration_key = $1`,
    [integrationKey],
  );
  const row = result.rows[0];
  if (!row || !row.enabled) return null;
  const environmentSecret = integrationKey === 'deepseek'
    ? (process.env.DEEPSEEK_API_KEY || '').trim()
    : '';
  const storedSecret = decryptSecret(row.secret_encrypted);
  return {
    key: row.integration_key,
    baseUrl: row.base_url,
    enabled: row.enabled,
    authType: row.auth_type,
    authHeaderName: row.auth_header_name,
    modelName: row.model_name,
    secret: environmentSecret || storedSecret,
    credentialSource: environmentSecret ? 'environment' : storedSecret ? 'superadmin_setting' : null,
  };
}