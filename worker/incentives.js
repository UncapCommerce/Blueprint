// ── Incentives ──────────────────────────────────────────────────────────────
// Every incentive is a text conversation with an Attio contact over our Quo
// line. From the chat the team drops in a reward: Tremendous makes a LINK
// reward and Quo texts the link. Routing, auth and KV records live in
// index.js; this module only talks to Attio, Quo and Tremendous.
//
// Config (Cloudflare dashboard, never wrangler.toml):
//   QUO_API_KEY               secret, required (Quo > Settings > API)
//   QUO_PHONE_NUMBER          var, required: the Quo number that texts
//                             (+1... or its PN... id)
//   TREMENDOUS_API_KEY        secret, required
//   TREMENDOUS_CAMPAIGN_ID    var, required (the reward catalog)
//   TREMENDOUS_FUNDING_SOURCE var, optional (defaults to the account balance)
//   TREMENDOUS_SANDBOX        var, "1" sends to testflight.tremendous.com

// Rewards the team can drop into a chat. "signed" types need a signed
// blueprint for reference and "lead" types a company from the Attio Leads
// list (the server checks both). "custom" takes a typed amount; "owner"
// types are sent and seen only by INCENTIVE_PRIVATE_VIEWERS (index.js).
// `desc` is the one-liner shown under each reward in the picker.
export const INCENTIVE_TYPES = {
  partner_led: { amount: 1000, label: 'Partner-Led Deal', signed: true, desc: 'A deal this partner introduces and helps Uncap close.' },
  partner_supported: { amount: 250, label: 'Partner-Supported Deal', signed: true, desc: 'A deal another partner introduces and this partner helps Uncap close.' },
  partner_assisted: { amount: 100, label: 'Partner-Assisted Deal', signed: true, desc: 'A deal Uncap originates and this partner helps close.' },
  partner_referral: { amount: 50, label: 'Partner-Referral Lead', lead: true, desc: 'A qualified lead this partner refers to Uncap.' },
  custom: { custom: true, max: 10000, label: 'Custom Reward', owner: true },
};

const ATTIO_API = 'https://api.attio.com/v2';
const LEADS_LIST = 'prospects'; // Attio "Leads" (companies)
const LEADS_KEY = 'incentives:leads';
const LEADS_TTL = 10 * 60;
// Quo is the renamed OpenPhone; its public API still answers here. QUO_API_BASE
// overrides it if Quo moves the host.
const quoBase = (env) => (env.QUO_API_BASE || 'https://api.openphone.com/v1').replace(/\/$/, '');

const tremendousBase = (env) => (env.TREMENDOUS_SANDBOX === '1'
  ? 'https://testflight.tremendous.com/api/v2'
  : 'https://www.tremendous.com/api/v2');

export function incentivesConfig(env) {
  const missing = [];
  if (!env.TREMENDOUS_API_KEY) missing.push('TREMENDOUS_API_KEY');
  if (!env.TREMENDOUS_CAMPAIGN_ID) missing.push('TREMENDOUS_CAMPAIGN_ID');
  if (!env.ATTIO_API_KEY) missing.push('ATTIO_API_KEY');
  if (!env.QUO_API_KEY) missing.push('QUO_API_KEY');
  if (!env.QUO_PHONE_NUMBER) missing.push('QUO_PHONE_NUMBER');
  return { ready: !missing.length, missing, sandbox: env.TREMENDOUS_SANDBOX === '1' };
}

async function attio(env, path, body, method = 'POST') {
  const resp = await fetch(ATTIO_API + path, {
    method,
    headers: { Authorization: `Bearer ${env.ATTIO_API_KEY}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!resp.ok) throw Object.assign(new Error(`Attio ${path} failed (${resp.status}): ${(await resp.text().catch(() => '')).slice(0, 200)}`), { status: resp.status });
  const data = await resp.json().catch(() => ({}));
  return data.data;
}

const first = (arr) => (Array.isArray(arr) && arr.length ? arr[0] : null);

// An Attio person reduced to what a chat needs.
function toContact(p) {
  const v = (p && p.values) || {};
  const name = first(v.name);
  const phone = first(v.phone_numbers);
  const email = first(v.email_addresses);
  return {
    id: p && p.id && p.id.record_id,
    name: (name && (name.full_name || [name.first_name, name.last_name].filter(Boolean).join(' '))) || (email && email.email_address) || '',
    phone: (phone && phone.phone_number) || '',
    email: (email && email.email_address) || '',
    title: ((first(v.job_title) || {}).value) || '',
    companyId: ((first(v.company) || {}).target_record_id) || '',
  };
}

// Fills each contact's company name with one Attio query for all of them.
async function withCompanies(env, contacts) {
  const ids = [...new Set(contacts.map((c) => c.companyId).filter(Boolean))];
  const names = {};
  if (ids.length) {
    const rows = (await attio(env, '/objects/companies/records/query', { filter: { record_id: { $in: ids } }, limit: ids.length }).catch(() => [])) || [];
    for (const r of rows) names[r.id && r.id.record_id] = ((first((r.values || {}).name) || {}).value) || '';
  }
  return contacts.map(({ companyId, ...c }) => ({ ...c, company: names[companyId] || '' }));
}

// Every company on the Attio Leads list, { id, name, domain }, cached in KV
// for ten minutes so the reward picker opens instantly.
export async function loadLeads(env, fresh) {
  if (!fresh) {
    const cached = await env.BLUEPRINT_AUTH.get(LEADS_KEY, 'json');
    if (cached) return cached;
  }
  const ids = [];
  for (let offset = 0; offset < 5000; offset += 500) {
    const page = (await attio(env, `/lists/${LEADS_LIST}/entries/query`, { limit: 500, offset })) || [];
    for (const e of page) if (e.parent_record_id) ids.push(e.parent_record_id);
    if (page.length < 500) break;
  }
  // Attio caps how many ids one $in filter may carry, so look companies up
  // in parallel batches and halve any batch Attio still refuses.
  const lookup = async (chunk) => {
    try {
      return (await attio(env, '/objects/companies/records/query', { filter: { record_id: { $in: chunk } }, limit: chunk.length })) || [];
    } catch (err) {
      if (chunk.length < 2 || !/too many constraint/i.test(err.message)) throw err;
      const half = Math.ceil(chunk.length / 2);
      return (await Promise.all([lookup(chunk.slice(0, half)), lookup(chunk.slice(half))])).flat();
    }
  };
  const chunks = [];
  for (let i = 0; i < ids.length; i += 50) chunks.push(ids.slice(i, i + 50));
  const leads = (await Promise.all(chunks.map(lookup))).flat().map((c) => {
    const v = c.values || {};
    return { id: c.id && c.id.record_id, name: ((first(v.name) || {}).value) || '', domain: ((first(v.domains) || {}).domain) || '' };
  }).filter((l) => l.id && (l.name || l.domain)).map((l) => ({ ...l, name: l.name || l.domain }))
    .sort((a, b) => a.name.localeCompare(b.name));
  await env.BLUEPRINT_AUTH.put(LEADS_KEY, JSON.stringify(leads), { expirationTtl: LEADS_TTL });
  return leads;
}

// US/Canada numbers typed any way become E.164; anything else must already
// carry its +country code.
export function normalizePhone(raw) {
  const s = (raw || '').toString().trim();
  const d = s.replace(/\D/g, '');
  if (s.startsWith('+') && d.length >= 8 && d.length <= 15) return '+' + d;
  if (d.length === 10) return '+1' + d;
  if (d.length === 11 && d[0] === '1') return '+' + d;
  return '';
}

// Every Attio person (not one list) matching the typed text, by name, email
// or phone. Name and email use the sub-field filters already proven in the
// Attio people search; phone has two candidate shapes, and the one Attio
// accepts is remembered for the life of the isolate so later searches make
// a single call.
let phoneShape = 0;
export async function searchContacts(env, q) {
  const text = (q || '').toString().trim().slice(0, 80);
  if (text.length < 2) return [];
  const digits = text.replace(/\D/g, '');
  const isPhone = digits.length >= 4 && /^[\d\s()+.-]+$/.test(text);
  const shapes = text.includes('@')
    ? [{ email_addresses: { email_address: { $contains: text } } }]
    : isPhone
      ? [{ phone_numbers: { phone_number: { $contains: digits } } }, { phone_numbers: { original_phone_number: { $contains: digits } } }].slice(phoneShape)
      : [{ name: { full_name: { $contains: text } } }];
  let lastErr;
  for (let i = 0; i < shapes.length; i++) {
    try {
      const people = await attio(env, '/objects/people/records/query', { filter: shapes[i], limit: 20 });
      if (isPhone) phoneShape += i;
      return withCompanies(env, (people || []).map(toContact).filter((c) => c.id && c.name).sort((a, b) => a.name.localeCompare(b.name)));
    } catch (err) {
      if (err.status !== 400) throw err;
      lastErr = err;
    }
  }
  throw lastErr;
}

export async function getContact(env, id) {
  return (await withCompanies(env, [toContact(await attio(env, `/objects/people/records/${encodeURIComponent(id)}`, null, 'GET'))]))[0];
}

// Adds the number to the Attio person (PATCH appends to multi-value
// attributes, so existing numbers stay) and returns the updated contact.
export async function addContactPhone(env, id, phone) {
  const p = await attio(env, `/objects/people/records/${encodeURIComponent(id)}`, { data: { values: { phone_numbers: [{ original_phone_number: phone }] } } }, 'PATCH');
  const [c] = await withCompanies(env, [toContact(p)]);
  return { ...c, phone: c.phone || phone };
}

// ── Quo (OpenPhone) texting ──
// Quo's API now and then answers 5xx for a moment. Reads retry once; a send
// is never retried (it may have gone out), see quoSend.
async function quo(env, path, { method = 'GET', body, query } = {}, retried) {
  const qs = query ? '?' + new URLSearchParams(query).toString() : '';
  const resp = await fetch(quoBase(env) + path + qs, {
    method,
    headers: { Authorization: env.QUO_API_KEY, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    if (resp.status >= 500 && method === 'GET' && !retried) {
      await new Promise((r) => setTimeout(r, 600));
      return quo(env, path, { method, body, query }, true);
    }
    const msg = data.message || data.title || (Array.isArray(data.errors) && data.errors.map((e) => e.message).join('; ')) || `HTTP ${resp.status}`;
    throw Object.assign(new Error(`Quo: ${String(msg).slice(0, 300)}`), { status: resp.status });
  }
  return data;
}

// QUO_PHONE_NUMBER may be the Quo number id (PN...) or the number itself;
// the id is resolved once and cached for a day.
async function quoNumberId(env) {
  const v = (env.QUO_PHONE_NUMBER || '').trim();
  if (/^PN/i.test(v)) return v;
  const key = 'quo:pn:' + v.replace(/\D/g, '');
  const cached = await env.BLUEPRINT_AUTH.get(key);
  if (cached) return cached;
  const want = normalizePhone(v);
  const hit = (await quoNumbers(env)).find((n) => n.number === want);
  if (!hit) throw new Error(`Quo: ${v} isn't a number on this Quo workspace.`);
  await env.BLUEPRINT_AUTH.put(key, hit.id, { expirationTtl: 86400 });
  return hit.id;
}

export async function quoNumbers(env) {
  const data = await quo(env, '/phone-numbers');
  return (data.data || []).map((n) => ({ id: n.id, number: n.number, name: n.name || n.formattedNumber || '' }));
}

const toMsg = (m) => ({ id: m.id, text: m.text || m.body || m.content || '', out: m.direction === 'outgoing', at: m.createdAt, status: m.status || '' });

// A 5xx on send can still deliver the text (it happened), so before calling
// it a failure, look for the same outgoing text in the thread from the last
// couple of minutes.
export async function quoSend(env, to, content) {
  const from = await quoNumberId(env);
  try {
    const data = await quo(env, '/messages', { method: 'POST', body: { from, to: [to], content } });
    return toMsg(data.data || {});
  } catch (err) {
    if (!(err.status >= 500)) throw err;
    await new Promise((r) => setTimeout(r, 1500));
    const since = Date.now() - 120000;
    const sent = (await quoThread(env, to).catch(() => [])).reverse()
      .find((m) => m.out && m.text.trim() === content.trim() && Date.parse(m.at) >= since);
    if (sent) return sent;
    throw err;
  }
}

// The conversation with one number on our Quo line, oldest first.
export async function quoThread(env, phone) {
  const phoneNumberId = await quoNumberId(env);
  const data = await quo(env, '/messages', { query: { phoneNumberId, participants: phone, maxResults: '100' } });
  return (data.data || []).map(toMsg).sort((a, b) => String(a.at).localeCompare(String(b.at)));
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
        // Name and mobile only: a contact's email never goes to Tremendous.
        // (A contact with no name in Attio shows as its email, so that case
        // goes out under a generic name.)
        recipient: { name: /@/.test(receiver.name) ? 'Uncap Partner' : receiver.name, ...(receiver.phone ? { phone: receiver.phone } : {}) },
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
