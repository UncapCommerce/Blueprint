// ── Attio mirror ────────────────────────────────────────────────────────────
// Go keeps its own copy of the Attio data it reads (people, companies and the
// "Leads" list) in KV, so every picker and search answers from Go instead of
// waiting on Attio. It stays current three ways, cheapest first:
//   • Attio webhook: a created/updated/deleted person or company, or a Leads
//     entry change, is applied to the copy as it happens (applyAttioEvents).
//   • Every minute (cron): only records created since the last check are
//     pulled (syncNewAttio), a request or two.
//   • Every 10th minute: a full re-check (syncAttio) catches anything the
//     webhook missed; it rewrites a list only if it changed.
// A read that finds the copy stale also refreshes it in the background, so
// reads never wait unless the copy doesn't exist yet. Edits Go makes in
// Attio (e.g. adding a phone) patch the copy right away.
//
// KV: attio:people, attio:companies, attio:leads (arrays), attio:meta {at,
// newAt}; attio:sync:lock stops two syncs running at once; attio:webhook
// {id, secret} and attio:objects {people, companies} (object ids) for the
// webhook.

const ATTIO_API = 'https://api.attio.com/v2';
const LEADS_LIST = 'prospects'; // Attio "Leads" (companies)
// The 10-minute full sync stamps the copy; this only covers missed runs.
const STALE_MS = 12 * 60 * 1000;
const KEYS = { people: 'attio:people', companies: 'attio:companies', leads: 'attio:leads', meta: 'attio:meta', lock: 'attio:sync:lock', hook: 'attio:webhook', objects: 'attio:objects' };

const first = (arr) => (Array.isArray(arr) && arr.length ? arr[0] : null);

// Workspaces keep a company's address under one of a few slugs.
export function attioAddress(values) {
  for (const slug of ['primary_location', 'address', 'location', 'headquarters']) {
    const v = first(values && values[slug]);
    if (!v) continue;
    if (typeof v.value === 'string' && v.value) return v.value;
    const parts = [v.line_1, v.line_2, v.locality, v.region, v.postcode, v.country_code].filter(Boolean);
    if (parts.length) return parts.join(', ');
  }
  return '';
}

// The fields Go uses, nothing more, to keep the copy small.
export function slimPerson(p) {
  const v = (p && p.values) || {};
  const name = first(v.name);
  const phone = first(v.phone_numbers);
  const email = first(v.email_addresses);
  return {
    id: p && p.id && p.id.record_id,
    name: (name && (name.full_name || [name.first_name, name.last_name].filter(Boolean).join(' '))) || '',
    email: (email && email.email_address) || '',
    phone: (phone && phone.phone_number) || '',
    title: ((first(v.job_title) || {}).value) || '',
    companyId: ((first(v.company) || {}).target_record_id) || '',
  };
}
function slimCompany(c) {
  const v = (c && c.values) || {};
  return {
    id: c && c.id && c.id.record_id,
    name: ((first(v.name) || {}).value) || '',
    domain: ((first(v.domains) || {}).domain) || '',
    address: attioAddress(v),
  };
}

async function attioCall(env, path, body, method = body ? 'POST' : 'GET') {
  const resp = await fetch(ATTIO_API + path, {
    method,
    headers: { Authorization: `Bearer ${env.ATTIO_API_KEY}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!resp.ok) throw Object.assign(new Error(`Attio ${path} failed (${resp.status}): ${(await resp.text().catch(() => '')).slice(0, 200)}`), { status: resp.status });
  return (await resp.json().catch(() => ({}))).data;
}
async function attioAll(env, path, filter) {
  const out = [];
  for (let offset = 0; offset < 100000; offset += 500) {
    const page = (await attioCall(env, path, { limit: 500, offset, ...(filter ? { filter } : {}) })) || [];
    out.push(...page);
    if (page.length < 500) break;
  }
  return out;
}

// One full pull from Attio into KV. Returns the new copy.
export async function syncAttio(env) {
  if (!env.ATTIO_API_KEY) throw new Error('Attio isn\'t connected: add ATTIO_API_KEY in the Cloudflare dashboard.');
  const [people, companies, entries] = await Promise.all([
    attioAll(env, '/objects/people/records/query'),
    attioAll(env, '/objects/companies/records/query'),
    // A Leads read that fails keeps the stored list rather than emptying it.
    attioAll(env, `/lists/${LEADS_LIST}/entries/query`).catch(() => null),
  ]);
  const data = {
    people: people.map(slimPerson).filter((p) => p.id),
    companies: companies.map(slimCompany).filter((c) => c.id && (c.name || c.domain)),
    leads: entries ? [...new Set(entries.map((e) => e.parent_record_id).filter(Boolean))] : null,
    at: new Date().toISOString(),
  };
  // Rewrite a list only when it changed, so a quiet run costs one small
  // write (the meta stamp, every 10 minutes).
  const next = { [KEYS.people]: JSON.stringify(data.people), [KEYS.companies]: JSON.stringify(data.companies), ...(data.leads ? { [KEYS.leads]: JSON.stringify(data.leads) } : {}) };
  const prev = await Promise.all(Object.keys(next).map((k) => env.BLUEPRINT_AUTH.get(k)));
  if (!data.leads) data.leads = (await env.BLUEPRINT_AUTH.get(KEYS.leads, 'json')) || [];
  await Promise.all([
    ...Object.keys(next).filter((k, i) => prev[i] !== next[k]).map((k) => env.BLUEPRINT_AUTH.put(k, next[k])),
    env.BLUEPRINT_AUTH.put(KEYS.meta, JSON.stringify({ at: data.at, newAt: data.at, people: data.people.length, companies: data.companies.length })),
  ]);
  mem = { data: index(data), readAt: Date.now() };
  return mem.data;
}

// Sync unless one ran or is running in the last minute (cron + stale reads
// can both ask).
export async function syncAttioOnce(env) {
  if (await env.BLUEPRINT_AUTH.get(KEYS.lock)) return null;
  await env.BLUEPRINT_AUTH.put(KEYS.lock, '1', { expirationTtl: 60 });
  return syncAttio(env);
}

function index(d) {
  const byCompany = new Map();
  for (const c of d.companies) byCompany.set(c.id, c);
  return { ...d, byCompany, byPerson: new Map(d.people.map((p) => [p.id, p])) };
}

// The copy, from this isolate's memory (re-read from KV each minute so other
// isolates' syncs show up), refreshed in the background once it's stale.
let mem = null;
export async function attioMirror(env, ctx) {
  if (!mem || Date.now() - mem.readAt > 60000) {
    const [people, companies, leads, meta] = await Promise.all([
      env.BLUEPRINT_AUTH.get(KEYS.people, 'json'), env.BLUEPRINT_AUTH.get(KEYS.companies, 'json'),
      env.BLUEPRINT_AUTH.get(KEYS.leads, 'json'), env.BLUEPRINT_AUTH.get(KEYS.meta, 'json'),
    ]);
    if (!people || !companies) return syncAttio(env); // first ever read waits once
    mem = { data: index({ people, companies, leads: leads || [], at: (meta && (meta.newAt || meta.at)) || '' }), readAt: Date.now() };
  }
  if (Date.now() - Date.parse(mem.data.at || 0) > STALE_MS) {
    mem.data.at = new Date().toISOString(); // one catch-up per isolate, not one per read
    const run = syncNewAttio(env).catch(() => {});
    if (ctx && ctx.waitUntil) ctx.waitUntil(run);
  }
  return mem.data;
}

// Upsert / drop records in the stored copy, writing only the lists touched.
// With no copy yet there is nothing to patch: the next full sync builds it.
async function patchCopy(env, { people = [], companies = [], dropIds = [], leads } = {}) {
  const [P, C] = await Promise.all([env.BLUEPRINT_AUTH.get(KEYS.people, 'json'), env.BLUEPRINT_AUTH.get(KEYS.companies, 'json')]);
  if (!P || !C) return;
  const merge = (arr, upd) => {
    const byId = new Map(arr.map((x) => [x.id, x]));
    for (const u of upd) byId.set(u.id, { ...byId.get(u.id), ...u });
    for (const id of dropIds) byId.delete(id);
    return [...byId.values()];
  };
  // Write a list only if the patch actually changed it: the new-record check
  // re-reads its overlap window and Attio sends updates for fields Go never
  // keeps, so most patches are no-ops.
  const putIfChanged = (key, before, after) => {
    const next = JSON.stringify(after);
    return next === JSON.stringify(before) ? false : env.BLUEPRINT_AUTH.put(key, next).then(() => true);
  };
  const wrote = await Promise.all([
    people.length || dropIds.length ? putIfChanged(KEYS.people, P, merge(P, people)) : false,
    companies.length || dropIds.length ? putIfChanged(KEYS.companies, C, merge(C, companies)) : false,
    leads ? env.BLUEPRINT_AUTH.get(KEYS.leads, 'json').then((L) => putIfChanged(KEYS.leads, L, leads)) : false,
  ]);
  if (mem && wrote.some(Boolean)) mem.readAt = 0;
}

// Keep the copy in step with a person Go just changed in Attio.
export function patchMirrorPerson(env, person) {
  return patchCopy(env, { people: [person] });
}

// Every minute: only people and companies created since the last stamp (with
// two minutes of overlap for Attio's indexing lag). Updates come by webhook.
// The stamp moves only when something new arrived; the 10-minute full sync
// moves it otherwise, so an idle minute writes nothing.
export async function syncNewAttio(env) {
  const meta = await env.BLUEPRINT_AUTH.get(KEYS.meta, 'json');
  if (!meta || !meta.at) return syncAttioOnce(env);
  const since = new Date(Date.parse(meta.newAt || meta.at) - 120000).toISOString();
  const now = new Date().toISOString();
  const filter = { created_at: { $gt: since } };
  const [people, companies] = await Promise.all([
    attioAll(env, '/objects/people/records/query', filter),
    attioAll(env, '/objects/companies/records/query', filter),
  ]);
  if (!people.length && !companies.length) return;
  await patchCopy(env, {
    people: people.map(slimPerson).filter((p) => p.id),
    companies: companies.map(slimCompany).filter((c) => c.id && (c.name || c.domain)),
  });
  await env.BLUEPRINT_AUTH.put(KEYS.meta, JSON.stringify({ ...meta, newAt: now }));
}

// ── Attio webhook: updates as they happen ──
const HOOK_EVENTS = ['record.created', 'record.updated', 'record.deleted', 'list-entry.created', 'list-entry.deleted'];

// Keeps exactly one Go webhook in Attio (needs the key's webhook scope) with
// its signing secret in KV. Attio only reveals a secret when a webhook is
// created, so one Go has no secret for is replaced, and strays are removed.
export async function ensureAttioWebhook(env, origin) {
  const target = `${origin}/api/attio/webhook`;
  const [hook, list] = await Promise.all([env.BLUEPRINT_AUTH.get(KEYS.hook, 'json'), attioCall(env, '/webhooks')]);
  const ours = (list || []).filter((w) => w.target_url === target);
  // Attio disables a webhook it couldn't deliver to (status other than
  // "active"); that one is replaced, not kept.
  const keep = hook && ours.find((w) => w.id && w.id.webhook_id === hook.id && (!w.status || w.status === 'active'));
  await Promise.all(ours.filter((w) => w !== keep).map((w) => attioCall(env, `/webhooks/${w.id.webhook_id}`, null, 'DELETE').catch(() => {})));
  if (keep) return;
  const data = await attioCall(env, '/webhooks', { data: {
    target_url: target,
    subscriptions: HOOK_EVENTS.map((event_type) => ({ event_type, filter: null })),
  } });
  const id = data && data.id && data.id.webhook_id;
  if (id && data.secret) await env.BLUEPRINT_AUTH.put(KEYS.hook, JSON.stringify({ id, secret: data.secret }));
}

export async function attioWebhookSecret(env) {
  const hook = await env.BLUEPRINT_AUTH.get(KEYS.hook, 'json');
  return (hook && hook.secret) || '';
}

async function objectIds(env) {
  let ids = await env.BLUEPRINT_AUTH.get(KEYS.objects, 'json');
  if (!ids) {
    const [p, c] = await Promise.all([attioCall(env, '/objects/people'), attioCall(env, '/objects/companies')]);
    ids = { people: p.id.object_id, companies: c.id.object_id };
    await env.BLUEPRINT_AUTH.put(KEYS.objects, JSON.stringify(ids));
  }
  return ids;
}

// Webhook events carry ids only: re-read each touched record once, drop the
// deleted ones, and re-read the Leads list if an entry changed.
export async function applyAttioEvents(env, events) {
  const ids = await objectIds(env);
  const touched = new Map();
  const dropIds = [];
  let leadsChanged = false;
  for (const ev of events || []) {
    const type = ev.event_type || '';
    const id = ev.id || {};
    if (type.startsWith('list-entry.')) { leadsChanged = true; continue; }
    const kind = id.object_id === ids.people ? 'people' : id.object_id === ids.companies ? 'companies' : '';
    if (!kind || !id.record_id) continue;
    if (type === 'record.deleted') dropIds.push(id.record_id);
    else touched.set(id.record_id, kind);
  }
  const people = [], companies = [];
  await Promise.all([...touched].map(async ([rid, kind]) => {
    const rec = await attioCall(env, `/objects/${kind}/records/${rid}`).catch(() => null);
    if (!rec) return;
    if (kind === 'people') people.push(slimPerson(rec)); else companies.push(slimCompany(rec));
  }));
  const leads = leadsChanged
    ? [...new Set((await attioAll(env, `/lists/${LEADS_LIST}/entries/query`)).map((e) => e.parent_record_id).filter(Boolean))]
    : undefined;
  await patchCopy(env, { people, companies: companies.filter((c) => c.name || c.domain), dropIds, leads });
}

// Case-insensitive search over the copy: name, email or phone digits.
export function findPeople(m, q, limit = 25) {
  const text = (q || '').toString().trim().toLowerCase();
  if (text.length < 2) return [];
  const digits = text.replace(/\D/g, '');
  const byPhone = digits.length >= 4 && /^[\d\s()+.-]+$/.test(text);
  const hits = m.people.filter((p) => (byPhone
    ? p.phone.replace(/\D/g, '').includes(digits)
    : p.name.toLowerCase().includes(text) || p.email.toLowerCase().includes(text)));
  return hits.sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email)).slice(0, limit);
}

export function findCompanies(m, q, limit = 12) {
  const text = (q || '').toString().trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
  if (!text) return [];
  return m.companies.filter((c) => c.name.toLowerCase().includes(text) || c.domain.toLowerCase().includes(text))
    .sort((a, b) => a.name.localeCompare(b.name)).slice(0, limit);
}
