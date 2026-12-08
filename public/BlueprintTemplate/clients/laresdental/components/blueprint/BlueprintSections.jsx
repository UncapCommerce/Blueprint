// BlueprintSections.jsx: the Uncap Blueprint Template (one frozen version).
// Every client fact comes from the Gate at runtime: company + contacts +
// palette + logo (window.__bpCompany), blueprint number / dates
// (window.__bpInfo), and the Commerce/Content wireframe copy extracted from
// the company website (window.__bpSite, merged over SITE_DEFAULTS).
// Sticky left nav + scrollable sections. Cream / white / black rhythm,
// lime accent, mono labels, Inter + Fraunces + JetBrains Mono.

// ── Central brand (name + logo) — change window.__brand to rebrand everywhere ──
function brandName() { return (window.__bpCompany && window.__bpCompany.name) || 'Client'; }
function brandHandle() { return brandName().toLowerCase().replace(/[^a-z0-9]+/g, ''); }
function BrandMark({ fontSize = 11, color = 'var(--fg-1)', family = 'var(--font-display)', weight = 700, letterSpacing = '-0.01em', dotColor = 'var(--uc-brand)', height }) {
  const b = window.__brand || {};
  if (b.logoSrc) return <img src={b.logoSrc} alt={brandName()} style={{ height: height || Math.round(fontSize * 1.5), width: 'auto', display: 'block', objectFit: 'contain' }}/>;
  return <span style={{ fontFamily: family, fontWeight: weight, fontSize, letterSpacing, color }}>{brandName()}<span style={{ color: dotColor }}>.</span></span>;
}

// ── Wireframe copy (Commerce + Content) ─────────────────────────────────────
// Extracted from the company website when the blueprint is created; any gap
// falls back to these neutral defaults. Prices the site does not show read
// "Quote".
const SITE_DEFAULTS = {
  announcement: 'FREE SHIPPING ON QUALIFYING ORDERS',
  nav: ['Products', 'Categories', 'Brands', 'Resources', 'Support'],
  mega: [
    { h: 'Products', items: ['Best Sellers', 'New Arrivals', 'Bulk Packs', 'Accessories'] },
    { h: 'Categories', items: ['Category One', 'Category Two', 'Category Three', 'Category Four'] },
    { h: 'Resources', items: ['Catalog', 'Spec Sheets', 'Guides', 'Support'] }
  ],
  featured: ['New Arrivals', 'Best Sellers', 'Download Catalog'],
  hero: { eyebrow: 'NEW · 2026 CATALOG', title: 'Built for', titleSerif: 'the pros.', cta: 'Shop now' },
  finder: ['Category', 'Brand', 'Type'],
  brands: ['BRAND', 'BRAND', 'BRAND', 'BRAND', 'BRAND', 'BRAND'],
  products: [
    { name: 'Best Seller', price: '$42.10' }, { name: 'Core Product', price: '$36.40' },
    { name: 'New Arrival', price: '$189.00' }, { name: 'Pro Series', price: '$54.00' },
    { name: 'Bulk Pack', price: '$131.00' }, { name: 'Accessory Kit', price: '$18.00' },
    { name: 'Replacement Part', price: '$27.00' }, { name: 'Starter Set', price: '$64.00' }
  ],
  pdp: { sub: 'Standard · In stock', specs: [['SKU', 'BP-1001'], ['Material', 'Steel'], ['Size', 'Standard'], ['Pack', '1 / each']],
    why: ['Built to spec for professional use.', 'Account pricing and NET terms apply at login.', 'In stock and ready to ship today.'] },
  trust: ['✓ Fast shipping', '✓ Easy returns', '✓ Expert support'],
  review: 'Right product, shipped fast. Our team reorders here every week.',
  story: 'A trusted supplier to professionals, with the catalog, stock, and service to match.',
  est: 'OUR STORY',
  about: { eyebrow: 'OUR STORY', title: 'Built on', titleSerif: 'service.', location: 'HEADQUARTERS',
    manifesto: 'The right product, in stock and on its way the same day.',
    stats: [['24h', 'Shipping'], ['1,000s', 'Products'], ['B2B', 'Accounts']] },
  blog: { tag: 'GUIDES · 7 MIN', featured: 'How to choose the right product.', articles: ['Buying guide: the essentials', 'Care and maintenance tips', 'Ordering for your team'] },
  searchExample: 'the right part for my job',
  erp: 'ERP',
  platform: 'Legacy store'
};
let _siteRaw, _site;
function bpSite() {
  const raw = (typeof window !== 'undefined' && window.__bpSite) || null;
  if (_site && raw === _siteRaw) return _site;
  const s = raw || {}, d = SITE_DEFAULTS;
  const str = (v, fb) => (typeof v === 'string' && v.trim() ? v.trim() : fb);
  const list = (v, n, fb) => { const a = Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim()) : []; return a.length >= n ? a : fb; };
  const fill = (a, n) => Array.from({ length: n }, (_, i) => a[i % a.length]);
  const mega = Array.isArray(s.mega) ? s.mega.filter((m) => m && str(m.h) && list(m.items, 2, null)).map((m) => ({ h: m.h.trim(), items: fill(list(m.items, 2), 4) })) : [];
  const prods = Array.isArray(s.products) ? s.products.filter((p) => p && str(p.name)).map((p) => ({ name: p.name.trim(), price: str(p.price, 'Quote') })) : [];
  const pdp = s.pdp || {}, about = s.about || {}, blog = s.blog || {}, hero = s.hero || {};
  const pairs = (v, n, fb) => { const a = Array.isArray(v) ? v.filter((x) => Array.isArray(x) && str(x[0]) && str(x[1])) : []; return a.length >= n ? a.slice(0, n) : fb; };
  _siteRaw = raw;
  _site = {
    announcement: str(s.announcement, d.announcement).toUpperCase(),
    nav: fill(list(s.nav, 4, d.nav), 5),
    mega: mega.length >= 3 ? mega.slice(0, 3) : d.mega,
    featured: fill(list(s.featured, 2, d.featured), 3),
    hero: { eyebrow: str(hero.eyebrow, d.hero.eyebrow).toUpperCase(), title: str(hero.title, d.hero.title), titleSerif: str(hero.titleSerif, d.hero.titleSerif), cta: str(hero.cta, d.hero.cta) },
    finder: fill(list(s.finder, 3, d.finder), 3),
    brands: list(s.brands, 3, d.brands).slice(0, 6).map((b) => b.toUpperCase()),
    products: prods.length >= 4 ? fill(prods, 8) : d.products,
    pdp: { sub: str(pdp.sub, d.pdp.sub), specs: pairs(pdp.specs, 4, d.pdp.specs), why: fill(list(pdp.why, 3, d.pdp.why), 3) },
    trust: fill(list(s.trust, 3, d.trust), 3).map((t) => (t.startsWith('✓') ? t : '✓ ' + t)),
    review: str(s.review, d.review),
    story: str(s.story, d.story),
    est: str(s.est, d.est).toUpperCase(),
    about: { eyebrow: str(about.eyebrow, d.about.eyebrow).toUpperCase(), title: str(about.title, d.about.title), titleSerif: str(about.titleSerif, d.about.titleSerif),
      location: str(about.location, d.about.location).toUpperCase(), manifesto: str(about.manifesto, d.about.manifesto), stats: pairs(about.stats, 3, d.about.stats) },
    blog: { tag: str(blog.tag, d.blog.tag).toUpperCase(), featured: str(blog.featured, d.blog.featured), articles: fill(list(blog.articles, 3, d.blog.articles), 3) },
    searchExample: str(s.searchExample, d.searchExample),
    erp: str(s.erp, d.erp),
    platform: str(s.platform, d.platform)
  };
  return _site;
}
const P = (i) => bpSite().products[i];
function bundlePrice() {
  const n = [0, 1, 2].map((i) => parseFloat(String(P(i).price).replace(/[^0-9.]/g, '')));
  return n.every((x) => x > 0) ? '$' + Math.round(n.reduce((a, b) => a + b, 0) * 0.92).toLocaleString('en-US') : 'Quote';
}

// ── Section shell ─────────────────────────────────────────────────────────
function BPSection({ id, n, label, dark, paper, children, tail, grid, vec = 'bgVector1' }) {
  const bg = dark ? 'var(--uc-black)' : (paper ? 'var(--uc-paper)' : 'var(--uc-cream)');
  const fg = dark ? 'var(--uc-paper)' : 'var(--fg-1)';
  const line = dark ? '#1F1F1F' : 'var(--line-1)';
  return (
    <section id={id} data-bp-section={id} style={{
      background: bg, color: fg,
      borderTop: '1px solid ' + line,
      padding: 'clamp(56px, 8vw, 112px) clamp(32px, 5vw, 80px)',
      scrollMarginTop: 24,
      position: 'relative', overflow: 'hidden'
    }}>
      {/* Brand vector texture — from work/about pages */}
      <div aria-hidden="true" style={{
        position: 'absolute', inset: 0, zIndex: 0, pointerEvents: 'none',
        background: dark ? 'rgba(255,255,255,0.03)' : 'rgba(10,10,10,0.04)',
        WebkitMaskImage: `url(${(window.__resources && window.__resources[vec]) || ''})`,
        maskImage: `url(${(window.__resources && window.__resources[vec]) || ''})`,
        WebkitMaskSize: 'cover', maskSize: 'cover',
        WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat',
        WebkitMaskPosition: 'center', maskPosition: 'center'
      }}/>
      {grid && (
        <div aria-hidden="true" style={{
          position: 'absolute', inset: 0, zIndex: 0, pointerEvents: 'none',
          backgroundImage:
            `linear-gradient(${dark ? 'rgba(255,255,255,0.05)' : 'rgba(10,10,10,0.05)'} 1px, transparent 1px),` +
            `linear-gradient(90deg, ${dark ? 'rgba(255,255,255,0.05)' : 'rgba(10,10,10,0.05)'} 1px, transparent 1px)`,
          backgroundSize: '46px 46px',
          backgroundPosition: 'center top',
          WebkitMaskImage: 'linear-gradient(180deg, #000 0%, #000 60%, transparent 100%)',
          maskImage: 'linear-gradient(180deg, #000 0%, #000 60%, transparent 100%)'
        }}/>
      )}
      <div style={{ maxWidth: 1080, margin: '0 auto', position: 'relative', zIndex: 1 }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 14,
          marginBottom: 'clamp(28px, 4vw, 48px)',
          fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: 0,
          color: dark ? 'var(--uc-stone-500)' : 'var(--fg-3)'
        }}>
          {/* lime tick accent — work/about signature */}
          <span aria-hidden="true" style={{ width: 16, height: 2, background: 'var(--uc-signal)' }}/>
          <span style={{ color: fg, fontWeight: 700 }}>{n}</span>
          <span style={{ width: 28, height: 1, background: line }}/>
          <span style={{
            fontFamily: 'var(--font-sans)', fontWeight: 700, fontSize: 10,
            letterSpacing: '0.18em', textTransform: 'uppercase', color: fg
          }}>{label}</span>
          {tail && (
            <>
              <span style={{ flex: 1, height: 1, background: line }}/>
              <span>{tail}</span>
            </>
          )}
        </div>
        {children}
      </div>
    </section>
  );
}

function BPHeadline({ children, dark, size = 'clamp(34px, 4.4vw, 68px)' }) {
  return (
    <h2 style={{
      margin: 0,
      fontFamily: 'var(--font-hero)', fontWeight: 700,
      fontSize: size, letterSpacing: '-0.04em', lineHeight: 0.98,
      color: dark ? 'var(--uc-paper)' : 'var(--fg-1)',
      textWrap: 'balance'
    }}>{children}</h2>
  );
}
function BPSerif({ children }) {
  return <span style={{ fontFamily: 'var(--font-serif)', fontWeight: 400 }}>{children}</span>;
}

// ── 00 INTRO ───────────────────────────────────────────────────────────────
function BPIntro() {
  const [r, setR] = React.useState(false);
  React.useEffect(() => { const t = setTimeout(() => setR(true), 80); return () => clearTimeout(t); }, []);
  // "Valid through" comes from the expiration set on this blueprint in the app
  // (surfaced on window.__bpExpiresAt by the Gate); fall back if none is set.
  const bpExp = (typeof window !== 'undefined' && window.__bpExpiresAt) || '';
  const expMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(bpExp);
  // Number + prepared month come from the blueprint record; with no
  // expiration set in the app the proposal runs to the end of that month.
  const info = (typeof window !== 'undefined' && window.__bpInfo) || {};
  const created = new Date(info.createdAt || Date.now());
  const bpNum = info.num || '000';
  const bpPrepared = created.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' }).toUpperCase() + ' ' + created.getUTCFullYear();
  const [expY, expM, expD] = expMatch ? [+expMatch[1], +expMatch[2], +expMatch[3]]
    : [created.getUTCFullYear(), created.getUTCMonth() + 1, new Date(Date.UTC(created.getUTCFullYear(), created.getUTCMonth() + 1, 0)).getUTCDate()];
  const validThrough = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][expM - 1] + ' ' + expD + ', ' + expY;
  const validDays = Math.max(0, Math.floor((Date.UTC(expY, expM - 1, expD, 23, 59, 59) - Date.now()) / 86400000));
  const validSub = validDays === 1 ? '1 day' : validDays + ' days';
  const bpCo = (typeof window !== 'undefined' && window.__bpCompany) || null;
  const leadName = (bpCo && bpCo.lead && bpCo.lead.name) || 'TBD';
  const leadSub = (bpCo && bpCo.lead && bpCo.lead.title) || 'Client Lead';
  const coName = (bpCo && bpCo.name) || brandName();
  // Street (plus any suite) on the first line, then "City, ST ZIP" below; a US
  // country suffix is dropped. Handles comma, middot and newline separators.
  const addrParts = ((bpCo && bpCo.address) || '').split(/\s*[,·\n]\s*/).filter((p) => p && !/^(US|USA|United States)$/i.test(p));
  const addrStreet = addrParts.length > 3 && /^(suite|ste\.?|unit|apt\.?|fl(oor)?\.?|bldg\.?|#)\s*\S/i.test(addrParts[1]) ? 2 : 1;
  const coAddr = addrParts.length > addrStreet + 1
    ? addrParts.slice(0, addrStreet).join(', ') + '\n' + addrParts.slice(addrStreet).join(', ').replace(/, ([A-Z]{2}), (?=[A-Z0-9])/, ', $1 ')
    : addrParts.join(', ');
  return (
    <section id="intro" data-bp-section="intro" style={{
      background: 'var(--uc-black)',
      color: 'var(--uc-paper)',
      padding: 'clamp(48px, 6vw, 88px) clamp(32px, 5vw, 80px) clamp(56px, 7vw, 96px)',
      position: 'relative', overflow: 'hidden',
      minHeight: '78vh',
      display: 'flex', flexDirection: 'column',
      scrollMarginTop: 24
    }}>
      <div aria-hidden="true" style={{
        position: 'absolute', inset: 0, zIndex: 0, pointerEvents: 'none',
        backgroundImage:
          'linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px),' +
          'linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)',
        backgroundSize: '46px 46px',
        backgroundPosition: 'center top',
        WebkitMaskImage: 'linear-gradient(180deg, #000 0%, #000 55%, transparent 100%)',
        maskImage: 'linear-gradient(180deg, #000 0%, #000 55%, transparent 100%)'
      }}/>

      <div style={{ maxWidth: 1080, margin: '0 auto', width: '100%', position: 'relative', zIndex: 1 }}>
        {/* Spec line */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          gap: 24, paddingBottom: 22, borderBottom: '1px solid #1F1F1F',
          fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--uc-stone-500)', letterSpacing: 0
        }}>
          <span style={{ display: 'inline-flex', alignItems: 'center' }}>
            <img src={window.__resources.shopifyBadge} alt="Shopify Platinum Partner" style={{ height: 30, width: 'auto', display: 'block', filter: 'brightness(0) invert(1)' }}/>
          </span>
          <span>BLUEPRINT {bpNum} · PREPARED {bpPrepared} · CONFIDENTIAL</span>
        </div>

        {/* Big title */}
        <div style={{ paddingTop: 'clamp(36px, 5vw, 64px)' }}>
          <div style={{
            fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700,
            letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--uc-stone-500)',
            marginBottom: 18
          }}>Prepared for</div>
          <h1 style={{
            margin: 0,
            fontFamily: 'var(--font-hero)', fontWeight: 700,
            letterSpacing: '-0.05em', lineHeight: 0.86,
            color: 'var(--uc-paper)'
          }}>
            <span className={`uc-rise ${r ? 'in' : ''}`} style={{
              display: 'block', fontSize: 'clamp(56px, 9vw, 156px)'
            }}>{brandName()}&rsquo;s</span>
            <span className={`uc-rise ${r ? 'in' : ''}`} style={{
              display: 'block', fontSize: 'clamp(40px, 6vw, 104px)',
              fontFamily: 'var(--font-serif)', fontWeight: 400,
              letterSpacing: '-0.04em', transitionDelay: '90ms',
              color: 'var(--uc-stone-300)'
            }}>Uncap Blueprint.</span>
          </h1>
        </div>

        {/* Bottom row: callout + contacts */}
        <div style={{
          marginTop: 'clamp(40px, 6vw, 72px)',
          display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)',
          gap: 'clamp(32px, 5vw, 64px)', alignItems: 'end'
        }}>
          {/* Callout */}
          <div style={{
            padding: 'clamp(24px, 3vw, 36px)',
            background: '#0F0F0F', color: 'var(--uc-paper)',
            border: '1px solid #1F1F1F',
            borderRadius: 5, position: 'relative', overflow: 'hidden'
          }}>
            <span aria-hidden="true" style={{
              position: 'absolute', top: 0, left: 0, width: '100%', height: 3,
              background: 'var(--uc-signal)'
            }}/>
            <div style={{
              fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700,
              letterSpacing: '0.16em', textTransform: 'uppercase',
              color: 'var(--uc-signal)', marginBottom: 16
            }}>The callout</div>
            <div style={{
              fontFamily: 'var(--font-serif)', fontWeight: 400,
              fontSize: 'clamp(20px, 2.2vw, 32px)', lineHeight: 1.25,
              letterSpacing: '-0.015em', color: 'var(--uc-paper)', textWrap: 'pretty'
            }}>
              A plan to replatform {brandName()}&rsquo;s commerce operations to Shopify, consolidate
              the tech stack, and build an exceptional experience for growth.
            </div>
          </div>

          {/* Contacts */}
          <div style={{
            display: 'flex', flexDirection: 'column', gap: 0,
            borderTop: '1px solid #1F1F1F'
          }}>
            {[
              { k: 'Prepared by', v: 'Denis Dyli', s: 'CEO & Principal Architect' },
              { k: 'Client lead',  v: leadName,  s: leadSub },
              { k: 'Company', v: coName, s: coAddr },
              { k: 'Valid through', v: validThrough,    s: validSub }
            ].map((c, i) => (
              <div key={i} style={{
                padding: '14px 0', borderBottom: '1px solid #1F1F1F',
                display: 'grid', gridTemplateColumns: 'minmax(0, auto) minmax(0, 1fr)',
                gap: 16, alignItems: 'baseline'
              }}>
                <span style={{
                  fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700,
                  letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--uc-stone-500)',
                  whiteSpace: 'nowrap'
                }}>{c.k}</span>
                <span style={{ textAlign: 'right' }}>
                  <span style={{
                    display: 'block', fontFamily: 'var(--font-display)', fontWeight: 700,
                    fontSize: 15, letterSpacing: '-0.01em', color: 'var(--uc-paper)'
                  }}>{c.v}</span>
                  <span style={{
                    display: 'block', fontFamily: 'var(--font-mono)', fontSize: 11,
                    color: 'var(--uc-stone-500)', marginTop: 2, whiteSpace: 'pre-line'
                  }}>{c.s}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

// ── 01 EXECUTIVE SUMMARY ────────────────────────────────────────────────────
function BPSummary() {
  return (
    <BPSection id="summary" n="01" label="Executive Summary" paper tail="TL;DR">
      <div style={{
        display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr)',
        gap: 'clamp(32px, 5vw, 72px)', alignItems: 'start'
      }}>
        <BPHeadline>
          The short version,{' '}
          <BPSerif>before the detail.</BPSerif>
        </BPHeadline>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <p style={{ margin: 0, fontFamily: 'var(--font-serif)', fontSize: 'clamp(16px, 1.4vw, 20px)', lineHeight: 1.55, color: 'var(--fg-2)' }}>
            {brandName()} is running a capable operation on a stack that no longer keeps up.
            This blueprint lays out how we unify storefront, B2B, and back-office on
            Shopify — in a fixed scope, on a fixed timeline.
          </p>
          <p style={{ margin: 0, fontFamily: 'var(--font-serif)', fontSize: 'clamp(16px, 1.4vw, 20px)', lineHeight: 1.55, color: 'var(--fg-2)' }}>
            The result: one system, lower total cost of ownership, and a revenue engine
            your team can actually run.
          </p>
        </div>
      </div>

      {/* Headline numbers */}
      <div style={{
        marginTop: 'clamp(40px, 5vw, 64px)',
        display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 0,
        borderTop: '1px solid var(--line-1)', borderBottom: '1px solid var(--line-1)'
      }}>
        {[
          { v: '16 weeks', l: 'Estimated timeline to launch on Shopify' },
          { v: 'Unified', l: 'B2B, B2C, POS and content in one system' },
          { v: 'Simplified', l: 'Sidekick-friendly system to self-manage your store' },
          { v: 'Integrated', l: bpSite().erp + ', systems and apps that talk to each other' }
        ].map((s, i) => (
          <div key={i} style={{
            padding: 'clamp(24px, 3vw, 36px)',
            paddingLeft: i > 0 ? 'clamp(20px, 3vw, 36px)' : 0,
            borderLeft: i > 0 ? '1px solid var(--line-1)' : 'none',
            position: 'relative'
          }}>
            <span aria-hidden="true" style={{ position: 'absolute', top: 0, left: i > 0 ? 'clamp(20px, 3vw, 36px)' : 0, width: 16, height: 2, background: 'var(--uc-signal)' }}/>
            <div style={{ fontFamily: 'var(--font-hero)', fontWeight: 800, fontSize: 'clamp(26px, 2.9vw, 46px)', letterSpacing: '-0.05em', whiteSpace: 'nowrap', lineHeight: 0.88, color: 'var(--fg-1)' }}>{s.v}</div>
            <div style={{ marginTop: 12, fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--fg-3)' }}>{s.l}</div>
          </div>
        ))}
      </div>
    </BPSection>
  );
}

// ── 02 WHERE WE ARE ─────────────────────────────────────────────────────────
function BPWhereCell({ it, i }) {
  const [h, setH] = React.useState(false);
  const col2 = i % 2 === 1;
  return (
    <div
      onMouseEnter={() => setH(true)}
      onMouseLeave={() => setH(false)}
      style={{
        position: 'relative',
        padding: 'clamp(26px, 3.4vw, 48px) clamp(8px, 2vw, 40px) clamp(26px, 3.4vw, 44px)',
        paddingLeft: col2 ? 'clamp(24px, 3vw, 48px)' : 0,
        paddingRight: col2 ? 0 : 'clamp(24px, 3vw, 48px)',
        borderBottom: '1px solid var(--line-1)',
        borderLeft: col2 ? '1px solid var(--line-1)' : 'none',
        display: 'flex', flexDirection: 'column', gap: 'clamp(14px, 1.8vw, 22px)'
      }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 14 }}>
        <span style={{
          fontFamily: 'var(--font-serif)', fontWeight: 400, fontStyle: 'italic',
          fontSize: 'clamp(34px, 4.2vw, 64px)', letterSpacing: '-0.03em', lineHeight: 0.9,
          color: h ? 'var(--fg-1)' : 'var(--uc-stone-300)', transition: 'color .3s var(--ease-out)'
        }}>{it.n}</span>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--fg-3)' }}>{it.tag}</span>
      </div>
      <div>
        <div style={{
          fontFamily: 'var(--font-hero)', fontWeight: 700, fontSize: 'clamp(22px, 2.4vw, 34px)',
          letterSpacing: '-0.035em', lineHeight: 1.0, color: 'var(--fg-1)',
          transform: h ? 'translateX(6px)' : 'none', transition: 'transform .3s var(--ease-out)'
        }}>{it.t}</div>
        <div style={{ marginTop: 12, maxWidth: 380, fontFamily: 'var(--font-serif)', fontSize: 'clamp(14px, 1.2vw, 16px)', lineHeight: 1.5, color: 'var(--fg-2)', textWrap: 'pretty' }}>{it.d}</div>
      </div>
      {/* severity meter */}
      <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--fg-3)' }}>Impact if ignored</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontFamily: 'var(--font-mono)', fontSize: 9.5, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--uc-error)' }}>
            <span style={{ width: 6, height: 6, borderRadius: 999, background: 'var(--uc-error)' }}/>{it.impact}
          </span>
        </div>
        <div style={{ position: 'relative', height: 3, background: 'var(--line-1)', borderRadius: 999, overflow: 'hidden' }}>
          <div style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: (h ? it.pct : Math.max(8, it.pct - 22)) + '%', background: 'var(--uc-error)', borderRadius: 999, transition: 'width .6s var(--ease-out)', boxShadow: h ? '0 0 10px -1px rgba(181,50,43,0.55)' : 'none' }}/>
        </div>
      </div>
    </div>
  );
}

function BPWhere() {
  const items = [
    { n: '01', t: 'No online storefront', tag: 'Storefront', impact: 'High', pct: 82, d: 'Customers can\u2019t browse or buy online; every order still runs through reps, phone, or email.' },
    { n: '02', t: 'Outdated experience', tag: 'Storefront', impact: 'High', pct: 82, d: 'Unfriendly shopping experience and no mobile optimization.' },
    { n: '03', t: 'Low optionality', tag: 'Systems', impact: 'Critical', pct: 94, d: 'No easy way to integrate, or to plug in modern commerce tools and solutions.' },
    { n: '04', t: 'No agentic optimisation', tag: 'AI', impact: 'High', pct: 78, d: 'No in-site technical components and integrations with AI discovery platforms.' }
  ];
  return (
    <BPSection id="where" n="02" label="Today" tail="CURRENT STATE">
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)', gap: 'clamp(28px, 5vw, 80px)', alignItems: 'end' }}>
        <BPHeadline size="clamp(40px, 6vw, 96px)">
          Today&rsquo;s stack,{' '}
          <BPSerif>honestly assessed.</BPSerif>
        </BPHeadline>
        <p style={{ margin: 0, maxWidth: 380, fontFamily: 'var(--font-serif)', fontSize: 'clamp(15px, 1.3vw, 18px)', lineHeight: 1.5, color: 'var(--fg-2)', textWrap: 'pretty' }}>
          Four gaps are quietly capping growth. None are unusual for a business this size &mdash; and every one is fixable on Shopify.
        </p>
      </div>

      <div style={{ marginTop: 'clamp(30px, 4vw, 56px)', borderTop: '1px solid var(--line-1)', display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
        {items.map((it, i) => <BPWhereCell key={it.n} it={it} i={i}/>)}
      </div>
    </BPSection>
  );
}

// ── 03 OBJECTIVES ───────────────────────────────────────────────────────────
function BPObjectives() {
  const items = [
    { n: '01', t: 'Seamless replatforming', d: 'Uncap owns the project end to end. Keep what works, built for growth.', metric: 'Zero',   unit: 'disruption',       tag: 'Migration' },
    { n: '02', t: 'Unified Commerce',   d: 'One platform for storefront, B2B, and back-office. No reconciling.',           metric: 'One',    unit: 'system of record', tag: 'Revenue' },
    { n: '03', t: 'Self-managed systems', d: 'Fewer tools, one partner. Retire the legacy stack and its renewals.',          metric: 'Lower',  unit: 'total cost',       tag: 'Finance' },
    { n: '04', t: 'Built-in growth engine', d: 'Conversion, AOV and retention engineered in, not bolted on.',                  metric: 'Higher', unit: 'AOV + LTV',        tag: 'Growth' },
    { n: '05', t: 'Native automation',         d: 'Automate the robot work and free the team to focus on what grows the business.',     metric: 'Faster', unit: 'daily ops',        tag: 'Operations' }
  ];
  return (
    <BPSection id="objectives" n="03" label="Objectives" paper tail="WHAT SUCCESS LOOKS LIKE">
      {/* Mega headline + intro — Disciplines two-column header */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)',
        gap: 'clamp(28px, 5vw, 80px)', alignItems: 'end'
      }}>
        <BPHeadline size="clamp(40px, 6vw, 96px)">
          Five outcomes{' '}
          <BPSerif>we&rsquo;re aiming at.</BPSerif>
        </BPHeadline>
        <p style={{
          margin: 0, maxWidth: 380,
          fontFamily: 'var(--font-serif)', fontSize: 'clamp(15px, 1.3vw, 18px)',
          lineHeight: 1.5, color: 'var(--fg-2)', textWrap: 'pretty'
        }}>
          Every decision in this build ladders up to one of five outcomes. This is the
          scoreboard we&rsquo;ll measure the work against.
        </p>
      </div>

      {/* Outcome ladder */}
      <div style={{
        marginTop: 'clamp(32px, 4vw, 56px)',
        display: 'flex', flexDirection: 'column',
        borderTop: '1px solid var(--line-1)'
      }}>
        {items.map(it => <BPLadderRow key={it.n} it={it}/>)}
      </div>
    </BPSection>
  );
}

// ── 04 RECOMMENDED APPROACH ────────────────────────────────────────────────
function BPApproach() {
  // What success looks like: the four measures we build toward, each proven
  // by a client who reached it on Shopify with Uncap.
  const wins = [
    { m: 'YoY', full: 'Year-over-year growth', dir: '↑', d: 'Vosges Chocolate grew over 40% year over year after migrating to Shopify.', c: 'Vosges Chocolate' },
    { m: 'TCO', full: 'Total cost of ownership', dir: '↓', d: 'Canon Medical reduced their technical debt by 83% after migrating to Shopify.', c: 'Canon Medical' },
    { m: 'AOV', full: 'Average order value', dir: '↑', d: 'Kooks Headers increased their AOV by 22% after launching on Shopify.', c: 'Kooks Headers' },
    { m: 'B2B', full: 'B2B self-serve adoption', dir: '↑', d: 'WeldingStore increased their B2B self-serve adoption by 85%.', c: 'WeldingStore' }
  ];
  return (
    <BPSection id="approach" n="04" label="What Success Looks Like" dark tail="THE PROOF">
      <BPHeadline dark>
        What success{' '}
        <span style={{ fontFamily: 'var(--font-serif)', fontWeight: 400, color: 'var(--uc-stone-300)' }}>looks like.</span>
      </BPHeadline>
      <p style={{ marginTop: 'clamp(16px, 2vw, 22px)', maxWidth: 620, fontFamily: 'var(--font-serif)', fontSize: 'clamp(15px, 1.3vw, 18px)', lineHeight: 1.5, color: 'var(--uc-stone-300)' }}>
        The outcomes we build toward, measured on stores that made the same move to Shopify with Uncap.
      </p>
      <div style={{
        marginTop: 'clamp(28px, 3.5vw, 48px)',
        display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16
      }}>
        {wins.map((w, i) => (
          <div key={i} style={{
            background: '#0F0F0F', border: '1px solid #1F1F1F', borderRadius: 5,
            padding: 'clamp(20px, 2.4vw, 28px)', display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', color: 'var(--uc-signal)' }}>{String(i + 1).padStart(2, '0')}</span>
              <span style={{ width: 8, height: 8, borderRadius: 999, background: 'var(--uc-signal)', flexShrink: 0 }}/>
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, fontFamily: 'var(--font-hero)', fontWeight: 800, fontSize: 'clamp(26px, 2.6vw, 38px)', letterSpacing: '-0.04em', lineHeight: 1, color: 'var(--uc-paper)' }}>
                <span style={{ fontSize: '0.7em', color: 'var(--uc-signal)', flexShrink: 0 }}>{w.dir}</span><span style={{ minWidth: 0 }}>{w.m}</span>
              </div>
              <div style={{ marginTop: 8, fontFamily: 'var(--font-mono)', fontSize: 10.5, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--uc-stone-500)' }}>{w.full}</div>
            </div>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: 14.5, lineHeight: 1.5, color: 'var(--uc-stone-300)', textWrap: 'pretty' }}>{w.d}</div>
            <div style={{ marginTop: 'auto', paddingTop: 14, borderTop: '1px solid #1F1F1F', fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.04em', color: 'var(--uc-stone-500)' }}>{w.c}</div>
          </div>
        ))}
      </div>
    </BPSection>
  );
}

// ── Practice-ladder row, matching the Work page "Disciplines" section. ──────
function BPLadderRow({ it }) {
  const [hover, setHover] = React.useState(false);
  return (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        padding: 'clamp(22px, 2.4vw, 30px) 14px',
        margin: '0 -14px',
        borderBottom: '1px solid var(--line-1)',
        color: 'var(--fg-1)',
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 52px) minmax(0, 2fr) minmax(0, 1.1fr) minmax(0, auto)',
        gap: 'clamp(16px, 2vw, 32px)', alignItems: 'center',
        position: 'relative',
        background: hover ? 'rgba(10,10,10,0.045)' : 'transparent',
        transition: 'background .2s var(--ease-out)'
      }}>
      {/* Lime accent bar — base tick at top, grows full-height on hover */}
      <span aria-hidden="true" style={{
        position: 'absolute', top: 0, left: 0,
        width: hover ? 3 : 18,
        height: hover ? '100%' : 2,
        background: 'var(--uc-signal)',
        transition: 'width .25s var(--ease-out), height .35s var(--ease-out)'
      }}/>

      <span style={{
        fontFamily: 'var(--font-mono)', fontSize: 13,
        color: hover ? 'var(--fg-1)' : 'var(--fg-3)',
        transition: 'color .15s var(--ease-out)'
      }}>{it.n}</span>

      <span style={{
        fontFamily: 'var(--font-hero)', fontWeight: 700,
        fontSize: 'clamp(26px, 3vw, 48px)',
        letterSpacing: '-0.035em', lineHeight: 1.0,
        color: 'var(--fg-1)',
        transform: hover ? 'translateX(6px)' : 'none',
        transition: 'transform .25s var(--ease-out)'
      }}>{it.t}</span>

      <span style={{
        fontFamily: 'var(--font-serif)', fontSize: 14,
        color: 'var(--fg-2)', lineHeight: 1.45, textWrap: 'pretty'
      }}>{it.d}</span>

      <span style={{
        display: 'flex', alignItems: 'center',
        justifyContent: 'flex-end'
      }}>
        {it.tag && (
          <span style={{
            padding: '4px 9px',
            background: hover ? 'var(--uc-signal)' : 'var(--uc-bone)',
            border: '1px solid ' + (hover ? 'var(--uc-signal)' : 'var(--line-1)'),
            borderRadius: 3,
            fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700,
            letterSpacing: '0.08em', textTransform: 'uppercase',
            color: 'var(--fg-1)', whiteSpace: 'nowrap',
            transition: 'background .2s var(--ease-out), border-color .2s var(--ease-out)'
          }}>{it.tag}</span>
        )}
      </span>
    </div>
  );
}

// One layer in the build "stack".
function BPBuildLayer({ L }) {
  const [hover, setHover] = React.useState(false);
  const base = L.kind === 'base';
  const fg = base ? 'var(--uc-paper)' : 'var(--fg-1)';
  const sub = base ? 'var(--uc-stone-300)' : 'var(--fg-2)';
  const faint = base ? 'var(--uc-stone-500)' : 'var(--fg-3)';
  const edge = base ? 'var(--uc-black)' : 'var(--line-2)';
  return (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        position: 'relative',
        gridColumn: base ? '1 / -1' : 'auto',
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 44px) minmax(0, 1fr)',
        gap: 'clamp(12px, 1.4vw, 20px)', alignItems: 'center',
        padding: 'clamp(18px, 2vw, 24px) clamp(20px, 2.2vw, 28px)',
        background: base ? 'var(--uc-black)' : 'var(--uc-paper)',
        color: fg,
        border: '1px solid ' + edge,
        borderRadius: 6,
        transform: hover ? 'translateX(4px)' : 'none',
        transition: 'transform .22s var(--ease-out)'
      }}>
      {/* lime structural tick on the left edge */}
      <span aria-hidden="true" style={{
        position: 'absolute', left: -1, top: 10, bottom: 10, width: 3,
        borderRadius: 3, background: 'var(--uc-signal)',
        transform: hover ? 'scaleY(1)' : 'scaleY(0.4)',
        transformOrigin: 'center',
        transition: 'transform .25s var(--ease-out)'
      }}/>

      {/* layer code */}
      <span style={{
        fontFamily: 'var(--font-mono)', fontSize: 16, fontWeight: 700,
        color: base ? 'var(--uc-signal)' : 'var(--fg-3)'
      }}>{L.code}</span>

      {/* name + brief */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
        <span style={{
          fontFamily: 'var(--font-hero)', fontWeight: 700,
          fontSize: 'clamp(21px, 2.2vw, 30px)', letterSpacing: '-0.03em',
          lineHeight: 1.0, color: fg
        }}>{L.t}</span>
        <span style={{
          fontFamily: 'var(--font-serif)', fontSize: 14, lineHeight: 1.45,
          color: sub, textWrap: 'pretty',
          display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
          overflow: 'hidden', minHeight: '2.9em'
        }}>{L.d}</span>
      </div>
    </div>
  );
}

function BPScope() {
  const layers = [
    { code: '01', t: 'Commerce Strategy', d: 'Ecommerce optimization, proven best practices, and a clear, strategic plan of execution.' },
    { code: '02', t: 'Experience Design', d: 'Tailored, conversion-led UX/UI design for the whole customer journey, on web and mobile.' },
    { code: '03', t: 'Solution Architecture', d: 'A future-proof tech stack, systems, and integrations, engineered for scale and security.' },
    { code: '04', t: 'B2B Enablement',    d: 'Company profiles, catalogs, price lists, payment terms, and a seamless self-serve portal.' },
    { code: '05', t: 'ERP Integration',   d: 'Real-time, two-way ERP sync of orders, customers, and inventory, native to Shopify Advanced.' },
    { code: '06', t: 'Data Migration',    d: 'Products, customers, order history, and SEO redirects, migrated securely with zero loss.' },
    { code: '07', t: 'Launch & Hypercare Support',  d: 'Rigorous QA, a proven go-live runbook, and 30 days of dedicated post-launch hypercare.', kind: 'base' }
  ];
  return (
    <BPSection id="scope" n="05" label="Scope of Work" tail="THE SYSTEM">
      <div style={{ maxWidth: 720 }}>
        <BPHeadline>
          What&rsquo;s in{' '}
          <BPSerif>the build.</BPSerif>
        </BPHeadline>
        <p style={{
          marginTop: 'clamp(18px, 2.2vw, 26px)', maxWidth: 600,
          fontFamily: 'var(--font-serif)', fontSize: 'clamp(15px, 1.3vw, 18px)',
          lineHeight: 1.55, color: 'var(--fg-2)', textWrap: 'pretty'
        }}>
          Seven workstreams, stacked into one Shopify Advanced system — from the storefront
          down to the platform it ships on.
        </p>
      </div>

      {/* The build, drawn as a stack */}
      <div style={{
        marginTop: 'clamp(30px, 4vw, 52px)',
        display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10
      }}>
        {layers.map(L => <BPBuildLayer key={L.code} L={L}/>)}
      </div>
    </BPSection>
  );
}

// ── 06 DELIVERY ─────────────────────────────────────────────────────────────
const BP_GRID = 'minmax(0, 32px) minmax(0, 244px) minmax(0, 1fr) minmax(0, 58px)';
const BP_WEEKS = 16;
const BP_GAP = 'clamp(12px, 1.6vw, 22px)';
// faint week gridlines across the chart column
const BP_GRIDLINES = 'repeating-linear-gradient(90deg, var(--line-1) 0, var(--line-1) 1px, transparent 1px, transparent calc(100% / ' + BP_WEEKS + '))';

function BPGanttRow({ task }) {
  const [h, setH] = React.useState(false);
  const left = ((task.s - 1) / BP_WEEKS) * 100;
  const width = ((task.e - task.s + 1) / BP_WEEKS) * 100;
  return (
    <div
      onMouseEnter={() => setH(true)}
      onMouseLeave={() => setH(false)}
      style={{
        display: 'grid', gridTemplateColumns: BP_GRID, gap: BP_GAP, alignItems: 'center',
        padding: 'clamp(11px, 1.3vw, 16px) 0', borderTop: '1px solid var(--line-1)', position: 'relative'
      }}>
      {/* hover lime edge */}
      <span aria-hidden="true" style={{
        position: 'absolute', left: -16, top: -1, height: 'calc(100% + 1px)', width: 2,
        background: 'var(--uc-signal)', transform: h ? 'scaleY(1)' : 'scaleY(0)', transformOrigin: 'top',
        transition: 'transform .25s var(--ease-out)'
      }}/>
      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--fg-3)' }}>{task.n}</span>
      <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
        <span style={{
          fontFamily: 'var(--font-hero)', fontWeight: 700, fontSize: 'clamp(14px, 1.3vw, 18px)',
          letterSpacing: '-0.025em', color: 'var(--fg-1)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
        }}>{task.t}</span>
        <span style={{
          fontFamily: 'var(--font-mono)', fontSize: 9, fontWeight: 700, letterSpacing: '0.08em',
          textTransform: 'uppercase', color: 'var(--fg-3)'
        }}>{task.tag}</span>
      </div>
      {/* chart cell */}
      <div style={{ position: 'relative', height: 22, backgroundImage: BP_GRIDLINES }}>
        <div style={{
          position: 'absolute', top: '50%', transform: 'translateY(-50%)',
          left: left + '%', width: width + '%', height: 14, borderRadius: 4,
          background: 'var(--uc-black)', overflow: 'hidden',
          boxShadow: h ? '0 0 0 2px var(--uc-signal)' : 'none', transition: 'box-shadow .2s var(--ease-out)'
        }}>
          <span style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, background: 'var(--uc-signal)' }}/>
        </div>
      </div>
      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--fg-3)', textAlign: 'right', whiteSpace: 'nowrap' }}>{task.range}</span>
    </div>
  );
}

function BPGantt() {
  const groups = [
    { name: 'Foundation', range: 'WK 01–06', tasks: [
      { n: '01', t: 'Onboarding & Kickoff',       tag: 'Setup',    s: 1, e: 2,  range: 'W1–2' },
      { n: '02', t: 'Deep Dive Workshops',        tag: 'Strategy · Solutions · Design',   s: 1, e: 3,  range: 'W1–3' },
      { n: '03', t: 'Experience Design',  tag: 'UX/UI Design · Web · Mobile',   s: 3, e: 5,  range: 'W3–5' },
      { n: '04', t: 'Approval',                   tag: 'Tech Stack Review & Design Sign-off', s: 5, e: 6,  range: 'W5–6' }
    ] },
    { name: 'Production', range: 'WK 06–14', tasks: [
      { n: '05', t: 'Development',                tag: 'Build',    s: 6,  e: 12, range: 'W6–12' },
      { n: '06', t: 'Data Migration',             tag: 'Migrate',  s: 9,  e: 12, range: 'W9–12' },
      { n: '07', t: 'Integration',                tag: 'Connect',  s: 9,  e: 13, range: 'W9–13' },
      { n: '08', t: 'QA & Testing',               tag: 'Verify',   s: 12, e: 14, range: 'W12–14' }
    ] },
    { name: 'Audit', range: 'WK 14–16', tasks: [
      { n: '09', t: 'Client UAT',                 tag: 'Go-live',  s: 14, e: 16, range: 'W14–16' }
    ] }
  ];
  return (
    <div style={{ marginTop: 'clamp(32px, 4vw, 48px)' }}>
      {/* week scale aligned over chart column */}
      <div style={{ display: 'grid', gridTemplateColumns: BP_GRID, gap: BP_GAP, alignItems: 'center', paddingBottom: 9 }}>
        <span/>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--fg-3)' }}>Workstream</span>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0 1px' }}>
          {Array.from({ length: BP_WEEKS }).map((_, i) => (
            <span key={i} style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'var(--fg-3)', opacity: (i % 2 === 0) ? 0.9 : 0.4 }}>{String(i + 1).padStart(2, '0')}</span>
          ))}
        </div>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--fg-3)', textAlign: 'right' }}>Span</span>
      </div>

      {groups.map((g, gi) => (
        <div key={g.name} style={{ marginTop: gi === 0 ? 0 : 'clamp(16px, 1.8vw, 26px)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, paddingBottom: 4 }}>
            <span aria-hidden="true" style={{ width: 16, height: 2, background: 'var(--uc-signal)', flexShrink: 0 }}/>
            <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(13px, 1.2vw, 16px)', letterSpacing: '0.02em', textTransform: 'uppercase', color: 'var(--fg-1)', whiteSpace: 'nowrap' }}>{g.name}</span>
            <span style={{ flex: 1, height: 1, background: 'var(--line-1)' }}/>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', color: 'var(--fg-3)', whiteSpace: 'nowrap' }}>{g.range}</span>
          </div>
          {g.tasks.map(task => <BPGanttRow key={task.n} task={task}/>)}
        </div>
      ))}

      <div style={{
        marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--line-2)',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--fg-3)'
      }}>
        <span>WK 01 → WK 16 · ~4 Months</span>
        <span>Overlapping phases · single team</span>
      </div>
    </div>
  );
}

// ── 06 PERFORMANCE DESIGN ───────────────────────────────────────────────────
// Mini faux-UI graphics for each KPI group.
// Wireframe logo: the company logo uploaded in the GO app, else the wordmark.
// Colors in these frames come from the profile palette (--co-prime / --co-accent).
function CoLogo({ h }) {
  const co = window.__bpCompany;
  if (co && co.logoUrl) return <img src={co.logoUrl} alt={brandName()} style={{ height: h, width: 'auto', maxWidth: h * 7, display: 'block', objectFit: 'contain' }}/>;
  return <BrandMark fontSize={Math.round(h * 0.9)} dotColor="var(--co-accent)"/>;
}
function GfxChrome({ children }) {
  return (
    <div style={{ background: 'var(--uc-paper)', border: '1px solid var(--line-1)', borderRadius: 5, overflow: 'hidden' }}>
      <div style={{ background:'var(--uc-black)', color:'var(--uc-paper)', textAlign:'center', padding:'4px 0', fontFamily:'var(--font-mono)', fontSize:7, fontWeight:700, letterSpacing:'0.12em' }}>{bpSite().announcement}</div>
      <div style={{ display:'flex', alignItems:'center', gap:12, padding:'9px 14px', borderBottom:'1px solid var(--line-1)' }}>
        <CoLogo h={15}/>
        <div style={{ display:'flex', gap:11, marginLeft:6 }}>{bpSite().nav.slice(0, 4).map((x,i)=>(<span key={x} style={{ fontFamily:'var(--font-mono)', fontSize:8.5, fontWeight:700, letterSpacing:'0.04em', color:i===0?'var(--fg-1)':'var(--fg-3)' }}>{x}</span>))}</div>
        <div style={{ marginLeft:'auto', display:'flex', alignItems:'center', gap:8 }}>
          <span style={{ fontFamily:'var(--font-mono)', fontSize:8, color:'var(--fg-3)' }}>Search…</span>
          <span style={{ fontFamily:'var(--font-mono)', fontSize:8, fontWeight:700, color:'var(--uc-paper)', background:'var(--co-prime)', padding:'3px 8px', borderRadius:3 }}>Cart 2</span>
        </div>
      </div>
      {children}
    </div>
  );
}
function GfxMegaNav() {
  const cols = [
    ...bpSite().mega,
    { h: 'Featured', items: bpSite().featured }
  ];
  return (
    <GfxChrome>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4, 1fr)', gap:1, background:'var(--line-1)' }}>
        {cols.map((c,ci)=>(
          <div key={ci} style={{ background:'var(--uc-paper)', padding:'12px 13px 16px', display:'flex', flexDirection:'column', gap:7 }}>
            <div style={{ fontFamily:'var(--font-mono)', fontSize:8, fontWeight:700, letterSpacing:'0.1em', textTransform:'uppercase', color: ci===3?'var(--uc-black)':'var(--fg-3)' }}>{c.h}</div>
            {c.items.map((it,ri)=>(<span key={ri} style={{ fontFamily:'var(--font-display)', fontWeight:ci===3&&ri===0?700:500, fontSize:10.5, letterSpacing:'-0.01em', color: ci===0&&ri===0?'var(--uc-black)':'var(--fg-2)', display:'flex', alignItems:'center', gap:5 }}>{ci===0&&ri===0 && <span style={{ width:14, height:3, background:'var(--co-prime)' }}/>}{it}</span>))}
          </div>
        ))}
      </div>
    </GfxChrome>
  );
}
function GfxCollection() {
  const tile = ['#F2A33C','color-mix(in srgb, var(--co-prime) 60%, #fff)','#7BB661','#7C6FB0','#E9B44C','#E8C87E'];
  const tag = ['BULK',null,'NEW',null,'PRO',null];
  const prods = [0,1,2,3,4,5].map((i) => [P(i).name, P(i).price, P(i).price === 'Quote' ? '' : '/ea', tile[i], tag[i], ['4.8','4.6','4.9','4.7','4.9','4.5'][i], ['212','158','64','309','47','521'][i]]);
  const m0 = bpSite().mega[0], br = bpSite().brands;
  const tc = (w) => w.charAt(0) + w.slice(1).toLowerCase();
  const facets = [
    { h: 'Category', items: [...m0.items, bpSite().mega[1].items[0]].map((l, i) => [l, i === 0]) },
    { h: 'Brand', items: br.slice(0, 3).map((b, i) => [tc(b), i === 0]) },
    { h: 'Availability', items: [['In stock', true],['Ships today', false],['Made to order', false]] }
  ];
  return (
    <div style={{ background:'var(--uc-paper)', border:'1px solid var(--line-1)', borderRadius:5, overflow:'hidden' }}>
      {/* chrome */}
      <div style={{ background:'var(--uc-black)', color:'var(--uc-paper)', textAlign:'center', padding:'4px 0', fontFamily:'var(--font-mono)', fontSize:7, fontWeight:700, letterSpacing:'0.12em' }}>{bpSite().announcement}</div>
      <div style={{ display:'flex', alignItems:'center', gap:11, padding:'8px 14px', borderBottom:'1px solid var(--line-1)' }}>
        <CoLogo h={13}/>
        <div style={{ display:'flex', gap:9, marginLeft:4, minWidth:0, overflow:'hidden' }}>{bpSite().nav.slice(0, 4).map((x,i)=>(<span key={x} style={{ whiteSpace:'nowrap', fontFamily:'var(--font-mono)', fontSize:7.5, fontWeight:700, color:i===1?'var(--fg-1)':'var(--fg-3)' }}>{x}</span>))}</div>
        <span style={{ marginLeft:'auto', display:'flex', alignItems:'center', gap:7, flexShrink:0 }}>
          <span style={{ width:110, height:18, borderRadius:999, border:'1px solid var(--line-2)', display:'flex', alignItems:'center', gap:4, padding:'0 9px', fontFamily:'var(--font-mono)', fontSize:7, color:'var(--fg-3)', whiteSpace:'nowrap', overflow:'hidden' }}><span style={{ fontSize:8 }}>⌕</span>Search products…</span>
          <span style={{ fontFamily:'var(--font-mono)', fontSize:7.5, fontWeight:700, color:'var(--uc-paper)', background:'var(--co-prime)', padding:'3px 8px', borderRadius:3 }}>Cart 0</span>
        </span>
      </div>

      {/* breadcrumb + title + sort */}
      <div style={{ padding:'11px 14px 9px', display:'flex', alignItems:'flex-end', justifyContent:'space-between', gap:10 }}>
        <div style={{ display:'flex', flexDirection:'column', gap:3 }}>
          <span style={{ fontFamily:'var(--font-mono)', fontSize:7, letterSpacing:'0.1em', color:'var(--fg-3)' }}>HOME / {bpSite().mega[0].h.toUpperCase()}</span>
          <span style={{ fontFamily:'var(--font-hero)', fontWeight:700, fontSize:19, letterSpacing:'-0.035em', color:'var(--fg-1)' }}>{bpSite().mega[0].items[0]}</span>
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:6 }}>
          <span style={{ fontFamily:'var(--font-mono)', fontSize:7, color:'var(--fg-3)' }}>1,284 results</span>
          <span style={{ fontFamily:'var(--font-mono)', fontSize:7, fontWeight:700, color:'var(--fg-1)', border:'1px solid var(--line-2)', borderRadius:3, padding:'3px 7px' }}>Sort: Best ▾</span>
        </div>
      </div>

      {/* applied filter chips */}
      <div style={{ padding:'0 14px 10px', display:'flex', gap:5, flexWrap:'wrap', alignItems:'center' }}>
        {[bpSite().mega[0].items[0] + ' ✕', tc(bpSite().brands[0]) + ' ✕', 'In stock ✕'].map((c,i)=>(<span key={i} style={{ fontFamily:'var(--font-mono)', fontSize:7, fontWeight:700, color:'var(--fg-1)', background:'var(--uc-bone)', border:'1px solid var(--line-2)', borderRadius:999, padding:'2px 8px' }}>{c}</span>))}
        <span style={{ fontFamily:'var(--font-mono)', fontSize:7, color:'var(--co-accent)', fontWeight:700 }}>Clear all</span>
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'104px minmax(0,1fr)', borderTop:'1px solid var(--line-1)' }}>
        {/* faceted sidebar */}
        <div style={{ borderRight:'1px solid var(--line-1)', background:'var(--uc-bone)', padding:'11px 10px', display:'flex', flexDirection:'column', gap:11 }}>
          {facets.map((f,fi)=>(
            <div key={fi} style={{ display:'flex', flexDirection:'column', gap:6 }}>
              <div style={{ fontFamily:'var(--font-mono)', fontSize:7, fontWeight:700, letterSpacing:'0.1em', color:'var(--fg-3)' }}>{f.h.toUpperCase()}</div>
              {f.items.map(([l,on],i)=>(<div key={i} style={{ display:'flex', gap:6, alignItems:'center' }}><span style={{ width:9,height:9,borderRadius:2, background:on?'var(--uc-black)':'var(--uc-paper)', border:'1px solid var(--line-2)', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>{on && <svg width="6" height="6" viewBox="0 0 12 12" fill="none"><path d="M2 6 L5 9 L10 3" stroke="var(--uc-paper)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/></svg>}</span><span style={{ fontFamily:'var(--font-mono)', fontSize:7.5, color:on?'var(--fg-1)':'var(--fg-3)', fontWeight:on?700:400 }}>{l}</span></div>))}
            </div>
          ))}
          <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
            <div style={{ fontFamily:'var(--font-mono)', fontSize:7, fontWeight:700, letterSpacing:'0.1em', color:'var(--fg-3)' }}>PRICE</div>
            <div style={{ height:3, background:'var(--line-1)', borderRadius:2, position:'relative' }}><span style={{ position:'absolute', left:'15%', right:'35%', top:0, bottom:0, background:'var(--uc-black)', borderRadius:2 }}/><span style={{ position:'absolute', left:'15%', top:'50%', transform:'translate(-50%,-50%)', width:7, height:7, borderRadius:999, background:'var(--uc-paper)', border:'1.5px solid var(--uc-black)' }}/><span style={{ position:'absolute', left:'65%', top:'50%', transform:'translate(-50%,-50%)', width:7, height:7, borderRadius:999, background:'var(--uc-paper)', border:'1.5px solid var(--uc-black)' }}/></div>
            <div style={{ display:'flex', justifyContent:'space-between', fontFamily:'var(--font-mono)', fontSize:6.5, color:'var(--fg-3)' }}><span>$3</span><span>$90</span></div>
          </div>
        </div>

        {/* product grid */}
        <div style={{ padding:10, display:'grid', gridTemplateColumns:'repeat(3, minmax(0,1fr))', gap:8 }}>
          {prods.map((p,i)=>(
            <div key={i} style={{ border:'1px solid var(--line-1)', borderRadius:3, padding:6, display:'flex', flexDirection:'column', gap:4, background:'var(--uc-paper)' }}>
              <div style={{ aspectRatio:'1/1', background:`linear-gradient(140deg, ${p[3]}, var(--uc-bone))`, borderRadius:2, position:'relative' }}>
                {p[4] && <span style={{ position:'absolute', top:4, left:4, padding:'1px 5px', background:p[4]==='NEW'?'var(--co-accent)':(p[4]==='PRO'?'var(--uc-black)':'var(--co-prime)'), color:'#fff', borderRadius:2, fontFamily:'var(--font-mono)', fontSize:5.5, fontWeight:800 }}>{p[4]}</span>}
                <span style={{ position:'absolute', bottom:4, right:4, width:15, height:15, borderRadius:999, background:'var(--uc-paper)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:9, color:'var(--fg-1)', boxShadow:'0 1px 3px rgba(0,0,0,0.18)' }}>＋</span>
              </div>
              <span style={{ fontFamily:'var(--font-display)', fontWeight:700, fontSize:8.5, letterSpacing:'-0.01em', color:'var(--fg-1)', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{p[0]}</span>
              <div style={{ display:'flex', alignItems:'center', gap:3 }}><span style={{ fontFamily:'var(--font-mono)', fontSize:6, color:'var(--co-accent)' }}>★★★★★</span><span style={{ fontFamily:'var(--font-mono)', fontSize:6, color:'var(--fg-3)' }}>{p[5]} ({p[6]})</span></div>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline' }}><span style={{ fontFamily:'var(--font-mono)', fontSize:9, fontWeight:700, color:'var(--fg-1)' }}>{p[1]}</span><span style={{ fontFamily:'var(--font-mono)', fontSize:6, color:'var(--fg-3)' }}>{p[2]}</span></div>
              <span style={{ fontFamily:'var(--font-mono)', fontSize:6, fontWeight:700, color:'var(--co-prime)' }}>Account price ✓</span>
            </div>
          ))}
        </div>
      </div>

      {/* pagination */}
      <div style={{ padding:'9px 14px', borderTop:'1px solid var(--line-1)', display:'flex', alignItems:'center', justifyContent:'center', gap:5 }}>
        {['‹','1','2','3','…','42','›'].map((n,i)=>(<span key={i} style={{ minWidth:15, textAlign:'center', fontFamily:'var(--font-mono)', fontSize:7.5, fontWeight:700, color:n==='1'?'var(--uc-paper)':'var(--fg-2)', background:n==='1'?'var(--uc-black)':'transparent', borderRadius:2, padding:'2px 4px' }}>{n}</span>))}
      </div>
    </div>
  );
}
function GfxCart() {
  const lines=[[P(0).name,'12+','$31.20','$374'],[P(1).name,'4+','$39.00','$156'],[P(2).name,'5+','$20.00','$100']];
  const grid=[0,1,2,3,4,5].map((i) => [P(i).name, P(i).price, ['#E8C87E','#F2A33C','#7BB661','#7C6FB0','#E9B44C','color-mix(in srgb, var(--co-prime) 60%, #fff)'][i], i === 0 ? 'BULK' : (i === 2 ? 'NEW' : null)]);
  return (
    <div style={{ position:'relative', background:'var(--uc-paper)', border:'1px solid var(--line-1)', borderRadius:5, overflow:'hidden' }}>
      {/* Full CATEGORY page behind */}
      <div>
        <div style={{ background:'var(--uc-black)', color:'var(--uc-paper)', textAlign:'center', padding:'4px 0', fontFamily:'var(--font-mono)', fontSize:7, fontWeight:700, letterSpacing:'0.12em' }}>{bpSite().announcement}</div>
        <div style={{ display:'flex', alignItems:'center', gap:11, padding:'8px 14px', borderBottom:'1px solid var(--line-1)' }}>
          <CoLogo h={13}/>
          <div style={{ display:'flex', gap:9, marginLeft:4 }}>{bpSite().nav.slice(0, 4).map((x,i)=>(<span key={x} style={{ fontFamily:'var(--font-mono)', fontSize:7.5, fontWeight:700, color:i===0?'var(--fg-1)':'var(--fg-3)' }}>{x}</span>))}</div>
          <span style={{ marginLeft:'auto', fontFamily:'var(--font-mono)', fontSize:7.5, fontWeight:700, color:'var(--uc-paper)', background:'var(--co-prime)', padding:'3px 8px', borderRadius:3 }}>Cart 3</span>
        </div>
        {/* category title + breadcrumb */}
        <div style={{ padding:'11px 14px 9px', display:'flex', alignItems:'baseline', justifyContent:'space-between' }}>
          <div style={{ display:'flex', flexDirection:'column', gap:3 }}>
            <span style={{ fontFamily:'var(--font-mono)', fontSize:7, letterSpacing:'0.1em', color:'var(--fg-3)' }}>HOME / {bpSite().mega[0].h.toUpperCase()}</span>
            <span style={{ fontFamily:'var(--font-hero)', fontWeight:700, fontSize:19, letterSpacing:'-0.035em', color:'var(--fg-1)' }}>{bpSite().mega[0].h}</span>
          </div>
          <span style={{ fontFamily:'var(--font-mono)', fontSize:7.5, color:'var(--fg-3)' }}>48 products · Sort ▾</span>
        </div>
        {/* filter chips */}
        <div style={{ display:'flex', gap:6, padding:'0 14px 11px' }}>{[...bpSite().mega[0].items.slice(0, 3), 'In stock'].map((f,i)=>(<span key={f} style={{ padding:'3px 9px', borderRadius:999, border:'1px solid', borderColor:i===0?'var(--uc-black)':'var(--line-1)', background:i===0?'var(--uc-black)':'transparent', color:i===0?'var(--uc-paper)':'var(--fg-2)', fontFamily:'var(--font-mono)', fontSize:7, fontWeight:700 }}>{f}</span>))}</div>
        {/* product grid */}
        <div style={{ padding:'0 14px 14px', display:'grid', gridTemplateColumns:'repeat(3, 1fr)', gap:9 }}>
          {grid.map((p,i)=>(
            <div key={i} style={{ display:'flex', flexDirection:'column', gap:5 }}>
              <div style={{ aspectRatio:'1/1', borderRadius:3, background:`linear-gradient(140deg, ${p[2]}, var(--uc-bone))`, position:'relative' }}>{p[3] && <span style={{ position:'absolute', top:5, left:5, padding:'1px 6px', background:p[3]==='BEST'?'var(--co-prime)':'var(--co-accent)', color:'#fff', borderRadius:2, fontFamily:'var(--font-mono)', fontSize:5.5, fontWeight:800 }}>{p[3]}</span>}<span style={{ position:'absolute', bottom:5, right:5, width:16, height:16, borderRadius:999, background:'var(--uc-paper)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:10, color:'var(--fg-1)' }}>＋</span></div>
              <span style={{ fontFamily:'var(--font-display)', fontWeight:700, fontSize:8.5, letterSpacing:'-0.01em', color:'var(--fg-1)' }}>{p[0]}</span>
              <span style={{ fontFamily:'var(--font-mono)', fontSize:8, fontWeight:700, color:'var(--fg-1)' }}>{p[1]}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Dim scrim */}
      <div aria-hidden="true" style={{ position:'absolute', inset:0, background:'rgba(10,10,10,0.42)' }}/>

      {/* Cart drawer — floating, with margin on top/bottom/side */}
      <div style={{
        position:'absolute', top:14, right:14, bottom:14, width:'54%',
        background:'var(--uc-paper)', border:'1px solid var(--line-2)', borderRadius:6,
        boxShadow:'0 18px 40px -16px rgba(10,10,10,0.5)',
        display:'flex', flexDirection:'column', overflow:'hidden'
      }}>
        {/* header */}
        <div style={{ padding:'9px 13px', borderBottom:'1px solid var(--line-1)', background:'var(--uc-bone)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <span style={{ fontFamily:'var(--font-display)', fontWeight:700, fontSize:12 }}>Your cart</span>
          <span style={{ fontFamily:'var(--font-mono)', fontSize:8.5, color:'var(--fg-3)' }}>3 ITEMS · ✕</span>
        </div>
        {/* free shipping progress */}
        <div style={{ padding:'9px 13px', borderBottom:'1px solid var(--line-1)', background:'var(--uc-cream)' }}>
          <div style={{ fontFamily:'var(--font-mono)', fontSize:8, color:'var(--fg-1)', marginBottom:5 }}>🚚 You&rsquo;ve unlocked <span style={{ color:'var(--co-prime)', fontWeight:700 }}>FREE shipping</span></div>
          <div style={{ height:4, background:'var(--line-1)', borderRadius:999, overflow:'hidden' }}><span style={{ display:'block', width:'100%', height:'100%', background:'var(--co-prime)' }}/></div>
        </div>
        {/* lines */}
        {lines.map((l,i)=>(
          <div key={i} style={{ padding:'8px 13px', borderBottom:'1px solid var(--line-1)', display:'grid', gridTemplateColumns:'26px 1fr auto', gap:9, alignItems:'center' }}>
            <div style={{ width:26, height:26, borderRadius:3, background:'linear-gradient(135deg, var(--uc-stone-200), var(--uc-bone))' }}/>
            <div><div style={{ fontFamily:'var(--font-display)', fontWeight:600, fontSize:10, color:'var(--fg-1)' }}>{l[0]}</div><div style={{ fontFamily:'var(--font-mono)', fontSize:8, color:'var(--fg-3)' }}>qty {l[1]} · <span style={{ color:'var(--co-accent)', fontWeight:700 }}>{l[2]}</span></div></div>
            <span style={{ fontFamily:'var(--font-mono)', fontSize:9.5, fontWeight:700 }}>{l[3]}</span>
          </div>
        ))}
        {/* upsells */}
        <div style={{ padding:'9px 13px', background:'var(--uc-cream)', borderBottom:'1px solid var(--line-1)' }}>
          <div style={{ fontFamily:'var(--font-mono)', fontSize:7.5, fontWeight:700, letterSpacing:'0.1em', color:'var(--fg-3)', marginBottom:6 }}>PAIRS WELL WITH</div>
          <div style={{ display:'flex', gap:6 }}>{[P(5),P(6),P(7)].map((p) => [p.name, p.price]).map((u,i)=>(<div key={i} style={{ flex:1, border:'1px solid var(--line-1)', borderRadius:3, padding:5, display:'flex', flexDirection:'column', gap:3, background:'var(--uc-paper)' }}><div style={{ aspectRatio:'1/1', background:'var(--uc-stone-200)', borderRadius:2 }}/><span style={{ fontFamily:'var(--font-display)', fontWeight:600, fontSize:7, color:'var(--fg-1)' }}>{u[0]}</span><span style={{ fontFamily:'var(--font-mono)', fontSize:7.5, fontWeight:700, color:'var(--uc-black)' }}>+ {u[1]}</span></div>))}</div>
        </div>
        {/* StorePro subscription upgrade */}
        <div style={{ padding:'10px 13px', background:'var(--uc-black)', color:'var(--uc-paper)', borderBottom:'1px solid var(--line-1)', display:'flex', gap:9, alignItems:'center' }}>
          <span style={{ width:18, height:18, borderRadius:999, border:'2px solid var(--co-prime)', flexShrink:0, display:'flex', alignItems:'center', justifyContent:'center' }}><span style={{ width:7, height:7, borderRadius:999, background:'var(--co-prime)' }}/></span>
          <div style={{ flex:1 }}><div style={{ fontFamily:'var(--font-display)', fontWeight:700, fontSize:9.5, color:'var(--uc-paper)' }}>{brandName()} account <span style={{ color:'var(--co-prime)' }}>#40218</span></div><div style={{ fontFamily:'var(--font-mono)', fontSize:7, color:'var(--uc-stone-300)' }}>Contract pricing + NET terms at checkout</div></div>
          <span style={{ fontFamily:'var(--font-mono)', fontSize:7.5, fontWeight:800, color:'#fff', background:'var(--co-accent)', padding:'4px 8px', borderRadius:3 }}>LINK</span>
        </div>
        {/* totals + checkout */}
        <div style={{ marginTop:'auto', padding:'10px 13px', borderTop:'1px solid var(--line-1)' }}>
          <div style={{ display:'flex', justifyContent:'space-between', fontFamily:'var(--font-mono)', fontSize:8.5, color:'var(--fg-3)', marginBottom:3 }}><span>Subtotal</span><span>$630</span></div>
          <div style={{ display:'flex', justifyContent:'space-between', fontFamily:'var(--font-mono)', fontSize:8.5, color:'var(--co-prime)', marginBottom:7 }}><span>Account pricing</span><span>−$78</span></div>
          <span style={{ display:'block', textAlign:'center', padding:'9px', background:'var(--co-accent)', color:'#fff', borderRadius:3, fontSize:10, fontWeight:700 }}>Checkout · NET-30 · $552</span>
        </div>
      </div>
    </div>
  );
}
function GfxPDP() {
  return (
    <div style={{ background:'var(--uc-paper)', border:'1px solid var(--line-1)', borderRadius:5, overflow:'hidden' }}>
      {/* chrome */}
      <div style={{ background:'var(--uc-black)', color:'var(--uc-paper)', textAlign:'center', padding:'4px 0', fontFamily:'var(--font-mono)', fontSize:7, fontWeight:700, letterSpacing:'0.12em' }}>{bpSite().announcement}</div>
      <div style={{ display:'flex', alignItems:'center', gap:11, padding:'8px 14px', borderBottom:'1px solid var(--line-1)' }}>
        <CoLogo h={13}/>
        <div style={{ display:'flex', gap:9, marginLeft:4 }}>{bpSite().nav.slice(0, 4).map((x,i)=>(<span key={x} style={{ fontFamily:'var(--font-mono)', fontSize:7.5, fontWeight:700, color:i===0?'var(--fg-1)':'var(--fg-3)' }}>{x}</span>))}</div>
        <span style={{ marginLeft:'auto', fontFamily:'var(--font-mono)', fontSize:7.5, fontWeight:700, color:'var(--uc-paper)', background:'var(--co-prime)', padding:'3px 8px', borderRadius:3 }}>Cart 2</span>
      </div>
      {/* breadcrumb */}
      <div style={{ padding:'8px 14px 0', fontFamily:'var(--font-mono)', fontSize:7, letterSpacing:'0.08em', color:'var(--fg-3)' }}>HOME / {bpSite().mega[0].h.toUpperCase()} / {bpSite().mega[0].items[0].toUpperCase()}</div>

      {/* gallery + buy box */}
      <div style={{ display:'grid', gridTemplateColumns:'minmax(0,1fr) minmax(0,1fr)', gap:13, padding:'9px 14px 13px' }}>
        {/* gallery */}
        <div style={{ display:'grid', gridTemplateColumns:'26px minmax(0,1fr)', gap:7 }}>
          <div style={{ display:'flex', flexDirection:'column', gap:6 }}>{['var(--co-prime)','color-mix(in srgb, var(--co-prime) 35%, #000)','#7C6FB0','#E9B44C'].map((c,i)=>(<div key={i} style={{ aspectRatio:'1/1', borderRadius:3, background:`linear-gradient(140deg, ${c}, var(--uc-bone))`, border:i===0?'1.5px solid var(--uc-black)':'1px solid var(--line-1)' }}/>))}</div>
          <div style={{ aspectRatio:'4/4.6', borderRadius:4, background:'radial-gradient(120% 90% at 65% 20%, var(--co-prime), color-mix(in srgb, var(--co-prime) 35%, #000) 60%, color-mix(in srgb, var(--co-prime) 22%, #000))', position:'relative', overflow:'hidden' }}>
            <span style={{ position:'absolute', top:8, left:8, padding:'2px 7px', background:'var(--co-prime)', color:'#fff', borderRadius:999, fontFamily:'var(--font-mono)', fontSize:6, fontWeight:800, letterSpacing:'0.06em' }}>BEST SELLER</span>
            <svg viewBox="0 0 100 100" style={{ position:'absolute', bottom:'4%', right:'2%', width:'80%', opacity:0.92 }}><circle cx="50" cy="52" r="26" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.7"/><circle cx="50" cy="52" r="11" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="1.4"/><circle cx="50" cy="52" r="3.5" fill="rgba(255,255,255,0.3)"/></svg>
            <span style={{ position:'absolute', bottom:8, left:8, display:'flex', gap:4 }}>{[0,1,2,3].map(i=>(<span key={i} style={{ width:5, height:5, borderRadius:999, background:i===0?'#fff':'rgba(255,255,255,0.45)' }}/>))}</span>
          </div>
        </div>

        {/* buy box */}
        <div style={{ display:'flex', flexDirection:'column', gap:7 }}>
          <div style={{ fontFamily:'var(--font-mono)', fontSize:7, fontWeight:700, letterSpacing:'0.12em', color:'var(--co-prime)' }}>{brandName().toUpperCase()} · IN STOCK · SHIPS TODAY</div>
          <div style={{ fontFamily:'var(--font-hero)', fontWeight:700, fontSize:21, letterSpacing:'-0.04em', lineHeight:0.9, color:'var(--fg-1)' }}>{P(0).name}<br/><span style={{ fontFamily:'var(--font-serif)', fontWeight:400, fontSize:16 }}>{bpSite().pdp.sub}</span></div>
          <div style={{ display:'flex', alignItems:'center', gap:6, fontFamily:'var(--font-mono)', fontSize:8 }}><span style={{ color:'var(--co-accent)' }}>★★★★★</span><span style={{ color:'var(--fg-3)' }}>4.9 · 128 reviews</span></div>
          {/* swatches */}
          <div style={{ display:'flex', gap:5, marginTop:1 }}>{['var(--co-prime)','#1F1F1F','#E9B44C','#7C6FB0'].map((c,i)=>(<span key={i} style={{ width:16, height:16, borderRadius:999, background:c, border:i===0?'1.5px solid var(--uc-black)':'1px solid var(--line-1)', boxShadow:i===0?'0 0 0 2px var(--uc-paper) inset':'none' }}/>))}</div>
          {/* configuration — configurable product */}
          <div style={{ marginTop:1 }}>
            <div style={{ fontFamily:'var(--font-mono)', fontSize:6.5, fontWeight:700, letterSpacing:'0.1em', color:'var(--fg-3)', marginBottom:4 }}>CONFIGURATION</div>
            <div style={{ display:'flex', gap:4 }}>{[['Each',false],['Pack of 10',true],['Pack of 50',false]].map(([l,on],i)=>(<span key={i} style={{ flex:1, padding:'5px 2px', textAlign:'center', border:'1px solid', borderColor:on?'var(--uc-black)':'var(--line-1)', borderRadius:3, fontFamily:'var(--font-mono)', fontSize:6, fontWeight:700, color:on?'var(--uc-paper)':'var(--fg-2)', background:on?'var(--uc-black)':'transparent', whiteSpace:'nowrap' }}>{l}</span>))}</div>
          </div>
          {/* live stock (ERP) + account price */}
          <div style={{ marginTop:2, border:'1px solid var(--line-1)', borderRadius:3, overflow:'hidden' }}>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(4, minmax(0,1fr))' }}>{[['IN STOCK','142'],['WAREHOUSE','Main'],['SHIPS','Today'],['YOUR PRICE',P(0).price]].map((t,i)=>(
              <div key={i} style={{ padding:'4px 2px', textAlign:'center', borderLeft:i?'1px solid var(--line-1)':'none' }}>
                <div style={{ fontFamily:'var(--font-mono)', fontSize:6.5, fontWeight:700, color:'var(--fg-3)', letterSpacing:'0.04em' }}>{t[0]}</div>
                <div style={{ fontFamily:'var(--font-mono)', fontSize:7.5, fontWeight:700, color:'var(--fg-1)', marginTop:2 }}>{t[1]}</div>
              </div>))}</div>
          </div>
          {/* CTAs */}
          <div style={{ display:'flex', flexDirection:'column', gap:6, marginTop:2 }}>
            <div style={{ display:'flex', gap:6 }}>
              <div style={{ display:'flex', alignItems:'center', border:'1px solid var(--uc-black)', borderRadius:3, overflow:'hidden' }}>
                <span style={{ padding:'0 8px', fontFamily:'var(--font-mono)', fontSize:11, fontWeight:700, color:'var(--fg-2)' }}>–</span>
                <span style={{ padding:'8px 4px', minWidth:18, textAlign:'center', fontFamily:'var(--font-mono)', fontSize:9, fontWeight:700, color:'var(--fg-1)', borderLeft:'1px solid var(--line-1)', borderRight:'1px solid var(--line-1)' }}>1</span>
                <span style={{ padding:'0 8px', fontFamily:'var(--font-mono)', fontSize:11, fontWeight:700, color:'var(--fg-2)' }}>+</span>
              </div>
              <span style={{ flex:1, padding:'8px', textAlign:'center', background:'var(--co-accent)', color:'#fff', borderRadius:3, fontFamily:'var(--font-display)', fontSize:9.5, fontWeight:800 }}>Add to cart</span>
            </div>
            <span style={{ padding:'7px', textAlign:'center', border:'1px solid var(--uc-black)', borderRadius:3, fontFamily:'var(--font-display)', fontSize:9, fontWeight:700, color:'var(--fg-1)' }}>Request a Quote</span>
          </div>
          {/* trust row */}
          <div style={{ display:'flex', gap:8, marginTop:3, flexWrap:'wrap' }}>{bpSite().trust.map(t=>(<span key={t} style={{ fontFamily:'var(--font-mono)', fontSize:6.5, fontWeight:700, color:'var(--fg-3)' }}>{t}</span>))}</div>
          {/* frequently bought together (compact, in buy box) */}
          <div style={{ marginTop:7, paddingTop:9, borderTop:'1px solid var(--line-1)' }}>
            <div style={{ fontFamily:'var(--font-mono)', fontSize:6.5, fontWeight:700, letterSpacing:'0.1em', color:'var(--fg-3)', marginBottom:6 }}>FREQUENTLY BOUGHT TOGETHER</div>
            <div style={{ display:'grid', gridTemplateColumns:'minmax(0,1fr) auto minmax(0,1fr) auto minmax(0,1fr)', alignItems:'center', gap:5, marginBottom:8 }}>
              {[[P(0).name,P(0).price,'var(--co-prime)'],[P(1).name,P(1).price,'#F2A33C'],[P(2).name,P(2).price,'#7BB661']].map((p,i)=>(
                <React.Fragment key={i}>
                  {i>0 && <span style={{ fontFamily:'var(--font-hero)', fontWeight:800, fontSize:11, color:'var(--fg-3)', flexShrink:0 }}>+</span>}
                  <div style={{ minWidth:0, display:'flex', flexDirection:'column', gap:3 }}>
                    <div style={{ aspectRatio:'1/0.82', borderRadius:3, background:`linear-gradient(140deg, ${p[2]}, var(--uc-bone))` }}/>
                    <span style={{ fontFamily:'var(--font-display)', fontWeight:700, fontSize:6.5, letterSpacing:'-0.01em', color:'var(--fg-1)', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{p[0]}</span>
                    <span style={{ fontFamily:'var(--font-mono)', fontSize:6.5, fontWeight:700, color:'var(--fg-1)' }}>{p[1]}</span>
                  </div>
                </React.Fragment>
              ))}
            </div>
            <div style={{ display:'flex', alignItems:'center', gap:8 }}>
              <span style={{ fontFamily:'var(--font-mono)', fontSize:7, fontWeight:700, color:'var(--fg-3)', whiteSpace:'nowrap' }}>Bundle <span style={{ fontFamily:'var(--font-hero)', fontWeight:800, fontSize:12, color:'var(--fg-1)' }}>{bundlePrice()}</span></span>
              <span style={{ flex:1, padding:'6px', textAlign:'center', background:'var(--co-accent)', color:'#fff', borderRadius:3, fontFamily:'var(--font-display)', fontSize:8.5, fontWeight:700 }}>Add all 3</span>
            </div>
          </div>
        </div>
      </div>

      {/* specs + highlights */}
      <div style={{ display:'grid', gridTemplateColumns:'minmax(0,1fr) minmax(0,1fr)', gap:1, background:'var(--line-1)', borderTop:'1px solid var(--line-1)' }}>
        <div style={{ background:'var(--uc-paper)', padding:'11px 14px' }}>
          <div style={{ fontFamily:'var(--font-mono)', fontSize:7.5, fontWeight:700, letterSpacing:'0.1em', color:'var(--fg-3)', marginBottom:7 }}>SPECIFICATIONS</div>
          {bpSite().pdp.specs.map((r,i)=>(<div key={i} style={{ display:'flex', justifyContent:'space-between', padding:'4px 0', borderTop:i?'1px solid var(--line-1)':'none', fontFamily:'var(--font-mono)', fontSize:8 }}><span style={{ color:'var(--fg-3)' }}>{r[0]}</span><span style={{ color:'var(--fg-1)', fontWeight:700 }}>{r[1]}</span></div>))}
        </div>
        <div style={{ background:'var(--uc-cream)', padding:'11px 14px' }}>
          <div style={{ fontFamily:'var(--font-mono)', fontSize:7.5, fontWeight:700, letterSpacing:'0.1em', color:'var(--fg-3)', marginBottom:7 }}>WHY BUYERS CHOOSE IT</div>
          <div style={{ display:'flex', flexDirection:'column', gap:6 }}>{bpSite().pdp.why.map((t,i)=>(<div key={i} style={{ display:'grid', gridTemplateColumns:'12px minmax(0,1fr)', gap:7, alignItems:'start' }}><span style={{ width:10, height:10, borderRadius:999, background:'var(--co-prime)', marginTop:1, display:'flex', alignItems:'center', justifyContent:'center' }}><svg width="6" height="6" viewBox="0 0 12 12" fill="none"><path d="M2 6 L5 9 L10 3" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/></svg></span><span style={{ fontFamily:'var(--font-serif)', fontSize:9, lineHeight:1.35, color:'var(--fg-2)' }}>{t}</span></div>))}</div>
        </div>
      </div>

      {/* review highlight */}
      <div style={{ padding:'11px 14px', borderTop:'1px solid var(--line-1)', display:'flex', gap:10, alignItems:'center', background:'var(--uc-paper)' }}>
        <span style={{ fontFamily:'var(--font-hero)', fontWeight:800, fontSize:24, letterSpacing:'-0.04em', color:'var(--fg-1)' }}>4.9</span>
        <div style={{ flex:1 }}>
          <div style={{ fontFamily:'var(--font-mono)', fontSize:8, color:'var(--co-accent)' }}>★★★★★</div>
          <div style={{ fontFamily:'var(--font-serif)', fontStyle:'italic', fontSize:9, lineHeight:1.35, color:'var(--fg-2)', marginTop:2 }}>“{bpSite().review}”</div>
        </div>
        <span style={{ fontFamily:'var(--font-mono)', fontSize:7, fontWeight:700, color:'var(--fg-3)', whiteSpace:'nowrap' }}>VERIFIED ✓</span>
      </div>

      {/* you may also like */}
      <div style={{ padding:'11px 14px', borderTop:'1px solid var(--line-1)', background:'var(--uc-bone)' }}>
        <div style={{ fontFamily:'var(--font-mono)', fontSize:7.5, fontWeight:700, letterSpacing:'0.1em', color:'var(--fg-3)', marginBottom:8 }}>COMPLETE THE SET</div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(4, minmax(0,1fr))', gap:7 }}>{[[P(4).name,P(4).price,'#F2A33C'],[P(5).name,P(5).price,'#7BB661'],[P(6).name,P(6).price,'#7C6FB0'],[P(7).name,P(7).price,'#E9B44C']].map((p,i)=>(<div key={i} style={{ display:'flex', flexDirection:'column', gap:4 }}><div style={{ aspectRatio:'1/1', borderRadius:3, background:`linear-gradient(140deg, ${p[2]}, var(--uc-bone))` }}/><span style={{ fontFamily:'var(--font-display)', fontWeight:600, fontSize:7.5, color:'var(--fg-1)' }}>{p[0]}</span><span style={{ fontFamily:'var(--font-mono)', fontSize:7.5, fontWeight:700, color:'var(--fg-1)' }}>{p[1]}</span></div>))}</div>
      </div>
    </div>
  );
}

function GfxPortal() {
  const rows=[['#PO-9421','24 SKUs','Approved'],['#PO-9420','8 SKUs','Picking'],['#PO-9419','142 SKUs','Pending'],['#PO-9418','36 SKUs','Shipped'],['#PO-9417','12 SKUs','Delivered'],['#PO-9416','64 SKUs','Delivered']];
  const nav=[['◧','Dashboard',true],['▤','Orders',false],['❏','Quotes',false],['♡','Saved lists',false],['⚙','Team',false]];
  return (
    <div style={{ background:'var(--uc-paper)', border:'1px solid var(--line-1)', borderRadius:5, overflow:'hidden' }}>
      {/* chrome */}
      <div style={{ background:'var(--uc-black)', color:'var(--uc-paper)', textAlign:'center', padding:'4px 0', fontFamily:'var(--font-mono)', fontSize:7, fontWeight:700, letterSpacing:'0.12em' }}>ACCOUNT #40218 · NET-30 TERMS ACTIVE</div>
      <div style={{ display:'flex', alignItems:'center', gap:11, padding:'8px 14px', borderBottom:'1px solid var(--line-1)' }}>
        <CoLogo h={13}/>
        <span style={{ marginLeft:'auto', display:'flex', alignItems:'center', gap:7 }}>
          <span style={{ fontFamily:'var(--font-mono)', fontSize:7, fontWeight:700, color:'var(--fg-3)' }}>ACME BUYER CO.</span>
          <span style={{ width:18, height:18, borderRadius:999, background:'linear-gradient(135deg,var(--co-prime),color-mix(in srgb, var(--co-prime) 70%, #000))', display:'flex', alignItems:'center', justifyContent:'center', fontFamily:'var(--font-mono)', fontSize:7, fontWeight:800, color:'#fff' }}>L</span>
        </span>
      </div>

      {/* body: sidebar + content */}
      <div style={{ display:'grid', gridTemplateColumns:'112px 1fr', gap:1, background:'var(--line-1)' }}>
        {/* sidebar */}
        <div style={{ background:'var(--uc-bone)', padding:'11px 10px', display:'flex', flexDirection:'column', gap:3 }}>
          {nav.map((n,i)=>(<div key={i} style={{ display:'flex', alignItems:'center', gap:7, padding:'5px 7px', borderRadius:3, background:n[2]?'var(--uc-black)':'transparent' }}><span style={{ fontSize:9, color:n[2]?'var(--co-prime)':'var(--fg-3)' }}>{n[0]}</span><span style={{ fontFamily:'var(--font-mono)', fontSize:8, fontWeight:700, color:n[2]?'var(--uc-paper)':'var(--fg-2)' }}>{n[1]}</span></div>))}
          <div style={{ marginTop:'auto', padding:'8px 7px 0' }}><div style={{ fontFamily:'var(--font-mono)', fontSize:6.5, color:'var(--fg-3)', lineHeight:1.5 }}>CREDIT LINE<br/><span style={{ fontFamily:'var(--font-hero)', fontWeight:800, fontSize:13, letterSpacing:'-0.02em', color:'var(--fg-1)' }}>$118k</span> open</div></div>
        </div>

        {/* content */}
        <div style={{ background:'var(--uc-paper)', display:'flex', flexDirection:'column' }}>
          {/* welcome */}
          <div style={{ padding:'11px 14px 9px', display:'flex', alignItems:'flex-end', justifyContent:'space-between' }}>
            <div>
              <div style={{ fontFamily:'var(--font-mono)', fontSize:7, letterSpacing:'0.1em', color:'var(--fg-3)' }}>WELCOME BACK</div>
              <div style={{ fontFamily:'var(--font-hero)', fontWeight:700, fontSize:17, letterSpacing:'-0.035em', color:'var(--fg-1)' }}>Dana</div>
            </div>
            <span style={{ fontFamily:'var(--font-mono)', fontSize:7.5, fontWeight:800, color:'#fff', background:'var(--co-accent)', padding:'4px 9px', borderRadius:3 }}>+ New order</span>
          </div>
          {/* stat tiles */}
          <div style={{ padding:'0 14px 10px', display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:8 }}>
            {[['14','OPEN ORDERS'],['4','QUOTES'],['$612k','YTD SPEND']].map((s,i)=>(<div key={i} style={{ border:'1px solid var(--line-1)', borderRadius:4, padding:'8px 10px' }}><div style={{ fontFamily:'var(--font-hero)', fontWeight:800, fontSize:18, letterSpacing:'-0.03em', color:'var(--fg-1)' }}>{s[0]}</div><div style={{ fontFamily:'var(--font-mono)', fontSize:7, fontWeight:700, letterSpacing:'0.08em', color:'var(--fg-3)', marginTop:2 }}>{s[1]}</div></div>))}
          </div>
          {/* recent orders / quick reorder */}
          <div style={{ padding:'0 14px 12px' }}>
            <div style={{ fontFamily:'var(--font-mono)', fontSize:7.5, fontWeight:700, letterSpacing:'0.1em', color:'var(--fg-3)', paddingBottom:6 }}>RECENT ORDERS · QUICK REORDER</div>
            {rows.map((r,i)=>(<div key={i} style={{ display:'grid', gridTemplateColumns:'70px 1fr auto auto', gap:8, alignItems:'center', padding:'6px 0', borderTop:'1px solid var(--line-1)' }}>
              <span style={{ fontFamily:'var(--font-mono)', fontSize:9, fontWeight:600, color:'var(--fg-1)' }}>{r[0]}</span>
              <span style={{ fontFamily:'var(--font-mono)', fontSize:8.5, color:'var(--fg-3)' }}>{r[1]}</span>
              <span style={{ fontFamily:'var(--font-mono)', fontSize:7.5, fontWeight:700, color: r[2]==='Approved'?'var(--uc-paper)':'var(--fg-3)', background: r[2]==='Approved'?'var(--uc-black)':'transparent', border: r[2]==='Approved'?'none':'1px solid var(--line-1)', padding:'2px 6px', borderRadius:2 }}>{r[2]}</span>
              <span style={{ fontFamily:'var(--font-mono)', fontSize:8, fontWeight:700, color:'#fff', background:'var(--co-accent)', padding:'2px 7px', borderRadius:2 }}>Reorder</span>
            </div>))}
          </div>
        </div>
      </div>

      {/* SMS / email commerce strip */}
    </div>
  );
}

function GfxHomepage() {
  const nav = bpSite().nav;
  const mega = [
    ...bpSite().mega
  ];
  const brands = bpSite().brands;
  const feat = [[P(0).name,P(0).price,'#F2A33C','NEW'],[P(1).name,P(1).price,'#E8C87E',null],[P(2).name,P(2).price,'#7BB661','BULK'],[P(3).name,P(3).price,'color-mix(in srgb, var(--co-prime) 60%, #fff)',null]];
  return (
    <div style={{ background:'var(--uc-paper)', border:'1px solid var(--line-1)', borderRadius:5, overflow:'hidden' }}>
      {/* announcement */}
      <div style={{ background:'var(--uc-black)', color:'var(--uc-paper)', textAlign:'center', padding:'4px 0', fontFamily:'var(--font-mono)', fontSize:7, fontWeight:700, letterSpacing:'0.12em' }}>{bpSite().announcement}</div>
      {/* header */}
      <div style={{ display:'flex', alignItems:'center', gap:11, padding:'8px 14px', borderBottom:'1px solid var(--line-1)' }}>
        <CoLogo h={15}/>
        <div style={{ display:'flex', gap:11, marginLeft:6 }}>{nav.map((x,i)=>(<span key={x} style={{ fontFamily:'var(--font-mono)', fontSize:7.5, fontWeight:700, color:i===0?'var(--fg-1)':'var(--fg-3)', position:'relative' }}>{x}{i===0 && <span style={{ position:'absolute', left:0, right:0, bottom:-9, height:2, background:'var(--uc-black)' }}/>}</span>))}</div>
        <span style={{ marginLeft:'auto', display:'flex', alignItems:'center', gap:7 }}>
          <span style={{ width:78, height:18, borderRadius:999, border:'1px solid var(--line-2)', display:'flex', alignItems:'center', gap:4, padding:'0 8px', fontFamily:'var(--font-mono)', fontSize:7, color:'var(--fg-3)', whiteSpace:'nowrap', overflow:'hidden' }}><span style={{ fontSize:8 }}>⌕</span>Search…</span>
          <span style={{ fontFamily:'var(--font-mono)', fontSize:7.5, fontWeight:700, color:'var(--uc-paper)', background:'var(--co-prime)', padding:'3px 8px', borderRadius:3 }}>Cart 6</span>
        </span>
      </div>

      {/* hero + mega menu overlay */}
      <div style={{ position:'relative', height:188, background:'linear-gradient(100deg, color-mix(in srgb, var(--co-prime) 18%, #000) 0%, color-mix(in srgb, var(--co-prime) 40%, #000) 55%, color-mix(in srgb, var(--co-prime) 35%, #000) 135%)', overflow:'hidden' }}>
        <svg viewBox="0 0 200 90" preserveAspectRatio="none" style={{ position:'absolute', right:-10, bottom:-10, width:220, opacity:0.16 }}><path d="M5 85 L5 34 L52 34 L52 12 L104 12 L104 34 L195 34 L195 85 Z" fill="none" stroke="#fff" strokeWidth="1.6"/><path d="M28 85 L28 52 M78 85 L78 34 M150 85 L150 50" stroke="#fff" strokeWidth="1"/></svg>
        {/* hero copy (right 1/3) */}
        <div style={{ position:'absolute', right:18, top:0, bottom:0, width:'34%', display:'flex', flexDirection:'column', justifyContent:'center', gap:7 }}>
          <span style={{ fontFamily:'var(--font-mono)', fontSize:7, fontWeight:700, letterSpacing:'0.16em', color:'var(--co-prime)' }}>{bpSite().hero.eyebrow}</span>
          <span style={{ fontFamily:'var(--font-hero)', fontWeight:800, fontSize:24, letterSpacing:'-0.04em', lineHeight:0.9, color:'#fff' }}>{bpSite().hero.title}<br/><span style={{ fontFamily:'var(--font-serif)', fontWeight:400 }}>{bpSite().hero.titleSerif}</span></span>
          <span style={{ alignSelf:'flex-start', marginTop:2, padding:'5px 13px', background:'var(--co-accent)', color:'#fff', borderRadius:999, fontFamily:'var(--font-mono)', fontSize:7.5, fontWeight:800 }}>{bpSite().hero.cta} →</span>
        </div>
        {/* mega menu over 2/3 */}
        <div style={{ position:'absolute', left:0, top:0, bottom:0, width:'64%', background:'rgba(248,246,240,0.97)', borderRight:'1px solid var(--line-2)', boxShadow:'10px 0 30px -16px rgba(0,0,0,0.5)', padding:'14px 16px', display:'grid', gridTemplateColumns:'repeat(3, 1fr)', gap:14 }}>
          {mega.map((col,ci)=>(
            <div key={ci} style={{ display:'flex', flexDirection:'column', gap:6 }}>
              <div style={{ fontFamily:'var(--font-mono)', fontSize:7, fontWeight:700, letterSpacing:'0.1em', color:'var(--fg-3)', paddingBottom:4, borderBottom:'1px solid var(--line-1)' }}>{col.h.toUpperCase()}</div>
              {col.items.map((it,ii)=>(<span key={ii} style={{ fontFamily:'var(--font-display)', fontWeight:ii===0&&ci===0?700:500, fontSize:8.5, letterSpacing:'-0.01em', color:ii===0&&ci===0?'var(--fg-1)':'var(--fg-2)' }}>{it}</span>))}
            </div>
          ))}
        </div>
      </div>

      {/* Year / Make / Model fitment */}
      <div style={{ background:'var(--uc-black)', padding:'10px 14px', display:'flex', alignItems:'center', gap:8 }}>
        <span style={{ fontFamily:'var(--font-mono)', fontSize:7.5, fontWeight:700, letterSpacing:'0.08em', color:'var(--co-prime)', whiteSpace:'nowrap' }}>MATCH YOUR SYSTEM</span>
        {bpSite().finder.map((f,i)=>(<span key={f} style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'space-between', height:22, background:'var(--uc-paper)', borderRadius:4, padding:'0 9px', fontFamily:'var(--font-mono)', fontSize:7.5, fontWeight:700, color:'var(--fg-2)' }}>{f}<span style={{ color:'var(--fg-3)' }}>▾</span></span>))}
        <span style={{ display:'inline-flex', alignItems:'center', height:22, padding:'0 12px', background:'var(--co-accent)', color:'#fff', borderRadius:4, fontFamily:'var(--font-mono)', fontSize:7.5, fontWeight:800, whiteSpace:'nowrap' }}>Find products →</span>
      </div>

      {/* brand strip */}
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'11px 16px', borderBottom:'1px solid var(--line-1)' }}>{brands.map(b=>(<span key={b} style={{ fontFamily:'var(--font-hero)', fontWeight:800, fontSize:12, letterSpacing:'-0.02em', color:'var(--fg-3)' }}>{b}</span>))}</div>

      {/* featured products */}
      <div style={{ padding:'12px 14px 6px', display:'flex', alignItems:'baseline', justifyContent:'space-between' }}>
        <span style={{ fontFamily:'var(--font-hero)', fontWeight:700, fontSize:14, letterSpacing:'-0.03em', color:'var(--fg-1)' }}>Featured products</span>
        <span style={{ fontFamily:'var(--font-mono)', fontSize:7, fontWeight:700, color:'var(--fg-3)' }}>View all →</span>
      </div>
      <div style={{ padding:'0 14px 14px', display:'grid', gridTemplateColumns:'repeat(4, 1fr)', gap:9 }}>
        {feat.map((p,i)=>(
          <div key={i} style={{ display:'flex', flexDirection:'column', gap:4 }}>
            <div style={{ aspectRatio:'1/0.9', borderRadius:4, background:`linear-gradient(150deg, ${p[2]}, var(--uc-bone))`, position:'relative' }}>{p[3] && <span style={{ position:'absolute', top:5, left:5, padding:'1px 6px', background:p[3]==='DEAL'?'var(--co-accent)':(p[3]==='NEW'?'var(--uc-black)':(p[3]==='PRO'?'var(--uc-black)':'var(--co-prime)')), color:'#fff', borderRadius:2, fontFamily:'var(--font-mono)', fontSize:5.5, fontWeight:800 }}>{p[3]}</span>}<span style={{ position:'absolute', bottom:5, right:5, width:16, height:16, borderRadius:999, background:'var(--uc-paper)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:9, color:'var(--fg-1)', boxShadow:'0 1px 3px rgba(0,0,0,0.18)' }}>＋</span></div>
            <span style={{ fontFamily:'var(--font-display)', fontWeight:700, fontSize:8.5, color:'var(--fg-1)', letterSpacing:'-0.01em' }}>{p[0]}</span>
            <span style={{ fontFamily:'var(--font-mono)', fontSize:8.5, fontWeight:700, color:'var(--fg-1)' }}>{p[1]}</span>
          </div>
        ))}
      </div>

      {/* brand story — image + text */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:0, borderTop:'1px solid var(--line-1)' }}>
        <div style={{ background:'linear-gradient(150deg, color-mix(in srgb, var(--co-prime) 70%, #000), color-mix(in srgb, var(--co-prime) 28%, #000))', minHeight:96, position:'relative' }}><span style={{ position:'absolute', bottom:8, left:10, padding:'2px 7px', background:'var(--uc-paper)', borderRadius:3, fontFamily:'var(--font-mono)', fontSize:5.5, fontWeight:800, letterSpacing:'0.1em', color:'var(--fg-3)' }}>{bpSite().est}</span></div>
        <div style={{ padding:'16px 16px', display:'flex', flexDirection:'column', justifyContent:'center', gap:7, background:'var(--uc-bone)' }}>
          <span style={{ fontFamily:'var(--font-mono)', fontSize:6.5, fontWeight:700, letterSpacing:'0.14em', color:'var(--fg-3)' }}>OUR STORY</span>
          <span style={{ fontFamily:'var(--font-serif)', fontStyle:'italic', fontSize:14, lineHeight:1.3, letterSpacing:'-0.01em', color:'var(--fg-1)' }}>{bpSite().story}</span>
          <span style={{ alignSelf:'flex-start', fontFamily:'var(--font-mono)', fontSize:7, fontWeight:700, color:'var(--fg-1)', borderBottom:'1.5px solid var(--co-prime)', paddingBottom:1 }}>Read our story →</span>
        </div>
      </div>
    </div>
  );
}

function BPPerformance() {
  const groups = [
    {
      kpi: 'Shopping Experience',
      sub: 'A considered path from landing to checkout.',
      points: [
        { t: 'Customer Journey', d: 'Streamlined and tailored paths from landing to checkout, for retail and trade buyers.' },
        { t: 'Information Architecture', d: 'Mega navigation with multi-level menus built around how buyers actually browse.' },
        { t: 'Product Finding', d: 'Guided finders, attribute matching, and fast ways to find the right product.' }
      ],
      gfx: <GfxHomepage/>
    },
    {
      kpi: 'Search & Discovery',
      sub: 'Get buyers to the right product, fast.',
      points: [
        { t: 'Product Merchandising', d: 'Assortment sorting, highlighting, and spotlighting key products with badges.' },
        { t: 'Faceted Filters', d: 'Smart collections with attribute filtering to help buyers find exactly what they’re looking for.' },
        { t: 'AI Insight Search', d: 'Shopify-built natural-language search that understands intent, not just keywords.' }
      ],
      gfx: <GfxCollection/>
    },
    {
      kpi: 'Optimized Order Value',
      sub: 'Lift AOV without raising prices.',
      points: [
        { t: 'Upsells & Cross-sells', d: 'Relevant add-ons and complementary products surfaced in cart and on the product page to grow basket size.' },
        { t: 'Prices & Discounts', d: 'Volume pricing, tiered trade discounts, and automatic promotions applied natively at checkout.' },
        { t: 'Promotions & Offers', d: 'Site-wide sales, BOGO deals, and scheduled coupon codes that launch and expire on their own.' }
      ],
      gfx: <GfxCart/>
    },
    {
      kpi: 'Elevated Conversion Rate',
      sub: 'Turn more visits into orders.',
      points: [
        { t: 'Robust Product Page', d: 'Live inventory, detailed spec tables, and downloadable assets.' },
        { t: 'Bundles & Grouped Products', d: 'Curated product linking and configured products bundled and checked out together as one seamless order.' },
        { t: 'Customer Engagement', d: 'Social proof, verified reviews, how-to videos, and proprietary installation instructions that build buyer confidence.' }
      ],
      gfx: <GfxPDP/>
    },
    {
      kpi: 'Retention & Loyalty',
      sub: 'Make the second order easier than the first.',
      points: [
        { t: 'Self-Serve Ordering Portal', d: 'A logged-in account experience for reorders, quotes, and team management.' },
        { t: 'Quick Order & Reorder', d: 'One-click reorders, saved lists, bulk SKU upload, and easy orders that run themselves.' },
        { t: 'Quote Requests', d: 'Review quote requests and statuses, negotiate prices and rates, approve and check out.' }
      ],
      gfx: <GfxPortal/>
    }
  ];
  return (
    <BPSection id="performance" n="06" label="Commerce" paper tail="DESIGNED FOR KPI">
      <BPHeadline>
        Designed for the{' '}
        <BPSerif>numbers that matter.</BPSerif>
      </BPHeadline>
      <p style={{ marginTop:'clamp(20px, 2.4vw, 28px)', maxWidth:640, fontFamily:'var(--font-serif)', fontSize:'clamp(15px, 1.3vw, 18px)', lineHeight:1.5, color:'var(--fg-2)' }}>
        Every design decision maps back to a KPI. Five levers, engineered into the build from day one.
      </p>
      <div style={{ marginTop:'clamp(36px, 4.5vw, 64px)', display:'flex', flexDirection:'column', gap:0 }}>
        {groups.map((g, i) => (
          <div key={i} style={{
            display:'grid',
            gridTemplateColumns: i % 2 === 0 ? 'minmax(0, 1fr) minmax(0, 1.05fr)' : 'minmax(0, 1.05fr) minmax(0, 1fr)',
            gap:'clamp(28px, 4vw, 64px)', alignItems:'center',
            padding:'clamp(32px, 4vw, 56px) 0',
            borderTop:'1px solid var(--line-1)'
          }}>
            <div style={{ order: i % 2 === 0 ? 1 : 2 }}>
              <div style={{ fontFamily:'var(--font-mono)', fontSize:10, fontWeight:700, letterSpacing:'0.16em', textTransform:'uppercase', color:'var(--fg-3)', marginBottom:14, display:'flex', alignItems:'center', gap:12 }}>
                <span style={{ color:'var(--uc-black)', background:'var(--uc-signal)', padding:'3px 8px', borderRadius:3 }}>{String(i+1).padStart(2,'0')}</span>
                KPI
              </div>
              <h3 style={{ margin:0, fontFamily:'var(--font-hero)', fontWeight:700, fontSize:'clamp(26px, 3vw, 44px)', letterSpacing:'-0.035em', lineHeight:0.98, color:'var(--fg-1)' }}>{g.kpi}</h3>
              <div style={{ fontFamily:'var(--font-serif)', fontSize:'clamp(15px, 1.3vw, 18px)', color:'var(--fg-2)', marginTop:10 }}>{g.sub}</div>
              <ul style={{ listStyle:'none', padding:0, margin:'20px 0 0', display:'flex', flexDirection:'column', gap:14 }}>
                {g.points.map(p => (
                  <li key={p.t} style={{ display:'grid', gridTemplateColumns:'16px minmax(0,1fr)', gap:12, alignItems:'start' }}>
                    <span style={{ width:14, height:14, borderRadius:999, background:'var(--uc-signal)', display:'inline-flex', alignItems:'center', justifyContent:'center', marginTop:3, flexShrink:0 }}><svg width="8" height="8" viewBox="0 0 12 12" fill="none"><path d="M2 6 L5 9 L10 3" stroke="var(--uc-black)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg></span>
                    <div>
                      <div style={{ fontFamily:'var(--font-display)', fontWeight:700, fontSize:'clamp(15px, 1.3vw, 18px)', letterSpacing:'-0.012em', color:'var(--fg-1)', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{p.t}</div>
                      <div style={{ fontFamily:'var(--font-serif)', fontSize:14, color:'var(--fg-2)', marginTop:3, lineHeight:1.45, display:'-webkit-box', WebkitLineClamp:2, WebkitBoxOrient:'vertical', overflow:'hidden', minHeight:'2.9em' }}>{p.d}</div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <div style={{ order: i % 2 === 0 ? 2 : 1 }}>{g.gfx}</div>
          </div>
        ))}
      </div>
    </BPSection>
  );
}

// ── 06b CONTENT ──────────────────────────────────────────────────────────────
function GfxPhone({ kind }) {
  // Mobile construction-supply storefront. kind: 'home' | 'about' | 'blog'
  return (
    <div style={{
      background:'var(--uc-paper)', border:'1px solid var(--line-2)', borderRadius:18,
      padding:8, boxShadow:'0 18px 40px -22px rgba(10,10,10,0.4)'
    }}>
      <div style={{ background:'var(--uc-cream)', borderRadius:12, overflow:'hidden', height:460, display:'flex', flexDirection:'column' }}>
        {/* status bar */}
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'7px 12px', fontFamily:'var(--font-mono)', fontSize:7.5, color:'var(--fg-3)', flexShrink:0 }}>
          <span>9:41</span>
          <span style={{ display:'inline-flex', gap:3 }}><span style={{ width:14, height:6, border:'1px solid var(--fg-3)', borderRadius:2 }}/></span>
        </div>
        {/* optimized header: wordmark + actions, then big open search */}
        <div style={{ flexShrink:0, borderBottom:'1px solid var(--line-1)', background:'var(--uc-paper)' }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'7px 12px' }}>
            <span style={{ display:'inline-flex', alignItems:'center', gap:8 }}>
              <span style={{ display:'inline-flex', alignItems:'center', justifyContent:'center', width:22, height:22, border:'1px solid var(--line-2)', borderRadius:5, fontSize:9, color:'var(--fg-1)' }}>☰</span>
              <CoLogo h={16}/>
            </span>
            <span style={{ display:'inline-flex', gap:6, alignItems:'center' }}>
              <span style={{ display:'inline-flex', alignItems:'center', gap:5, height:22, padding:'0 9px', background:'var(--co-prime)', borderRadius:5, fontFamily:'var(--font-mono)', fontSize:7.5, fontWeight:700, color:'var(--uc-paper)' }}>⛒ Cart<span style={{ display:'inline-flex', alignItems:'center', justifyContent:'center', minWidth:11, height:11, padding:'0 2px', background:'var(--co-accent)', color:'#fff', borderRadius:999, fontSize:6, fontWeight:800 }}>6</span></span>
            </span>
          </div>
          {/* big open search */}
          <div style={{ padding:'0 12px 9px' }}>
            <div style={{ display:'flex', alignItems:'center', gap:8, height:30, border:'1.5px solid var(--uc-black)', borderRadius:5, padding:'0 4px 0 10px' }}>
              <span style={{ fontSize:10, color:'var(--fg-2)' }}>⌕</span>
              <span style={{ flex:1, fontFamily:'var(--font-mono)', fontSize:8, color:'var(--fg-3)' }}>Search the catalog…</span>
              <span style={{ alignSelf:'stretch', display:'flex', alignItems:'center', padding:'0 9px', margin:'3px 0', background:'var(--co-accent)', color:'#fff', borderRadius:3, fontFamily:'var(--font-mono)', fontSize:7, fontWeight:800 }}>GO</span>
            </div>
          </div>
        </div>
        {/* content per kind — scroll-clipped to equal height */}
        <div style={{ flex:1, overflow:'hidden', display:'flex', flexDirection:'column' }}>
        {kind === 'home' && (
          <div style={{ display:'flex', flexDirection:'column' }}>
            {/* contractor announcement */}
            <div style={{ background:'var(--uc-black)', color:'var(--uc-paper)', padding:'4px 0', textAlign:'center', fontFamily:'var(--font-mono)', fontSize:6, fontWeight:700, letterSpacing:'0.12em' }}>{bpSite().announcement}</div>
            {/* SHORT hero banner */}
            <div style={{ margin:'10px 12px 0', borderRadius:8, background:'linear-gradient(100deg, color-mix(in srgb, var(--co-prime) 18%, #000) 0%, color-mix(in srgb, var(--co-prime) 40%, #000) 55%, color-mix(in srgb, var(--co-prime) 35%, #000) 135%)', position:'relative', overflow:'hidden', padding:'12px 13px', display:'flex', flexDirection:'column', gap:5, minHeight:96 }}>
              <svg viewBox="0 0 120 60" style={{ position:'absolute', right:-6, bottom:-6, width:120, opacity:0.18 }}><path d="M5 55 L5 22 L32 22 L32 8 L62 8 L62 22 L115 22 L115 55 Z" fill="none" stroke="#fff" strokeWidth="1.6"/><path d="M16 55 L16 33 M46 55 L46 22 M88 55 L88 32" stroke="#fff" strokeWidth="1"/></svg>
              <span style={{ fontFamily:'var(--font-mono)', fontSize:6, fontWeight:700, letterSpacing:'0.16em', color:'var(--co-prime)' }}>{bpSite().hero.eyebrow}</span>
              <span style={{ fontFamily:'var(--font-hero)', fontWeight:800, fontSize:18, letterSpacing:'-0.04em', lineHeight:0.9, color:'#fff' }}>{bpSite().hero.title}<br/><span style={{ fontFamily:'var(--font-serif)', fontWeight:400 }}>Today.</span></span>
              <span style={{ alignSelf:'flex-start', marginTop:2, padding:'5px 12px', background:'var(--co-accent)', color:'#fff', borderRadius:999, fontFamily:'var(--font-mono)', fontSize:7, fontWeight:800 }}>{bpSite().hero.cta} →</span>
            </div>
            {/* brand strip */}
            <div style={{ display:'flex', alignItems:'center', gap:0, margin:'11px 0 0', padding:'8px 12px', borderTop:'1px solid var(--line-1)', borderBottom:'1px solid var(--line-1)', justifyContent:'space-between' }}>{bpSite().brands.slice(0, 5).map(b=>(<span key={b} style={{ fontFamily:'var(--font-hero)', fontWeight:800, fontSize:9, letterSpacing:'-0.02em', color:'var(--fg-3)' }}>{b}</span>))}</div>
            {/* product tabs */}
            <div style={{ display:'flex', gap:13, padding:'10px 12px 8px' }}>{['Best Sellers','New','Deals'].map((t,i)=>(<span key={t} style={{ paddingBottom:4, fontFamily:'var(--font-display)', fontWeight:700, fontSize:9, color:i===0?'var(--fg-1)':'var(--fg-3)', borderBottom:i===0?'2px solid var(--uc-black)':'2px solid transparent' }}>{t}</span>))}</div>
            {/* product grid */}
            <div style={{ padding:'0 12px 11px', display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
              {[[P(0).name,P(0).price,'#F2A33C','BULK'],[P(1).name,P(1).price,'#E8C87E',null],[P(2).name,P(2).price,'#7BB661','NEW'],[P(3).name,P(3).price,'#E9B44C','DEAL']].map((p,i)=>(
                <div key={i} style={{ display:'flex', flexDirection:'column', gap:4 }}>
                  <div style={{ aspectRatio:'1/0.86', borderRadius:5, background:`linear-gradient(150deg, ${p[2]}, var(--uc-bone))`, position:'relative' }}>{p[3] && <span style={{ position:'absolute', top:5, left:5, padding:'1px 6px', background:p[3]==='DEAL'?'var(--co-accent)':(p[3]==='NEW'?'var(--uc-black)':'var(--co-prime)'), color:'#fff', borderRadius:2, fontFamily:'var(--font-mono)', fontSize:5, fontWeight:800 }}>{p[3]}</span>}<span style={{ position:'absolute', bottom:5, right:5, width:16, height:16, borderRadius:999, background:'var(--uc-paper)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:9, color:'var(--fg-1)' }}>＋</span></div>
                  <span style={{ fontFamily:'var(--font-display)', fontWeight:700, fontSize:8, color:'var(--fg-1)', letterSpacing:'-0.01em' }}>{p[0]}</span>
                  <span style={{ fontFamily:'var(--font-mono)', fontSize:8, fontWeight:700, color:'var(--fg-1)' }}>{p[1]}</span>
                </div>
              ))}
            </div>
            {/* categories */}
            <div style={{ padding:'0 12px 12px' }}>
              <div style={{ fontFamily:'var(--font-mono)', fontSize:6, fontWeight:700, letterSpacing:'0.1em', color:'var(--fg-3)', marginBottom:6 }}>SHOP BY DEPARTMENT</div>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:6 }}>{bpSite().nav.slice(0, 4).map((n, i) => [n, ['#E8C87E','#F2A33C','#7BB661','color-mix(in srgb, var(--co-prime) 60%, #fff)'][i]]).map((c,i)=>(<div key={i} style={{ display:'flex', flexDirection:'column', gap:3 }}><div style={{ aspectRatio:'1/1', borderRadius:4, background:`linear-gradient(140deg, ${c[1]}, var(--uc-bone))` }}/><span style={{ fontFamily:'var(--font-mono)', fontSize:6, fontWeight:700, textAlign:'center', color:'var(--fg-2)' }}>{c[0]}</span></div>))}</div>
            </div>
          </div>
        )}
        {kind === 'about' && (
          <div style={{ display:'flex', flexDirection:'column' }}>
            {/* editorial hero */}
            <div style={{ padding:'14px 13px 10px', display:'flex', flexDirection:'column', gap:6 }}>
              <span style={{ display:'inline-flex', alignItems:'center', gap:5, fontFamily:'var(--font-mono)', fontSize:6, fontWeight:700, letterSpacing:'0.16em', color:'var(--fg-3)' }}><span style={{ width:5, height:5, borderRadius:999, background:'var(--co-prime)' }}/>{bpSite().about.eyebrow}</span>
              <span style={{ fontFamily:'var(--font-hero)', fontWeight:700, fontSize:21, letterSpacing:'-0.045em', lineHeight:0.9, color:'var(--fg-1)' }}>{bpSite().about.title}<br/><span style={{ fontFamily:'var(--font-serif)', fontWeight:400 }}>{bpSite().about.titleSerif}</span></span>
            </div>
            {/* overlapping image cards */}
            <div style={{ position:'relative', height:112, margin:'2px 13px 8px' }}>
              <div style={{ position:'absolute', left:0, top:8, width:'58%', aspectRatio:'4/3', borderRadius:5, background:'linear-gradient(150deg, #F2A33C, var(--uc-bone))', transform:'rotate(-4deg)', boxShadow:'0 8px 16px -10px rgba(10,10,10,0.45)' }}/>
              <div style={{ position:'absolute', right:6, top:0, width:'52%', aspectRatio:'3/4', borderRadius:5, background:'linear-gradient(150deg, color-mix(in srgb, var(--co-prime) 35%, #000), var(--uc-bone))', transform:'rotate(6deg)', boxShadow:'0 8px 16px -10px rgba(10,10,10,0.4)' }}/>
              <span style={{ position:'absolute', left:'33%', bottom:2, padding:'3px 8px', background:'var(--uc-paper)', border:'1px solid var(--line-1)', borderRadius:3, fontFamily:'var(--font-mono)', fontSize:5.5, fontWeight:800, letterSpacing:'0.1em', color:'var(--fg-3)', transform:'rotate(-3deg)' }}>{bpSite().about.location}</span>
            </div>
            {/* manifesto */}
            <div style={{ padding:'4px 13px 8px' }}><span style={{ fontFamily:'var(--font-serif)', fontStyle:'italic', fontSize:10.5, lineHeight:1.45, color:'var(--fg-2)' }}>“{bpSite().about.manifesto}”</span></div>
            {/* stat strip */}
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:6, padding:'8px 13px', borderTop:'1px solid var(--line-1)', background:'var(--uc-paper)' }}>{bpSite().about.stats.map((s,i)=>(<div key={i}><div style={{ fontFamily:'var(--font-hero)', fontWeight:800, fontSize:14, letterSpacing:'-0.035em', color:'var(--fg-1)' }}>{s[0]}</div><div style={{ fontFamily:'var(--font-mono)', fontSize:5.5, color:'var(--fg-3)', letterSpacing:'0.08em', textTransform:'uppercase' }}>{s[1]}</div></div>))}</div>
          </div>
        )}
        {kind === 'blog' && (
          <div style={{ display:'flex', flexDirection:'column' }}>
            <div style={{ padding:'12px 13px 8px' }}><span style={{ fontFamily:'var(--font-hero)', fontWeight:700, fontSize:19, letterSpacing:'-0.04em', color:'var(--fg-1)' }}>Resource Center</span></div>
            {/* featured story */}
            <div style={{ margin:'0 13px', borderRadius:6, overflow:'hidden', border:'1px solid var(--line-1)' }}>
              <div style={{ aspectRatio:'16/9', background:'radial-gradient(120% 100% at 30% 10%, #F2A33C, color-mix(in srgb, var(--co-prime) 70%, #000))', position:'relative' }}><span style={{ position:'absolute', top:7, left:7, padding:'2px 7px', background:'var(--co-accent)', color:'#fff', borderRadius:999, fontFamily:'var(--font-mono)', fontSize:6, fontWeight:800, letterSpacing:'0.06em' }}>FEATURED</span></div>
              <div style={{ padding:'9px 11px', background:'var(--uc-paper)', display:'flex', flexDirection:'column', gap:4 }}>
                <span style={{ fontFamily:'var(--font-mono)', fontSize:5.5, fontWeight:700, letterSpacing:'0.12em', color:'var(--fg-3)' }}>{bpSite().blog.tag}</span>
                <span style={{ fontFamily:'var(--font-display)', fontWeight:700, fontSize:12.5, letterSpacing:'-0.018em', lineHeight:1.08, color:'var(--fg-1)' }}>{bpSite().blog.featured}</span>
              </div>
            </div>
            {/* article list */}
            <div style={{ padding:'10px 13px', display:'flex', flexDirection:'column', gap:9 }}>
              {bpSite().blog.articles.map((t, i) => [t, ['5 min','4 min','6 min'][i], ['#E8C87E','#7C6FB0','#E9B44C'][i]]).map((a,i)=>(
                <div key={i} style={{ display:'grid', gridTemplateColumns:'42px 1fr', gap:9, alignItems:'center' }}>
                  <div style={{ aspectRatio:'1/1', borderRadius:4, background:`linear-gradient(150deg, ${a[2]}, var(--uc-bone))` }}/>
                  <div style={{ display:'flex', flexDirection:'column', gap:3 }}>
                    <span style={{ fontFamily:'var(--font-mono)', fontSize:5.5, fontWeight:700, letterSpacing:'0.1em', color:'var(--fg-3)' }}>{a[1].toUpperCase()} READ</span>
                    <span style={{ fontFamily:'var(--font-display)', fontWeight:600, fontSize:10, letterSpacing:'-0.012em', color:'var(--fg-1)' }}>{a[0]}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
// ── 06b CONTENT ──────────────────────────────────────────────────────────────
function BPContent() {
  const screens = [
    { kind: 'home',  label: 'Landing Pages', d: 'Short hero, brand wall, live product tabs, and a department grid — a merchandising surface that gets pros to the full catalog fast.' },
    { kind: 'about', label: 'Brand Story', d: 'Brand story and proof — American manufacturing heritage and credentials that win buyer trust and rank for branded search.' },
    { kind: 'blog',  label: 'Guides & Resources', d: 'How-to and spec content engineered for SEO, GEO, and paid landing — each guide a destination that routes to product.' }
  ];
  return (
    <BPSection id="content" n="07" label="Content" paper tail="STORY · SEO · GEO · PAID">
      <BPHeadline>
        Content that{' '}
        <BPSerif>does the selling.</BPSerif>
      </BPHeadline>
      <p style={{
        marginTop:'clamp(20px, 2.4vw, 28px)', maxWidth:720,
        fontFamily:'var(--font-serif)', fontSize:'clamp(15px, 1.3vw, 18px)',
        lineHeight:1.55, color:'var(--fg-2)'
      }}>
        We build the full mobile content surface for a large catalog: homepage,
        brand story, and field guides. Each screen is structured for SEO and generative
        (GEO) discovery, and tuned as a destination for paid media.
      </p>

      <div style={{
        marginTop:'clamp(32px, 4vw, 56px)',
        display:'grid', gridTemplateColumns:'repeat(3, 1fr)', gap:'clamp(16px, 2.5vw, 32px)'
      }}>
        {screens.map((s, i) => (
          <div key={i} style={{ display:'flex', flexDirection:'column', gap:18 }}>
            <div style={{ maxWidth:260, margin:'0 auto', width:'100%' }}><GfxPhone kind={s.kind}/></div>
            <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
              <div style={{ display:'flex', alignItems:'center', gap:9 }}>
                <span style={{ fontFamily:'var(--font-mono)', fontSize:11, fontWeight:700, color:'var(--fg-3)' }}>0{i+1}</span>
                <span style={{ fontFamily:'var(--font-display)', fontWeight:700, fontSize:'clamp(16px, 1.5vw, 20px)', letterSpacing:'-0.018em', color:'var(--fg-1)' }}>{s.label}</span>
              </div>
              <div style={{ fontFamily:'var(--font-serif)', fontSize:14, lineHeight:1.5, color:'var(--fg-2)' }}>{s.d}</div>
            </div>
          </div>
        ))}
      </div>

      {/* tactics row */}
      <div style={{
        marginTop:'clamp(28px, 3.5vw, 44px)', paddingTop:24, borderTop:'1px solid var(--line-1)',
        display:'flex', gap:18, flexWrap:'wrap',
        fontFamily:'var(--font-mono)', fontSize:11, color:'var(--fg-3)', letterSpacing:'0.06em'
      }}>
        {['MERCHANDISED HOMEPAGE','SEO STRUCTURE','GEO / AI ANSWERS','PAID-MEDIA DESTINATIONS'].map(t => (
          <span key={t} style={{ display:'inline-flex', alignItems:'center', gap:7 }}>
            <span style={{ width:7, height:7, borderRadius:999, background:'var(--uc-signal)' }}/>{t}
          </span>
        ))}
      </div>

      {/* SEO enablement checklist */}
      {(() => {
        const seo = [
          ['Site Crawl', 'Inventory every indexable URL on the old site.'],
          ['301 Redirects', 'Map all live URLs — products, collections, blogs, pages, assets.'],
          ['Title Tags', 'Migrate every title tag as-is unless there&rsquo;s a proven issue.'],
          ['Meta Descriptions', 'Preserve existing descriptions to avoid CTR drops.'],
          ['Heading Structure', 'Keep correct H1–H6 hierarchy through the rebuild.'],
          ['Body Content', 'Retain core on-page content; no major changes mid-migration.'],
          ['Duplicate Control', 'Prevent duplicates from variants, tags, or collections.'],
          ['Internal Links', 'Rebuild contextual links to maintain authority flow.'],
          ['Catalog Sitemap', 'Retain the catalog structure&rsquo;s SEO optimization.'],
          ['Navigation Links', 'Align menus and footer links to SEO priorities.'],
          ['Breadcrumbs', 'Implement breadcrumb navigation and structured data.'],
          ['Canonical Tags', 'Confirm each page self-canonicalizes correctly.'],
          ['Pagination Logic', 'Keep paginated pages crawlable and correctly linked.'],
          ['Facet Management', 'Block filtered, sorted, and parameter URLs from indexing.'],
          ['Alt Text', 'Migrate all image alt text without loss.'],
          ['Image Compression', 'Optimize aggressively for Core Web Vitals.'],
          ['Schema Tags', 'Implement schema markup to best practices.'],
          ['Core Web Vitals', 'Measure and tune LCP, CLS, and INP.'],
          ['Mobile Parity', 'Verify mobile content matches desktop for indexing.'],
          ['Speed Stability', 'Fast, predictable performance to Google&rsquo;s guidelines.'],
          ['Robots.txt', 'Remove staging rules; confirm critical paths crawlable.'],
          ['XML Sitemap', 'Generate a clean sitemap of only indexable URLs.'],
          ['Sitemap Submit', 'Submit to Google and Bing immediately post-launch.'],
          ['Search Console', 'Verify domain, properties, and settings before cutover.']
        ];
        return (
          <div style={{ marginTop: 'clamp(28px, 3.5vw, 44px)' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span aria-hidden="true" style={{ width: 16, height: 2, background: 'var(--uc-signal)' }}/>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--fg-1)' }}>SEO Enablement</span>
              </div>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--fg-3)', letterSpacing: '0.04em' }}>{seo.length}-point migration checklist</span>            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(168px, 1fr))', gap: '1px', background: 'var(--line-1)', border: '1px solid var(--line-1)', borderRadius: 8, overflow: 'hidden' }}>
              {seo.map(([t, d], i) => (
                <div key={i} style={{ background: 'var(--uc-paper)', padding: '11px 14px', display: 'flex', gap: 10, alignItems: 'center' }}>
                  <span aria-hidden="true" style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <svg width="13" height="13" viewBox="0 0 12 12" fill="none"><path d="M2 6.4 L4.8 9 L10 3" stroke="var(--fg-2)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
                  </span>
                  <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 12, letterSpacing: '-0.01em', color: 'var(--fg-1)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t}</span>
                </div>
              ))}
            </div>
          </div>
        );
      })()}
    </BPSection>
  );
}

// ── 07 TECH STACK ──────────────────────────────────────────────────────────
function BPTechStack() {
  const q = useBpPick();
  const rows = [
    { name: 'Shopify Advanced', fn: 'Commerce platform + B2B',   pri: 'start',  cost: '$399/mo' },
    { name: 'Shopify Search & Discovery',  fn: 'Search, filters & recommendations',   pri: 'launch', cost: 'Free' },
    { name: 'Shopify Checkout Blocks',     fn: 'Thank-you & order status page blocks', pri: 'launch', cost: 'Free' },
    { name: 'Shopify Knowledge Base',      fn: 'Help center & self-service',          pri: 'launch', cost: 'Free' },
    { name: 'Shopify Flow',                fn: 'Workflow automation',                 pri: 'launch', cost: 'Free' },
    { name: 'Shopify Bundles',             fn: 'Bundled & grouped products',          pri: 'launch', cost: 'Free' },
    { name: 'Uncap Quotes',                fn: 'B2B quote management',                pri: 'start',  cost: '$90/mo' },
    { name: 'Uncap Connect',               fn: 'ERP ↔ Shopify integration',           pri: 'start',  cost: '$' + q.connect.plan + '/mo' },
    { name: 'Klaviyo Email',               fn: 'Email marketing & automation',        pri: 'launch', cost: 'From $20/mo' },
    { name: 'JudgeMe',                     fn: 'Product reviews, store reviews, UGC & FAQs', pri: 'launch', cost: '$15/mo' },
    { name: 'Matrixify',                   fn: 'Bulk import / export & migration',    pri: 'start',  cost: '$50/mo' }
  ];
  const priMeta = {
    start:  { l: 'Needed to start',  c: 'var(--uc-signal)', fg: 'var(--uc-black)' },
    launch: { l: 'Needed on launch', c: '#FF8B37',          fg: 'var(--uc-black)' },
    future: { l: 'Future phase',     c: 'transparent',      fg: 'var(--fg-3)', outline: true }
  };
  return (
    <BPSection id="techstack" n="08" label="Architecture" dark grid tail="WHAT IT RUNS ON">
      <BPHeadline dark>
        A stack chosen for{' '}
        <BPSerif>longevity.</BPSerif>
      </BPHeadline>

      <p style={{ marginTop:'clamp(16px, 2vw, 22px)', maxWidth:760, fontFamily:'var(--font-serif)', fontSize:'clamp(15px, 1.3vw, 18px)', lineHeight:1.55, color:'var(--uc-stone-300)' }}>
        Streamlining operations and omni-channel marketing matter as much as the storefront itself. We wire up the critical integrations — through Shopify apps or connection bridges — so everything syncs in real time. The platforms we manage include, but aren&rsquo;t limited to:
      </p>

      {/* ── Architecture diagram: the stack as layered tiers ── */}
      <div style={{ marginTop:'clamp(28px, 3.5vw, 44px)' }}>
        <div style={{ display:'flex', alignItems:'baseline', justifyContent:'space-between', marginBottom:18, flexWrap:'wrap', gap:8 }}>
          <span style={{ fontFamily:'var(--font-mono)', fontSize:11, fontWeight:700, letterSpacing:'0.14em', textTransform:'uppercase', color:'var(--uc-stone-500)' }}>How it fits together</span>
          <span style={{ fontFamily:'var(--font-mono)', fontSize:10, color:'var(--uc-stone-500)', letterSpacing:'0.04em' }}>Shopify Advanced at the core · everything else swappable</span>
        </div>

        {(() => {
          const layers = [
            { tier:'04', name:'Growth & Intelligence', note:'After launch', tools:[['Shopify Flow','launch'],['Shopify Knowledge Base','launch'],['Klaviyo Email','launch'],['JudgeMe','launch']] },
            { tier:'03', name:'Experience & Engagement', note:'Customer-facing', tools:[['Shopify Search & Discovery','launch'],['Shopify Checkout Blocks','launch'],['Shopify Bundles','launch'],['Uncap Quotes','start']] },
            { tier:'02', name:'Data & Integration', note:'System of record', tools:[['Uncap Connect','start'],['Matrixify','start']] },
            { tier:'01', name:'Commerce Core', note:'Foundation', tools:[['Shopify Advanced','start']], core:true }
          ];
          const chip = { start:{ bg:'var(--uc-signal)', fg:'var(--uc-black)' }, launch:{ bg:'#FF8B37', fg:'var(--uc-black)' }, future:{ bg:'transparent', fg:'var(--uc-stone-300)', outline:true } };
          return (
            <div style={{ display:'flex', gap:'clamp(12px, 1.6vw, 20px)' }}>
              {/* flow rail */}
              <div style={{ flexShrink:0, width:'clamp(30px, 3.4vw, 44px)', display:'flex', flexDirection:'column', alignItems:'center', position:'relative' }}>
                <span style={{ fontFamily:'var(--font-mono)', fontSize:8, fontWeight:700, letterSpacing:'0.1em', color:'var(--uc-stone-500)', writingMode:'vertical-rl', transform:'rotate(180deg)', whiteSpace:'nowrap', marginBottom:8 }}>USER-FACING</span>
                <div style={{ flex:1, width:1, background:'linear-gradient(var(--uc-signal), #FF8B37, #2B2B2B)' }}/>
                <span style={{ marginTop:8, color:'var(--uc-stone-500)', fontSize:11 }}>▾</span>
                <span style={{ fontFamily:'var(--font-mono)', fontSize:8, fontWeight:700, letterSpacing:'0.1em', color:'var(--uc-stone-500)', writingMode:'vertical-rl', transform:'rotate(180deg)', whiteSpace:'nowrap', marginTop:8 }}>FOUNDATION</span>
              </div>

              {/* tiers */}
              <div style={{ flex:1, display:'flex', flexDirection:'column', gap:10 }}>
                {layers.map((L) => (
                  <div key={L.tier} style={{
                    display:'grid', gridTemplateColumns:'minmax(0,280px) minmax(0,1fr)', gap:'clamp(14px,2vw,28px)', alignItems:'center',
                    padding:'clamp(14px,1.8vw,20px) clamp(16px,2vw,24px)',
                    background: L.core ? 'var(--uc-paper)' : '#121212',
                    border:'1px solid ' + (L.core ? 'var(--uc-paper)' : '#1F1F1F'),
                    borderRadius:6, position:'relative', overflow:'hidden'
                  }}>
                    {L.core && <span aria-hidden="true" style={{ position:'absolute', left:0, top:0, bottom:0, width:4, background:'var(--uc-signal)' }}/>}
                    <div style={{ display:'flex', alignItems:'center', gap:13, minWidth:0 }}>
                      <span style={{ fontFamily:'var(--font-hero)', fontWeight:800, fontSize:'clamp(26px,3vw,40px)', letterSpacing:'-0.04em', lineHeight:0.9, flexShrink:0, color: L.core ? 'var(--fg-3)' : 'var(--uc-stone-500)' }}>{L.tier}</span>
                      <div style={{ display:'flex', flexDirection:'column', gap:3, minWidth:0 }}>
                        <span style={{ fontFamily:'var(--font-hero)', fontWeight:700, fontSize:'clamp(15px,1.5vw,20px)', letterSpacing:'-0.025em', whiteSpace:'nowrap', color: L.core ? 'var(--uc-black)' : 'var(--uc-paper)' }}>{L.name}</span>
                        <span style={{ fontFamily:'var(--font-mono)', fontSize:8.5, fontWeight:700, letterSpacing:'0.1em', textTransform:'uppercase', color: L.core ? 'var(--fg-3)' : 'var(--uc-stone-500)' }}>{L.note}</span>
                      </div>
                    </div>
                    <div style={{ display:'flex', gap:8, flexWrap:'wrap', justifyContent:'flex-end' }}>
                      {L.tools.map(([t,p]) => {
                        const c = chip[p];
                        return (
                          <span key={t} style={{
                            padding:'6px 12px', borderRadius:5,
                            background: c.outline ? 'transparent' : c.bg,
                            border: c.outline ? '1px solid #2B2B2B' : 'none',
                            fontFamily:'var(--font-display)', fontWeight:700, fontSize:'clamp(12px,1.2vw,15px)', letterSpacing:'-0.01em',
                            color: c.outline ? c.fg : c.fg, whiteSpace:'nowrap'
                          }}>{t}</span>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}
      </div>

      <div style={{ marginTop:'clamp(28px, 3.5vw, 44px)', background:'#15120D', border:'1px solid #241F18', borderRadius:12, padding:'clamp(18px, 2.4vw, 32px)' }}>
      <div style={{ border:'1px solid #1F1F1F', borderRadius:6, overflow:'hidden' }}>
        {/* Header */}
        <div style={{ display:'grid', gridTemplateColumns:'minmax(0,1.2fr) minmax(0,1.5fr) minmax(0,1fr) 120px', gap:16, padding:'12px 18px', background:'#0F0F0F', borderBottom:'1px solid #1F1F1F', fontFamily:'var(--font-mono)', fontSize:10, fontWeight:700, letterSpacing:'0.12em', textTransform:'uppercase', color:'var(--uc-stone-500)' }}>
          <span>Name</span><span>Functionality</span><span style={{ textAlign:'center' }}>Priority</span><span style={{ textAlign:'right' }}>Cost</span>
        </div>
        {/* Rows */}
        {rows.map((r, i) => {
          const m = priMeta[r.pri];
          return (
            <div key={i} style={{ display:'grid', gridTemplateColumns:'minmax(0,1.2fr) minmax(0,1.5fr) minmax(0,1fr) 120px', gap:16, padding:'14px 18px', borderBottom: i < rows.length-1 ? '1px solid #1F1F1F' : 'none', alignItems:'center' }}>
              <span style={{ fontFamily:'var(--font-display)', fontWeight:700, fontSize:'clamp(14px,1.3vw,17px)', letterSpacing:'-0.012em', color:'var(--uc-paper)' }}>{r.name}</span>
              <span style={{ fontFamily:'var(--font-serif)', fontSize:14, color:'var(--uc-stone-300)' }}>{r.fn}</span>
              <span style={{ justifySelf:'center' }}>
                <span style={{ display:'inline-flex', alignItems:'center', gap:7, padding:'4px 10px', borderRadius:999, background: m.outline ? 'transparent' : m.c, border: m.outline ? '1px solid #2B2B2B' : 'none', fontFamily:'var(--font-mono)', fontSize:9.5, fontWeight:700, letterSpacing:'0.06em', textTransform:'uppercase', color: m.outline ? 'var(--uc-stone-300)' : m.fg, textAlign:'center' }}>
                  {!m.outline && <span style={{ width:5, height:5, borderRadius:999, background:'var(--uc-black)' }}/>}
                  {m.l}
                </span>
              </span>
              <span style={{ fontFamily:'var(--font-mono)', fontSize:13, fontWeight:700, color:'var(--uc-paper)', textAlign:'right' }}>{r.cost}</span>
            </div>
          );
        })}
        {/* Footer total */}
        <div style={{ display:'grid', gridTemplateColumns:'minmax(0,1.2fr) minmax(0,1.5fr) minmax(0,1fr) 120px', gap:16, padding:'14px 18px', borderTop:'1px solid #2B2B2B', background:'#0F0F0F', alignItems:'center' }}>
          <span style={{ fontFamily:'var(--font-mono)', fontSize:10, fontWeight:700, letterSpacing:'0.12em', textTransform:'uppercase', color:'var(--uc-signal)' }}>Est. monthly</span>
          <span style={{ fontFamily:'var(--font-serif)', fontSize:13, color:'var(--uc-stone-500)' }}>Platform + apps at launch, before one-time setup</span>
          <span/>
          <span style={{ fontFamily:'var(--font-hero)', fontWeight:800, fontSize:'clamp(18px,1.8vw,24px)', letterSpacing:'-0.03em', color:'var(--uc-paper)', textAlign:'right' }}>{'~$' + (574 + q.connect.plan).toLocaleString('en-US') + '/mo'}</span>
        </div>
      </div>
      <div style={{ marginTop:16, display:'flex', gap:18, flexWrap:'wrap', fontFamily:'var(--font-mono)', fontSize:10, color:'var(--uc-stone-500)', letterSpacing:'0.06em' }}>
        <span style={{ display:'inline-flex', alignItems:'center', gap:6 }}><span style={{ width:8,height:8,borderRadius:999,background:'var(--uc-signal)' }}/>NEEDED TO START</span>
        <span style={{ display:'inline-flex', alignItems:'center', gap:6 }}><span style={{ width:8,height:8,borderRadius:999,background:'#FF8B37' }}/>NEEDED ON LAUNCH</span>
        <span style={{ display:'inline-flex', alignItems:'center', gap:6 }}><span style={{ width:8,height:8,borderRadius:999,border:'1px solid #2B2B2B' }}/>FUTURE PHASE</span>
        <span style={{ marginLeft:'auto' }}>↳ Swappable to your existing vendors</span>
      </div>
      </div>

    </BPSection>
  );
}

// ── Shared Shopify admin left navigation (used by both Uncap apps) ─────────
function ShopAdminNav({ activeApp }) {
  const pFont = '-apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  const I = (p) => <svg viewBox="0 0 18 18" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink:0 }}>{p}</svg>;
  const main = [
    ['Home', I(<><path d="M3 8 L9 3 L15 8"/><path d="M5 8 V15 H13 V8"/></>)],
    ['Orders', I(<><path d="M5 6 V5.5 a4 4 0 0 1 8 0 V6"/><path d="M4 6 H14 L13.2 15 H4.8 Z"/></>)],
    ['Products', I(<><path d="M4 5 H14 V14 H4 Z"/><path d="M4 8 H14"/></>)],
    ['Customers', I(<><circle cx="9" cy="7" r="2.6"/><path d="M4 15 c0-3 10-3 10 0"/></>)],
    ['Marketing', I(<><path d="M4 8 L12 4 V14 L4 10 Z"/><path d="M4 8 v3"/></>)],
    ['Discounts', I(<><path d="M5 11 L12 4"/><circle cx="6.2" cy="5.6" r=".8"/><circle cx="11" cy="10.4" r=".8"/></>)],
    ['Content', I(<><path d="M5 3 H11 L14 6 V15 H5 Z"/><path d="M7 9 H12 M7 12 H11"/></>)],
    ['Analytics', I(<><path d="M4 14 V9 M9 14 V4 M14 14 V10"/></>)]
  ];
  const channels = [
    ['Online Store', I(<><circle cx="9" cy="9" r="6"/><path d="M3 9 H15"/><path d="M9 3 a8 8 0 0 1 0 12 a8 8 0 0 1 0 -12"/></>)],
    ['Point of Sale', I(<><path d="M4 4 H14 V11 H4 Z"/><path d="M6 14 H12"/></>)]
  ];
  const NavItem = ({ label, icon, active, badge }) => (
    <div style={{ display:'flex', alignItems:'center', gap:9, padding:'6px 9px', borderRadius:8, fontFamily:pFont, fontSize:12, fontWeight: active?700:500, color: active?'#1A1A1A':'#4A4A4A', background: active?'#FFFFFF':'transparent', boxShadow: active?'0 1px 0 rgba(0,0,0,0.06)':'none' }}>
      {icon}
      <span style={{ flex:1, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{label}</span>
      {badge && <span style={{ fontFamily:pFont, fontSize:9.5, fontWeight:700, color:'#4A4A4A', background:'#DADADA', borderRadius:6, padding:'1px 6px' }}>{badge}</span>}
    </div>
  );
  const Group = ({ children }) => <span style={{ fontFamily:pFont, fontSize:10, fontWeight:600, letterSpacing:'0.02em', color:'#8A8A8A', padding:'4px 9px', marginTop:8 }}>{children}</span>;
  const Child = ({ label, active }) => (
    <div style={{ display:'flex', alignItems:'center', padding:'5px 9px 5px 33px', borderRadius:8, fontFamily:pFont, fontSize:12, fontWeight: active?700:500, color: active?'#1A1A1A':'#4A4A4A', background: active?'#FFFFFF':'transparent', boxShadow: active?'0 1px 0 rgba(0,0,0,0.06)':'none' }}>{label}</div>
  );
  const AppParent = ({ label, glyph, open, active }) => (
    <div style={{ display:'flex', alignItems:'center', gap:9, padding:'6px 9px', borderRadius:8, fontFamily:pFont, fontSize:12, fontWeight: (open||active)?700:500, color: (open||active)?'#1A1A1A':'#4A4A4A', background: active?'#FFFFFF':'transparent', boxShadow: active?'0 1px 0 rgba(0,0,0,0.06)':'none' }}>
      <span style={{ width:15, height:15, borderRadius:4, background:'#1A1A1A', display:'flex', alignItems:'center', justifyContent:'center', fontFamily:pFont, fontSize:9, fontWeight:800, color:'#95BF47', flexShrink:0 }}>{glyph}</span>
      <span style={{ flex:1, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{label}</span>
      <span style={{ color:'#8A8A8A', fontSize:10 }}>{open ? '▾' : '›'}</span>
    </div>
  );
  return (
    <div style={{ flexShrink:0, width:'clamp(132px, 15vw, 174px)', background:'#EBEBEB', borderRight:'1px solid #DEDEDE', padding:'12px 10px', display:'flex', flexDirection:'column', gap:1 }}>
      {main.map(([l,ic]) => <NavItem key={l} label={l} icon={ic} badge={l==='Orders'?'6':null}/>)}
      <Group>Sales channels</Group>
      {channels.map(([l,ic]) => <NavItem key={l} label={l} icon={ic}/>)}
      <Group>Apps</Group>
      {/* Uncap Quotes — expandable */}
      <AppParent label="Uncap Quotes" glyph="▤" open={activeApp==='quotes'}/>
      {activeApp==='quotes' && <>
        <Child label="Requests"/>
        <Child label="Quotes" active/>
        <Child label="Accounts"/>
        <Child label="Settings"/>
      </>}
      {/* Uncap Connect — expandable */}
      <AppParent label="Uncap Connect" glyph="⌖" open={activeApp==='connect'}/>
      {activeApp==='connect' && <>
        <Child label="Overview" active/>
        <Child label="Field mapping"/>
        <Child label="Sync logs"/>
        <Child label="Settings"/>
      </>}
    </div>
  );
}

// ── Uncap Quotes — Quotes tab (Shopify-embedded app, Polaris) ──────────────
function GfxQuotes() {
  const pFont = '-apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  const tabs = [['All','22'],['Drafts','1'],['Sent','1'],['Viewed','3'],['Commented','4'],['Approved','5'],['Paid','7']];
  const rows = [
    { id:'Q-2087', dt:'2026-05-28', co:'Midwest Fabrication LLC', cu:'Dale Wojcik',     it:'509',  tot:'$2,406.06', exp:'2026-06-12', st:'Viewed',   cm:true },
    { id:'Q-2086', dt:'2026-05-28', co:'Rust Belt Welding Supply', cu:'Stan Petryk',     it:'20',   tot:'$2,182.80', exp:'2026-06-15', st:'Draft' },
    { id:'Q-2085', dt:'2026-05-27', co:'Great Lakes Industrial',  cu:'Sandra Liu',      it:'1230', tot:'$5,074.55', exp:'2026-06-22', st:'Approved' },
    { id:'Q-2084', dt:'2026-05-27', co:'Allegheny Iron & Forge',  cu:'Carl Bregović',   it:'12',   tot:'$1,536.52', exp:'2026-06-20', st:'Viewed',   cm:true },
    { id:'Q-2083', dt:'2026-05-27', co:'Harbor Steel Works',      cu:'Erik Lindqvist',  it:'4',    tot:'$1,060.25', exp:'2026-06-09', st:'Paid',     arch:true },
    { id:'Q-2082', dt:'2026-05-08', co:'Cascade Machine Tooling', cu:'Jen Park',        it:'4',    tot:'$2,708.16', exp:'2026-05-20', st:'Expired',  arch:true },
    { id:'Q-2081', dt:'2026-05-27', co:'Birch Run Manufacturing', cu:'Travis McCready', it:'259',  tot:'$1,244.44', exp:'2026-06-14', st:'Paid',     arch:true }
  ];
  const initials = (n) => n.split(' ').map(w=>w[0]).slice(0,2).join('').toUpperCase();
  const StatusBadge = ({ st }) => {
    const map = {
      Viewed:   { bg:'#ECE6FF', fg:'#4A26A8', dot:'#7B57D6' },
      Draft:    { bg:'#EBEBEB', fg:'#616161', dot:null },
      Approved: { bg:'#CDFEE1', fg:'#014B40', dot:'#29845A' },
      Paid:     { bg:'#F1F1F1', fg:'#616161', dot:'#8A8A8A' },
      Expired:  { bg:'#FFF1E3', fg:'#5E3B00', dot:'#B98900' },
      Declined: { bg:'#FDD9D6', fg:'#8E1F0B', dot:'#D72C0D' }
    };
    const t = map[st] || map.Draft;
    return <span style={{ display:'inline-flex', alignItems:'center', gap:5, fontFamily:pFont, fontSize:11, fontWeight:600, color:t.fg, background:t.bg, borderRadius:8, padding:'2px 8px', whiteSpace:'nowrap' }}>{t.dot && <span style={{ width:6, height:6, borderRadius:999, background:t.dot }}/>}{st}</span>;
  };
  const gridCols = 'minmax(0,72px) minmax(0,84px) minmax(0,1.3fr) minmax(0,1.1fr) minmax(0,46px) minmax(0,84px) minmax(0,84px) minmax(0,86px)';
  return (
    <div style={{ border:'1px solid var(--line-2)', borderRadius:12, overflow:'hidden', boxShadow:'0 24px 60px -32px rgba(10,10,10,0.45)' }}>
      {/* Shopify admin top bar */}
      <div style={{ display:'flex', alignItems:'center', gap:12, padding:'9px 14px', background:'#1A1A1A' }}>
        <span style={{ display:'inline-flex', alignItems:'center', gap:7 }}>
          <span style={{ width:20, height:20, borderRadius:5, background:'#95BF47', display:'flex', alignItems:'center', justifyContent:'center', fontFamily:pFont, fontSize:12, fontWeight:800, color:'#1A1A1A' }}>S</span>
          <span style={{ fontFamily:pFont, fontSize:11.5, fontWeight:600, color:'#E3E3E3' }}>{brandHandle()}-supply</span>
        </span>
        <span style={{ flex:1, maxWidth:360, margin:'0 auto', display:'flex', alignItems:'center', gap:7, background:'#303030', borderRadius:8, padding:'6px 11px' }}>
          <span style={{ color:'#8A8A8A', fontSize:11 }}>⌕</span>
          <span style={{ fontFamily:pFont, fontSize:11, color:'#8A8A8A' }}>Search</span>
        </span>
        <span style={{ width:22, height:22, borderRadius:999, background:'linear-gradient(135deg,#5C6AC4,#202E78)', display:'flex', alignItems:'center', justifyContent:'center', fontFamily:pFont, fontSize:10, fontWeight:700, color:'#fff' }}>D</span>
      </div>

      <div style={{ display:'flex', background:'#F1F1F1' }}>
        {/* Shopify left navigation */}
        <ShopAdminNav activeApp="quotes"/>

        {/* Polaris page */}
        <div style={{ flex:1, minWidth:0, padding:'clamp(16px,2vw,24px)', display:'flex', flexDirection:'column', gap:14 }}>
          {/* page header */}
          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:14, flexWrap:'wrap' }}>
            <span style={{ fontFamily:pFont, fontSize:'clamp(18px,1.8vw,22px)', fontWeight:700, color:'#1A1A1A', letterSpacing:'-0.01em' }}>Quotes</span>
            <div style={{ display:'flex', gap:8 }}>
              <span style={{ fontFamily:pFont, fontSize:12, fontWeight:600, color:'#303030', background:'#FFFFFF', border:'1px solid #E3E3E3', borderRadius:8, padding:'7px 13px', boxShadow:'0 1px 0 rgba(0,0,0,0.05)' }}>Export</span>
              <span style={{ fontFamily:pFont, fontSize:12, fontWeight:600, color:'#FFFFFF', background:'#303030', borderRadius:8, padding:'7px 13px' }}>＋ Create quote</span>
            </div>
          </div>

          {/* card: tabs + filters + table */}
          <div style={{ background:'#FFFFFF', border:'1px solid #E3E3E3', borderRadius:12, boxShadow:'0 1px 0 rgba(0,0,0,0.05)', overflow:'hidden' }}>
            {/* tabs */}
            <div style={{ display:'flex', alignItems:'center', gap:2, padding:'8px 10px', borderBottom:'1px solid #F1F1F1', flexWrap:'wrap' }}>
              {tabs.map(([l,c],i)=>(
                <span key={l} style={{ display:'inline-flex', alignItems:'center', gap:5, fontFamily:pFont, fontSize:12, fontWeight: i===0?700:500, color: i===0?'#1A1A1A':'#616161', background: i===0?'#F1F1F1':'transparent', borderRadius:8, padding:'5px 10px' }}>{l}<span style={{ color:'#8A8A8A', fontWeight:400 }}>{c}</span></span>
              ))}
            </div>
            {/* filter row */}
            <div style={{ display:'flex', alignItems:'center', gap:8, padding:'10px 12px', borderBottom:'1px solid #F1F1F1' }}>
              <span style={{ flex:1, maxWidth:300, display:'flex', alignItems:'center', gap:7, background:'#FFFFFF', border:'1px solid #E3E3E3', borderRadius:8, padding:'6px 11px' }}>
                <span style={{ color:'#8A8A8A', fontSize:11 }}>⌕</span>
                <span style={{ fontFamily:pFont, fontSize:12, color:'#8A8A8A' }}>Search quotes</span>
              </span>
              <span style={{ fontFamily:pFont, fontSize:11.5, fontWeight:600, color:'#303030', background:'#FFFFFF', border:'1px solid #E3E3E3', borderRadius:8, padding:'6px 11px' }}>⚲ Filter</span>
              <span style={{ fontFamily:pFont, fontSize:11.5, fontWeight:600, color:'#303030', background:'#FFFFFF', border:'1px solid #E3E3E3', borderRadius:8, padding:'6px 11px' }}>⇅ Sort</span>
            </div>
            {/* table header */}
            <div style={{ display:'grid', gridTemplateColumns:gridCols, gap:'clamp(6px,1vw,12px)', padding:'9px 16px', background:'#FAFAFA', borderBottom:'1px solid #E3E3E3' }}>
              {[['Quote','left'],['Created','left'],['Company','left'],['Customer','left'],['Items','right'],['Total','right'],['Expires','left'],['Status','right']].map(([h,a],i)=>(<span key={i} style={{ fontFamily:pFont, fontSize:10.5, fontWeight:600, color:'#616161', textAlign:a }}>{h}</span>))}
            </div>
            {/* rows */}
            {rows.map((r,i)=>(
              <div key={r.id} style={{ display:'grid', gridTemplateColumns:gridCols, gap:'clamp(6px,1vw,12px)', padding:'10px 16px', borderBottom: i<rows.length-1?'1px solid #F1F1F1':'none', alignItems:'center', opacity: r.arch?0.62:1 }}>
                <span style={{ fontFamily:pFont, fontSize:12, fontWeight:500, color:'#1A1A1A', display:'inline-flex', alignItems:'center', gap:5 }}>{r.id}{r.cm && <span style={{ color:'#8A8A8A', fontSize:11 }}>💬</span>}</span>
                <span style={{ fontFamily:pFont, fontSize:11.5, color:'#8A8A8A', whiteSpace:'nowrap' }}>{r.dt}</span>
                <span style={{ fontFamily:pFont, fontSize:12, fontWeight:500, color:'#1A1A1A', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{r.co}</span>
                <span style={{ display:'inline-flex', alignItems:'center', gap:7, minWidth:0 }}>
                  <span style={{ width:20, height:20, borderRadius:999, background:'#E0E7F5', color:'#3F5CA8', flexShrink:0, display:'flex', alignItems:'center', justifyContent:'center', fontFamily:pFont, fontSize:8.5, fontWeight:700 }}>{initials(r.cu)}</span>
                  <span style={{ fontFamily:pFont, fontSize:12, fontWeight:500, color:'#1A1A1A', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{r.cu}</span>
                </span>
                <span style={{ fontFamily:pFont, fontSize:12, color:'#303030', textAlign:'right' }}>{r.it}</span>
                <span style={{ fontFamily:pFont, fontSize:12, fontWeight:600, color:'#1A1A1A', textAlign:'right' }}>{r.tot}</span>
                <span style={{ fontFamily:pFont, fontSize:11.5, color:'#8A8A8A', whiteSpace:'nowrap' }}>{r.exp}</span>
                <span style={{ justifySelf:'end' }}><StatusBadge st={r.st}/></span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── 08 B2B ENABLEMENT ───────────────────────────────────────────────────────
function BPB2B() {
  const caps = [
    { t: 'Company accounts & roles', d: 'Multi-buyer companies, permissions, and spend limits per seat.' },
    { t: 'Catalog & price lists', d: 'Customer-specific catalogs, contract pricing, and volume breaks.' },
    { t: 'Quotes & approvals', d: 'Request, negotiate, and convert quotes to orders inside Shopify.' },
    { t: 'Payment terms', d: 'NET terms, PO numbers, and buyer-managed ship-to addresses at checkout.' },
    { t: 'Quick order & reorder', d: 'One-click reorders, saved lists, and fast repeat ordering.' },
    { t: 'Sales rep tools', d: 'Order on behalf of, account dashboards, and assisted selling.' }
  ];
  const channels = ['Storefront', 'B2B Portal', 'Point of Sale', 'Sales Reps'];
  return (
    <BPSection id="b2b" n="09" label="Unified" paper tail="ONE OPERATION">
      <BPHeadline>
        One experience{' '}
        <BPSerif>across every channel.</BPSerif>
      </BPHeadline>
      <p style={{ marginTop:'clamp(20px, 2.4vw, 28px)', maxWidth:640, fontFamily:'var(--font-serif)', fontSize:'clamp(15px, 1.3vw, 18px)', lineHeight:1.5, color:'var(--fg-2)' }}>
        Native Shopify B2B primitives, configured for your accounts, terms, and sales motion — no bolt-on platform required.
      </p>

      {/* Convergence diagram + capability list */}
      <div style={{ marginTop:'clamp(32px, 4vw, 56px)', display:'grid', gridTemplateColumns:'minmax(0, 0.85fr) minmax(0, 1.15fr)', gap:'clamp(28px, 4vw, 64px)', alignItems:'center' }}>
        {/* Channels → one core */}
        <div style={{ display:'grid', gridTemplateColumns:'minmax(0,1fr) minmax(0,auto) minmax(0,auto)', gap:'clamp(10px,1.4vw,18px)', alignItems:'center' }}>
          <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
            {channels.map((c, i) => (
              <div key={i} style={{ fontFamily:'var(--font-mono)', fontSize:11, fontWeight:700, letterSpacing:'0.04em', color:'var(--fg-1)', padding:'10px 12px', border:'1px solid var(--line-2)', borderRadius:5, background:'var(--uc-paper)', textAlign:'center', whiteSpace:'nowrap' }}>{c}</div>
            ))}
          </div>
          {/* connectors */}
          <svg viewBox="0 0 60 200" preserveAspectRatio="none" style={{ width:'clamp(36px,5vw,60px)', height:'100%', alignSelf:'stretch' }}>
            {[28, 76, 124, 172].map((y, i) => (
              <path key={i} d={`M0 ${y} C 30 ${y}, 30 100, 60 100`} fill="none" stroke="var(--uc-stone-500)" strokeWidth="1.4"/>
            ))}
            <circle cx="58" cy="100" r="3" fill="var(--uc-signal)" stroke="var(--uc-black)" strokeWidth="1"/>
          </svg>
          {/* one core */}
          <div style={{ width:'clamp(78px,9vw,116px)', aspectRatio:'1/1', borderRadius:999, background:'var(--uc-black)', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:2, boxShadow:'0 0 0 6px rgba(232,255,82,0.14)' }}>
            <span style={{ fontFamily:'var(--font-hero)', fontWeight:700, fontSize:'clamp(15px,1.6vw,20px)', letterSpacing:'-0.03em', color:'var(--uc-paper)' }}>One</span>
            <span style={{ fontFamily:'var(--font-mono)', fontSize:8, letterSpacing:'0.16em', color:'var(--uc-signal)' }}>SHOPIFY CORE</span>
          </div>
        </div>

        {/* Capability list */}
        <div style={{ display:'flex', flexDirection:'column', borderTop:'1px solid var(--line-1)' }}>
          {caps.map((x, i) => (
            <div key={i} style={{ display:'grid', gridTemplateColumns:'minmax(0,40px) minmax(0,1fr)', gap:16, alignItems:'baseline', padding:'clamp(13px,1.5vw,18px) 0', borderBottom:'1px solid var(--line-1)', position:'relative' }}>
              <span aria-hidden="true" style={{ position:'absolute', top:0, left:0, width:16, height:2, background:'var(--uc-signal)' }}/>
              <span style={{ fontFamily:'var(--font-mono)', fontSize:11, color:'var(--fg-3)' }}>{String(i+1).padStart(2,'0')}</span>
              <div>
                <span style={{ fontFamily:'var(--font-display)', fontWeight:700, fontSize:'clamp(15px,1.4vw,19px)', letterSpacing:'-0.015em', color:'var(--fg-1)' }}>{x.t}</span>
                <span style={{ fontFamily:'var(--font-serif)', fontSize:14, lineHeight:1.4, color:'var(--fg-2)', display:'block', marginTop:3 }}>{x.d}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
      {/* Uncap Quotes app — Quotes tab */}
      <div style={{ marginTop:'clamp(44px, 5.5vw, 80px)' }}>
        <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:'clamp(16px, 1.8vw, 22px)' }}>
          <span aria-hidden="true" style={{ width:16, height:2, background:'var(--uc-signal)' }}/>
          <span style={{ fontFamily:'var(--font-mono)', fontSize:11, fontWeight:700, letterSpacing:'0.12em', textTransform:'uppercase', color:'var(--fg-3)' }}>Uncap Quotes · Shopify admin</span>
        </div>
        <BPHeadline>
          Quote management,{' '}
          <BPSerif>start to signed.</BPSerif>
        </BPHeadline>
        <p style={{ marginTop:'clamp(16px, 2vw, 24px)', maxWidth:680, fontFamily:'var(--font-serif)', fontSize:'clamp(15px, 1.3vw, 18px)', lineHeight:1.5, color:'var(--fg-2)', textWrap:'pretty' }}>
          Capture requests, build and send quotes, run approvals, negotiate line by line with threaded comments, collect payment against invoices, and collaborate with your team and buyers — every quote, end to end, inside Shopify.
        </p>
        <div style={{ marginTop:'clamp(24px, 3vw, 40px)' }}>
          <GfxQuotes/>
        </div>
      </div>

      <div style={{ marginTop:20, fontFamily:'var(--font-mono)', fontSize:11, color:'var(--fg-3)', letterSpacing:'0.06em' }}>
        ↳ Built on Shopify B2B (Advanced) · extended by Uncap products where needed
      </div>
    </BPSection>
  );
}

// ── 09 AGENTIC ──────────────────────────────────────────────────────────────
function BPAgentic() {
  const caps = [
    { t: 'AI storefront search', d: 'Shoppers ask in plain language — "' + bpSite().searchExample + '" — and land on the right SKU.' },
    { t: 'Agent-ready catalog', d: 'A machine-readable storefront so external agents — ChatGPT, Perplexity — can find and buy your products.' },
    { t: 'Agentic checkout', d: 'Universal Cart and delegated checkout let trusted agents transact, securely, on Shopify rails.' },
    { t: 'AEO optimized', d: 'FAQ content, JSON-LD, and the technical components that make products discoverable to AI.' }
  ];
  const chat = [
    { who: 'buyer', text: 'I need ' + P(0).name + ' and ' + P(1).name + '.' },
    { who: 'agent', text: 'Here are the right SKUs at your account pricing:' },
    { who: 'cards', items: [
      { t: P(0).name, price: P(0).price, c: '#9C8F7A', qty: '×4', icon: <g stroke="#fff" strokeWidth="2.4" strokeLinecap="round"><path d="M10 14 L40 14 M8 24 L38 24 M10 34 L40 34"/><path d="M10 14 q3 5 0 10 q-3 5 0 10 M24 14 q3 5 0 10 q-3 5 0 10 M38 14 q3 5 0 10 q-3 5 0 10"/></g> },
      { t: P(1).name, price: P(1).price, c: '#8A8780', qty: '×1', icon: <g stroke="#fff" strokeWidth="2.4" fill="none"><circle cx="24" cy="24" r="14"/><circle cx="24" cy="24" r="8"/><path d="M24 10 L24 4 M38 24 q5 -1 6 -4" strokeLinecap="round"/></g> }
    ] },
    { who: 'buyer', text: 'Add both, ship to our main location, NET-30.' }
  ];
  return (
    <BPSection id="agentic" n="10" label="Agentic" dark tail="THE AI-ENABLED STORE">
      <BPHeadline dark>
        Built for the{' '}
        <span style={{ fontFamily: 'var(--font-serif)', fontWeight: 400, color: 'var(--uc-stone-300)' }}>agentic web.</span>
      </BPHeadline>
      <p style={{ marginTop: 'clamp(20px, 2.4vw, 28px)', maxWidth: 640, fontFamily: 'var(--font-serif)', fontSize: 'clamp(15px, 1.3vw, 18px)', lineHeight: 1.5, color: 'var(--uc-stone-300)' }}>
        Shopify is becoming AI-native — and so is your store. Buyers shop by conversation,
        and AI agents discover, compare, and check out on your catalog. We build it ready for both.
      </p>

      <div style={{ marginTop: 'clamp(32px, 4vw, 56px)', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.15fr)', gap: 'clamp(28px, 4vw, 64px)', alignItems: 'center' }}>
        {/* chat mock */}
        <div style={{ border: '1px solid #1F1F1F', borderRadius: 12, background: '#121212', overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '11px 16px', borderBottom: '1px solid #1F1F1F' }}>
            <span style={{ width: 18, height: 18, borderRadius: 999, background: 'var(--uc-signal)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-mono)', fontSize: 9, fontWeight: 800, color: 'var(--uc-black)' }}>✦</span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--uc-stone-300)' }}>Shop Assistant</span>
            <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6, fontFamily: 'var(--font-mono)', fontSize: 9, color: 'var(--uc-stone-500)' }}><span style={{ width: 5, height: 5, borderRadius: 999, background: '#3F8B5D' }}/>Online</span>
          </div>
          <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            {chat.map((m, i) => (
              m.who === 'cards' ? (
                <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {m.items.map((p, j) => (
                    <div key={j} style={{ border: '1px solid #2B2B2B', borderRadius: 10, background: '#1A1A1A', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                      <div style={{ height: 96, background: `linear-gradient(140deg, ${p.c}, #2A2622)`, position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <svg width="40" height="40" viewBox="0 0 48 48" fill="none" style={{ opacity: 0.55 }}>{p.icon}</svg>
                        <span style={{ position: 'absolute', top: 6, right: 6, fontFamily: 'var(--font-mono)', fontSize: 8, fontWeight: 700, color: 'var(--uc-paper)', background: 'rgba(0,0,0,0.45)', borderRadius: 3, padding: '2px 6px' }}>{p.qty}</span>
                        <span style={{ position: 'absolute', bottom: 6, left: 6, fontFamily: 'var(--font-mono)', fontSize: 6.5, fontWeight: 700, letterSpacing: '0.08em', color: 'var(--uc-paper)', background: 'rgba(0,0,0,0.4)', borderRadius: 2, padding: '1px 5px' }}>IN STOCK</span>
                      </div>
                      <div style={{ padding: '9px 10px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <span style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 10, lineHeight: 1.2, color: 'var(--uc-paper)' }}>{p.t}</span>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, color: 'var(--uc-signal)' }}>{p.price}</span>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 8.5, fontWeight: 800, color: 'var(--uc-black)', background: 'var(--uc-signal)', borderRadius: 3, padding: '3px 9px' }}>ADD</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div key={i} style={{ display: 'flex', justifyContent: m.who === 'buyer' ? 'flex-end' : 'flex-start' }}>
                  <span style={{
                    maxWidth: '82%', padding: '9px 13px', borderRadius: 12,
                    borderBottomRightRadius: m.who === 'buyer' ? 3 : 12,
                    borderBottomLeftRadius: m.who === 'buyer' ? 12 : 3,
                    fontFamily: 'var(--font-sans)', fontSize: 12.5, lineHeight: 1.4,
                    background: m.who === 'buyer' ? 'var(--uc-paper)' : '#1E1E1E',
                    color: m.who === 'buyer' ? 'var(--uc-black)' : 'var(--uc-paper)',
                    border: m.who === 'agent' ? '1px solid #2B2B2B' : 'none'
                  }}>{m.text}</span>
                </div>
              )
            ))}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, padding: '8px 12px', border: '1px solid #2B2B2B', borderRadius: 999 }}>
              <span style={{ fontFamily: 'var(--font-sans)', fontSize: 12, color: 'var(--uc-stone-500)', flex: 1 }}>Ask anything…</span>
              <span style={{ width: 22, height: 22, borderRadius: 999, background: 'var(--uc-signal)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: 'var(--uc-black)' }}>↑</span>
            </div>
          </div>
        </div>

        {/* capability list */}
        <div style={{ display: 'flex', flexDirection: 'column', borderTop: '1px solid #1F1F1F' }}>
          {caps.map((x, i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,40px) minmax(0,1fr)', gap: 16, alignItems: 'baseline', padding: 'clamp(14px,1.7vw,20px) 0', borderBottom: '1px solid #1F1F1F', position: 'relative' }}>
              <span aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, width: 16, height: 2, background: 'var(--uc-signal)' }}/>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--uc-stone-500)' }}>{String(i+1).padStart(2,'0')}</span>
              <div>
                <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(15px,1.4vw,20px)', letterSpacing: '-0.015em', color: 'var(--uc-paper)' }}>{x.t}</span>
                <span style={{ fontFamily: 'var(--font-serif)', fontSize: 14.5, lineHeight: 1.45, color: 'var(--uc-stone-300)', display: 'block', marginTop: 4 }}>{x.d}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div style={{ marginTop: 20, fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--uc-stone-500)', letterSpacing: '0.06em' }}>
        ↳ Storefront MCP · Universal Cart · agent-ready product feeds
      </div>
    </BPSection>
  );
}

// ── 09 SYSTEM INTEGRATIONS ──────────────────────────────────────────────────
// ── Packages: build + Uncap Connect setup ──────────────────────────────────
// The client picks one build package (Investment) and one Uncap Connect setup
// (Integration). The picks live in one shared store so both sections, the
// payment schedule, the signature modal and the sticky approve bar
// (window.__bpQuote, read by AdminToolbar.jsx) stay in step; the pick is
// recorded with the signature.
const BP_BUILDS = [
  { id: 'core', name: 'Core', tagline: 'A clean, proven launch.', price: 38000, rec: true },
  { id: 'advanced', name: 'Advanced', tagline: 'Senior-led, built to convert.', price: 56000 },
  { id: 'premier', name: 'Premier', tagline: 'Fully tailored, white-glove.', price: 84000 }
];
const BP_BUILD_ROWS = [
  { l: 'Delivery team', v: ['Shared delivery team', 'Senior-led delivery', 'Dedicated Account Manager'] },
  { l: 'Design', v: ['Standard Design', 'Advanced Design', 'Custom Tailored Design'] },
  { l: 'B2B', v: ['No B2B Setup', 'Standard B2B Capabilities', 'Full B2B Enablement'], none: [0] },
  { l: 'Project cadence', v: ['Bi-weekly check-ins', 'Weekly 1:1s', 'Weekly 1:1s + exec steering'] },
  { l: 'SEO & GEO', v: ['Essential SEO', 'SEO + GEO launch setup', 'Advanced SEO, GEO & schema'] },
  { l: 'Training', v: ['Recorded walkthroughs', 'Live team training', 'Role-based training & playbooks'] },
  { l: 'Launch warranty', v: ['30 days', '60 days', '90 days of hypercare'] }
];
const BP_CONNECTS = [
  { id: 'standard', name: 'Standard Connect', tagline: 'Your store and ERP, in sync.', price: 4950, plan: 390, rec: true },
  { id: 'unified', name: 'Unified Connect', tagline: 'B2C and B2B on one sync.', price: 9950, plan: 790 },
  { id: 'integrated', name: 'Integrated Connect', tagline: 'Your workflows, automated.', price: 14950, plan: 990 }
];
const BP_CONNECT_SYNC = ['Inventory', 'Orders', 'Fulfillments', 'Customers', 'Products'];
const BP_CONNECT_B2B = ['Companies', 'Locations', 'Catalogs'];
const BP_CONNECT_ROWS = [
  { l: 'Core Connections', v: [BP_CONNECT_SYNC, BP_CONNECT_SYNC, [...BP_CONNECT_SYNC, 'Metafields']] },
  { l: 'B2B Connections', v: ['Not included', BP_CONNECT_B2B, BP_CONNECT_B2B] },
  { l: 'Custom Connections', v: ['Not included', 'Not included', ['Customer Registrations', 'Pre-Orders', 'Metafields Workflows']] },
  { l: 'Uncap Connect App', icon: '/BlueprintTemplate/assets/uncap-connect.svg', badge: 'Shopify App Marketplace', v: BP_CONNECTS.map((p) => '$' + p.plan + '/month') }
];
// Lares: one fixed integration setup fee, whichever Connect plan is picked.
const BP_INTEGRATION_SETUP = 14950;
const bpUsd = (n) => '$' + Math.round(n).toLocaleString('en-US');
const bpK = (n) => '$' + (n / 1000).toLocaleString('en-US') + 'k';
const bpPick = { build: BP_BUILDS.find((p) => p.rec).id, connect: BP_CONNECTS.find((p) => p.rec).id };
function bpQuote() {
  const build = BP_BUILDS.find((p) => p.id === bpPick.build);
  const connect = BP_CONNECTS.find((p) => p.id === bpPick.connect);
  return { build, connect, setup: BP_INTEGRATION_SETUP, total: build.price + BP_INTEGRATION_SETUP, summary: build.name + ' Build + ' + connect.name };
}
function bpPublishQuote() {
  const q = bpQuote();
  window.__bpQuote = { summary: q.summary, total: q.total };
  window.dispatchEvent(new Event('bp:quote'));
}
function bpSetPick(k, id) { bpPick[k] = id; bpPublishQuote(); window.dispatchEvent(new Event('bp:pick')); }
function useBpPick() {
  const [, tick] = React.useState(0);
  React.useEffect(() => {
    const f = () => tick((n) => n + 1);
    window.addEventListener('bp:pick', f);
    return () => window.removeEventListener('bp:pick', f);
  }, []);
  return bpQuote();
}
bpPublishQuote();
const bpErpName = () => (bpSite().erp === 'ERP' ? 'your ERP' : bpSite().erp);

// One selectable package card. `dark` is the section it sits in: on a dark
// section the pick turns paper, on a light one it turns black.
function BPPickCard({ p, i, on, pick, rows, dark, priceLabel, price }) {
  const t = dark
    ? (on ? { bg: 'var(--uc-paper)', bd: 'var(--uc-paper)', fg: 'var(--uc-black)', sub: 'var(--fg-2)', faint: 'var(--fg-3)', line: 'var(--line-1)' }
          : { bg: '#0F0F0F', bd: '#1F1F1F', fg: 'var(--uc-paper)', sub: 'var(--uc-stone-300)', faint: 'var(--uc-stone-500)', line: '#1F1F1F' })
    : (on ? { bg: 'var(--uc-black)', bd: 'var(--uc-black)', fg: 'var(--uc-paper)', sub: 'var(--uc-stone-300)', faint: 'var(--uc-stone-500)', line: '#1F1F1F' }
          : { bg: 'var(--uc-paper)', bd: 'var(--line-2)', fg: 'var(--fg-1)', sub: 'var(--fg-2)', faint: 'var(--fg-3)', line: 'var(--line-1)' });
  return (
    <button type="button" onClick={pick} aria-pressed={on} style={{
      all: 'unset', boxSizing: 'border-box', cursor: 'pointer', position: 'relative', overflow: 'hidden',
      background: t.bg, border: '1px solid ' + t.bd, borderRadius: 12,
      padding: 'clamp(22px, 2.4vw, 30px)', display: 'flex', flexDirection: 'column', gap: 'clamp(16px, 1.8vw, 20px)',
      boxShadow: on ? '0 26px 70px -34px ' + (dark ? 'rgba(232,255,82,0.55)' : 'rgba(10,10,10,0.55)') : 'none', transition: 'background .15s, border-color .15s'
    }}>
      {on && <span aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: 4, background: 'var(--uc-signal)' }}/>}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', color: t.faint }}>PACKAGE {String(i + 1).padStart(2, '0')}</span>
        {p.rec && <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--uc-black)', background: 'var(--uc-signal)', borderRadius: 999, padding: '3px 8px' }}>Recommended</span>}
      </div>
      <div>
        <div style={{ fontFamily: 'var(--font-hero)', fontWeight: 800, fontSize: 'clamp(28px, 2.8vw, 40px)', letterSpacing: '-0.04em', lineHeight: 0.95, color: t.fg }}>{p.name}</div>
        <div style={{ marginTop: 8, fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontSize: 'clamp(15px, 1.3vw, 18px)', color: t.sub }}>{p.tagline}</div>
      </div>
      <div style={{ paddingTop: 'clamp(14px, 1.6vw, 18px)', borderTop: '1px solid ' + t.line }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: t.faint }}>{priceLabel}</div>
        <div style={{ marginTop: 6, fontFamily: 'var(--font-hero)', fontWeight: 800, fontSize: 'clamp(38px, 4vw, 58px)', letterSpacing: '-0.05em', lineHeight: 0.88, color: t.fg, whiteSpace: 'nowrap' }}>{price}</div>
      </div>
      <ul style={{ listStyle: 'none', padding: 'clamp(14px, 1.6vw, 18px) 0 0', margin: 0, borderTop: '1px solid ' + t.line, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {rows.map((r) => {
          const no = (r.none || []).includes(i);
          return (
            <li key={r.l} style={{ display: 'grid', gridTemplateColumns: '16px 1fr', gap: 10, alignItems: 'start' }}>
              <span style={{ marginTop: 13, width: 14, height: 14, borderRadius: 999, background: no ? 'transparent' : 'var(--uc-signal)', border: no ? '1px solid ' + t.faint : 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box' }}>
                {no ? <span style={{ width: 6, height: 1.5, background: t.faint }}/> : <svg width="8" height="8" viewBox="0 0 12 12" fill="none"><path d="M2 6 L5 9 L10 3" stroke="var(--uc-black)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"/></svg>}
              </span>
              <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: t.faint }}>{r.l}</span>
                <span style={{ fontFamily: 'var(--font-sans)', fontSize: 'clamp(14px, 1.1vw, 15.5px)', fontWeight: 600, lineHeight: 1.35, color: no ? t.faint : t.fg }}>{r.v[i]}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <div style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', gap: 10, minHeight: 40, paddingTop: 4 }}>
        <span style={{ width: 20, height: 20, borderRadius: 999, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', border: '1.5px solid ' + (on ? (dark ? 'var(--uc-black)' : 'var(--uc-signal)') : t.faint), background: on ? 'var(--uc-signal)' : 'transparent' }}>
          {on && <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><path d="M2 6 L5 9 L10 3" stroke="var(--uc-black)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/></svg>}
        </span>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: on ? t.fg : t.sub }}>{on ? 'Selected' : 'Choose ' + p.name}</span>
      </div>
    </button>
  );
}

function BPIntegrations() {
  const q = useBpPick();
  const pFont = '-apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  const maps = [
    { l:'Order',       d:'→', r:'Sales Order' },
    { l:'Customer',    d:'→', r:'Account' },
    { l:'Line items',  d:'→', r:'SO Lines' },
    { l:'Inventory',   d:'←', r:'Stock on hand' },
    { l:'Fulfillment', d:'←', r:'Item Fulfillment' }
  ];
  const activity = [
    ['Order #SO-48217 pushed to ' + bpSite().erp, '2 min ago'],
    ['Inventory delta · 1,284 items reconciled', '9 min ago'],
    ['Customer ACME Supply created in ' + bpSite().erp, '14 min ago']
  ];
  const Card = ({ children, pad=true }) => (
    <div style={{ background:'#FFFFFF', border:'1px solid #E3E3E3', borderRadius:12, boxShadow:'0 1px 0 rgba(0,0,0,0.05)', padding: pad ? '14px 16px' : 0 }}>{children}</div>
  );
  const Badge = ({ children, tone='info' }) => {
    const t = tone==='success' ? { bg:'#CDFEE1', fg:'#014B40' } : tone==='attention' ? { bg:'#FFF1E3', fg:'#5E3B00' } : { bg:'#EBF5FA', fg:'#00527C' };
    return <span style={{ display:'inline-flex', alignItems:'center', gap:5, fontFamily:pFont, fontSize:11, fontWeight:600, color:t.fg, background:t.bg, borderRadius:8, padding:'2px 8px', whiteSpace:'nowrap' }}>{children}</span>;
  };
  return (
    <BPSection id="integrations" n="11" label="Integrated" tail="HOW IT CONNECTS">
      <BPHeadline>
        One operation,{' '}
        <BPSerif>not five silos.</BPSerif>
      </BPHeadline>
      <p style={{ marginTop:'clamp(18px, 2.2vw, 26px)', maxWidth:640, fontFamily:'var(--font-serif)', fontSize:'clamp(15px, 1.3vw, 18px)', lineHeight:1.5, color:'var(--fg-2)' }}>
        Uncap Connect runs as a Shopify-embedded app, a real-time, bidirectional {bpSite().erp} integration
        with field-level mapping and a live sync log, managed right inside admin.
      </p>

      {/* Shopify-embedded app (Polaris) */}
      <div style={{ marginTop:'clamp(30px, 4vw, 52px)', border:'1px solid var(--line-2)', borderRadius:12, overflow:'hidden', boxShadow:'0 24px 60px -32px rgba(10,10,10,0.45)' }}>
        {/* Shopify admin top bar */}
        <div style={{ display:'flex', alignItems:'center', gap:12, padding:'9px 14px', background:'#1A1A1A' }}>
          <span style={{ display:'inline-flex', alignItems:'center', gap:7 }}>
            <span style={{ width:20, height:20, borderRadius:5, background:'#95BF47', display:'flex', alignItems:'center', justifyContent:'center', fontFamily:pFont, fontSize:12, fontWeight:800, color:'#1A1A1A' }}>S</span>
            <span style={{ fontFamily:pFont, fontSize:11.5, fontWeight:600, color:'#E3E3E3' }}>{brandHandle()}-supply</span>
          </span>
          <span style={{ flex:1, maxWidth:360, margin:'0 auto', display:'flex', alignItems:'center', gap:7, background:'#303030', borderRadius:8, padding:'6px 11px' }}>
            <span style={{ color:'#8A8A8A', fontSize:11 }}>⌕</span>
            <span style={{ fontFamily:pFont, fontSize:11, color:'#8A8A8A' }}>Search</span>
          </span>
          <span style={{ width:22, height:22, borderRadius:999, background:'linear-gradient(135deg,#5C6AC4,#202E78)', display:'flex', alignItems:'center', justifyContent:'center', fontFamily:pFont, fontSize:10, fontWeight:700, color:'#fff' }}>D</span>
        </div>

        {/* admin nav + Polaris page */}
        <div style={{ display:'flex', background:'#F1F1F1' }}>
          {/* Shopify standard left navigation */}
          <ShopAdminNav activeApp="connect"/>

          {/* Polaris page */}
          <div style={{ flex:1, minWidth:0, padding:'clamp(16px,2vw,24px)', display:'flex', flexDirection:'column', gap:14 }}>
          {/* page header */}
          <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', gap:14, flexWrap:'wrap' }}>
            <div style={{ display:'flex', flexDirection:'column', gap:3 }}>
              <span style={{ fontFamily:pFont, fontSize:11.5, color:'#005BD3', fontWeight:600 }}>‹ Apps</span>
              <span style={{ display:'inline-flex', alignItems:'center', gap:10 }}>
                <span style={{ fontFamily:pFont, fontSize:'clamp(18px,1.8vw,22px)', fontWeight:700, color:'#1A1A1A', letterSpacing:'-0.01em' }}>Uncap Connect</span>
                <Badge tone="success"><span style={{ width:6, height:6, borderRadius:999, background:'#29845A' }}/>Connected</Badge>
              </span>
              <span style={{ fontFamily:pFont, fontSize:12.5, color:'#616161' }}>{bpSite().erp} integration</span>
            </div>
            <div style={{ display:'flex', gap:8 }}>
              <span style={{ fontFamily:pFont, fontSize:12, fontWeight:600, color:'#303030', background:'#FFFFFF', border:'1px solid #E3E3E3', borderRadius:8, padding:'7px 13px', boxShadow:'0 1px 0 rgba(0,0,0,0.05)' }}>View logs</span>
              <span style={{ fontFamily:pFont, fontSize:12, fontWeight:600, color:'#FFFFFF', background:'#303030', borderRadius:8, padding:'7px 13px' }}>Sync now</span>
            </div>
          </div>

          {/* connection card */}
          <Card>
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:12, flexWrap:'wrap' }}>
              <div style={{ display:'flex', alignItems:'center', gap:11 }}>
                <span style={{ width:34, height:34, borderRadius:8, background:'#101A2B', display:'flex', alignItems:'center', justifyContent:'center', fontFamily:pFont, fontSize:13, fontWeight:800, color:'#9FB4FF' }}>SL</span>
                <div style={{ display:'flex', flexDirection:'column', gap:2 }}>
                  <span style={{ fontFamily:pFont, fontSize:13.5, fontWeight:700, color:'#1A1A1A' }}>{bpSite().erp}</span>
                  <span style={{ fontFamily:pFont, fontSize:11.5, color:'#616161' }}>Account 4827-PROD · Last sync 2 min ago</span>
                </div>
              </div>
              <div style={{ display:'flex', alignItems:'center', gap:10, flexWrap:'wrap' }}>
                <Badge tone="info">Real-time</Badge>
                <Badge tone="info">Bidirectional</Badge>
                <span style={{ display:'inline-flex', border:'1px solid #E3E3E3', borderRadius:8, overflow:'hidden' }}>
                  {['Real-time','Scheduled'].map((m,i)=>(<span key={m} style={{ fontFamily:pFont, fontSize:11, fontWeight:600, padding:'6px 11px', background:i===0?'#303030':'#FFFFFF', color:i===0?'#FFFFFF':'#616161' }}>{m}</span>))}
                </span>
              </div>
            </div>
          </Card>

          {/* field mapping card */}
          <Card pad={false}>
            <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:10, padding:'13px 16px', borderBottom:'1px solid #E3E3E3' }}>
              <span style={{ fontFamily:pFont, fontSize:13.5, fontWeight:700, color:'#1A1A1A' }}>Field mapping · Order ⇄ Sales Order</span>
              <span style={{ fontFamily:pFont, fontSize:12, fontWeight:600, color:'#005BD3' }}>Edit</span>
            </div>
            {/* table header */}
            <div style={{ display:'grid', gridTemplateColumns:'minmax(0,1.3fr) clamp(48px,6vw,72px) minmax(0,1.3fr) minmax(0,90px)', gap:'clamp(8px,1.2vw,16px)', padding:'8px 16px', background:'#FAFAFA', borderBottom:'1px solid #E3E3E3' }}>
              {['Shopify','',bpSite().erp,'Status'].map((h,i)=>(<span key={i} style={{ fontFamily:pFont, fontSize:10.5, fontWeight:600, color:'#616161', textAlign:i===3?'right':'left' }}>{h}</span>))}
            </div>
            {maps.map((m,i)=>(
              <div key={i} style={{ display:'grid', gridTemplateColumns:'minmax(0,1.3fr) clamp(48px,6vw,72px) minmax(0,1.3fr) minmax(0,90px)', gap:'clamp(8px,1.2vw,16px)', padding:'10px 16px', borderBottom: i<maps.length-1?'1px solid #F1F1F1':'none', alignItems:'center' }}>
                <span style={{ fontFamily:pFont, fontSize:12.5, fontWeight:600, color:'#1A1A1A', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{m.l}</span>
                <span style={{ fontFamily:pFont, fontSize:13, fontWeight:700, color: m.d==='←' ? '#B98900' : '#616161', textAlign:'center' }}>{m.d}</span>
                <span style={{ fontFamily:pFont, fontSize:12.5, color:'#303030', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{m.r}</span>
                <span style={{ justifySelf:'end' }}><Badge tone="success">Synced</Badge></span>
              </div>
            ))}
          </Card>

          {/* activity card */}
          <Card pad={false}>
            <div style={{ padding:'13px 16px', borderBottom:'1px solid #E3E3E3', fontFamily:pFont, fontSize:13.5, fontWeight:700, color:'#1A1A1A' }}>Recent activity</div>
            {activity.map((a,i)=>(
              <div key={i} style={{ display:'flex', alignItems:'center', gap:11, padding:'10px 16px', borderBottom: i<activity.length-1?'1px solid #F1F1F1':'none' }}>
                <span style={{ width:7, height:7, borderRadius:999, background:'#29845A', flexShrink:0 }}/>
                <span style={{ fontFamily:pFont, fontSize:12.5, color:'#303030', flex:1, minWidth:0, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{a[0]}</span>
                <span style={{ fontFamily:pFont, fontSize:11.5, color:'#8A8A8A', whiteSpace:'nowrap' }}>{a[1]}</span>
              </div>
            ))}
          </Card>
          </div>
        </div>
      </div>

      <div style={{ marginTop:20, fontFamily:'var(--font-mono)', fontSize:11, color:'var(--fg-3)', letterSpacing:'0.06em' }}>
        ↳ Native Shopify-embedded app · field maps owned and versioned · no manual re-keying
      </div>

      {/* Uncap Connect setup: the client picks one */}
      <div style={{ marginTop: 'clamp(44px, 5.4vw, 72px)' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 'clamp(16px, 4vw, 56px)', alignItems: 'end' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <span aria-hidden="true" style={{ width: 16, height: 2, background: 'var(--uc-signal)' }}/>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--fg-3)' }}>Uncap Connect setup</span>
            </div>
            <h3 style={{ margin: 0, fontFamily: 'var(--font-hero)', fontWeight: 800, fontSize: 'clamp(30px, 3.6vw, 52px)', letterSpacing: '-0.04em', lineHeight: 0.95, color: 'var(--fg-1)' }}>
              Pick your <BPSerif>connection.</BPSerif>
            </h3>
          </div>
          <p style={{ margin: 0, maxWidth: 520, fontFamily: 'var(--font-serif)', fontSize: 'clamp(15px, 1.3vw, 18px)', lineHeight: 1.5, color: 'var(--fg-2)', textWrap: 'pretty' }}>
            A one-time setup of Uncap Connect between Shopify and {bpErpName()}. Every package
            runs the core connections; they differ on B2B connections and custom connections. Your pick carries into
            the investment.
          </p>
        </div>
        <div style={{ marginTop: 'clamp(18px, 2.4vw, 28px)' }}>
          <BPCompareTable plans={BP_CONNECTS.map((p) => ({ ...p, name: p.name.replace(' Connect', ''), sub: p.tagline, price: bpUsd(p.price) }))} rows={BP_CONNECT_ROWS} sel={q.connect.id} pick={(id) => bpSetPick('connect', id)} priceLabel="One-time setup" minWidth={640}/>
        </div>
      </div>
    </BPSection>
  );
}

function BPMigration() {
  const steps = [
    { t: 'Audit & map', s: 'Catalogue every record — products, customers, orders, content, redirects.' },
    { t: 'Transform', s: 'Clean, dedupe, and re-map data to the new model. Nothing copied blind.' },
    { t: 'Stage & verify', s: 'Dry-run into staging. Reconcile counts, spot-check edge cases.' },
    { t: 'Cutover', s: 'Final delta sync, 301 redirect map, DNS switch with zero lost orders.' }
  ];
  const stats = [
    ['Products', 'Titles, SKUs, specs and images, structured for Shopify.'],
    ['Collections', 'Categories rebuilt as collections with their filters.'],
    ['Pages', 'Content pages carried over with their SEO intact.'],
    ['Blogs', 'Articles and guides moved with 301 redirects.']
  ];
  return (
    <BPSection id="migration" n="12" label="Migration" paper tail="MOVE WITHOUT LOSS" vec="bgVector2">
      <BPHeadline>
        Replatform{' '}
        <BPSerif>without losing a thing.</BPSerif>
      </BPHeadline>
      <p style={{ marginTop: 18, maxWidth: 600, fontFamily: 'var(--font-serif)', fontSize: 'clamp(15px, 1.3vw, 18px)', lineHeight: 1.5, color: 'var(--fg-2)' }}>
        We migrate cart-to-cart — every product, customer, and order — and re-map the
        messy parts: legacy categories become tags, custom attributes become metafields,
        old URLs become 301s. Nothing copied blind, nothing lost.
      </p>

      {/* cart-to-cart field crosswalk */}
      {(() => {
        const source = [['Title','text'],['SKU','text'],['Price','money'],['Brand','text'],['Categories','list'],['spec_sheet','custom'],['install_guide','custom'],['Legacy URL','url']];
        const target = [['Title','text','1:1'],['SKU / Variant','text','1:1'],['Price','money','1:1'],['Vendor','text','from Brand'],['Tags','list','merged'],['spec_sheet','metafield','metafield'],['install_guide','metafield','metafield'],['Redirect','url','301']];
        const links = [[0,0,1],[1,1,1],[2,2,1],[3,3,0],[3,4,0],[4,4,0],[5,5,0],[6,6,0],[7,7,0]];
        const cols = '1fr clamp(54px,8vw,108px) 1fr';
        const tBadge = (t) => <span style={{ fontFamily:'var(--font-mono)', fontSize:8.5, fontWeight:700, letterSpacing:'0.04em', textTransform:'uppercase', color:'var(--fg-3)', background:'var(--uc-bone)', border:'1px solid var(--line-1)', borderRadius:3, padding:'1px 5px', whiteSpace:'nowrap' }}>{t}</span>;
        return (
          <div style={{ marginTop:'clamp(30px, 4vw, 48px)', border:'1px solid var(--line-2)', borderRadius:10, overflow:'hidden', background:'var(--uc-paper)', boxShadow:'0 24px 60px -34px rgba(10,10,10,0.4)' }}>
            {/* platform header */}
            <div style={{ display:'grid', gridTemplateColumns:cols, alignItems:'center', borderBottom:'1px solid var(--line-1)', background:'var(--uc-bone)' }}>
              <div style={{ display:'flex', alignItems:'center', gap:10, padding:'12px 16px' }}>
                <span style={{ width:26, height:26, borderRadius:6, background:'#121118', display:'flex', alignItems:'center', justifyContent:'center', fontFamily:'var(--font-hero)', fontSize:12, fontWeight:800, color:'#8FA0FF' }}>W</span>
                <div style={{ display:'flex', flexDirection:'column', gap:1 }}>
                  <span style={{ fontFamily:'var(--font-display)', fontWeight:700, fontSize:14, letterSpacing:'-0.01em', color:'var(--fg-1)' }}>{bpSite().platform}</span>
                  <span style={{ fontFamily:'var(--font-mono)', fontSize:9, color:'var(--fg-3)' }}>Legacy store · 12,480 records</span>
                </div>
              </div>
              <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:2 }}>
                <span style={{ fontFamily:'var(--font-mono)', fontSize:8.5, fontWeight:700, letterSpacing:'0.14em', color:'var(--fg-3)' }}>MIGRATE</span>
                <span style={{ fontFamily:'var(--font-mono)', fontSize:14, fontWeight:800, color:'var(--uc-signal)', background:'var(--uc-black)', borderRadius:4, padding:'1px 9px' }}>→</span>
              </div>
              <div style={{ display:'flex', alignItems:'center', justifyContent:'flex-end', gap:10, padding:'12px 16px' }}>
                <div style={{ display:'flex', flexDirection:'column', gap:1, alignItems:'flex-end' }}>
                  <span style={{ fontFamily:'var(--font-display)', fontWeight:700, fontSize:14, letterSpacing:'-0.01em', color:'var(--fg-1)' }}>Shopify Advanced</span>
                  <span style={{ fontFamily:'var(--font-mono)', fontSize:9, color:'var(--fg-3)' }}>New store · mapped & verified</span>
                </div>
                <span style={{ width:26, height:26, borderRadius:6, background:'#1A1A1A', display:'flex', alignItems:'center', justifyContent:'center', fontFamily:'var(--font-hero)', fontSize:12, fontWeight:800, color:'#95BF47' }}>S</span>
              </div>
            </div>
            {/* record type tabs */}
            <div style={{ display:'flex', alignItems:'center', gap:16, padding:'9px 16px', borderBottom:'1px solid var(--line-1)', flexWrap:'wrap' }}>
              {['Products','Customers','Orders','Content'].map((t,i)=>(<span key={t} style={{ fontFamily:'var(--font-display)', fontWeight:700, fontSize:11.5, letterSpacing:'-0.01em', color:i===0?'var(--fg-1)':'var(--fg-3)', borderBottom:i===0?'2px solid var(--uc-black)':'2px solid transparent', paddingBottom:3 }}>{t}</span>))}
              <span style={{ marginLeft:'auto', display:'inline-flex', alignItems:'center', gap:6, fontFamily:'var(--font-mono)', fontSize:9.5, fontWeight:700, color:'#2F7D52' }}><span style={{ width:6, height:6, borderRadius:999, background:'#3F8B5D' }}/>Field map verified</span>
            </div>
            {/* crosswalk */}
            <div style={{ position:'relative', display:'grid', gridTemplateColumns:cols, minHeight:'clamp(300px, 33vw, 392px)' }}>
              {/* left record */}
              <div style={{ display:'flex', flexDirection:'column' }}>
                {source.map(([n,ty],i)=>(
                  <div key={i} style={{ position:'relative', flex:1, display:'flex', alignItems:'center', justifyContent:'flex-end', gap:9, padding:'0 16px', borderTop:i?'1px solid var(--line-1)':'none' }}>
                    {tBadge(ty)}
                    <span style={{ fontFamily:'var(--font-display)', fontWeight:600, fontSize:'clamp(12px,1.1vw,14.5px)', color:'var(--fg-1)', whiteSpace:'nowrap' }}>{n}</span>
                    <span style={{ position:'absolute', right:-4, top:'50%', transform:'translateY(-50%)', width:7, height:7, borderRadius:999, background:'var(--uc-paper)', border:'1.5px solid var(--fg-3)' }}/>
                  </div>
                ))}
              </div>
              {/* connectors */}
              <div style={{ position:'relative' }}>
                <svg width="100%" height="100%" viewBox="0 0 100 1000" preserveAspectRatio="none" style={{ position:'absolute', inset:0, display:'block' }}>
                  {links.map(([sI,tI,k],j)=>{ const yL=(sI+0.5)/source.length*1000; const yR=(tI+0.5)/target.length*1000; return <path key={j} d={'M0 '+yL+' C 55 '+yL+' 45 '+yR+' 100 '+yR} fill="none" stroke={k?'var(--uc-signal)':'var(--uc-brand)'} strokeWidth="2" strokeDasharray={k?'0':'7 5'} vectorEffect="non-scaling-stroke"/>; })}
                </svg>
              </div>
              {/* right record */}
              <div style={{ display:'flex', flexDirection:'column' }}>
                {target.map(([n,ty,tf],i)=>(
                  <div key={i} style={{ position:'relative', flex:1, display:'flex', alignItems:'center', gap:9, padding:'0 16px', borderTop:i?'1px solid var(--line-1)':'none' }}>
                    <span style={{ position:'absolute', left:-4, top:'50%', transform:'translateY(-50%)', width:7, height:7, borderRadius:999, background:'var(--uc-paper)', border:'1.5px solid var(--fg-3)' }}/>
                    <span style={{ fontFamily:'var(--font-display)', fontWeight:600, fontSize:'clamp(12px,1.1vw,14.5px)', color:'var(--fg-1)', whiteSpace:'nowrap' }}>{n}</span>
                    <span style={{ marginLeft:'auto', fontFamily:'var(--font-mono)', fontSize:8.5, fontWeight:700, letterSpacing:'0.03em', whiteSpace:'nowrap', color: tf==='1:1'?'var(--fg-3)':'var(--uc-black)', background: tf==='1:1'?'transparent':'var(--uc-signal)', border: tf==='1:1'?'1px solid var(--line-1)':'1px solid var(--uc-signal)', borderRadius:3, padding:'1px 6px' }}>{tf}</span>
                  </div>
                ))}
              </div>
            </div>
            {/* legend */}
            <div style={{ display:'flex', alignItems:'center', gap:18, padding:'11px 16px', borderTop:'1px solid var(--line-1)', background:'var(--uc-bone)', flexWrap:'wrap', fontFamily:'var(--font-mono)', fontSize:10, color:'var(--fg-3)' }}>
              <span style={{ display:'inline-flex', alignItems:'center', gap:7 }}><span style={{ width:18, height:2, background:'var(--uc-signal)' }}/>1:1 copy</span>
              <span style={{ display:'inline-flex', alignItems:'center', gap:7 }}><span style={{ width:18, height:2, background:'repeating-linear-gradient(90deg, var(--uc-brand) 0 5px, transparent 5px 9px)' }}/>Transformed — tags · metafields · 301s</span>
              <span style={{ marginLeft:'auto' }}>Tags, custom fields &amp; attributes preserved</span>
            </div>
          </div>
        );
      })()}

      {/* guarantee strip */}
      <div style={{ marginTop: 'clamp(28px, 3vw, 40px)', paddingTop: 'clamp(24px, 3vw, 36px)', borderTop: '1px solid var(--line-1)', display: 'flex', flexWrap: 'wrap', gap: 'clamp(10px, 1.4vw, 16px)' }}>
        {stats.map(([t, d], i) => (
          <div key={t} style={{ flex: '1 1 150px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8, padding: 'clamp(14px, 1.6vw, 20px)', background: 'var(--uc-paper)', border: '1px solid var(--line-2)', borderTop: '3px solid var(--uc-signal)', borderRadius: 8 }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.12em', color: 'var(--fg-3)' }}>{String(i + 1).padStart(2, '0')}</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(16px, 1.5vw, 20px)', letterSpacing: '-0.015em', color: 'var(--fg-1)' }}>
              <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 999, background: 'var(--uc-signal)', flexShrink: 0 }}/>
              {t}
            </span>
            <span style={{ fontFamily: 'var(--font-serif)', fontSize: 14, lineHeight: 1.45, color: 'var(--fg-2)' }}>{d}</span>
          </div>
        ))}
      </div>
    </BPSection>
  );
}
window.BPMigration = BPMigration;

function BPDelivery() {
  const milestones = [
    { wk: 'WK 01', t: 'Kickoff + Blueprint start', s: 'Discovery, architecture, data model.' },
    { wk: 'WK 03', t: 'Blueprint sign-off', s: 'Plan, prototype, and budget locked.' },
    { wk: 'WK 06', t: 'Storefront alpha', s: 'Core theme + catalog in staging.' },
    { wk: 'WK 10', t: 'Integrations live', s: 'ERP sync + B2B flows validated.' },
    { wk: 'WK 12', t: 'Migration + QA', s: 'Data moved, redirects, full QA pass.' },
    { wk: 'WK 16', t: 'Launch', s: 'Go live + 30-day support begins.' }
  ];
  return (
    <BPSection id="delivery" n="13" label="Delivery" paper tail="TIMELINE">
      <BPHeadline>
        Sixteen weeks,{' '}
        <BPSerif>phase by phase.</BPSerif>
      </BPHeadline>

      {/* Gantt timeline */}
      <BPGantt/>

      {/* Dedicated project team */}
      <div style={{ marginTop: 'clamp(48px, 6vw, 88px)', paddingTop: 'clamp(32px, 4vw, 52px)', borderTop: '1px solid var(--line-2)' }}>
        {/* eyebrow */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
          <span aria-hidden="true" style={{ width: 16, height: 2, background: 'var(--uc-signal)' }}/>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--fg-3)' }}>Delivery Team</span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 'clamp(28px, 5vw, 72px)', alignItems: 'start' }}>
          {/* left: heading + body */}
          <div>
            <h3 style={{
              margin: 0, fontFamily: 'var(--font-hero)', fontWeight: 700,
              fontSize: 'clamp(28px, 3.4vw, 52px)', letterSpacing: '-0.035em', lineHeight: 1.0, color: 'var(--fg-1)'
            }}>
              Your dedicated{' '}
              <span style={{ fontFamily: 'var(--font-serif)', fontWeight: 400 }}>project team.</span>
            </h3>
          </div>
          {/* right: short summary */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, fontFamily: 'var(--font-serif)', fontSize: 'clamp(15px, 1.2vw, 18px)', lineHeight: 1.55, color: 'var(--fg-2)' }}>
            <p style={{ margin: 0 }}>
              Our <strong style={{ fontFamily: 'var(--font-sans)', fontWeight: 700, color: 'var(--fg-1)' }}>Shopify Program Manager</strong> in coordination with a dedicated <strong style={{ fontFamily: 'var(--font-sans)', fontWeight: 700, color: 'var(--fg-1)' }}>Project Lead</strong> runs the build day-to-day — your single point of contact, with weekly 1:1s and full <strong style={{ fontFamily: 'var(--font-sans)', fontWeight: 700, color: 'var(--fg-1)' }}>ClickUp</strong> transparency.
            </p>
            <p style={{ margin: 0 }}>
              They&rsquo;re backed by a <strong style={{ fontFamily: 'var(--font-sans)', fontWeight: 700, color: 'var(--fg-1)' }}>Head of Services</strong> overseeing the work, a <strong style={{ fontFamily: 'var(--font-sans)', fontWeight: 700, color: 'var(--fg-1)' }}>Technical Lead</strong> on architecture &amp; build, a <strong style={{ fontFamily: 'var(--font-sans)', fontWeight: 700, color: 'var(--fg-1)' }}>Creative Lead</strong> on experience &amp; UI, and specialist teams across data and QA.
            </p>
          </div>
        </div>
      </div>
    </BPSection>
  );
}

// ── RISK ASSESSMENT ─────────────────────────────────────────────────────────
function BPRiskAssessment() {
  const sev = {
    Low:    { c: 'var(--uc-signal)', label: 'Low' },
    Medium: { c: '#FF8B37',          label: 'Medium' },
    High:   { c: 'var(--uc-error)',  label: 'High' }
  };
  const risks = [
    { t: 'Data migration integrity', sev: 'Medium',
      d: 'Products, customers, and orders don\u2019t map cleanly off the legacy stack.',
      m: 'Dry-run into staging, reconcile counts, and spot-check edge cases before cutover.' },
    { t: 'ERP integration complexity', sev: 'Medium',
      d: 'Bidirectional ERP sync is the hardest dependency, and mismatches can block orders.',
      m: 'Field-level mapping validated early via Uncap Connect, with a live sync log.' },
    { t: 'Scope creep mid-build', sev: 'Low',
      d: 'New requests surface once the build is underway and pull at budget and timeline.',
      m: 'Fixed scope up front, with a pre-approved buffer allowance for out-of-scope asks.' }
  ];
  return (
    <BPSection id="risks" n="14" label="Risks" tail="EYES OPEN">
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)', gap: 'clamp(28px, 5vw, 80px)', alignItems: 'end' }}>
        <BPHeadline>
          Named upfront,{' '}
          <BPSerif>managed by design.</BPSerif>
        </BPHeadline>
        <p style={{ margin: 0, maxWidth: 380, fontFamily: 'var(--font-serif)', fontSize: 'clamp(15px, 1.3vw, 18px)', lineHeight: 1.5, color: 'var(--fg-2)', textWrap: 'pretty' }}>
          Every replatform carries risk. Here are the ones we watch — each paired with how we manage it.
        </p>
      </div>

      {/* Risk list */}
      <div style={{ marginTop: 'clamp(30px, 4vw, 52px)', borderTop: '1px solid var(--line-1)' }}>
        {risks.map((r, i) => (
          <div key={i} style={{
            display: 'grid', gridTemplateColumns: 'minmax(0, 1.1fr) minmax(0, 1fr)',
            gap: 'clamp(20px, 4vw, 56px)', alignItems: 'baseline',
            padding: 'clamp(20px, 2.4vw, 28px) 0', borderBottom: '1px solid var(--line-1)'
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                <span style={{ width: 8, height: 8, borderRadius: 999, background: sev[r.sev].c, flexShrink: 0 }}/>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--fg-3)' }}>{sev[r.sev].label} severity</span>
              </div>
              <div style={{ fontFamily: 'var(--font-hero)', fontWeight: 700, fontSize: 'clamp(20px, 2vw, 28px)', letterSpacing: '-0.03em', lineHeight: 1.05, color: 'var(--fg-1)' }}>{r.t}</div>
              <div style={{ marginTop: 8, fontFamily: 'var(--font-serif)', fontSize: 'clamp(14px, 1.2vw, 16px)', lineHeight: 1.5, color: 'var(--fg-2)', textWrap: 'pretty' }}>{r.d}</div>
            </div>
            <div>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--fg-1)', borderBottom: '2px solid var(--uc-signal)', paddingBottom: 1 }}>Mitigation</span>
              <div style={{ marginTop: 10, fontFamily: 'var(--font-serif)', fontSize: 'clamp(14px, 1.2vw, 16px)', lineHeight: 1.5, color: 'var(--fg-1)', textWrap: 'pretty' }}>{r.m}</div>
            </div>
          </div>
        ))}
      </div>
    </BPSection>
  );
}

// ── 07 TEAM ─────────────────────────────────────────────────────────────────
function BPTeam() {
  const team = [
    { n: 'Denis Dyli', r: 'CEO, Principal', img: '/BlueprintTemplate/assets/team-denis.webp' },
    { n: 'Michael Johnson', r: 'Head of Services', img: '/BlueprintTemplate/assets/team-michael.webp' },
    { n: 'Zach Francque', r: 'Director of Shopify Alliance', img: '/BlueprintTemplate/assets/team-zach.webp' },
    { n: 'Jo Tan', r: 'Head of Experience Design', img: '/BlueprintTemplate/assets/team-jo.webp' },
    { n: 'Vishal Ranpariya', r: 'CTO, Partner', img: '/BlueprintTemplate/assets/team-vishal.webp' }
  ];
  return (
    <BPSection id="team" n="17" label="Team" tail="WHO DOES THE WORK">
      <BPHeadline>
        Senior from{' '}
        <BPSerif>day one.</BPSerif>
      </BPHeadline>
      <p style={{ marginTop: 18, maxWidth: 600, fontFamily: 'var(--font-serif)', fontSize: 'clamp(15px, 1.3vw, 18px)', lineHeight: 1.5, color: 'var(--fg-2)' }}>
        A leadership team with deep roots in commerce and B2B distribution, and years of
        experience building on Shopify for manufacturers and distributors.
      </p>
      <div style={{
        marginTop: 'clamp(32px, 4vw, 48px)',
        display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 14
      }}>
        {team.map((p, i) => (
          <div key={i} style={{ background: 'var(--uc-paper)', border: '1px solid var(--line-2)', borderRadius: 5, padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ aspectRatio: '1/1', background: 'var(--uc-stone-200)', borderRadius: 4, overflow: 'hidden', border: '1px solid var(--line-1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {p.img
                ? <img src={p.img} loading="lazy" decoding="async" alt={p.n} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}/>
                : <span aria-hidden="true" style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 'clamp(26px, 2.6vw, 40px)', letterSpacing: '-0.02em', color: 'var(--fg-3)' }}>{p.n.split(' ').map((w) => w[0]).join('')}</span>}
            </div>
            <div>
              <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 14, letterSpacing: '-0.012em', color: 'var(--fg-1)' }}>{p.n}</div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--fg-3)', marginTop: 4 }}>{p.r}</div>
            </div>
          </div>
        ))}
      </div>
    </BPSection>
  );
}

// ── 08 INVESTMENT ───────────────────────────────────────────────────────────
function BPInvestmentCard({ p }) {
  const [h, setH] = React.useState(false);
  const feat = p.feature;
  const fg = feat ? 'var(--uc-paper)' : 'var(--fg-1)';
  const sub = feat ? 'var(--uc-stone-300)' : 'var(--fg-2)';
  const faint = feat ? 'var(--uc-stone-500)' : 'var(--fg-3)';
  const line = feat ? '#1F1F1F' : 'var(--line-1)';
  return (
    <div style={{
      position: 'relative', overflow: 'hidden',
      background: feat ? 'var(--uc-black)' : 'var(--uc-paper)',
      color: fg,
      border: '1px solid ' + (feat ? 'var(--uc-black)' : 'var(--line-2)'),
      borderRadius: 12,
      padding: 'clamp(22px, 2.4vw, 32px)',
      display: 'flex', flexDirection: 'column', gap: 'clamp(16px, 2vw, 22px)'
    }}>
      {feat && <span aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: 3, background: 'var(--uc-signal)' }}/>}

      {/* identity */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'clamp(12px, 1.6vw, 16px)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', color: faint }}>PACKAGE {p.n}</span>
          {feat && <span style={{ fontFamily: 'var(--font-mono)', fontSize: 8.5, fontWeight: 800, letterSpacing: '0.1em', color: 'var(--uc-black)', background: 'var(--uc-signal)', borderRadius: 999, padding: '2px 8px' }}>POPULAR</span>}
        </div>
        <div>
          <div style={{ fontFamily: 'var(--font-hero)', fontWeight: 800, fontSize: 'clamp(28px, 3vw, 40px)', letterSpacing: '-0.04em', lineHeight: 0.92, color: fg }}>{p.name}</div>
          <div style={{ marginTop: 8, fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontSize: 'clamp(15px, 1.3vw, 18px)', color: sub }}>{p.tagline}</div>
        </div>
        <p style={{ margin: 0, fontFamily: 'var(--font-serif)', fontSize: 'clamp(13.5px, 1.1vw, 15px)', lineHeight: 1.5, color: sub, textWrap: 'pretty' }}>{p.who}</p>
      </div>

      {/* price + CTA */}
      <div style={{ paddingTop: 'clamp(14px, 1.8vw, 18px)', borderTop: '1px solid ' + line }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: faint }}>{p.priceLabel}</div>
        <div style={{ marginTop: 6, fontFamily: 'var(--font-hero)', fontWeight: 800, fontSize: 'clamp(26px, 2.8vw, 38px)', letterSpacing: '-0.045em', lineHeight: 0.9, color: fg }}>{p.price}</div>
      </div>

      {/* the work */}
      <div style={{ paddingTop: 'clamp(14px, 1.8vw, 18px)', borderTop: '1px solid ' + line }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: faint, marginBottom: 14 }}>{p.workLabel}</div>
        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {p.work.map((w, i) => (
            <li key={i} style={{ display: 'grid', gridTemplateColumns: '15px 1fr', gap: 10, alignItems: 'start' }}>
              <span style={{ marginTop: 2, width: 13, height: 13, borderRadius: 999, background: 'var(--uc-signal)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><svg width="7" height="7" viewBox="0 0 12 12" fill="none"><path d="M2 6 L5 9 L10 3" stroke="var(--uc-black)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"/></svg></span>
              <span style={{ fontFamily: 'var(--font-sans)', fontSize: 'clamp(12.5px, 1vw, 13.5px)', fontWeight: 500, lineHeight: 1.4, color: feat ? 'var(--uc-stone-300)' : 'var(--fg-1)' }}>{w}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* outcome */}
      <div style={{ marginTop: 'auto', padding: 'clamp(14px, 1.6vw, 18px)', background: feat ? '#141414' : 'var(--uc-bone)', border: '1px solid ' + line, borderRadius: 8 }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: faint, marginBottom: 7 }}>You walk away with</div>
        <div style={{ fontFamily: 'var(--font-serif)', fontSize: 'clamp(14px, 1.2vw, 16px)', lineHeight: 1.45, color: fg, textWrap: 'pretty' }}>{p.outcome}</div>
      </div>
    </div>
  );
}

function BPInvestment() {
  const work = [
    'Tech stack architecture, scoped up front',
    'Front and back-end Shopify development',
    'Essential integrations: payments, shipping, core tools',
    'Data migration: products, collections, pages, and blogs',
    'Shopify-side ERP integration guidance',
    'Enriched customer account experience',
    'Workflow automation across your systems',
    'Go live with a clean handoff'
  ];
  // Amount literals are the recommended pair's split (Core + Standard
  // Connect); the admin pipeline sums them for the project value. The cards
  // show the split of whatever the client picked.
  const schedule = [
    { n: '01', amount: '$26,475', due: 'Due at signup' },
    { n: '02', amount: '$13,238', due: 'Due at design approval' },
    { n: '03', amount: '$13,237', due: 'Due at project completion' }
  ];
  const q = useBpPick();
  const first = Math.round(q.total / 2), second = Math.round(q.total / 4);
  const due = [first, second, q.total - first - second];
  return (
    <BPSection id="investment" n="15" label="Investment" dark tail="FIXED · NO SURPRISES">
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 'clamp(16px, 4vw, 56px)', alignItems: 'end' }}>
        <div>
          <h3 style={{ margin: 0, fontFamily: 'var(--font-hero)', fontWeight: 800, fontSize: 'clamp(40px, 5vw, 76px)', letterSpacing: '-0.045em', lineHeight: 0.9, color: 'var(--uc-paper)' }}>Shopify <span style={{ fontFamily: 'var(--font-serif)', fontWeight: 400, fontSize: '0.62em', letterSpacing: '-0.02em' }}>Build</span></h3>
          <div style={{ marginTop: 'clamp(14px, 1.6vw, 20px)', fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontSize: 'clamp(17px, 1.6vw, 24px)', lineHeight: 1.25, color: 'var(--uc-stone-300)', textWrap: 'pretty' }}>Your store and your integrated systems, working as one.</div>
        </div>
        <p style={{ margin: 0, maxWidth: 520, fontFamily: 'var(--font-serif)', fontSize: 'clamp(14.5px, 1.2vw, 17px)', lineHeight: 1.55, color: 'var(--uc-stone-300)', textWrap: 'pretty' }}>
          Three ways to build the same modern storefront on Shopify Advanced. Every package ships the
          full platform; they differ in how much senior attention, design depth, and B2B
          capability {brandName()} gets. Pick one; the payment schedule below follows it.
        </p>
      </div>

      {/* Build packages */}
      <div style={{ marginTop: 'clamp(28px, 3.4vw, 44px)', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, alignItems: 'stretch' }}>
        {BP_BUILDS.map((p, i) => <BPPickCard key={p.id} p={p} i={i} dark on={q.build.id === p.id} pick={() => bpSetPick('build', p.id)} rows={BP_BUILD_ROWS} priceLabel="Fixed price" price={bpK(p.price)}/>)}
      </div>

      {/* Included in every package */}
      <div style={{ marginTop: 16, padding: 'clamp(22px, 2.6vw, 32px)', border: '1px solid #1F1F1F', borderRadius: 12, background: '#0F0F0F' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 'clamp(16px, 1.8vw, 22px)' }}>
          <span aria-hidden="true" style={{ width: 16, height: 2, background: 'var(--uc-signal)' }}/>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--uc-stone-500)' }}>Included in every package</span>
        </div>
        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 'clamp(12px, 1.4vw, 16px) clamp(20px, 3vw, 40px)' }}>
          {work.map((w, i) => (
            <li key={i} style={{ display: 'grid', gridTemplateColumns: '20px 1fr', gap: 12, alignItems: 'start' }}>
              <span style={{ marginTop: 1, width: 18, height: 18, borderRadius: 999, background: 'var(--uc-signal)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><svg width="9" height="9" viewBox="0 0 12 12" fill="none"><path d="M2 6 L5 9 L10 3" stroke="var(--uc-black)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/></svg></span>
              <span style={{ fontFamily: 'var(--font-sans)', fontSize: 'clamp(14px, 1.15vw, 16px)', fontWeight: 500, lineHeight: 1.35, color: 'var(--uc-stone-300)', textWrap: 'pretty' }}>{w}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Uncap Connect setup: the pick from the Integration section, switchable here */}
      <div style={{
        marginTop: 16, padding: 'clamp(22px, 2.6vw, 32px)',
        border: '1px solid #1F1F1F', borderRadius: 12, background: '#0F0F0F',
        display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, auto)',
        gap: 'clamp(20px, 4vw, 48px)', alignItems: 'center'
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <span aria-hidden="true" style={{ width: 16, height: 2, background: 'var(--uc-signal)' }}/>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--uc-stone-500)' }}>Uncap Connect setup</span>
          </div>
          <div style={{ fontFamily: 'var(--font-hero)', fontWeight: 700, fontSize: 'clamp(20px, 2vw, 28px)', letterSpacing: '-0.03em', lineHeight: 1.05, color: 'var(--uc-paper)' }}>{bpSite().erp === 'ERP' ? 'Your ERP' : bpSite().erp}, wired into the storefront.</div>
          <p style={{ margin: '10px 0 0', maxWidth: 560, fontFamily: 'var(--font-serif)', fontSize: 'clamp(14px, 1.2vw, 16px)', lineHeight: 1.5, color: 'var(--uc-stone-300)', textWrap: 'pretty' }}>
            Bidirectional sync via Uncap Connect: orders, customers, inventory, and fulfillment
            flowing between Shopify and your ERP in real time, with no manual re-keying.
          </p>
          <div role="group" aria-label="Uncap Connect setup" style={{ marginTop: 16, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {BP_CONNECTS.map((p) => {
              const on = q.connect.id === p.id;
              return (
                <button key={p.id} type="button" aria-pressed={on} onClick={() => bpSetPick('connect', p.id)} style={{
                  all: 'unset', boxSizing: 'border-box', cursor: 'pointer', minHeight: 40, padding: '0 14px',
                  display: 'inline-flex', alignItems: 'center', borderRadius: 999,
                  border: '1px solid ' + (on ? 'var(--uc-signal)' : '#2B2B2B'), background: on ? 'var(--uc-signal)' : 'transparent',
                  fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase',
                  color: on ? 'var(--uc-black)' : 'var(--uc-stone-300)'
                }}>{p.name}</button>
              );
            })}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--uc-stone-500)' }}>One-time setup</div>
          <div style={{ marginTop: 6, fontFamily: 'var(--font-hero)', fontWeight: 800, fontSize: 'clamp(34px, 3.6vw, 52px)', letterSpacing: '-0.045em', lineHeight: 0.9, color: 'var(--uc-signal)', whiteSpace: 'nowrap' }}>{bpUsd(q.setup)}</div>
          <div style={{ marginTop: 8, fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--uc-stone-500)' }}>{q.connect.name} · ${q.connect.plan}/mo app</div>
        </div>
      </div>

      {/* Payment schedule */}
      <div style={{ marginTop: 'clamp(28px, 3.2vw, 44px)' }}>
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 'clamp(16px, 1.8vw, 22px)' }}>
          <span aria-hidden="true" style={{ width: 16, height: 2, background: 'var(--uc-signal)' }}/>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--uc-stone-500)' }}>Payment schedule</span>
          <span style={{ marginLeft: 'auto', fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.06em', color: 'var(--uc-stone-300)', textAlign: 'right' }}>{q.build.name} {bpK(q.build.price)} + Integration setup {bpUsd(q.setup)} = {bpUsd(q.total)}</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14 }}>
          {schedule.map((s, i) => (
            <div key={i} style={{
              position: 'relative', overflow: 'hidden',
              background: 'var(--uc-paper)', border: '1px solid var(--line-2)', borderRadius: 10,
              padding: 'clamp(20px, 2.2vw, 28px)', display: 'flex', flexDirection: 'column', gap: 'clamp(18px, 2.4vw, 30px)'
            }}>
              {i === 0 && <span aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: 3, background: 'var(--uc-signal)' }}/>}
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--fg-2)' }}>Installment {i + 1}</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.1em', color: 'var(--fg-3)' }}>{s.n} / 03</span>
              </div>
              <div style={{ fontFamily: 'var(--font-hero)', fontWeight: 800, fontSize: 'clamp(30px, 3.4vw, 46px)', letterSpacing: '-0.04em', lineHeight: 0.9, color: 'var(--fg-1)' }}>{bpUsd(due[i])}</div>
              <div style={{ paddingTop: 'clamp(12px, 1.4vw, 16px)', borderTop: '1px solid var(--line-1)', fontFamily: 'var(--font-mono)', fontSize: 12, letterSpacing: '0.04em', color: 'var(--fg-2)' }}>{s.due}</div>
            </div>
          ))}
        </div>
      </div>
      {/* Buffer allowance */}
      <div style={{
        marginTop: 16, padding: 'clamp(22px, 2.6vw, 32px)',
        border: '1px dashed #2B2B2B', borderRadius: 12, background: '#0F0F0F',
        display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, auto)',
        gap: 'clamp(20px, 4vw, 48px)', alignItems: 'center'
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <span aria-hidden="true" style={{ width: 16, height: 2, background: 'var(--uc-signal)' }}/>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--uc-stone-500)' }}>Buffer Allowance</span>
          </div>
          <div style={{ fontFamily: 'var(--font-hero)', fontWeight: 700, fontSize: 'clamp(20px, 2vw, 28px)', letterSpacing: '-0.03em', lineHeight: 1.05, color: 'var(--uc-paper)' }}>A reserve for what comes up mid-build.</div>
          <p style={{ margin: '10px 0 0', maxWidth: 560, fontFamily: 'var(--font-serif)', fontSize: 'clamp(14px, 1.2vw, 16px)', lineHeight: 1.5, color: 'var(--uc-stone-300)', textWrap: 'pretty' }}>
            A pre-agreed pool for out-of-scope requests and wishlist items before launch, so new ideas don&rsquo;t derail budget or timeline. Only charged if you actually use it.
          </p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--uc-stone-500)' }}>If needed</div>
          <div style={{ marginTop: 6, fontFamily: 'var(--font-hero)', fontWeight: 800, fontSize: 'clamp(34px, 3.6vw, 52px)', letterSpacing: '-0.045em', lineHeight: 0.9, color: 'var(--uc-paper)' }}>$19.5k</div>
          <div style={{ marginTop: 8, fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--uc-stone-500)' }}>145 hrs</div>
        </div>
      </div>
    </BPSection>
  );
}

// ── 11 GROWTH ───────────────────────────────────────────────────────────────
// Compare-and-pick table: plans across the top, rows of what each includes,
// the price, and a Choose row. Used by Growth retainers and Uncap Connect.
function BPCompareTable({ plans, rows, sel, pick, priceLabel, suffix, minWidth = 780 }) {
  const check = (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none"><path d="M2 6 L5 9 L10 3" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
  );
  return (
    <div style={{ overflowX: 'auto' }}>
      <div style={{ minWidth, paddingTop: 22 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.1fr) repeat(3, minmax(0,1fr))', borderTop: '1px solid var(--line-2)' }}>
          <span style={{ padding: '16px 18px 14px 0', borderBottom: '1px solid var(--line-2)', display: 'flex', alignItems: 'flex-end', fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--fg-3)' }}>Compare</span>
          {plans.map((pl) => {
            const on = sel === pl.id;
            return (
              <span key={pl.id} onClick={() => pick(pl.id)} style={{ display: 'flex', flexDirection: 'column', gap: 6, justifyContent: 'flex-end', cursor: 'pointer', position: 'relative', zIndex: on ? 1 : 0, padding: on ? '20px 18px 14px' : '16px 18px 14px', marginTop: on ? -18 : 0, borderBottom: '1px solid var(--line-2)', borderTop: '2px solid ' + (on ? 'var(--uc-black)' : 'transparent'), borderLeft: '2px solid ' + (on ? 'var(--uc-black)' : 'transparent'), borderRight: '2px solid ' + (on ? 'var(--uc-black)' : 'transparent'), borderRadius: on ? '10px 10px 0 0' : 0, background: on ? 'var(--uc-paper)' : 'transparent', boxShadow: on ? '0 -3px 0 var(--uc-signal) inset' : 'none' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontFamily: 'var(--font-hero)', fontWeight: 700, fontSize: 'clamp(19px, 1.9vw, 26px)', letterSpacing: '-0.035em', color: 'var(--fg-1)' }}>{pl.name}</span>
                  {pl.rec ? <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', background: 'var(--uc-signal)', color: 'var(--uc-black)', borderRadius: 999, padding: '3px 7px' }}>Recommended</span> : null}
                </span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, color: 'var(--fg-3)' }}>{pl.sub}</span>
              </span>
            );
          })}
          {rows.map((r, ri) => (
            <React.Fragment key={ri}>
              <span style={{ padding: '12px 18px 12px 0', borderBottom: '1px solid var(--line-1)', display: 'flex', alignItems: 'flex-start', fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13, letterSpacing: '-0.005em', color: 'var(--fg-1)' }}><span style={r.badge ? { display: 'inline-flex', alignItems: 'center', gap: 9, padding: '8px 12px 8px 10px', background: '#FFFFFF', border: '1px solid var(--line-2)', borderRadius: 8, boxShadow: '0 1px 0 rgba(10,10,10,0.06)' } : { display: 'flex', alignItems: 'flex-start', gap: 6 }}>{r.icon && <img src={r.icon} alt="" width={r.badge ? 24 : 18} height={r.badge ? 24 : 18} loading="lazy" decoding="async" style={{ flex: '0 0 auto' }}/>}<span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>{r.l}{r.badge && <span style={{ fontFamily: 'var(--font-sans)', fontSize: 11, fontWeight: 500, letterSpacing: 0, color: 'var(--fg-3)', whiteSpace: 'nowrap' }}>{r.badge}</span>}</span></span></span>
              {plans.map((pl, i) => {
                const on = sel === pl.id;
                return <span key={pl.id} style={{ padding: '12px 18px', borderBottom: '1px solid var(--line-1)', borderLeft: '2px solid ' + (on ? 'var(--uc-black)' : 'transparent'), borderRight: '2px solid ' + (on ? 'var(--uc-black)' : 'transparent'), background: on ? 'var(--uc-paper)' : 'transparent', color: on ? 'var(--fg-1)' : 'var(--fg-2)', fontWeight: on ? 500 : 400, fontFamily: 'var(--font-sans)', fontSize: 13.5, lineHeight: 1.45, ...(r.badge ? { display: 'flex', alignItems: 'center' } : {}) }}>{Array.isArray(r.v[i]) ? <ul style={{ margin: 0, paddingLeft: 16, display: 'flex', flexDirection: 'column', gap: 3 }}>{r.v[i].map((x) => <li key={x}>{x}</li>)}</ul> : r.v[i]}</span>;
              })}
            </React.Fragment>
          ))}
          <span style={{ padding: '18px 18px 8px 0', fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--fg-3)', display: 'flex', alignItems: 'center' }}>{priceLabel}</span>
          {plans.map((pl) => {
            const on = sel === pl.id;
            return <span key={pl.id} style={{ padding: '18px 18px 8px', fontFamily: 'var(--font-hero)', fontWeight: 800, fontSize: 'clamp(22px, 2.3vw, 30px)', letterSpacing: '-0.04em', color: 'var(--fg-1)', borderLeft: '2px solid ' + (on ? 'var(--uc-black)' : 'transparent'), borderRight: '2px solid ' + (on ? 'var(--uc-black)' : 'transparent'), background: on ? 'var(--uc-paper)' : 'transparent' }}>{pl.price}{suffix && <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 500, letterSpacing: 0, color: 'var(--fg-3)' }}>{suffix}</span>}</span>;
          })}
          <span/>
          {plans.map((pl) => {
            const on = sel === pl.id;
            return (
              <span key={pl.id} onClick={() => pick(pl.id)} style={{ padding: '4px 18px 20px', display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', borderLeft: '2px solid ' + (on ? 'var(--uc-black)' : 'transparent'), borderRight: '2px solid ' + (on ? 'var(--uc-black)' : 'transparent'), borderBottom: '2px solid ' + (on ? 'var(--uc-black)' : 'transparent'), borderRadius: on ? '0 0 10px 10px' : 0, background: on ? 'var(--uc-paper)' : 'transparent' }}>
                <span style={{ flex: '0 0 auto', width: 20, height: 20, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1.5px solid ' + (on ? 'var(--uc-black)' : 'var(--uc-stone-500)'), background: on ? 'var(--uc-signal)' : 'transparent', color: on ? 'var(--uc-black)' : 'transparent' }}>{check}</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--fg-2)' }}>{on ? 'Selected' : 'Choose'}</span>
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function BPGrowth() {
  // Same plan data and selector as the estimate template's Managed Growth
  // table (estimate-template/EstimateTemplate.jsx) — keep the two in sync.
  const PLANS = [
    { id: 'core', name: 'Core', sub: 'Advisory + essentials', price: '$2,500', rec: true },
    { id: 'optimize', name: 'Optimize', sub: 'Most popular', price: '$5,000' },
    { id: 'accelerate', name: 'Accelerate', sub: 'Embedded partner', price: '$9,000' },
  ];
  const GROWTH_ROWS = [
    { l: 'Engagement Model', v: ['Advisory-first support & essential execution', 'Operational optimization & execution', 'Embedded growth partnership'] },
    { l: 'Service Capacity', v: ['15 hrs / month', '35 hrs / month', '65 hrs / month'] },
    { l: 'Strategic Planning', v: ['Quarterly assessment & roadmap', 'Monthly assessment & roadmap', 'Bi-weekly strategy & planning'] },
    { l: 'Founder & Exec Alignment', v: ['\u2014', 'Allocated 1-1 office hours', '1-1 office hours & mastermind sessions'] },
    { l: 'CRO Services', v: ['\u2014', 'Essential CRO', 'Strategic CRO, SEO/GEO & Retention'] },
    { l: 'Meetings & Cadence', v: ['Monthly call', 'Bi-weekly calls', 'Weekly calls'] },
    { l: 'Account Management', v: ['Shared delivery team', 'Senior-led delivery', 'Dedicated account manager'] },
    { l: 'Reporting & Insights', v: ['Quarterly', 'Monthly', 'Bi-weekly performance review'] },
    { l: 'Primary Focus', v: ['Stability & direction', 'Lower TCO, efficiency, controlled growth', 'Velocity, experimentation & scale'] },
    { l: 'Best For', v: ['Teams needing guidance, light execution, and a clear roadmap', 'Ops-led teams focused on efficiency, reliability, and measurable improvement', 'Teams requiring white-glove execution and weekly leadership involvement'] },
    { l: 'Contract', v: ['12-month contract', '12-month contract', '12-month contract'] },
  ];
  const services = [
    { t: 'Revenue.', d: 'Upsells, cross-sells, bundles, and personalization raise order value, so the store does more with the same traffic.' },
    { t: 'Optimization.', d: 'Faster pages, fewer drop-offs, and more of the visitors you already have turning into orders.' },
    { t: 'Retention.', d: 'Email automation, self-service portals, quick reorders, and membership clubs bring buyers back.' },
    { t: 'Operations.', d: 'We integrate your systems and automate the robot work, so your people focus on what grows the business.' }
  ];
  const [plan, setPlan] = React.useState('core');
  return (
    <BPSection id="growth" n="16" label="Growth" paper tail="AFTER LAUNCH">
      <BPHeadline>
        Launch is the start.{' '}
        <BPSerif>Growth is the work.</BPSerif>
      </BPHeadline>
      <p style={{
        marginTop: 'clamp(20px, 2.4vw, 28px)', maxWidth: 640,
        fontFamily: 'var(--font-serif)', fontSize: 'clamp(15px, 1.3vw, 18px)',
        lineHeight: 1.5, color: 'var(--fg-2)'
      }}>
        Post-launch, we stay embedded as your growth team, turning a live store into a
        compounding revenue operation. Retainers start the month after go-live on a
        12-month contract.
      </p>
      <div style={{ marginTop: 'clamp(32px, 4vw, 48px)', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16 }}>
        {services.map((sv, i) => (
          <div key={i} style={{
            background: '#0F0F0F', border: '1px solid #1F1F1F', borderRadius: 8,
            padding: 'clamp(22px, 2.6vw, 30px)', display: 'flex', flexDirection: 'column', gap: 12,
            position: 'relative', overflow: 'hidden', color: 'var(--uc-paper)'
          }}>
            <span aria-hidden="true" style={{ position: 'absolute', right: 22, bottom: -28, fontFamily: 'var(--font-hero)', fontWeight: 800, fontSize: 'clamp(90px, 9vw, 150px)', letterSpacing: '-0.05em', lineHeight: 1, color: 'rgba(255,255,255,0.05)', pointerEvents: 'none', userSelect: 'none' }}>{String(i + 1).padStart(2, '0')}</span>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--uc-stone-500)', letterSpacing: '0.06em' }}>{String(i + 1).padStart(2, '0')} / 04</span>
              <span aria-hidden="true" style={{ width: 16, height: 3, background: 'var(--uc-signal)' }}/>
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(22px, 2.2vw, 30px)', letterSpacing: '-0.025em', color: 'var(--uc-paper)', position: 'relative' }}>{sv.t}</div>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: 14.5, lineHeight: 1.5, color: 'var(--uc-stone-300)', position: 'relative', textWrap: 'pretty' }}>{sv.d}</div>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 'clamp(26px, 3.2vw, 40px)' }}>
        <BPCompareTable plans={PLANS} rows={GROWTH_ROWS} sel={plan} pick={setPlan} priceLabel="Monthly investment" suffix="/mo"/>
      </div>
      <p style={{ margin: '10px 0 0', fontFamily: 'var(--font-mono)', fontSize: 10.5, letterSpacing: '0.06em', color: 'var(--fg-3)' }}>RETAINER PRICING IS SEPARATE FROM THE PROJECT INVESTMENT ABOVE</p>
    </BPSection>
  );
}

// ── 09 WHY UNCAP ────────────────────────────────────────────────────────────
function BPWhy() {
  const reviews = [
    { name: 'Clutch', score: '4.9' },
    { name: 'Google', score: '4.9' },
    { name: 'Shopify', score: '5.0' },
    { name: 'Trustpilot', score: '4.9' }
  ];
  const clients = ['blueroot','canon','e3sparkplugs','eea','farmers','garrison','genuinescooter','industryrailway','kbs','microfiberwholesale','pawstruck','phoenixmecano','sanitaire','signwarehouse','thermosoft','ulegroup','vermontwoods','vosges','weldingstore','warehouselighting'];
  return (
    <BPSection id="why" n="18" label="Uncap" dark tail="THE CASE">
      <BPHeadline dark>
        Uncap Commerce.{' '}
        <span style={{ fontFamily: 'var(--font-serif)', fontWeight: 400, color: 'var(--uc-stone-300)' }}>Unified.</span>
      </BPHeadline>

      {/* Platinum partner badge */}
      <div style={{ marginTop: 'clamp(28px, 3vw, 40px)', display: 'inline-flex', alignItems: 'center', gap: 16, padding: '12px 20px', background: '#111', border: '1px solid #2B2B2B', borderRadius: 6 }}>
        <img src={window.__resources.uncapLogoWhite} alt="Uncap" style={{ height: 22, display: 'block' }}/>
        <span style={{ width: 1, height: 22, background: '#2B2B2B' }}/>
        <img src={window.__resources.shopifyBadge} alt="Shopify Platinum Partner" style={{ height: 22, display: 'block', filter: 'brightness(0) invert(1)' }}/>
      </div>

      {/* About Uncap intro + stats */}
      <div style={{
        marginTop: 'clamp(26px, 3vw, 40px)',
        display: 'grid', gridTemplateColumns: 'minmax(0, 1.5fr) minmax(0, 1fr)',
        gap: 'clamp(24px, 4vw, 64px)', alignItems: 'center'
      }}>
        <p style={{ margin: 0, fontFamily: 'var(--font-serif)', fontSize: 'clamp(17px, 1.7vw, 24px)', lineHeight: 1.45, color: 'var(--uc-paper)', textWrap: 'pretty' }}>
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>Uncap</span> is the Shopify Platinum Partner behind hundreds of operator-led brands, manufacturers, and distributors — uncapping growth across B2B and B2C.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', borderTop: '1px solid #1F1F1F' }}>
          {[
            { v: '2013', l: 'Shopify experts since' },
            { v: '380+', l: 'Projects launched' }
          ].map((s, i) => (
            <div key={i} style={{ padding: '16px 0', borderBottom: '1px solid #1F1F1F', display: 'flex', alignItems: 'baseline', gap: 16 }}>
              <span style={{ fontFamily: 'var(--font-hero)', fontWeight: 800, fontSize: 'clamp(30px, 3.4vw, 48px)', letterSpacing: '-0.045em', lineHeight: 0.9, color: 'var(--uc-paper)', whiteSpace: 'nowrap' }}>{s.v}</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--uc-stone-500)' }}>{s.l}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Client logos */}
      <div style={{ marginTop: 'clamp(32px, 4vw, 48px)' }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--uc-stone-500)', marginBottom: 14 }}>↳ Operators we&rsquo;ve shipped for</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: '8px' }}>
          {clients.map((c, i) => (
            <span key={i} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'var(--uc-paper)', borderRadius: 6, padding: '8px 10px', height: 'clamp(38px, 3.4vw, 48px)' }}>
              <img src={`/BlueprintTemplate/assets/logos/${c}.svg`} loading="lazy" decoding="async" alt={c} style={{ maxHeight: '100%', maxWidth: '100%', width: 'auto', display: 'block' }}/>
            </span>
          ))}
        </div>
      </div>

      {/* Recognition / reviews */}
      <div style={{ marginTop: 'clamp(28px, 3vw, 40px)' }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--uc-stone-500)', marginBottom: 16 }}>↳ Recognized by</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 0, borderTop: '1px solid #1F1F1F', borderBottom: '1px solid #1F1F1F' }}>
          {reviews.map((r, i) => (
            <div key={i} style={{ padding: '20px 20px 20px 0', paddingLeft: i > 0 ? 20 : 0, borderLeft: i > 0 ? '1px solid #1F1F1F' : 'none', position: 'relative' }}>
              <span aria-hidden="true" style={{ position: 'absolute', top: 0, left: i > 0 ? 20 : 0, width: 14, height: 2, background: 'var(--uc-signal)' }}/>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                <span style={{ fontFamily: 'var(--font-hero)', fontWeight: 800, fontSize: 'clamp(24px, 2.6vw, 38px)', letterSpacing: '-0.04em', color: 'var(--uc-paper)' }}>{r.score}</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--uc-signal)' }}>★</span>
              </div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--uc-stone-500)', marginTop: 8 }}>{r.name}</div>
            </div>
          ))}
        </div>
      </div>

      {/* One review */}
      <div style={{ marginTop: 'clamp(32px, 4vw, 48px)', paddingTop: 'clamp(28px, 3vw, 40px)', borderTop: '1px solid #1F1F1F' }}>
        <blockquote style={{ margin: 0, fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontWeight: 400, fontSize: 'clamp(22px, 2.6vw, 38px)', letterSpacing: '-0.02em', lineHeight: 1.25, color: 'var(--uc-paper)', maxWidth: 900, textWrap: 'pretty', position: 'relative', paddingLeft: 22 }}>
          <span aria-hidden="true" style={{ position: 'absolute', left: 0, top: 4, bottom: 4, width: 3, background: 'var(--uc-signal)' }}/>
          &ldquo;We earned Platinum Partner status along the way, but the thing we&rsquo;re proudest of is the trust. An unchallengeable reputation as a partner that delivers. And customers who came to us for one project and stayed for over ten years.&rdquo;
        </blockquote>
        <div style={{ marginTop: 18, display: 'flex', alignItems: 'center', gap: 14 }}>
          <img src="/BlueprintTemplate/assets/team-denis.webp" loading="lazy" decoding="async" alt="Denis Dyli" style={{ width: 44, height: 44, borderRadius: 999, objectFit: 'cover', flexShrink: 0, border: '1px solid #2B2B2B' }}/>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3, fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.06em' }}>
            <span style={{ color: 'var(--uc-paper)', fontWeight: 700 }}>Denis Dyli</span>
            <span style={{ color: 'var(--uc-stone-500)' }}>Founder</span>
          </div>
        </div>
      </div>
    </BPSection>
  );
}

// ── PROOF ───────────────────────────────────────────────────────────────────
function BPProof() {
  const variants = {
    dark:   { bg: 'var(--uc-black)', border: 'var(--uc-black)', fg: 'var(--uc-paper)', sub: 'var(--uc-stone-300)', faint: 'var(--uc-stone-500)', line: '#1F1F1F', avBg: '#2B2B2B', avFg: 'var(--uc-paper)', avLine: '#3A3A3A', dashed: false },
    signal: { bg: 'var(--uc-signal)', border: 'var(--uc-signal)', fg: 'var(--uc-black)', sub: 'rgba(10,10,10,0.78)', faint: 'rgba(10,10,10,0.55)', line: 'rgba(10,10,10,0.16)', avBg: 'rgba(10,10,10,0.08)', avFg: 'var(--uc-black)', avLine: 'rgba(10,10,10,0.2)', dashed: false },
    paper:  { bg: 'var(--uc-paper)', border: 'var(--line-2)', fg: 'var(--fg-1)', sub: 'var(--fg-2)', faint: 'var(--fg-3)', line: 'var(--line-1)', avBg: 'var(--uc-bone)', avFg: 'var(--fg-1)', avLine: 'var(--line-1)', borderStyle: 'solid' },
    dotted: { bg: 'var(--uc-bone)', border: 'var(--uc-stone-300)', fg: 'var(--fg-1)', sub: 'var(--fg-2)', faint: 'var(--fg-3)', line: 'var(--line-1)', avBg: 'var(--uc-paper)', avFg: 'var(--fg-1)', avLine: 'var(--line-1)', borderStyle: 'dotted' }
  };
  const cards = [
    { v: 'dark', q: 'I cannot praise Uncap enough. They are a hell of a team.', n: 'Andy Blechschmidt', c: 'Jerico' },
    { v: 'dotted', q: 'The integration of our platforms created an easy solution that even our complex systems sales teams can use.', stat: '83% Lower TCO', statL: 'Total cost of ownership on Shopify', n: 'Bryan Snyder', c: 'Canon Medical' },
    { v: 'paper', q: 'During the Blueprint, Uncap walked through every requirement — what was native, what needed an app, and what was custom.', stat: '1M SKUs', statL: 'Mapped to sync from Epicor to Shopify', n: 'Denise Foley', c: 'ULE Group' },
    { v: 'paper', q: 'The professionalism, high quality of the design, timely communication and responsiveness have been greatly appreciated (especially compared to our previous dev agency partner).', stat: 'BigCommerce\nMigration', statL: 'Migrated to Shopify with Uncap', n: 'Kiki Fischer', c: 'Rescue Essentials' },
    { v: 'signal', q: 'They are brilliant and very knowledgeable of all that Shopify can do.', stat: 'Product Configurations', statL: 'Custom product ordering for manufacturing', n: 'Peggy Farabaugh', c: 'Vermont Woods' },
    { v: 'dotted', q: 'Uncap demonstrated a deep understanding of the Shopify ecosystem from the get-go.', stat: 'Custom ERP', statL: 'Integration data mapping for Shopify', n: 'Andy Morgan', c: 'ScooterWorks' },
    { v: 'paper', q: 'The personal touch and constant communication is what separates them from other companies with a 50+ person team where the attention to detail may be lost.', n: 'Brandt DeVries', c: 'WeldingStore' },
    { v: 'dark', q: 'The team and internal stakeholders were impressed with Uncap\u2019s vast technical expertise.', stat: '60 Days', statL: 'Migrating to Shopify after Blueprint', n: 'Todd Arey', c: 'E3 Spark Plugs' }
  ];
  const Stars = ({ color }) => (
    <div style={{ display: 'flex', gap: 3 }}>{[0,1,2,3,4].map(i => (<span key={i} style={{ color, fontSize: 12 }}>★</span>))}</div>
  );
  const initials = (n) => n.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
  return (
    <BPSection id="proof" n="19" label="Proof" paper tail="ON THE RECORD">
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)', gap: 'clamp(28px, 5vw, 80px)', alignItems: 'end' }}>
        <BPHeadline>
          Don&rsquo;t take{' '}
          <BPSerif>our word for it.</BPSerif>
        </BPHeadline>
        <p style={{ margin: 0, maxWidth: 380, fontFamily: 'var(--font-serif)', fontSize: 'clamp(15px, 1.3vw, 18px)', lineHeight: 1.5, color: 'var(--fg-2)', textWrap: 'pretty' }}>
          Operators who ran the same play — replatformed, integrated, and grew on Shopify with Uncap.
        </p>
      </div>

      {/* Masonry of testimonials */}
      <div style={{ marginTop: 'clamp(28px, 3.5vw, 44px)', columnWidth: 300, columnGap: 14 }}>
        {cards.map((card, i) => {
          const t = variants[card.v];
          return (
            <div key={i} style={{
              breakInside: 'avoid', marginBottom: 14, width: '100%',
              background: t.bg, color: t.fg,
              border: '1px ' + (t.borderStyle || 'solid') + ' ' + t.border,
              borderRadius: 12, padding: 'clamp(20px, 2.2vw, 26px)',
              display: 'flex', flexDirection: 'column', gap: 14
            }}>
              <Stars color={t.fg}/>
              <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 'clamp(15px, 1.4vw, 18px)', lineHeight: 1.35, letterSpacing: '-0.01em', color: t.fg, textWrap: 'pretty' }}>&ldquo;{card.q}&rdquo;</div>

              {card.stat && (
                <div style={{ paddingTop: 14, borderTop: '1px solid ' + t.line, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <span style={{ fontFamily: 'var(--font-hero)', fontWeight: 800, fontSize: 'clamp(22px, 2.2vw, 30px)', letterSpacing: '-0.04em', lineHeight: 0.95, color: t.fg, textTransform: 'uppercase', overflowWrap: 'anywhere', whiteSpace: 'pre-line' }}>{card.stat}</span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: t.faint, lineHeight: 1.4 }}>{card.statL}</span>
                </div>
              )}

              <div style={{ marginTop: 'auto', paddingTop: 14, borderTop: '1px solid ' + t.line, display: 'flex', alignItems: 'center', gap: 11 }}>
                <span style={{ width: 32, height: 32, borderRadius: 999, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, background: t.avBg, color: t.avFg, border: '1px solid ' + t.avLine }}>{initials(card.n)}</span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
                  <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13.5, letterSpacing: '-0.01em', color: t.fg, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{card.n}</span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: t.faint, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{card.c}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </BPSection>
  );
}

// ── Approve CTA. Clicking opens an inline signature modal that
// captures the signer's full name and title; submitting POSTs them to
// /api/auth/sign which persists a record in KV (1-year TTL) and emails
// denis@uncap.com with the signer + timestamp + IP + user-agent. The
// button only flips to the disabled "Approved ✓" pill after the server
// confirms the signature was recorded. ──
function BPApproveButton() {
  const APPROVED_KEY = 'bp_approved_' + ((typeof window !== 'undefined' && window.__blueprintId) || 'template') + '_v1';
  const [state, setState]       = React.useState(
    () => (typeof window !== 'undefined' && window.sessionStorage.getItem(APPROVED_KEY) === '1') ? 'approved' : 'idle'
  );
  const [name, setName]         = React.useState('');
  const [title, setTitle]       = React.useState('');
  const [error, setError]       = React.useState('');
  const nameRef                 = React.useRef(null);
  const BRAND_NAME              = brandName();
  const MSA                     = (typeof window !== 'undefined' && window.UncapMSA) || null;

  React.useEffect(() => {
    if (state === 'signing' && nameRef.current) nameRef.current.focus();
  }, [state]);

  React.useEffect(() => {
    if (state !== 'signing' && state !== 'submitting') return;
    const onKey = (e) => { if (e.key === 'Escape' && state === 'signing') closeModal(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state]);

  const openModal = () => { setError(''); setState('signing'); };
  const closeModal = () => { setState('idle'); setError(''); };

  // The sticky approve banner (AdminToolbar.jsx) opens this same modal and
  // steps aside once the page is approved.
  React.useEffect(() => {
    window.__bpOpenApprove = openModal;
    window.__bpApproved = state === 'approved';
    window.dispatchEvent(new Event(state === 'approved' ? 'bp:approved' : 'bp:approve-ready'));
  }, [state]);

  const onSubmit = async (e) => {
    e.preventDefault();
    const n = name.trim();
    const t = title.trim();
    if (!n || !t) { setError('Both fields required'); return; }
    setState('submitting');
    try {
      const token = (typeof window !== 'undefined' && window.__bpToken) || '';
      const resp = await fetch('/api/auth/sign', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, name: n, title: t, selection: window.__bpQuote ? window.__bpQuote.summary + ' · ' + bpUsd(window.__bpQuote.total) : '' }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) {
        setError(data.error || 'Could not record signature');
        setState('signing');
        return;
      }
      try { window.sessionStorage.setItem(APPROVED_KEY, '1'); } catch (_) {}
      setState('approved');
    } catch (_) {
      setError('Network error — try again.');
      setState('signing');
    }
  };

  if (state === 'approved') {
    return (
      <button
        type="button"
        disabled
        aria-label="Approved"
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 10,
          padding: '16px 26px', fontSize: 15,
          background: 'var(--uc-paper)', color: 'var(--uc-black)',
          border: '1px solid var(--uc-paper)', borderRadius: 'var(--radius)',
          fontFamily: 'var(--font-sans)', fontWeight: 600, letterSpacing: '-0.005em',
          lineHeight: 1, cursor: 'default'
        }}
      >
        <span
          aria-hidden="true"
          style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            width: 22, height: 22, borderRadius: 999,
            background: 'var(--uc-signal)', color: 'var(--uc-black)'
          }}
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path d="M2.5 6.2 L4.8 8.5 L9.5 3.5"
              stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </span>
        Approved
      </button>
    );
  }

  return (
    <React.Fragment>
      <button
        type="button"
        onClick={openModal}
        className="uc-btn b-signal"
        style={{ padding: '16px 26px', fontSize: 15, border: 'none', cursor: 'pointer' }}
      >
        Approve <span>→</span>
      </button>

      {(state === 'signing' || state === 'submitting') && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Sign to approve"
          onClick={(e) => { if (e.target === e.currentTarget && state === 'signing') closeModal(); }}
          style={{
            position: 'fixed', inset: 0, zIndex: 1000,
            background: 'rgba(10,10,10,0.55)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: 20, fontFamily: 'var(--font-sans)', color: 'var(--fg-1)'
          }}
        >
          <form
            onSubmit={onSubmit}
            style={{
              width: '100%', maxWidth: 720,
              maxHeight: '90vh', overflowY: 'auto',
              background: 'var(--uc-paper)',
              border: '1px solid var(--uc-black)',
              borderRadius: 8, padding: 32,
              boxShadow: '0 24px 60px -28px rgba(10,10,10,0.45)'
            }}
          >
            <div style={{
              display: 'inline-flex', alignItems: 'center', gap: 10, marginBottom: 20,
              fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700,
              letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--fg-3)'
            }}>
              <span style={{ width: 14, height: 2, background: 'var(--uc-signal)' }}/>
              Sign to approve
            </div>
            <h2 style={{
              margin: '0 0 8px',
              fontFamily: 'var(--font-hero)', fontWeight: 800,
              fontSize: 'clamp(24px, 3.4vw, 30px)', lineHeight: 1.04,
              letterSpacing: '-0.025em'
            }}>Approve.</h2>
            <p style={{
              margin: '0 0 22px',
              fontFamily: 'var(--font-serif)', fontStyle: 'italic',
              fontSize: 14.5, lineHeight: 1.5, color: 'var(--fg-2)'
            }}>
              Your name and title are recorded as the authorising signer on
              this Blueprint and timestamped to your IP.
            </p>

            {window.__bpQuote && (
              <div style={{ margin: '0 0 18px', padding: '12px 14px', background: 'var(--uc-bone)', border: '1px solid var(--line-1)', borderRadius: 6, display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 12px' }}>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--fg-3)' }}>Your package</span>
                  <span style={{ fontFamily: 'var(--font-sans)', fontSize: 15, fontWeight: 600, color: 'var(--fg-1)' }}>{window.__bpQuote.summary}</span>
                </span>
                <span style={{ fontFamily: 'var(--font-hero)', fontWeight: 800, fontSize: 22, letterSpacing: '-0.03em', color: 'var(--fg-1)' }}>{bpUsd(window.__bpQuote.total)}</span>
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                <label style={{
                  display: 'block', marginBottom: 6,
                  fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700,
                  letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--fg-3)'
                }}>Full name</label>
                <input
                  ref={nameRef}
                  type="text"
                  value={name}
                  onChange={(e) => { setName(e.target.value); if (error) setError(''); }}
                  placeholder="Jane Doe"
                  autoComplete="name"
                  disabled={state === 'submitting'}
                  style={{
                    width: '100%', boxSizing: 'border-box',
                    padding: '12px 14px',
                    fontFamily: 'var(--font-sans)', fontSize: 17, fontWeight: 500,
                    color: 'var(--fg-1)', background: 'var(--uc-cream)',
                    border: '1px solid ' + (error ? 'var(--uc-error)' : 'var(--line-1)'),
                    borderRadius: 5, outline: 'none',
                    transition: 'border-color .15s var(--ease-out)'
                  }}
                  onFocus={(e) => { if (!error) e.currentTarget.style.borderColor = 'var(--uc-black)'; }}
                  onBlur={(e)  => { if (!error) e.currentTarget.style.borderColor = 'var(--line-1)'; }}
                />
              </div>
              <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                <label style={{
                  display: 'block', marginBottom: 6,
                  fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700,
                  letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--fg-3)'
                }}>Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => { setTitle(e.target.value); if (error) setError(''); }}
                  placeholder="Director of Operations"
                  autoComplete="organization-title"
                  disabled={state === 'submitting'}
                  style={{
                    width: '100%', boxSizing: 'border-box',
                    padding: '12px 14px',
                    fontFamily: 'var(--font-sans)', fontSize: 17, fontWeight: 500,
                    color: 'var(--fg-1)', background: 'var(--uc-cream)',
                    border: '1px solid ' + (error ? 'var(--uc-error)' : 'var(--line-1)'),
                    borderRadius: 5, outline: 'none',
                    transition: 'border-color .15s var(--ease-out)'
                  }}
                  onFocus={(e) => { if (!error) e.currentTarget.style.borderColor = 'var(--uc-black)'; }}
                  onBlur={(e)  => { if (!error) e.currentTarget.style.borderColor = 'var(--line-1)'; }}
                />
              </div>
            </div>

            {error && (
              <div style={{
                marginTop: 12, fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700,
                letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--uc-error)'
              }}>{error}</div>
            )}

            <div style={{ marginTop: 26, paddingTop: 22, borderTop: '1px solid var(--line-1)' }}>
              <p style={{
                margin: '0 0 18px',
                fontFamily: 'var(--font-serif)', fontStyle: 'italic',
                fontSize: 13.5, lineHeight: 1.5, color: 'var(--fg-2)'
              }}>
                Review the agreement below. Signing &amp; approving binds {BRAND_NAME} to
                these terms as the Effective Date.
              </p>
              {MSA ? <MSA
                company={BRAND_NAME}
                name={name.trim()}
                title={title.trim()}
                actions={
                  <div style={{ display: 'flex', gap: 10 }}>
                    <button
                      type="button"
                      onClick={closeModal}
                      disabled={state === 'submitting'}
                      style={{
                        flex: '0 0 auto',
                        padding: '12px 18px', fontSize: 14, fontFamily: 'var(--font-sans)',
                        fontWeight: 600, letterSpacing: '-0.005em', lineHeight: 1,
                        background: 'transparent', color: 'var(--fg-2)',
                        border: '1px solid var(--line-1)', borderRadius: 'var(--radius)',
                        cursor: state === 'submitting' ? 'default' : 'pointer'
                      }}
                    >Cancel</button>
                    <button
                      type="submit"
                      disabled={state === 'submitting' || !name.trim() || !title.trim()}
                      className="uc-btn b-signal bp-sign-btn"
                      style={{
                        flex: 1, justifyContent: 'center',
                        padding: '12px 18px', fontSize: 14, border: 'none',
                        cursor: (state === 'submitting' || !name.trim() || !title.trim()) ? 'default' : 'pointer',
                        opacity: state === 'submitting' ? 0.7 : 1
                      }}
                    >
                      {state === 'submitting' ? 'Recording…' : 'Sign Digitally'} <span>→</span>
                    </button>
                  </div>
                }
              /> : null}
            </div>
          </form>
        </div>
      )}
    </React.Fragment>
  );
}

// ── 10 NEXT STEPS ───────────────────────────────────────────────────────────
function BPNext() {
  const steps = [
    { n: '01', t: 'Approve this Blueprint', d: 'Sign off on scope, timeline, and investment.' },
    { n: '02', t: 'Onboard within one week', d: 'Discovery session + access to systems.' },
    { n: '03', t: 'Ship in 16 weeks', d: 'Launch live, then move into Growth.' }
  ];
  return (
    <BPSection id="next" n="20" label="Next" paper tail="LET'S GO">
      <BPHeadline>
        Three steps{' '}
        <BPSerif>to start.</BPSerif>
      </BPHeadline>
      <div style={{
        marginTop: 'clamp(32px, 4vw, 56px)',
        display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16
      }}>
        {steps.map(s => (
          <div key={s.n} style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 18, borderTop: '1px solid var(--line-1)' }}>
            <span aria-hidden="true" style={{ width: 18, height: 2, background: 'var(--uc-signal)' }}/>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--fg-3)' }}>{s.n}</span>
            <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 'clamp(20px, 2vw, 26px)', letterSpacing: '-0.02em', color: 'var(--fg-1)' }}>{s.t}</span>
            <span style={{ fontFamily: 'var(--font-serif)', fontSize: 15, lineHeight: 1.5, color: 'var(--fg-2)' }}>{s.d}</span>
          </div>
        ))}
      </div>
      <div style={{
        marginTop: 'clamp(40px, 5vw, 64px)',
        padding: 'clamp(28px, 4vw, 48px)',
        background: 'var(--uc-black)', color: 'var(--uc-paper)', borderRadius: 5,
        display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, auto)',
        gap: 32, alignItems: 'center'
      }}>
        <div>
          <div style={{ fontFamily: 'var(--font-hero)', fontWeight: 700, fontSize: 'clamp(28px, 3.4vw, 52px)', letterSpacing: '-0.035em', lineHeight: 1.0, color: 'var(--uc-paper)' }}>
            Ready to uncap{' '}
            <span style={{ fontFamily: 'var(--font-serif)', fontWeight: 400, color: 'var(--uc-signal)' }}>the ceiling?</span>
          </div>
          <div style={{ marginTop: 14, fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--uc-stone-300)' }}>hey@uncap.com · (312) 469-0944 · Chicago, IL</div>
        </div>
        <BPApproveButton/>
      </div>
    </BPSection>
  );
}

// ── Floating left nav ──────────────────────────────────────────────────────
function BPNav() {
  const items = [
    { id: 'intro',       n: '00', l: 'Intro' },
    { id: 'summary',     n: '01', l: 'Summary' },
    { id: 'where',       n: '02', l: 'Today' },
    { id: 'objectives',  n: '03', l: 'Objectives' },
    { id: 'approach',    n: '04', l: 'Success' },
    { id: 'scope',       n: '05', l: 'Scope' },
    { id: 'performance', n: '06', l: 'Commerce' },
    { id: 'content',     n: '07', l: 'Content' },
    { id: 'techstack',   n: '08', l: 'Architecture' },
    { id: 'b2b',         n: '09', l: 'Unified' },
    { id: 'agentic',     n: '10', l: 'Agentic' },
    { id: 'integrations',n: '11', l: 'Integrated' },
    { id: 'migration',   n: '12', l: 'Migration' },
    { id: 'delivery',    n: '13', l: 'Delivery' },
    { id: 'risks',       n: '14', l: 'Risks' },
    { id: 'investment',  n: '15', l: 'Investment' },
    { id: 'growth',      n: '16', l: 'Growth' },
    { id: 'team',        n: '17', l: 'Team' },
    { id: 'why',         n: '18', l: 'Uncap' },
    { id: 'proof',       n: '19', l: 'Proof' },
    { id: 'next',        n: '20', l: 'Next' }
  ];
  const [active, setActive] = React.useState('intro');
  // Collapsible: the floating nav opens by default on every load; the
  // close button tucks it away when it covers content on smaller screens.
  const [navCollapsed, setNavCollapsed] = React.useState(false);
  const toggleNav = () => setNavCollapsed((c) => !c);
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    const update = () => {
      const mid = window.innerHeight * 0.4;
      let best = items[0].id, bestDist = Infinity;
      items.forEach(it => {
        const el = document.getElementById(it.id);
        if (!el) return;
        const r = el.getBoundingClientRect();
        const d = Math.abs(r.top - mid);
        if (r.top <= mid + 80 && d < bestDist) { bestDist = d; best = it.id; }
      });
      setActive(best);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => { window.removeEventListener('scroll', update); window.removeEventListener('resize', update); };
  }, []);

  const go = (id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <nav style={{
      position: 'fixed',
      left: 'clamp(16px, 2vw, 32px)', top: 'clamp(16px, 2vw, 32px)',
      zIndex: 50,
      display: 'flex', flexDirection: 'column', gap: 2,
      padding: '14px 12px',
      background: 'rgba(255,255,255,0.72)',
      border: '1px solid var(--line-2)',
      borderRadius: 8,
      backdropFilter: 'blur(12px)',
      WebkitBackdropFilter: 'blur(12px)',
      boxShadow: '0 12px 32px -16px rgba(10,10,10,0.28)',
      width: navCollapsed ? 'auto' : 220
    }}
    >
      <div style={{
        display: 'flex', alignItems: 'center', gap: 9,
        padding: navCollapsed ? '2px 2px 2px 6px' : '2px 8px 12px', marginBottom: navCollapsed ? 0 : 6,
        borderBottom: navCollapsed ? 'none' : '1px solid var(--line-1)'
      }}>
        <img src={window.__resources.uncapLogoBlack} alt="Uncap" style={{ height: 18, display: 'block' }}/>
        <span style={{
          fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700,
          letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--fg-3)', display: navCollapsed ? 'none' : 'inline'
        }}>Blueprint</span>
        <button type="button" onClick={toggleNav} aria-label={navCollapsed ? 'Open navigation' : 'Close navigation'} aria-expanded={!navCollapsed} title={navCollapsed ? 'Open navigation' : 'Close navigation'}
          style={{ marginLeft: 'auto', width: 26, height: 26, flexShrink: 0, border: '1px solid var(--line-2)', borderRadius: 6, background: 'transparent', color: 'var(--fg-2)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>
          {navCollapsed
            ? <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M2.5 4h11M2.5 8h11M2.5 12h11"/></svg>
            : <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg>}
        </button>
      </div>
      {!navCollapsed && items.map(it => {
        const on = active === it.id;
        return (
          <button key={it.id} type="button" onClick={() => go(it.id)}
            style={{
              border: 'none', background: on ? 'var(--uc-black)' : 'transparent',
              cursor: 'pointer', textAlign: 'left',
              padding: '7px 8px', borderRadius: 5,
              display: 'flex', alignItems: 'center', gap: 10,
              transition: 'background .15s var(--ease-out)'
            }}>
            <span style={{
              fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700,
              color: on ? 'var(--uc-signal)' : 'var(--fg-3)',
              flexShrink: 0
            }}>{it.n}</span>
            <span style={{
              fontFamily: 'var(--font-sans)', fontSize: 12, fontWeight: on ? 700 : 500,
              letterSpacing: '-0.005em',
              color: on ? 'var(--uc-paper)' : 'var(--fg-1)',
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
            }}>{it.l}</span>
          </button>
        );
      })}
    </nav>
  );
}
window.BPNav = BPNav;

window.BPIntro = BPIntro;
window.BPSummary = BPSummary;
window.BPWhere = BPWhere;
window.BPObjectives = BPObjectives;
window.BPApproach = BPApproach;
window.BPScope = BPScope;
window.BPPerformance = BPPerformance;
window.BPContent = BPContent;
window.BPTechStack = BPTechStack;
window.BPB2B = BPB2B;
window.BPIntegrations = BPIntegrations;
window.BPGantt = BPGantt;
window.BPDelivery = BPDelivery;
window.BPTeam = BPTeam;
window.BPInvestment = BPInvestment;
window.BPGrowth = BPGrowth;
window.BPWhy = BPWhy;
window.BPProof = BPProof;
window.BPApproveButton = BPApproveButton;
window.BPNext = BPNext;
