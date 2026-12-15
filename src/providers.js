// Statuts sans clé : on interroge directement les services de suivi publics
// des transporteurs (ceux qu'utilisent leurs propres pages de suivi).
(function () {
  // Statut à partir d'un libellé (FR/EN), quand le transporteur ne donne pas de code.
  const RULES = [
    [/non distribu|[ée]chec|failed|undeliver|retour(n[ée])? (à|a) l'exp|returned to sender|tent[ée]e? de (vous )?livr|delivery attempt|attempted delivery|could not be delivered/i, 'failed'],
    [/incident|anomalie|retard|bloqu|douane|exception|problem|imprévu|perturb/i, 'exception'],
    [/livr[ée] au destinataire|livraison effectu|a [ée]t[ée] livr|\blivr[ée]\b|delivered|zugestellt|retir[ée] par|remis au destinataire|r[ée]cup[ée]r[ée] par (le |la )?destinataire/i, 'delivered'],
    [/disponible|mis à disposition|point (de )?retrait|point relais|locker|available for (pick|collection)|ready for (pick|collection)/i, 'pickup'],
    [/en cours de livraison|out for delivery|en (cours de )?distribution|avec le livreur|delivery vehicle|zustellfahrzeug/i, 'out'],
    [/transit|traitement|acheminement|pris en charge|prise en charge|remis à|d[ée]part|arriv|hub|plateforme|sorting|warehouse released|in transit|agence/i, 'transit'],
    [/pr[ée]paration|[ée]tiquette|annonc|data was entered|information received|label created|enregistr|instruction data/i, 'info'],
  ];
  function statusFromText(text) {
    for (const [re, s] of RULES) if (re.test(text || '')) return s;
    return 'transit';
  }

  const sortEvents = (events) => events
    .filter(e => e.text)
    .sort((a, b) => (Date.parse(b.time) || 0) - (Date.parse(a.time) || 0))
    .slice(0, 30);

  // ---- La Poste / Colissimo / Chronopost ----
  const LAPOSTE_CODES = [
    [/^DI/, 'delivered'], [/^AG/, 'pickup'], [/^(MD|ET4)/, 'out'],
    [/^(ND|RE|DO)/, 'failed'], [/^(PB|AN)/, 'exception'], [/^DR/, 'info'],
  ];
  async function laposte(pkg) {
    const res = await fetch(`https://www.laposte.fr/ssu/sun/back/suivi-unifie/${encodeURIComponent(pkg.number)}?lang=fr`, {
      headers: { Accept: 'application/json' }, credentials: 'omit',
    });
    if (!res.ok) throw new Error('La Poste ' + res.status);
    const data = await res.json();
    const item = Array.isArray(data) ? data[0] : data;
    if (!item) throw new Error('La Poste : réponse vide');
    if (item.returnCode === 404 || item.returnCode === 400) return null; // numéro inconnu
    if (item.returnCode !== 200 || !item.shipment) throw new Error(`La Poste : ${item.returnCode} ${item.returnMessage || ''}`.trim());
    const s = item.shipment;
    const events = sortEvents((s.event || []).map(e => ({ time: e.date || null, text: e.label || '', place: '', code: e.code })));
    let status = 'transit';
    const code = events[0]?.code || '';
    const hit = LAPOSTE_CODES.find(([re]) => re.test(code));
    if (hit) status = hit[1];
    else if (events[0]) status = statusFromText(events[0].text);
    if (s.isFinal && /livr/i.test(s.currentState?.shortLabel || events[0]?.text || '')) status = 'delivered';
    events.forEach(e => delete e.code);
    return {
      status, events, lastEvent: events[0] || null,
      carrier: s.product === 'chronopost' ? 'chronopost' : undefined,
      shop: s.contextData?.merchantName || undefined,
      estimate: s.estimDate || null,
    };
  }

  // ---- GLS ----
  // Le service public de la page de suivi GLS, sans clé ni compte (gls-group.com) :
  // - rstt029 : aperçu par numéro (statut, heure de livraison ou créneau prévu) ;
  // - rstt028 : tout l'historique, seulement avec le code postal de livraison (celui du mail,
  //   de l'entrepôt du réexpéditeur ou le vôtre). Un code postal refusé n'est plus renvoyé.
  // 17TRACK met parfois des heures à recevoir une livraison GLS : ici, elle est vue tout de suite.
  // Seuls le statut, les textes, les heures et la ville des événements sont lus, jamais
  // le nom, l'adresse ou la signature du destinataire.
  const GLS_HOSTS = ['https://gls-group.com', 'https://gls-group.eu'];
  const GLS_PATH = '/app/service/open/rest/GROUP/en';
  const GLS_STATUS = {
    PREADVICE: 'info', PROCESSING: 'transit', INTRANSIT: 'transit', MULTIPACK: 'transit', INWAREHOUSE: 'transit',
    INDELIVERY: 'out', DELIVEREDPS: 'pickup', INPICKUP: 'pickup', DELIVERED: 'delivered',
    NOTDELIVERED: 'failed', NOTPICKEDUP: 'failed', RETURNED: 'failed', CANCELLED: 'exception',
  };
  const GLS_UNKNOWN = ['E000', 'E206', 'E800', 'E801']; // numéro inconnu ou expiré
  const GLS_POSTAL_REFUSED = ['E609', 'E800'];         // pas le bon code postal pour ce colis
  const GLS_DUMMY = 50; // numéro invalide : GLS renvoie parfois un faux colis avec tous les codes

  // Numéro tel que GLS le connaît : 11 chiffres (mails et liens ajoutent un chiffre de contrôle).
  const glsNumber = (n) => { const d = String(n || '').replace(/\s+/g, ''); return /^\d{12}$/.test(d) ? d.slice(0, 11) : d; };

  const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', acirc: 'â', ccedil: 'ç', ocirc: 'ô', icirc: 'î', ugrave: 'ù' };
  const plain = (v) => typeof v === 'string' ? v
    .replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n] ?? m)
    .replace(/[ \t]+/g, ' ').trim() : '';

  // Dates des transporteurs : « 2026-12-18 », « 18.12.2026 », « 18-Dec-2026 », « 18/12/2026 », « 18-12-2026 ».
  const MONTHS = { jan: 1, feb: 2, mar: 3, mär: 3, apr: 4, may: 5, mai: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, okt: 10, nov: 11, dec: 12, dez: 12 };
  function dayOf(s) {
    const v = String(s || '');
    let m, d = null;
    if ((m = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(v))) d = [+m[1], +m[2], +m[3]];
    else if ((m = /(\d{1,2})[./-](\d{1,2})[./-](\d{4})/.exec(v))) d = [+m[3], +m[2], +m[1]];
    else if ((m = /(\d{1,2})[-. ]+([a-zä]{3})[a-zä]*\.?[-. ]+(\d{4})/i.exec(v)) && MONTHS[m[2].toLowerCase()]) d = [+m[3], MONTHS[m[2].toLowerCase()], +m[1]];
    return d && d[1] >= 1 && d[1] <= 12 && d[2] >= 1 && d[2] <= 31 ? d : null;
  }
  const pad = (n) => String(n).padStart(2, '0');
  // Heure locale du transporteur (Paris/Berlin, sans fuseau) -> ISO. Jamais plus de 15 min dans le futur.
  function parisTime(date, time) {
    const d = dayOf(date);
    if (!d) return null;
    const hm = /(\d{1,2})[:h](\d{2})(?::(\d{2}))?/.exec(String(time ?? date ?? ''));
    const local = `${d[0]}-${pad(d[1])}-${pad(d[2])}T${hm ? `${pad(hm[1])}:${hm[2]}:${hm[3] || '00'}` : '12:00:00'}`;
    const t = globalThis.Tracker?.inZone ? Tracker.inZone(local, 'Europe/Paris') : Date.parse(local);
    if (!Number.isFinite(t)) return null;
    return new Date(Math.min(t, Date.now() + 15 * 60e3)).toISOString();
  }
  // Créneau prévu (« 21-Dec-2026, 09:30 - 11:15 ») -> { estimate, estimateTo } pour Tracker.apply.
  function glsWindow(value) {
    const d = dayOf(value);
    if (!d) return {};
    const day = `${d[0]}-${pad(d[1])}-${pad(d[2])}`;
    const w = /(\d{1,2}):(\d{2})\s*(?:-|–|bis|à|to)\s*(\d{1,2}):(\d{2})/.exec(String(value));
    return w ? { estimate: `${day}T${pad(w[1])}:${w[2]}`, estimateTo: `${day}T${pad(w[3])}:${w[4]}` } : { estimate: day };
  }
  const glsPlace = (a) => a && typeof a === 'object' ? plain(a.city || '') || plain(a.countryName || '') : '';

  async function glsGet(path, params) {
    const qs = new URLSearchParams(params).toString();
    let lastError = null;
    for (const host of GLS_HOSTS) {
      try {
        const res = await fetch(`${host}${GLS_PATH}${path}?${qs}`, { headers: { Accept: 'application/json' }, credentials: 'omit' });
        // Service fermé (redirection vers une page d'inscription) ou page de maintenance : hôte suivant.
        if (res.redirected && !/\/app\/service\/open\/rest\//.test(res.url)) throw new Error('GLS : service redirigé');
        if ([403, 429].includes(res.status) || res.status >= 500) throw new Error('GLS ' + res.status);
        let data = null;
        try { data = JSON.parse(await res.text()); } catch (e) { /* HTML */ }
        if (!data || typeof data !== 'object') throw new Error('GLS ' + res.status + ' : réponse illisible');
        return { status: res.status, data, error: typeof data.lastError === 'string' ? data.lastError : '' };
      } catch (e) {
        lastError = e;
      }
    }
    throw lastError || new Error('GLS indisponible');
  }

  function glsResult(entry, detail) {
    const bar = (detail && detail.progressBar) || entry.progressBar || {};
    const history = (detail && Array.isArray(detail.history) ? detail.history : Array.isArray(entry.history) ? entry.history : [])
      .filter(h => h && typeof h === 'object');
    let events = sortEvents(history.map(h => ({ time: parisTime(h.date, h.time), text: plain(h.evtDscr), place: glsPlace(h.address) })));
    let status = bar.retourFlag === true ? 'failed' : GLS_STATUS[bar.statusInfo] || null;
    if (!status && events[0]) status = statusFromText(events[0].text);
    if (!status) return null; // GLS n'a pas encore ce colis (UNAVAILABLE)
    const arrival = plain(((detail && detail.arrivalTime) || entry.arrivalTime || {}).value || '');
    const done = ['delivered', 'pickup'].includes(status);
    const r = { status, events, lastEvent: events[0] || null, summary: !events.length };
    // Sans historique : un seul événement, le texte de l'étape en cours (heure de livraison si connue).
    if (!events.length) {
      const step = (Array.isArray(bar.statusBar) ? bar.statusBar : []).find(x => x && x.imageStatus === 'CURRENT');
      const text = plain(step?.statusText || '').split('\n')[0].trim() || plain(bar.statusText || '');
      if (text) r.lastEvent = { time: done ? parisTime(arrival, arrival) : null, text, place: '' };
    }
    if (!done && arrival) Object.assign(r, glsWindow(arrival));
    if (status === 'pickup') {
      const shop = plain(detail?.parcelShop?.address?.name1 || '') || plain(history[0]?.address?.parcelShopName || '');
      if (shop) r.relay = shop;
    }
    return r;
  }

  // opts.postals : codes postaux de livraison possibles, du plus sûr au moins sûr.
  async function gls(pkg, opts = {}) {
    const number = glsNumber(pkg.number);
    if (number.length < 8) return null;
    const ov = await glsGet('/rstt029', { match: number, type: '', caller: 'witt002', millis: Date.now() });
    if (GLS_UNKNOWN.includes(ov.error)) return null;
    if (ov.status !== 200) throw new Error('GLS ' + ov.status + (ov.error ? ' ' + ov.error : ''));
    const list = Array.isArray(ov.data.tuStatus) ? ov.data.tuStatus.filter(e => e && typeof e === 'object') : [];
    const entry = list.find(e => glsNumber(e.tuNo) === number) || list[0];
    if (!entry || !entry.progressBar) return null;
    if ((entry.progressBar.evtNos || []).length > GLS_DUMMY) return null;

    // Historique complet avec le code postal de livraison.
    const parcel = glsNumber(entry.tuNo) || number;
    const owner = (Array.isArray(entry.owners) ? entry.owners : []).find(o => o && o.type === 'REQUEST')?.code || '';
    const refused = Array.isArray(pkg.glsRefused) ? pkg.glsRefused : [];
    const postals = [...new Set([pkg.glsPostal, ...(opts.postals || [])]
      .map(v => String(v || '').replace(/\s+/g, '').toUpperCase())
      .filter(v => v.length >= 3 && !refused.includes(v)))].slice(0, 3);
    let detail = null;
    if (/^\d{11,14}$/.test(parcel)) {
      for (const postal of postals) {
        try {
          const d = await glsGet('/rstt028/' + encodeURIComponent(parcel), { caller: 'witt002', millis: Date.now(), tuOwnerCode: owner, postalCode: postal });
          if (d.status === 200 && d.data.progressBar) { detail = d.data; pkg.glsPostal = postal; break; }
          if (GLS_POSTAL_REFUSED.includes(d.error)) {
            pkg.glsRefused = [...(pkg.glsRefused || []), postal].slice(-8);
            if (pkg.glsPostal === postal) delete pkg.glsPostal;
          }
        } catch (e) { break; } // GLS ne répond pas : l'aperçu suffit pour cette fois
      }
    }
    return glsResult(entry, detail);
  }

  // Un seul appel à la fois par transporteur : leurs jetons de session ne supportent pas
  // deux recherches en même temps.
  const queues = {};
  const serial = (name, fn) => (...args) => {
    const run = (queues[name] || Promise.resolve()).then(() => fn(...args));
    queues[name] = run.catch(() => {});
    return run;
  };
  // Événement daté d'un jour sans heure (Colis Privé) : midi, marqué « day ».
  const dayEvent = (date, text, place = '') => {
    const time = parisTime(date, '12:00');
    return { time: time && Date.parse(time) > Date.now() ? new Date().toISOString() : time, text, place, day: true };
  };
  const postalList = (opts) => [...new Set((opts.postals || []).map(v => String(v || '').replace(/\s+/g, '').toUpperCase()).filter(v => v.length >= 4))];

  // ---- DHL (DHL Paket, Deutsche Post) ----
  // Service de la page de suivi dhl.de : /config ouvre une session (jeton verfolgen-CSRF-token),
  // puis /search?piececode=. Quand DHL demande le code postal du destinataire, il est envoyé
  // comme le fait sa page (/shipment). Textes en anglais, traduits ensuite.
  const DHL_DATA = 'https://www.dhl.de/int-verfolgen/data';
  let dhlSession = null;
  async function dhlCall(url, body) {
    const headers = { Accept: 'application/json, text/plain, */*' };
    if (dhlSession) {
      headers['verfolgen-CSRF-token'] = dhlSession.token;
      if (!body) headers['verfolgen-wg'] = dhlSession.wg;
    }
    if (body) headers['Content-Type'] = 'application/json';
    const res = await fetch(url, { method: body ? 'POST' : 'GET', headers, credentials: 'include', body: body ? JSON.stringify(body) : undefined });
    const session = () => Object.assign(new Error('DHL : session refusée (' + res.status + ')'), { session: true });
    if (res.redirected || [401, 403, 419].includes(res.status)) throw session();
    if (!/json/i.test(res.headers.get('content-type') || '')) throw session();
    if (!res.ok && !body) throw new Error('DHL ' + res.status);
    const token = res.headers.get('verfolgen-CSRF-token');
    if (token && dhlSession) dhlSession.token = token;
    return { status: res.status, data: await res.json() };
  }
  async function dhlOpen() {
    dhlSession = null;
    const { data } = await dhlCall(`${DHL_DATA}/config?domain=de&language=en`);
    if (!data || typeof data.verfolgenCsrfToken !== 'string' || !data.verfolgenCsrfToken) throw new Error('DHL : pas de session');
    dhlSession = { token: data.verfolgenCsrfToken, wg: typeof data.initialWG === 'number' ? String(data.initialWG) : '0', at: Date.now() };
  }
  function dhlShipment(data, number) {
    if (!data || data.rateLimited === true) throw new Error('DHL : trop de demandes');
    const list = Array.isArray(data.sendungen) ? data.sendungen.filter(x => x && typeof x === 'object') : [];
    return list.find(sh => [sh.id, sh.sendungsinfo?.gesuchteSendungsnummer, sh.sendungsdetails?.sendungsnummern?.sendungsnummer]
      .some(v => String(v || '').replace(/\s+/g, '').toUpperCase() === number)) || null;
  }
  function dhlResult(sh) {
    const missing = sh.sendungNichtGefunden && typeof sh.sendungNichtGefunden === 'object' ? sh.sendungNichtGefunden : {};
    if (Object.values(missing).some(v => v === true)) return null; // inconnu, ou autre service DHL (Express…)
    const d = sh.sendungsdetails || {};
    const flow = d.sendungsverlauf || {};
    const events = sortEvents((Array.isArray(flow.events) ? flow.events : []).filter(e => e && typeof e === 'object').map(e => {
      const t = Date.parse(e.datum);
      return { time: Number.isFinite(t) ? new Date(t).toISOString() : null, text: plain(e.status), place: plain(e.ort || '') };
    }));
    const summary = plain(flow.status || '');
    if (!events.length && !summary && d.istZugestellt !== true) return null;
    let status = d.istZugestellt === true ? (d.ruecksendung === true ? 'failed' : 'delivered') : statusFromText(events[0]?.text || summary);
    const r = { status, events, lastEvent: events[0] || (summary ? { time: null, text: summary, place: '' } : null) };
    const z = d.zustellung || {};
    if (status !== 'delivered' && typeof z.zustellzeitfensterVon === 'string') {
      r.estimate = z.zustellzeitfensterVon;
      if (typeof z.zustellzeitfensterBis === 'string') r.estimateTo = z.zustellzeitfensterBis;
    }
    return r;
  }
  async function dhlLookup(pkg, opts = {}) {
    const number = String(pkg.number || '').replace(/\s+/g, '').toUpperCase();
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        if (!dhlSession || Date.now() - dhlSession.at > 90 * 60e3) await dhlOpen();
        const q = new URLSearchParams({ piececode: number, noRedirect: 'true', language: 'en' });
        let sh = dhlShipment((await dhlCall(`${DHL_DATA}/search?${q}`)).data, number);
        if (!sh) return null;
        // Plusieurs envois sous ce numéro : DHL demande le code postal du destinataire.
        if (sh.plzBenoetigt === true && sh.versandDatumBenoetigt !== true && sh.sendungsdetails?.isShipperPlz !== true) {
          let found = null;
          for (const zip of postalList(opts).slice(0, 2)) {
            const r = await dhlCall(`${DHL_DATA}/shipment?language=en`, { piececode: number, zip, international: sh.sendungsdetails?.international === true });
            const next = r.status < 400 ? dhlShipment(r.data, number) : null;
            if (next && next.plzBenoetigt !== true) { found = next; break; }
          }
          if (!found) return null;
          sh = found;
        }
        return dhlResult(sh);
      } catch (e) {
        if (e.session && attempt === 0) { dhlSession = null; continue; }
        throw e;
      }
    }
    return null;
  }
  const dhl = serial('dhl', dhlLookup);

  // ---- Mondial Relay ----
  // Son service (/api/tracking) exige le jeton de sa page de suivi (attribut « token » de
  // #tracking, envoyé en RequestVerificationToken) et le code postal du destinataire.
  const MR = 'https://www.mondialrelay.fr';
  let mrToken = null;
  async function mrOpen() {
    mrToken = null;
    const res = await fetch(`${MR}/suivi-de-colis/`, { credentials: 'include', headers: { Accept: 'text/html' } });
    if (!res.ok) throw new Error('Mondial Relay ' + res.status);
    const html = await res.text();
    const tag = (html.match(/<[a-z-]+[^>]*\bid=["']tracking["'][^>]*>/i) || [])[0] || '';
    const token = (tag.match(/\btoken=["']([^"']+)["']/i) || [])[1];
    if (!token) throw new Error('Mondial Relay : jeton introuvable');
    mrToken = { value: token, at: Date.now() };
  }
  function mrResult(data, number) {
    const x = data && data.Expedition;
    if (!x || typeof x !== 'object') return null;
    // Le numéro est renvoyé comme un nombre (zéros de tête perdus).
    const echo = String(x.Numero ?? '').replace(/\D/g, '');
    const digits = String(number).replace(/\D/g, '');
    if (!echo || !(digits.endsWith(echo) || digits.includes(echo.padStart(8, '0')))) return null;
    const raw = (Array.isArray(x.Evenements) ? x.Evenements : []).filter(e => e && typeof e === 'object');
    const events = sortEvents(raw.map(e => ({ time: parisTime(e.Date, e.Date), text: plain(e.Libelle || ''), place: '' })));
    const head = plain(x.SuiviContextuel || '');
    if (!events.length && !head) return null;
    const status = statusFromText(head || events[0]?.text);
    const r = { status, events, lastEvent: events[0] || { time: null, text: head, place: '' } };
    const relay = raw.map(e => plain(e.DetailPointRelais?.Adresse?.Libelle || '')).find(Boolean);
    if (relay) r.relay = relay;
    const eta = dayOf(x.EstimatedDeliveryDate);
    if (eta && !['delivered', 'pickup'].includes(status)) r.estimate = `${eta[0]}-${pad(eta[1])}-${pad(eta[2])}`;
    return r;
  }
  async function mrLookup(pkg, opts = {}) {
    const postal = postalList(opts)[0];
    if (!postal) return null; // sans code postal, Mondial Relay ne montre rien : 17TRACK ou la page
    for (let attempt = 0; attempt < 2; attempt++) {
      if (!mrToken || Date.now() - mrToken.at > 25 * 60e3) await mrOpen();
      const q = new URLSearchParams({ shipment: pkg.number, postcode: postal, brand: '', codePays: 'fr' });
      const res = await fetch(`${MR}/api/tracking?${q}`, { credentials: 'include', headers: { Accept: 'application/json', RequestVerificationToken: mrToken.value } });
      if ([400, 401, 403].includes(res.status) && attempt === 0) { mrToken = null; continue; }
      if (!res.ok) throw new Error('Mondial Relay ' + res.status);
      let data = null;
      try { data = JSON.parse(await res.text()); } catch (e) { throw new Error('Mondial Relay : réponse illisible'); }
      return mrResult(data, pkg.number);
    }
    return null;
  }
  const mondialrelay = serial('mondialrelay', mrLookup);

  // ---- Colis Privé ----
  // Page de suivi publique (HTML), ouverte avec le numéro suivi du code postal du destinataire.
  // Dates sans heure. Seuls le numéro, le statut et l'historique sont lus (jamais .divDesti).
  const tdText = (html, cls) => {
    const m = new RegExp(`class=["'][^"']*\\b${cls}\\b[^"']*["'][\\s\\S]*?class=["'][^"']*\\btdText\\b[^"']*["'][^>]*>([\\s\\S]*?)<\\/`, 'i').exec(html);
    return m ? plain(m[1]) : '';
  };
  function cpResult(html, number) {
    if (!/BandeauInfoColis/i.test(html)) return null;
    const shown = tdText(html, 'divColis').replace(/\s+/g, '').toUpperCase();
    if (shown && !number.toUpperCase().startsWith(shown) && !shown.startsWith(number.slice(0, 12).toUpperCase())) return null;
    const rows = [];
    for (const tr of html.match(/<tr[^>]*class=["'][^"']*\bbandeauText\b[^"']*["'][\s\S]*?<\/tr>/gi) || []) {
      const date = (/<td[^>]*headers=["']th-date["'][^>]*>([\s\S]*?)<\/td>/i.exec(tr) || [])[1];
      const text = (/<td[^>]*headers=["']th-statut["'][^>]*>([\s\S]*?)<\/td>/i.exec(tr) || [])[1];
      if (date && text && dayOf(plain(date))) rows.push(dayEvent(plain(date), plain(text)));
    }
    const head = tdText(html, 'divStatut');
    if (!rows.length && !head) return null;
    // Même jour : l'ordre de la page (le plus récent en premier) est gardé.
    const events = rows.slice(0, 30);
    return { status: statusFromText(events[0]?.text || head), events, lastEvent: events[0] || { time: null, text: head, place: '' } };
  }
  async function colisprive(pkg, opts = {}) {
    const number = String(pkg.number || '').replace(/\s+/g, '').toUpperCase();
    const tries = number.length > 12 ? [number] : postalList(opts).slice(0, 2).map(pc => number + pc);
    for (const ref of tries) {
      const res = await fetch(`https://www.colisprive.com/moncolis/pages/DetailColis.aspx?numColis=${encodeURIComponent(ref)}&lang=fr`, { credentials: 'omit', headers: { Accept: 'text/html' } });
      if (res.redirected && !/DetailColis/i.test(res.url)) continue; // colis inconnu : renvoi vers la recherche
      if (res.status === 404) continue;
      if (!res.ok) throw new Error('Colis Privé ' + res.status);
      const r = cpResult(await res.text(), number);
      if (r) return r;
    }
    return null;
  }

  // ---- Relais Colis ----
  // Formulaire public : la page donne un jeton (track_package[_token]) lié à la session,
  // puis le numéro est envoyé en POST. L'adresse du destinataire n'est jamais lue.
  const RC = 'https://relaiscolis.com/colis/suivre';
  function rcResult(html, number) {
    if (/Aucune donn[ée]e de suivi/i.test(html)) return null;
    if (!html.toUpperCase().includes(number.toUpperCase())) return null;
    const events = [];
    for (const step of html.split(/<li[^>]*class=["'][^"']*\bfollow-step\b/i).slice(1)) {
      const title = plain((/class=["'][^"']*\bfollow-step-text\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/i.exec(step) || [])[1] || '');
      const ps = [...step.matchAll(/<p[^>]*class=["'][^"']*\bfollow-step-date\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/gi)].map(m => plain(m[1]));
      for (let i = 0; i + 1 < ps.length; i += 2) {
        if (dayOf(ps[i])) events.push({ time: parisTime(ps[i], ps[i]), text: ps[i + 1] || title, place: '' });
      }
    }
    const sorted = sortEvents(events);
    if (!sorted.length) return null;
    return { status: statusFromText(sorted[0].text), events: sorted, lastEvent: sorted[0] };
  }
  async function rcLookup(pkg) {
    const number = String(pkg.number || '').replace(/\s+/g, '').toUpperCase();
    const page = await fetch(RC, { credentials: 'include', headers: { Accept: 'text/html' } });
    if (!page.ok) throw new Error('Relais Colis ' + page.status);
    const html = await page.text();
    const token = (/name=["']track_package\[_token\]["'][^>]*value=["']([^"']+)["']/i.exec(html)
      || /value=["']([^"']+)["'][^>]*name=["']track_package\[_token\]["']/i.exec(html) || [])[1];
    if (!token) throw new Error('Relais Colis : jeton introuvable');
    const body = new URLSearchParams({ 'track_package[trackingNumber]': number, 'track_package[searchPackage]': '', 'track_package[_token]': token });
    const res = await fetch(RC, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'text/html' }, body });
    if (!res.ok) throw new Error('Relais Colis ' + res.status);
    return rcResult(await res.text(), number);
  }
  const relaiscolis = serial('relaiscolis', rcLookup);

  // ---- Cainiao (AliExpress) ----
  // Le JSON de sa page de suivi publique (global.cainiao.com), sans session ni clé.
  function cnTime(e) {
    if (typeof e.time === 'number' && e.time > 1e12) return new Date(e.time).toISOString();
    const m = /(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(e.timeStr || '');
    if (!m) return null;
    const z = /GMT([+-])(\d{1,2})/.exec(e.timeZone || '');
    const off = z ? `${z[1]}${z[2].padStart(2, '0')}:00` : '+08:00';
    const t = Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] || '00'}${off}`);
    return Number.isFinite(t) ? new Date(t).toISOString() : null;
  }
  function cnResult(data, number) {
    const mod = (Array.isArray(data?.module) ? data.module : []).find(m => m && String(m.mailNo || '').toUpperCase() === number);
    if (!mod) return null;
    const list = (Array.isArray(mod.detailList) ? mod.detailList : []).filter(e => e && typeof e === 'object');
    const events = sortEvents(list.map(e => {
      const raw = plain(e.standerdDesc || e.desc || '');
      const m = /^\[([^\]]{1,60})\]\s*(.*)$/.exec(raw);
      return { time: cnTime(e), text: m ? m[2] : raw, place: m ? m[1] : '' };
    }));
    if (!events.length) return null;
    const code = String(list[0]?.actionCode || mod.latestTrace?.actionCode || '');
    const status = mod.status === 'SIGN' || /SIGNED$/.test(code) ? 'delivered' : /DO_DEPART/.test(code) ? 'out' : statusFromText(events[0].text);
    const r = { status, events, lastEvent: events[0] };
    const real = String(mod.copyRealMailNo || '').trim().toUpperCase();
    if (real && real !== number && /^[A-Z0-9]{8,30}$/.test(real)) r.handoverHint = `Handed over to ${real}`;
    const eta = mod.globalEtaInfo || {};
    const day = (v) => typeof v === 'number' && v > 1e12 ? new Date(v).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }) : null;
    if (status !== 'delivered' && day(eta.deliveryMinTime)) {
      r.estimate = day(eta.deliveryMinTime);
      if (day(eta.deliveryMaxTime)) r.estimateTo = day(eta.deliveryMaxTime);
    }
    return r;
  }
  async function cainiao(pkg) {
    const number = String(pkg.number || '').replace(/\s+/g, '').toUpperCase();
    const res = await fetch(`https://global.cainiao.com/global/detail.json?mailNos=${encodeURIComponent(number)}&lang=en-US`, { credentials: 'omit', headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error('Cainiao ' + res.status);
    let data = null;
    try { data = JSON.parse(await res.text()); } catch (e) { throw new Error('Cainiao : vérification anti-robot'); }
    return cnResult(data, number);
  }

  const PROVIDERS = { laposte, chronopost: laposte, gls, dhl, mondialrelay, colisprive, relaiscolis, cainiao };
  // Transporteurs qui repassent par 17TRACK (si vous avez une clé) quand leur service
  // ne répond pas, ne connaît pas le numéro ou ne donne pas l'historique.
  const FALLBACK = ['gls', 'dhl', 'mondialrelay', 'colisprive', 'relaiscolis', 'cainiao'];

  // Transporteurs dont le statut est lu quand vous ouvrez leur page de suivi.
  const PAGE_CAPTURE = ['globale', 'mondialrelay'];

  function supports(carrier) { return !!PROVIDERS[carrier]; }
  const fallsBack = (carrier) => FALLBACK.includes(carrier);

  async function fetchStatus(pkg, opts) {
    const fn = PROVIDERS[pkg.carrier];
    return fn ? fn(pkg, opts) : null;
  }

  globalThis.Providers = { fetchStatus, supports, fallsBack, statusFromText, PAGE_CAPTURE, _gls: { glsResult, glsTime: parisTime, glsWindow, glsNumber, plain }, _parse: { dhlResult, dhlShipment, mrResult, cpResult, rcResult, cnResult } };
})();
