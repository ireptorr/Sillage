// Adresses de réexpédition (ColisExpat, Shipito…) : entrepôts où l'utilisateur fait livrer ses colis.
// Leur code postal sert à obtenir le suivi détaillé chez 17TRACK (GLS, DPD…). Elles sont relevées
// dans les mails des transporteurs, ajoutées à la main, ou importées en un clic depuis le compte
// de l'utilisateur chez le réexpéditeur (avec sa session, rien n'est envoyé ailleurs).
(function () {
  // Pays affiché sur les pages des réexpéditeurs -> code ISO.
  const COUNTRIES = {
    FRANCE: 'FR', USA: 'US', 'UNITED STATES': 'US', 'ETATS-UNIS': 'US', 'ÉTATS-UNIS': 'US', 'UNITED KINGDOM': 'GB', UK: 'GB',
    'ROYAUME UNI': 'GB', 'ROYAUME-UNI': 'GB', DEUTSCHLAND: 'DE', GERMANY: 'DE', ALLEMAGNE: 'DE', ESPAÑA: 'ES', ESPANA: 'ES',
    SPAIN: 'ES', ESPAGNE: 'ES', ITALIA: 'IT', ITALY: 'IT', ITALIE: 'IT', NETHERLANDS: 'NL', NEDERLAND: 'NL', BELGIQUE: 'BE',
    BELGIUM: 'BE', JAPAN: 'JP', JAPON: 'JP', CHINA: 'CN', CHINE: 'CN',
  };
  // Pays d'origine des transporteurs nationaux, pour choisir l'entrepôt quand il y en a plusieurs.
  const CARRIER_COUNTRY = {
    laposte: 'FR', chronopost: 'FR', colisprive: 'FR', mondialrelay: 'FR', relaiscolis: 'FR',
    usps: 'US', royalmail: 'GB', postnl: 'NL', bpost: 'BE',
  };
  // Codes 17TRACK propres à un pays (GLS Allemagne, DPD France…).
  const CODE17_COUNTRY = {
    101070: 'DE', 101272: 'FR', 100024: 'IT', 100189: 'ES', 100384: 'NL', 100316: 'PT',
    100007: 'DE', 100072: 'FR', 100010: 'GB', 100321: 'BE', 100811: 'NL', 7041: 'DE',
  };

  // Comptes que l'on sait lire. La page est lue avec la session de l'utilisateur.
  const IMPORTERS = {
    colisexpat: {
      name: 'ColisExpat',
      origin: 'https://client.colisexpat.com/*',
      page: 'https://client.colisexpat.com/fr/clients/transitAddresses',
      login: 'https://client.colisexpat.com/fr/login',
    },
  };

  // Ancien format { nom: '46284' } -> { nom: [{ postal: '46284' }] }.
  function normalize(map = {}) {
    const out = {};
    for (const [name, v] of Object.entries(map || {})) {
      const list = (Array.isArray(v) ? v : [{ postal: v }]).filter(w => w && w.postal);
      if (list.length) out[name] = list.map(w => ({ postal: String(w.postal), city: w.city || '', country: w.country || '' }));
    }
    return out;
  }
  const list = (map) => Object.entries(normalize(map)).flatMap(([name, ws]) => ws.map(w => ({ name, ...w })));
  const byPostal = (map, postal) => list(map).find(w => w.postal === postal)?.name || '';
  // Entrepôt d'un colis envoyé chez ce réexpéditeur : le seul, sinon celui du pays du transporteur.
  function warehouseFor(p, map) {
    const ws = normalize(map)[p.forwarder] || [];
    if (ws.length === 1) return ws[0].postal;
    const country = (p.region || CODE17_COUNTRY[p.carrier17] || CARRIER_COUNTRY[p.carrier] || '').toUpperCase();
    return (country && ws.find(w => w.country === country)?.postal) || '';
  }

  // Page HTML -> lignes de texte.
  function htmlLines(html) {
    return html
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d|td|address|section|article)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"')
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
      .split('\n').map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
  }
  // Adresses ColisExpat : « 46284-DORSTEN » puis le pays (« DEUTSCHLAND »).
  function parseAddresses(html) {
    const lines = htmlLines(html);
    const out = [];
    lines.forEach((line, i) => {
      const m = line.match(/^([A-Z0-9][A-Z0-9 ]{2,8}?)\s?-\s?([A-ZÀ-Ý][A-ZÀ-Ý' .-]{1,40})$/);
      const country = COUNTRIES[(lines[i + 1] || '').toUpperCase()];
      if (!m || !country) return;
      const city = m[2].toLowerCase().replace(/(^|[\s'-])\p{L}/gu, c => c.toUpperCase());
      if (!out.some(w => w.postal === m[1].trim())) out.push({ postal: m[1].trim(), city, country });
    });
    return out;
  }

  // Importe les adresses d'un compte. { ok, count } ou { login: true } si la session est absente.
  async function importAccount(id) {
    const imp = IMPORTERS[id];
    if (!imp) return { ok: false };
    let res;
    try {
      res = await fetch(imp.page, { credentials: 'include', cache: 'no-store' });
    } catch {
      return { ok: false, network: true };
    }
    const html = res.ok ? await res.text() : '';
    const found = parseAddresses(html);
    if (!found.length) {
      const login = /\/login/.test(res.url || '') || /type=["']?password/i.test(html) || res.status === 401 || res.status === 403;
      return login ? { ok: false, login: true, url: imp.login } : { ok: false };
    }
    const s = await Store.getSettings();
    const forwarders = normalize(s.forwarders);
    const known = forwarders[imp.name] || [];
    for (const w of found) {
      const i = known.findIndex(k => k.postal === w.postal);
      if (i >= 0) known[i] = w; else known.push(w);
    }
    forwarders[imp.name] = known;
    await Store.saveSettings({
      forwarders,
      forwardersOff: (s.forwardersOff || []).filter(n => n !== imp.name),
      forwarderImports: { ...(s.forwarderImports || {}), [id]: Date.now() },
    });
    await Store.set({ forwarderImportPending: null });
    return { ok: true, count: found.length, name: imp.name };
  }

  // Import en attente de connexion (onglet de connexion ouvert) : réessayé en fond pendant 30 min.
  // Comptes déjà importés : relus une fois par semaine, sans rien demander.
  async function background() {
    const pending = await Store.get('forwarderImportPending', null);
    if (pending?.id && Date.now() - pending.at < 30 * 60e3) await importAccount(pending.id).catch(() => null);
    const s = await Store.getSettings();
    for (const [id, at] of Object.entries(s.forwarderImports || {})) {
      if (Date.now() - at > 7 * 864e5 && IMPORTERS[id]) await importAccount(id).catch(() => null);
    }
  }

  globalThis.Forwarders = { IMPORTERS, normalize, list, byPostal, warehouseFor, parseAddresses, importAccount, background };
})();
