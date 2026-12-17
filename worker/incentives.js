import { attioMirror, findPeople, patchMirrorPerson, slimPerson } from './attio-sync.js';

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

// People and companies come from Go's copy of Attio (attio-sync.js), so the
// pickers never wait on Attio. A contact gets its company's name from it.
// An incentive contact NEVER carries an email address, in any field: rewards
// are tied to the name and mobile only (search can still match by email).
function toContact(m, p) {
  if (!p) return null;
  const co = p.companyId && m.byCompany.get(p.companyId);
  return { id: p.id, name: p.name || 'Unnamed contact', phone: p.phone, title: p.title, company: (co && co.name) || '' };
}

// Every company on the Attio Leads list, { id, name, domain }.
export async function loadLeads(env, ctx) {
  const m = await attioMirror(env, ctx);
  return m.leads.map((id) => m.byCompany.get(id)).filter(Boolean)
    .map((c) => ({ id: c.id, name: c.name || c.domain, domain: c.domain }))
    .sort((a, b) => a.name.localeCompare(b.name));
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
// or phone, from Go's copy.
export async function searchContacts(env, q, ctx) {
  const m = await attioMirror(env, ctx);
  return findPeople(m, (q || '').toString().slice(0, 80), 25).map((p) => toContact(m, p)).filter((c) => c.name);
}

// The copy answers; a contact it doesn't know yet, or one with no phone there
// (a number may have been added in Attio since the last sync), is read from
// Attio live and patched into the copy.
export async function getContact(env, id, ctx) {
  const m = await attioMirror(env, ctx);
  const known = m.byPerson.get(id);
  if (known && known.phone) return toContact(m, known);
  const fresh = slimPerson(await attio(env, `/objects/people/records/${encodeURIComponent(id)}`, null, 'GET'));
  await patchMirrorPerson(env, fresh);
  return toContact(m, fresh);
}

// Adds the number to the Attio person (PATCH appends to multi-value
// attributes, so existing numbers stay), mirrors it into Go's copy, and
// returns the updated contact.
export async function addContactPhone(env, id, phone, ctx) {
  const p = slimPerson(await attio(env, `/objects/people/records/${encodeURIComponent(id)}`, { data: { values: { phone_numbers: [{ original_phone_number: phone }] } } }, 'PATCH'));
  const person = { ...p, phone: p.phone || phone };
  await patchMirrorPerson(env, person);
  return toContact(await attioMirror(env, ctx), person);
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
const _pnMemo = new Map(); // number -> id for this isolate's life (saves a KV read per 6s chat poll)
async function quoNumberId(env) {
  const v = (env.QUO_PHONE_NUMBER || '').trim();
  if (/^PN/i.test(v)) return v;
  if (_pnMemo.has(v)) return _pnMemo.get(v);
  const key = 'quo:pn:' + v.replace(/\D/g, '');
  const cached = await env.BLUEPRINT_AUTH.get(key);
  if (cached) { _pnMemo.set(v, cached); return cached; }
  const want = normalizePhone(v);
  const hit = (await quoNumbers(env)).find((n) => n.number === want);
  if (!hit) throw new Error(`Quo: ${v} isn't a number on this Quo workspace.`);
  await env.BLUEPRINT_AUTH.put(key, hit.id, { expirationTtl: 86400 });
  _pnMemo.set(v, hit.id);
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
    // A 4xx is Tremendous refusing the request: nothing was ordered, so a
    // retry is safe. A 5xx, 429 or timeout may still have placed the order,
    // so that is not marked refused and the pay-once lock stays.
    const refused = resp.status >= 400 && resp.status < 500 && ![408, 409, 429].includes(resp.status);
    throw Object.assign(new Error(`Tremendous: ${msg.slice(0, 600)}`), { refused });
  }
  const order = data.order || {};
  const reward = (Array.isArray(order.rewards) && order.rewards[0]) || {};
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

// Asks Tremendous to cancel a reward (its API only does this for some, e.g.
// failed deliveries; link rewards are cancelled in the Tremendous dashboard),
// then reads the reward and its order back. Returns { canceled, note }:
// canceled is true only when Tremendous itself reports it cancelled, so Go
// never frees a reward that could still be redeemed.
export async function tremendousCancel(env, rewardId, orderId) {
  const call = async (method, path) => {
    const resp = await fetch(`${tremendousBase(env)}${path}`, { method, headers: { Authorization: `Bearer ${env.TREMENDOUS_API_KEY}` } });
    return { ok: resp.ok, data: await resp.json().catch(() => ({})) };
  };
  const tried = await call('POST', `/rewards/${encodeURIComponent(rewardId)}/cancel`);
  const [rw, ord] = await Promise.all([
    call('GET', `/rewards/${encodeURIComponent(rewardId)}`),
    orderId ? call('GET', `/orders/${encodeURIComponent(orderId)}`) : Promise.resolve({ data: {} }),
  ]);
  const reward = rw.data.reward || {};
  const order = ord.data.order || {};
  const states = [reward.status, reward.delivery && reward.delivery.status, order.status].filter(Boolean).map(String);
  const canceled = tried.ok || states.some((x) => /cancel/i.test(x));
  const note = canceled ? '' : ((tried.data.errors && tried.data.errors.message) || 'Tremendous still shows this reward as active.');
  return { canceled, note };
}

// Every reward ever created on the Tremendous account (Go's and any sent from
// the Tremendous dashboard). /rewards pages 100 at a time; after the first page
// the rest are fetched together.
export async function tremendousRewards(env) {
  const page = async (offset) => {
    const resp = await fetch(`${tremendousBase(env)}/rewards?offset=${offset}`, { headers: { Authorization: `Bearer ${env.TREMENDOUS_API_KEY}` } });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(`Tremendous: ${(data.errors && data.errors.message) || 'rewards failed (' + resp.status + ')'}`);
    return data;
  };
  const first = await page(0);
  const total = Math.min(first.total_count || 0, 5000);
  const rest = [];
  for (let o = 100; o < total; o += 100) rest.push(page(o));
  const all = [first, ...(await Promise.all(rest))].flatMap((d) => d.rewards || []);
  return all.map((r) => {
    const v = r.value || {}, to = r.recipient || {}, d = r.delivery || {};
    // Tremendous may hold an email on old rewards: Go never reads it out.
    return { id: r.id, orderId: r.order_id || '', at: r.created_at || '', amount: v.denomination || 0, currency: v.currency_code || 'USD', name: /@/.test(to.name || '') ? '' : (to.name || ''), phone: to.phone || '', method: d.method || '', status: d.status || '', link: d.link || '' };
  }).sort((a, b) => String(b.at).localeCompare(String(a.at)));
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
