/**
 * Shared Cloudflare KV Adapter for Multi-Tenant Client Workspaces
 * Routes client-scoped KV operations (inbox, outbox, trash, drafts, spam, dp, auth, resend_key)
 * to a client's dedicated Cloudflare KV namespace via the Cloudflare REST API when configured,
 * with seamless fallback to the primary env.ZENSTRO_KV binding.
 */

const EXTERNAL_KV_PRESETS = {
  drpravinagarwalclinic: {
    accountId: '6d4c36d4a1990aca5155c3cbd011f2a3',
    namespaceId: '8479c2f06ef34e8f8f63edc238efcd6f',
    authEmail: 'agarwaldrpravin@gmail.com'
  },
  drpravinagarwal: {
    accountId: '6d4c36d4a1990aca5155c3cbd011f2a3',
    namespaceId: '8479c2f06ef34e8f8f63edc238efcd6f',
    authEmail: 'agarwaldrpravin@gmail.com'
  }
};

function getEnvValue(env, keys) {
  if (!env) return '';
  for (const k of keys) {
    if (env[k] && String(env[k]).trim()) {
      return String(env[k]).trim();
    }
  }
  return '';
}

export function resolveExternalKvConfig(env, clientId, config) {
  const cleanId = String(clientId || '').trim().toLowerCase();
  if (!cleanId) return null;

  const upperSlug = cleanId.toUpperCase().replace(/[^A-Z0-9_]/g, '_');
  const altSlug = cleanId === 'drpravinagarwalclinic' ? 'DRPRAVINAGARWAL' : '';
  const preset = EXTERNAL_KV_PRESETS[cleanId] || {};
  const cfgExt = (config && config.externalKv && typeof config.externalKv === 'object') ? config.externalKv : {};

  const suffixList = altSlug ? [upperSlug, altSlug] : [upperSlug];

  const accountId = getEnvValue(env, suffixList.map(s => `CF_KV_ACCOUNT_ID_${s}`))
    || String(cfgExt.accountId || preset.accountId || '').trim();
  const namespaceId = getEnvValue(env, suffixList.map(s => `CF_KV_NAMESPACE_ID_${s}`))
    || String(cfgExt.namespaceId || preset.namespaceId || '').trim();
  const apiToken = getEnvValue(env, suffixList.map(s => `CF_KV_API_TOKEN_${s}`))
    || String(cfgExt.apiToken || '').trim();
  const authKey = getEnvValue(env, suffixList.map(s => `CF_KV_AUTH_KEY_${s}`))
    || String(cfgExt.authKey || '').trim();
  const authEmail = getEnvValue(env, suffixList.map(s => `CF_KV_AUTH_EMAIL_${s}`))
    || String(cfgExt.authEmail || preset.authEmail || '').trim();

  if (!accountId || !namespaceId) return null;
  if (!apiToken && !(authKey && authEmail)) return null;

  return { accountId, namespaceId, apiToken, authKey, authEmail };
}

function buildCfHeaders(extCfg, extraHeaders) {
  const headers = extraHeaders ? { ...extraHeaders } : {};
  if (extCfg.apiToken) {
    headers['Authorization'] = `Bearer ${extCfg.apiToken}`;
  } else {
    headers['X-Auth-Key'] = extCfg.authKey;
    headers['X-Auth-Email'] = extCfg.authEmail;
  }
  return headers;
}

export function getClientKv(env, clientId, config) {
  const primaryKv = env && env.ZENSTRO_KV ? env.ZENSTRO_KV : null;
  const extCfg = resolveExternalKvConfig(env, clientId, config);

  if (!extCfg) {
    return primaryKv;
  }

  const baseUrl = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(extCfg.accountId)}/storage/kv/namespaces/${encodeURIComponent(extCfg.namespaceId)}/values`;

  return {
    isExternal: true,
    async get(key) {
      const url = `${baseUrl}/${encodeURIComponent(key)}`;
      const res = await fetch(url, {
        method: 'GET',
        headers: buildCfHeaders(extCfg)
      });
      if (res.status === 404) {
        if (primaryKv) {
          try {
            return await primaryKv.get(key);
          } catch (e) {
            return null;
          }
        }
        return null;
      }
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`External Cloudflare KV GET failed (${res.status}): ${errText.slice(0, 160)}`);
      }
      return await res.text();
    },
    async put(key, value) {
      const url = `${baseUrl}/${encodeURIComponent(key)}`;
      const res = await fetch(url, {
        method: 'PUT',
        headers: buildCfHeaders(extCfg, { 'Content-Type': 'text/plain; charset=utf-8' }),
        body: typeof value === 'string' ? value : JSON.stringify(value)
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`External Cloudflare KV PUT failed (${res.status}): ${errText.slice(0, 160)}`);
      }
      return true;
    },
    async delete(key) {
      const url = `${baseUrl}/${encodeURIComponent(key)}`;
      const res = await fetch(url, {
        method: 'DELETE',
        headers: buildCfHeaders(extCfg)
      });
      if (!res.ok && res.status !== 404) {
        const errText = await res.text().catch(() => '');
        throw new Error(`External Cloudflare KV DELETE failed (${res.status}): ${errText.slice(0, 160)}`);
      }
      if (primaryKv) {
        try {
          await primaryKv.delete(key);
        } catch (e) {}
      }
      return true;
    }
  };
}
