/**
 * Super-admin API (/api/super/*): institutions across the platform.
 */
import { z } from 'zod';
import fetch from 'node-fetch';
import https from 'node:https';
import { pgPool } from '../db.js';
import { requireRole, clearMembershipCache } from '../middleware/auth.js';
import { cloneInstitutionConfig, invalidateConfig } from '../lib/config.js';
import { audit } from '../lib/audit.js';
import { decryptSecret, encryptSecret } from '../lib/crypto.js';
import { PLATFORM_INTEGRATIONS, resolvePublicHttpsTarget } from '../lib/platform-integrations.js';
import { handle, HttpError } from './admin.js';

const uuid = z.string().uuid();
const domain = z.string().trim().toLowerCase().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/, 'not a domain');
const integrationKeys = PLATFORM_INTEGRATIONS.map((integration) => integration.key);
const roadmapToolSuggestionInput = z.object({
  toolName: z.string().trim().min(2).max(120),
  whatItDoes: z.string().trim().min(10).max(2000),
  helpfulForGoals: z.array(z.string().trim().min(2).max(80)).min(1).max(12),
  learnerBenefit: z.string().trim().min(10).max(1000),
  priority: z.enum(['high', 'medium', 'low']).default('medium'),
  status: z.enum(['proposed', 'building', 'available', 'deferred']).default('proposed'),
}).strict();
const roadmapToolSuggestionPatch = roadmapToolSuggestionInput.partial().refine((value) => Object.keys(value).length > 0);
const roadmapToolSuggestionColumns = `id::text AS id, tool_name AS "toolName", what_it_does AS "whatItDoes",
  helpful_for_goals AS "helpfulForGoals", learner_benefit AS "learnerBenefit", priority, status,
  created_by AS "createdBy", updated_by AS "updatedBy", created_at AS "createdAt", updated_at AS "updatedAt"`;
const roadmapToolSuggestionOut = (row) => ({
  ...row,
  helpfulForGoals: row.helpfulForGoals ?? [],
});

async function parseIntegrationUrl(value) {
  try {
    const { url } = await resolvePublicHttpsTarget(value);
    if (url.hostname === 'localhost' || url.hostname.endsWith('.local')) throw new Error();
    return url.toString().replace(/\/$/, '');
  } catch (error) {
    throw new HttpError(400, error.message || 'API URL must use a public HTTPS hostname');
  }
}

const integrationPayload = (row) => ({
  key: row.integration_key,
  baseUrl: row.base_url,
  enabled: row.enabled,
  authType: row.auth_type,
  authHeaderName: row.auth_header_name,
  modelName: row.model_name,
  hasSecret: Boolean(row.secret_encrypted),
  environmentCredentialConfigured: row.integration_key === 'deepseek' && Boolean((process.env.DEEPSEEK_API_KEY || '').trim()),
  updatedBy: row.updated_by,
  updatedAt: row.updated_at,
});

const InstitutionIn = z.object({
  name: z.string().trim().min(2).max(200),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{1,60}$/, 'lowercase letters, numbers and dashes'),
  type: z.enum(['school', 'college', 'university', 'bootcamp', 'ngo', 'other']).default('other'),
  allowedEmailDomains: z.array(domain).max(20).default([]),
  logoUrl: z.string().trim().max(1000).nullish(),
  adminEmail: z.string().trim().toLowerCase().email(),
  cloneFromInstitutionId: uuid.nullish(),
});

const STATS_SQL = `
  SELECT i.id, i.name, i.slug, i.type, i.status, i.allowed_email_domains, i.settings, i.created_at,
         (i.gemini_api_key_encrypted IS NOT NULL) AS has_gemini_key,
         (SELECT COUNT(*) FROM user_memberships m WHERE m.institution_id = i.id AND m.role = 'student')::int AS students,
         (SELECT COUNT(*) FROM user_memberships m WHERE m.institution_id = i.id AND m.role = 'institution_admin')::int AS admins,
         (SELECT COUNT(*) FROM programs p WHERE p.institution_id = i.id AND p.is_active)::int AS programs,
         ((SELECT COUNT(*) FROM tbl_ailabs_ytfeedback_concept_evaluations c WHERE c.institution_id = i.id)
        + (SELECT COUNT(*) FROM tbl_ailabs_ytfeedback_project_evaluation e WHERE e.institution_id = i.id)
        + (SELECT COUNT(*) FROM tbl_ailabs_ytfeedback_custom_evaluations u WHERE u.institution_id = i.id))::int AS evaluations,
         (SELECT COALESCE(SUM(total_tokens),0) FROM tbl_llm_api_calls l
           WHERE l.institution_id = i.id AND l.created_at > NOW() - INTERVAL '30 days')::bigint AS tokens_30d
    FROM institutions i`;

const out = (r) => ({
  ...r,
  tokens_30d: Number(r.tokens_30d),
  adminPermissions: {
    tabs: { syllabus: true, rubrics: true, prompts: true, users: true, settings: true },
    programs: { canAdd: true, canEdit: true, canDelete: true },
    phases: { canAdd: true, canEdit: true, canDelete: true },
    videos: { canAdd: true, canEdit: true, canDelete: true },
    rubrics: { canAdd: true, canEdit: true, canDelete: true },
    prompts: { canAdd: true, canEdit: true, canDelete: true },
    users: { ...(r.settings?.admin_users ?? { canAdd: true, canEdit: true, canDelete: true }), visible: r.settings?.admin_users?.visible ?? true },
    settings: { canEdit: true },
    ...(r.settings?.admin_permissions ?? {}),
  },
});

export function registerSuperRoutes(app) {
  const sup = requireRole('super_admin');

  app.get('/api/super/integrations', sup, handle(async (req, res) => {
    const result = await pgPool.query('SELECT * FROM platform_integrations');
    const saved = new Map(result.rows.map((row) => [row.integration_key, row]));
    res.json(PLATFORM_INTEGRATIONS.map((integration) => {
      const row = saved.get(integration.key);
      return row
        ? { ...integration, ...integrationPayload(row) }
        : { ...integration, baseUrl: '', enabled: false, authType: 'bearer', authHeaderName: 'Authorization', modelName: null, hasSecret: false, environmentCredentialConfigured: integration.key === 'deepseek' && Boolean((process.env.DEEPSEEK_API_KEY || '').trim()), updatedBy: null, updatedAt: null };
    }));
  }));

  app.put('/api/super/integrations/:key', sup, handle(async (req, res) => {
    const key = z.enum(integrationKeys).parse(req.params.key);
    const body = z.object({
      baseUrl: z.string().trim().url().max(2000),
      enabled: z.boolean(),
      authType: z.enum(['bearer', 'api_key_header', 'none']),
      authHeaderName: z.string().trim().min(1).max(100).regex(/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/, 'invalid HTTP header name'),
      modelName: z.string().trim().max(100).optional(),
      secret: z.string().max(4096).optional(),
      removeSecret: z.boolean().default(false),
    }).strict().parse(req.body);
    const baseUrl = await parseIntegrationUrl(body.baseUrl);
    if (body.authType === 'none' && body.secret) throw new HttpError(400, 'A secret cannot be supplied when auth type is none');
    if (body.removeSecret && body.secret) throw new HttpError(400, 'Replace or remove the secret, not both');

    const existing = (await pgPool.query(
      'SELECT secret_encrypted FROM platform_integrations WHERE integration_key = $1', [key],
    )).rows[0];
    const nextSecret = body.authType === 'none' || body.removeSecret ? null : body.secret?.trim()
      ? encryptSecret(body.secret.trim())
      : existing?.secret_encrypted ?? null;
    const hasEnvironmentSecret = key === 'deepseek' && Boolean((process.env.DEEPSEEK_API_KEY || '').trim());
    if (body.authType !== 'none' && body.enabled && !nextSecret && !hasEnvironmentSecret) {
      throw new HttpError(400, 'Save an API credential before enabling this integration');
    }

    const row = (await pgPool.query(
      `INSERT INTO platform_integrations
         (integration_key, base_url, enabled, auth_type, auth_header_name, model_name, secret_encrypted, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (integration_key) DO UPDATE SET
         base_url = EXCLUDED.base_url,
         enabled = EXCLUDED.enabled,
         auth_type = EXCLUDED.auth_type,
         auth_header_name = EXCLUDED.auth_header_name,
         model_name = EXCLUDED.model_name,
         secret_encrypted = EXCLUDED.secret_encrypted,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()
       RETURNING *`,
      [key, baseUrl, body.enabled, body.authType, body.authHeaderName, body.modelName || null, nextSecret, req.user.email],
    )).rows[0];
    await audit(req, 'update', 'platform_integration', key, {
      baseUrl, enabled: body.enabled, authType: body.authType, modelName: body.modelName || null,
      hasSecret: Boolean(nextSecret), environmentCredentialConfigured: hasEnvironmentSecret,
      secretChanged: Boolean(body.secret?.trim() || body.removeSecret),
    }, null);
    res.json({ ...PLATFORM_INTEGRATIONS.find((integration) => integration.key === key), ...integrationPayload(row) });
  }));

  app.post('/api/super/integrations/:key/test', sup, handle(async (req, res) => {
    const key = z.enum(integrationKeys).parse(req.params.key);
    const row = (await pgPool.query(
      `SELECT integration_key, base_url, auth_type, auth_header_name, secret_encrypted
         FROM platform_integrations WHERE integration_key = $1`, [key],
    )).rows[0];
    if (!row) throw new HttpError(404, 'Save this integration before testing it');

    let target;
    const configuredBase = row.base_url.endsWith('/') ? row.base_url : `${row.base_url}/`;
    const testUrl = key === 'deepseek'
      ? new URL('models', configuredBase).toString()
      : row.base_url;
    try { target = await resolvePublicHttpsTarget(testUrl); }
    catch (error) { throw new HttpError(400, error.message || 'Configured URL is not safe to test'); }

    const headers = { Accept: 'application/json, text/plain, */*' };
    const environmentSecret = key === 'deepseek' ? (process.env.DEEPSEEK_API_KEY || '').trim() : '';
    const secret = environmentSecret || decryptSecret(row.secret_encrypted);
    const credentialSource = environmentSecret ? 'environment' : secret ? 'superadmin_setting' : null;
    if (row.auth_type === 'bearer' && secret) headers[row.auth_header_name || 'Authorization'] = `Bearer ${secret}`;
    if (row.auth_type === 'api_key_header' && secret) headers[row.auth_header_name] = secret;
    const agent = new https.Agent({
      lookup: (_hostname, options, callback) => {
        const opts = typeof options === 'object' && options !== null ? options : {};
        const done = typeof options === 'function' ? options : callback;
        if (opts.all) done(null, [{ address: target.address.address, family: target.address.family }]);
        else done(null, target.address.address, target.address.family);
      },
    });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    let result;
    try {
      const response = await fetch(target.url, { method: 'GET', headers, redirect: 'error', agent, signal: controller.signal, size: 1024 });
      const authenticated = response.status === 401 || response.status === 403 ? false : response.ok ? true : null;
      result = {
        reachable: true,
        authenticated,
        statusCode: response.status,
        message: response.ok
          ? 'The configured endpoint responded successfully.'
          : authenticated === false
            ? 'The endpoint is reachable, but it rejected the configured credentials.'
            : response.status === 404 || response.status === 405
              ? 'The host is reachable; this base path does not provide a successful GET response.'
              : 'The endpoint responded, but returned an unsuccessful status.',
      };
      response.body?.destroy();
    } catch (error) {
      if (error.name === 'AbortError') {
        result = { reachable: false, authenticated: null, statusCode: null, message: 'Connection test timed out after 8 seconds.' };
      } else {
        result = { reachable: false, authenticated: null, statusCode: null, message: 'Could not connect to the configured endpoint. Check the URL and provider availability.' };
      }
    } finally {
      clearTimeout(timeout);
      agent.destroy();
    }
    await audit(req, 'test_connection', 'platform_integration', key, {
      reachable: result.reachable, authenticated: result.authenticated, statusCode: result.statusCode,
    }, null);
    res.json(result);
  }));

  app.get('/api/super/roadmap-tool-suggestions', sup, handle(async (_req, res) => {
    const rows = await pgPool.query(
      `SELECT ${roadmapToolSuggestionColumns} FROM roadmap_tool_suggestions
        ORDER BY CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, created_at DESC`,
    );
    res.json(rows.rows.map(roadmapToolSuggestionOut));
  }));

  app.post('/api/super/roadmap-tool-suggestions', sup, handle(async (req, res) => {
    const body = roadmapToolSuggestionInput.parse(req.body);
    const goals = [...new Set(body.helpfulForGoals.map((goal) => goal.trim()).filter(Boolean))];
    if (!goals.length) throw new HttpError(400, 'Add at least one goal area this tool supports');
    let row;
    try {
      row = (await pgPool.query(
        `INSERT INTO roadmap_tool_suggestions
           (tool_name, what_it_does, helpful_for_goals, learner_benefit, priority, status, created_by, updated_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$7) RETURNING ${roadmapToolSuggestionColumns}`,
        [body.toolName, body.whatItDoes, goals, body.learnerBenefit, body.priority, body.status, req.user.email],
      )).rows[0];
    } catch (error) {
      if (error.code === '23505') throw new HttpError(409, 'A roadmap tool with this name already exists');
      throw error;
    }
    await audit(req, 'create', 'roadmap_tool_suggestion', row.id, body, null);
    res.status(201).json(roadmapToolSuggestionOut(row));
  }));

  app.patch('/api/super/roadmap-tool-suggestions/:id', sup, handle(async (req, res) => {
    const id = z.string().regex(/^\d+$/).parse(req.params.id);
    const changes = roadmapToolSuggestionPatch.parse(req.body);
    const existing = (await pgPool.query(
      `SELECT ${roadmapToolSuggestionColumns} FROM roadmap_tool_suggestions WHERE id = $1`, [id],
    )).rows[0];
    if (!existing) throw new HttpError(404, 'Roadmap tool suggestion not found');
    const merged = roadmapToolSuggestionInput.parse({
      toolName: existing.toolName,
      whatItDoes: existing.whatItDoes,
      helpfulForGoals: existing.helpfulForGoals,
      learnerBenefit: existing.learnerBenefit,
      priority: existing.priority,
      status: existing.status,
      ...changes,
    });
    const goals = [...new Set(merged.helpfulForGoals.map((goal) => goal.trim()).filter(Boolean))];
    if (!goals.length) throw new HttpError(400, 'Add at least one goal area this tool supports');
    let row;
    try {
      row = (await pgPool.query(
        `UPDATE roadmap_tool_suggestions SET
           tool_name = $2, what_it_does = $3, helpful_for_goals = $4, learner_benefit = $5,
           priority = $6, status = $7, updated_by = $8, updated_at = NOW()
         WHERE id = $1 RETURNING ${roadmapToolSuggestionColumns}`,
        [id, merged.toolName, merged.whatItDoes, goals, merged.learnerBenefit, merged.priority, merged.status, req.user.email],
      )).rows[0];
    } catch (error) {
      if (error.code === '23505') throw new HttpError(409, 'A roadmap tool with this name already exists');
      throw error;
    }
    await audit(req, 'update', 'roadmap_tool_suggestion', id, changes, null);
    res.json(roadmapToolSuggestionOut(row));
  }));

  app.delete('/api/super/roadmap-tool-suggestions/:id', sup, handle(async (req, res) => {
    const id = z.string().regex(/^\d+$/).parse(req.params.id);
    const result = await pgPool.query(
      'DELETE FROM roadmap_tool_suggestions WHERE id = $1 RETURNING id, tool_name', [id],
    );
    if (!result.rowCount) throw new HttpError(404, 'Roadmap tool suggestion not found');
    await audit(req, 'delete', 'roadmap_tool_suggestion', id, { toolName: result.rows[0].tool_name }, null);
    res.status(204).end();
  }));

  app.get('/api/super/institutions', sup, handle(async (req, res) => {
    res.json((await pgPool.query(`${STATS_SQL} ORDER BY i.created_at`)).rows.map(out));
  }));

  app.post('/api/super/institutions', sup, handle(async (req, res) => {
    const b = InstitutionIn.parse(req.body);
    const c = await pgPool.connect();
    try {
      await c.query('BEGIN');
      const inst = (await c.query(
        `INSERT INTO institutions (name, slug, type, allowed_email_domains, logo_url) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
        [b.name, b.slug, b.type, b.allowedEmailDomains, b.logoUrl ?? null])).rows[0];
      await c.query(`INSERT INTO user_memberships (email, institution_id, role) VALUES ($1,$2,'institution_admin')`, [b.adminEmail, inst.id]);
      let cloned = null;
      if (b.cloneFromInstitutionId) {
        const src = (await c.query(`SELECT id FROM institutions WHERE id = $1`, [b.cloneFromInstitutionId])).rows[0];
        if (!src) throw new HttpError(400, 'Institution to clone from was not found');
        cloned = await cloneInstitutionConfig(c, src.id, inst.id, req.user.email);
      }
      await c.query('COMMIT');
      clearMembershipCache(b.adminEmail);
      await audit(req, 'create', 'institution', inst.id, { ...b, cloned }, inst.id);
      res.status(201).json({ institution: inst, adminEmail: b.adminEmail, cloned });
    } catch (e) {
      await c.query('ROLLBACK');
      if (e.code === '23505') throw new HttpError(409, `Slug "${b.slug}" is already taken`);
      throw e;
    } finally { c.release(); }
  }));

  app.patch('/api/super/institutions/:id', sup, handle(async (req, res) => {
    const id = uuid.parse(req.params.id);
    const b = z.object({
      name: z.string().trim().min(2).max(200).optional(),
      type: InstitutionIn.shape.type.optional(),
      status: z.enum(['active', 'suspended']).optional(),
      allowedEmailDomains: z.array(domain).max(20).optional(),
      logoUrl: z.string().trim().max(1000).nullish(),
      adminUsers: z.object({
        visible: z.boolean(),
        canAdd: z.boolean(),
        canEdit: z.boolean(),
        canDelete: z.boolean(),
      }).optional(),
      adminPermissions: z.object({
        tabs: z.object({ syllabus: z.boolean(), rubrics: z.boolean(), prompts: z.boolean(), users: z.boolean(), settings: z.boolean() }),
        programs: z.object({ canAdd: z.boolean(), canEdit: z.boolean(), canDelete: z.boolean() }),
        phases: z.object({ canAdd: z.boolean(), canEdit: z.boolean(), canDelete: z.boolean() }),
        videos: z.object({ canAdd: z.boolean(), canEdit: z.boolean(), canDelete: z.boolean() }),
        rubrics: z.object({ canAdd: z.boolean(), canEdit: z.boolean(), canDelete: z.boolean() }),
        prompts: z.object({ canAdd: z.boolean(), canEdit: z.boolean(), canDelete: z.boolean() }),
        users: z.object({ visible: z.boolean(), canAdd: z.boolean(), canEdit: z.boolean(), canDelete: z.boolean() }),
        settings: z.object({ canEdit: z.boolean() }),
      }).optional(),
    }).parse(req.body);
    const row = (await pgPool.query(
      `UPDATE institutions SET name = COALESCE($2,name), type = COALESCE($3,type), status = COALESCE($4,status),
              allowed_email_domains = COALESCE($5,allowed_email_domains),
              logo_url = CASE WHEN $7 THEN $6 ELSE logo_url END,
              settings = CASE
                WHEN $10 THEN jsonb_set(
                  CASE WHEN $8 THEN jsonb_set(COALESCE(settings,'{}'::jsonb), '{admin_users}', $9::jsonb, true) ELSE COALESCE(settings,'{}'::jsonb) END,
                  '{admin_permissions}', $11::jsonb, true)
                WHEN $8 THEN jsonb_set(COALESCE(settings,'{}'::jsonb), '{admin_users}', $9::jsonb, true)
                ELSE settings
              END,
              updated_at = NOW()
        WHERE id = $1 RETURNING *`,
      [id, b.name ?? null, b.type ?? null, b.status ?? null, b.allowedEmailDomains ?? null,
       b.logoUrl ?? null, 'logoUrl' in b, !!b.adminUsers, b.adminUsers ? JSON.stringify(b.adminUsers) : '{}',
       !!b.adminPermissions, b.adminPermissions ? JSON.stringify(b.adminPermissions) : '{}'])).rows[0];
    if (!row) throw new HttpError(404, 'Institution not found');
    clearMembershipCache(); invalidateConfig(id);
    await audit(req, 'update', 'institution', id, b, id);
    res.json(row);
  }));

  // Add an admin (or any role) to any institution
  app.post('/api/super/institutions/:id/users', sup, handle(async (req, res) => {
    const id = uuid.parse(req.params.id);
    const b = z.object({
      email: z.string().trim().toLowerCase().email(),
      role: z.enum(['student', 'evaluator', 'institution_admin']).default('institution_admin'),
    }).parse(req.body);
    const row = (await pgPool.query(
      `INSERT INTO user_memberships (email, institution_id, role) VALUES ($1,$2,$3)
       ON CONFLICT (email, COALESCE(institution_id,'00000000-0000-0000-0000-000000000000'::uuid), role) DO UPDATE SET role = EXCLUDED.role
       RETURNING *`, [b.email, id, b.role])).rows[0];
    clearMembershipCache(b.email); await audit(req, 'create', 'user', row.id, b, id);
    res.status(201).json(row);
  }));

  app.get('/api/super/stats', sup, handle(async (req, res) => {
    const rows = (await pgPool.query(`${STATS_SQL} ORDER BY i.created_at`)).rows.map(out);
    const sum = (k) => rows.reduce((a, r) => a + Number(r[k] || 0), 0);
    res.json({
      institutions: rows.length,
      active: rows.filter((r) => r.status === 'active').length,
      students: sum('students'),
      evaluations: sum('evaluations'),
      tokens30d: sum('tokens_30d'),
      perInstitution: rows,
    });
  }));
}
