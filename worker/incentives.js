// ── Incentives ──────────────────────────────────────────────────────────────
// The team sends a referral reward for a blueprint to a contact on the Attio
// "Shopify" list. Tremendous returns a reward link the team sends by hand (no
// text or email goes out). Routing, auth and KV records live in index.js;
// this module only talks to Attio and Tremendous.
//
// Config (Cloudflare dashboard, never wrangler.toml):
//   TREMENDOUS_API_KEY        secret, required
//   TREMENDOUS_CAMPAIGN_ID    var, required (the reward catalog + SMS copy)
//   TREMENDOUS_FUNDING_SOURCE var, optional (defaults to the account balance)
//   TREMENDOUS_SANDBOX        var, "1" sends to testflight.tremendous.com

// The admin picks the type; "signed" types only unlock once the blueprint is
// signed (the server checks).
export const INCENTIVE_TYPES = {
  ae_signed: { amount: 1000, label: 'AE Deal Signed', signed: true },
  se_signed: { amount: 250, label: 'SE Deal Signed', signed: true },
  ae_referred: { amount: 50, label: 'AE Lead Referred' },
  se_referred: { amount: 50, label: 'SE Lead Referred' },
};

const ATTIO_API = 'https://api.attio.com/v2';
const ATTIO_LIST = 'shopify_teams';
const RECEIVERS_KEY = 'incentives:receivers';
const RECEIVERS_TTL = 10 * 60;

const tremendousBase = (env) => (env.TREMENDOUS_SANDBOX === '1'
  ? 'https://testflight.tremendous.com/api/v2'
  : 'https://www.tremendous.com/api/v2');

export function incentivesConfig(env) {
  const missing = [];
  if (!env.TREMENDOUS_API_KEY) missing.push('TREMENDOUS_API_KEY');
  if (!env.TREMENDOUS_CAMPAIGN_ID) missing.push('TREMENDOUS_CAMPAIGN_ID');
  if (!env.ATTIO_API_KEY) missing.push('ATTIO_API_KEY');
  return { ready: !missing.length, missing, sandbox: env.TREMENDOUS_SANDBOX === '1' };
}

async function attio(env, path, body) {
  const resp = await fetch(ATTIO_API + path, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.ATTIO_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!resp.ok) throw new Error(`Attio ${path} failed (${resp.status}): ${(await resp.text().catch(() => '')).slice(0, 200)}`);
  const data = await resp.json().catch(() => ({}));
  return Array.isArray(data.data) ? data.data : [];
}

const first = (arr) => (Array.isArray(arr) && arr.length ? arr[0] : null);

// Everyone on the Attio "Shopify" list with the fields a text needs: the list
// entries, then their person records, cached in KV for ten minutes so opening
// the form stays instant.
export async function loadReceivers(env, fresh) {
  if (!fresh) {
    const cached = await env.BLUEPRINT_AUTH.get(RECEIVERS_KEY, 'json');
    if (cached) return cached;
  }
  const ids = [];
  for (let offset = 0; offset < 5000; offset += 500) {
    const page = await attio(env, `/lists/${ATTIO_LIST}/entries/query`, { limit: 500, offset });
    for (const e of page) if (e.parent_record_id) ids.push(e.parent_record_id);
    if (page.length < 500) break;
  }
  // Attio caps how many ids one $in filter may carry (undocumented), so look
  // people up in parallel batches and halve any batch Attio still refuses.
  const lookup = async (chunk) => {
    try {
      return await attio(env, '/objects/people/records/query', { filter: { record_id: { $in: chunk } }, limit: chunk.length });
    } catch (err) {
      if (chunk.length < 2 || !/too many constraint/i.test(err.message)) throw err;
      const half = Math.ceil(chunk.length / 2);
      return (await Promise.all([lookup(chunk.slice(0, half)), lookup(chunk.slice(half))])).flat();
    }
  };
  const chunks = [];
  for (let i = 0; i < ids.length; i += 50) chunks.push(ids.slice(i, i + 50));
  const people = (await Promise.all(chunks.map(lookup))).flat();
  const receivers = people.map((p) => {
    const v = p.values || {};
    const name = first(v.name);
    const phone = first(v.phone_numbers);
    const email = first(v.email_addresses);
    return {
      id: p.id && p.id.record_id,
      name: (name && (name.full_name || [name.first_name, name.last_name].filter(Boolean).join(' '))) || '',
      phone: (phone && phone.phone_number) || '',
      email: (email && email.email_address) || '',
      title: ((first(v.job_title) || {}).value) || '',
    };
  }).filter((r) => r.id && r.name).sort((a, b) => a.name.localeCompare(b.name));
  await env.BLUEPRINT_AUTH.put(RECEIVERS_KEY, JSON.stringify(receivers), { expirationTtl: RECEIVERS_TTL });
  return receivers;
}

// One Tremendous order, one reward, delivered as a link we hand out
// ourselves. external_id is our incentive id, so a retried request can't pay
// twice.
export async function sendTremendousReward(env, { id, amount, receiver }) {
  const resp = await fetch(`${tremendousBase(env)}/orders`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.TREMENDOUS_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      external_id: id,
      payment: { funding_source_id: (env.TREMENDOUS_FUNDING_SOURCE || 'balance').trim() },
      reward: {
        campaign_id: env.TREMENDOUS_CAMPAIGN_ID,
        value: { denomination: amount, currency_code: 'USD' },
        recipient: { name: receiver.name, ...(receiver.email ? { email: receiver.email } : {}) },
        delivery: { method: 'LINK' },
      },
    }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    // errors.payload names the offending fields; the message alone is generic.
    const e = data.errors || {};
    const detail = e.payload ? ' ' + JSON.stringify(e.payload) : '';
    const msg = (e.message || `HTTP ${resp.status}`) + detail;
    // Tremendous answered and refused: nothing was ordered, so a retry is safe.
    throw Object.assign(new Error(`Tremendous: ${msg.slice(0, 600)}`), { refused: true });
  }
  const order = data.order || {};
  const reward = first(order.rewards) || {};
  const link = (reward.delivery && reward.delivery.link) || (reward.id ? await tremendousRewardLink(env, reward.id).catch(() => '') : '');
  return { orderId: order.id || '', rewardId: reward.id || '', status: order.status || '', link };
}

// The redeem link for a LINK reward. Empty until the order is approved when
// the account needs approvals; the page can ask again later.
export async function tremendousRewardLink(env, rewardId) {
  const resp = await fetch(`${tremendousBase(env)}/rewards/${encodeURIComponent(rewardId)}/generate_link`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.TREMENDOUS_API_KEY}` },
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(`Tremendous: ${(data.errors && data.errors.message) || 'link not ready (' + resp.status + ')'}`);
  return (data.reward && data.reward.link) || '';
}

// Setup helper for the Admin: proves the key works and lists the campaign and
// funding-source ids to pick from.
export async function tremendousSetup(env) {
  const get = async (path) => {
    const resp = await fetch(`${tremendousBase(env)}${path}`, { headers: { Authorization: `Bearer ${env.TREMENDOUS_API_KEY}` } });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(`Tremendous ${path} failed (${resp.status})`);
    return data;
  };
  const [c, f] = await Promise.all([get('/campaigns'), get('/funding_sources')]);
  return {
    campaigns: (c.campaigns || []).map((x) => ({ id: x.id, name: x.name })),
    // meta carries what the dashboard shows (card network, last 4, name),
    // so each id can be matched to the card it belongs to.
    fundingSources: (f.funding_sources || []).map((x) => {
      const m = x.meta || {};
      const uses = Array.isArray(x.usage_permissions) ? 'uses: ' + x.usage_permissions.join('/') : '';
      const usd = (c) => '$' + (c / 100).toLocaleString('en-US');
      const funds = [m.available_cents != null && 'available ' + usd(m.available_cents), m.pending_cents ? 'pending ' + usd(m.pending_cents) : ''];
      return { id: x.id, method: x.method, label: [m.network || m.card_type || m.bank_name, m.last4 && '••' + m.last4, m.accountholder_name || m.account_holder_name, m.expired && 'expired', ...funds, x.status, uses].filter(Boolean).join(' · ') };
    }),
  };
}
