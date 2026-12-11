// ── Attio mirror ────────────────────────────────────────────────────────────
// Go keeps its own copy of the Attio data it reads (people, companies and the
// "Leads" list) in KV, so every picker and search answers from Go instead of
// waiting on Attio. A cron trigger (wrangler.toml, every 10 minutes) refreshes
// it, and a read that finds it older than that refreshes it in the background,
// so reads never wait unless the copy doesn't exist yet. Edits Go makes in
// Attio (e.g. adding a phone) patch the copy right away.
//
// KV: attio:people, attio:companies, attio:leads (arrays), attio:meta {at};
// attio:sync:lock stops two syncs running at once.

const ATTIO_API = 'https://api.attio.com/v2';
const LEADS_LIST = 'prospects'; // Attio "Leads" (companies)
const STALE_MS = 10 * 60 * 1000;
const KEYS = { people: 'attio:people', companies: 'attio:companies', leads: 'attio:leads', meta: 'attio:meta', lock: 'attio:sync:lock' };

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

async function attioPost(env, path, body) {
  const resp = await fetch(ATTIO_API + path, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.ATTIO_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!resp.ok) throw new Error(`Attio ${path} failed (${resp.status}): ${(await resp.text().catch(() => '')).slice(0, 200)}`);
  const data = await resp.json().catch(() => ({}));
  return Array.isArray(data.data) ? data.data : [];
}
async function attioAll(env, path) {
  const out = [];
  for (let offset = 0; offset < 100000; offset += 500) {
    const page = await attioPost(env, path, { limit: 500, offset });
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
    attioAll(env, `/lists/${LEADS_LIST}/entries/query`).catch(() => []),
  ]);
  const data = {
    people: people.map(slimPerson).filter((p) => p.id),
    companies: companies.map(slimCompany).filter((c) => c.id && (c.name || c.domain)),
    leads: [...new Set(entries.map((e) => e.parent_record_id).filter(Boolean))],
    at: new Date().toISOString(),
  };
  await Promise.all([
    env.BLUEPRINT_AUTH.put(KEYS.people, JSON.stringify(data.people)),
    env.BLUEPRINT_AUTH.put(KEYS.companies, JSON.stringify(data.companies)),
    env.BLUEPRINT_AUTH.put(KEYS.leads, JSON.stringify(data.leads)),
    env.BLUEPRINT_AUTH.put(KEYS.meta, JSON.stringify({ at: data.at, people: data.people.length, companies: data.companies.length })),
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
    mem = { data: index({ people, companies, leads: leads || [], at: (meta && meta.at) || '' }), readAt: Date.now() };
  }
  if (Date.now() - Date.parse(mem.data.at || 0) > STALE_MS) {
    const run = syncAttioOnce(env).catch(() => {});
    if (ctx && ctx.waitUntil) ctx.waitUntil(run);
  }
  return mem.data;
}

// Keep the copy in step with a person Go just changed in Attio.
export async function patchMirrorPerson(env, person) {
  const people = (await env.BLUEPRINT_AUTH.get(KEYS.people, 'json')) || [];
  const i = people.findIndex((p) => p.id === person.id);
  if (i >= 0) people[i] = { ...people[i], ...person }; else people.push(person);
  await env.BLUEPRINT_AUTH.put(KEYS.people, JSON.stringify(people));
  if (mem) mem.readAt = 0;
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
