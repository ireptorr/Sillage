// Lecture Gmail en lecture seule (scope gmail.readonly) via OAuth.
// Fonctionne sur Chrome, Edge et Firefox grâce à identity.launchWebAuthFlow.
(function () {
  const SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
  const API = 'https://gmail.googleapis.com/gmail/v1/users/me';
  const QUERY = '(suivi OR tracking OR colis OR expédié OR expédiée OR shipped OR livraison OR delivery OR "numéro de suivi" OR "tracking number" OR "track your" OR retrait OR "point relais" OR locker OR Sendung OR Paket OR Sendungsnummer OR Zustellung OR envío OR paquete OR pedido OR spedizione OR pacco OR pakket OR zending OR from:(gls OR dhl OR dpd OR ups OR fedex OR colissimo OR laposte OR chronopost OR mondialrelay OR colisprive OR relaiscolis OR inpost OR pickup))';

  function redirectUrl() {
    return ext.identity.getRedirectURL();
  }

  async function authorize(interactive) {
    const { gmailClientId, gmailEmail } = await Store.getSettings();
    if (!gmailClientId) throw new Error(t('err_clientid'));
    const params = new URLSearchParams({
      client_id: gmailClientId,
      response_type: 'token',
      redirect_uri: redirectUrl(),
      scope: SCOPE,
      include_granted_scopes: 'true',
    });
    if (!interactive) params.set('prompt', 'none');
    if (gmailEmail) params.set('login_hint', gmailEmail);
    const result = await ext.identity.launchWebAuthFlow({
      url: 'https://accounts.google.com/o/oauth2/v2/auth?' + params,
      interactive,
    });
    const hash = new URLSearchParams(new URL(result).hash.slice(1));
    if (hash.get('error')) throw new Error(hash.get('error'));
    // Google laisse décocher l'accès à Gmail sur l'écran de consentement.
    if (!(hash.get('scope') || '').includes('gmail.readonly')) {
      throw new Error(t('err_scope'));
    }
    const token = hash.get('access_token');
    const expiresIn = Number(hash.get('expires_in') || 3600);
    await Store.set({ gmailToken: { token, expiresAt: Date.now() + (expiresIn - 60) * 1000 } });
    return token;
  }

  async function getToken(interactive = false) {
    // (« saved » et non « t » : t() est la fonction de traduction, utilisée juste en dessous.)
    const saved = await Store.get('gmailToken', null);
    if (saved && saved.expiresAt > Date.now()) return saved.token;
    try {
      return await authorize(false);
    } catch (e) {
      if (!interactive) throw new Error(t('err_reconnect'));
      return authorize(true);
    }
  }

  async function api(path, token) {
    const res = await fetch(API + path, { headers: { Authorization: 'Bearer ' + token } });
    if (res.status === 401) {
      await Store.set({ gmailToken: null });
      throw new Error(t('err_expired'));
    }
    if (!res.ok) {
      let detail = '';
      try { detail = (await res.json()).error?.message || ''; } catch { /* corps vide */ }
      // Dépassement du quota de requêtes : ce n'est pas un problème d'accès.
      if (res.status === 429 || /quota|rate ?limit/i.test(detail)) {
        const e = new Error('quota');
        e.quota = true;
        throw e;
      }
      if (res.status === 403) {
        await Store.set({ gmailToken: null });
        throw new Error(t('err_denied', detail || '403'));
      }
      throw new Error(t('err_http', res.status) + (detail ? ' : ' + detail : ''));
    }
    return res.json();
  }

  async function connect() {
    const token = await authorize(true);
    const profile = await api('/profile', token);
    await Store.saveSettings({ gmailEnabled: true, gmailEmail: profile.emailAddress });
    return profile.emailAddress;
  }

  async function disconnect() {
    const saved = await Store.get('gmailToken', null);
    if (saved?.token) {
      fetch('https://oauth2.googleapis.com/revoke?token=' + saved.token, { method: 'POST' }).catch(() => {});
    }
    await Store.set({ gmailToken: null, gmailSeen: [] });
    await Store.saveSettings({ gmailEnabled: false, gmailEmail: '' });
  }

  function decode(data) {
    const bin = atob(data.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    return new TextDecoder('utf-8').decode(bytes);
  }

  function collectParts(part, acc) {
    if (part.body?.data && /^text\/(plain|html)/.test(part.mimeType)) {
      acc.push({ type: part.mimeType, content: decode(part.body.data) });
    }
    for (const p of part.parts || []) collectParts(p, acc);
    return acc;
  }

  // Transforme le HTML en texte lisible + liste de liens, sans DOM
  // (le service worker n'a pas de DOMParser).
  // Entités courantes des mails (accents, apostrophes typographiques…).
  const ENTITIES = {
    quot: '"', apos: "'", lt: '<', gt: '>', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', laquo: '«', raquo: '»',
    ndash: '–', mdash: '—', hellip: '…', euro: '€', deg: '°', middot: '·', bull: '•', times: '×', shy: '',
    agrave: 'à', aacute: 'á', acirc: 'â', auml: 'ä', atilde: 'ã', aring: 'å', aelig: 'æ', ccedil: 'ç',
    egrave: 'è', eacute: 'é', ecirc: 'ê', euml: 'ë', igrave: 'ì', iacute: 'í', icirc: 'î', iuml: 'ï',
    ntilde: 'ñ', ograve: 'ò', oacute: 'ó', ocirc: 'ô', ouml: 'ö', otilde: 'õ', oslash: 'ø', oelig: 'œ',
    ugrave: 'ù', uacute: 'ú', ucirc: 'û', uuml: 'ü', yuml: 'ÿ', szlig: 'ß',
    Agrave: 'À', Aacute: 'Á', Acirc: 'Â', Auml: 'Ä', Ccedil: 'Ç', Egrave: 'È', Eacute: 'É', Ecirc: 'Ê',
    Icirc: 'Î', Ocirc: 'Ô', Ouml: 'Ö', OElig: 'Œ', Ugrave: 'Ù', Ucirc: 'Û', Uuml: 'Ü',
  };
  function htmlToText(html) {
    const links = [...html.matchAll(/href\s*=\s*["']([^"']+)["']/gi)].map(m => m[1].replace(/&amp;/g, '&'));
    const text = html
      .replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>|<\/(p|div|tr|td|li|h\d)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;|&#160;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
      .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
      .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n] ?? ENTITIES[n.toLowerCase()] ?? ' ')
      .replace(/[ \t]+/g, ' ');
    return { text, links };
  }

  function senderName(from) {
    if (!from) return '';
    const m = from.match(/^\s*"?([^"<]+?)"?\s*</);
    if (m) return m[1].trim();
    return from.replace(/<.*>/, '').split('@')[0].trim();
  }

  // Analyse les mails récents et renvoie les colis trouvés.
  const MIN_INTERVAL = 5 * 60000;   // pas plus d'une analyse toutes les 5 min
  const PER_RUN = 25;               // mails lus au maximum par analyse
  const MAX_LISTED = 1500;          // mails de colis listés au maximum sur la période
  const BACKOFF = 15 * 60000;       // pause après un dépassement de quota

  async function readMessage(id, token, settings) {
    const msg = await api(`/messages/${id}?format=full`, token);
    // Ignore les mails envoyés par vous-même (récapitulatifs, transferts…).
    if ((msg.labelIds || []).includes('SENT')) return [];
    const headers = Object.fromEntries((msg.payload.headers || []).map(h => [h.name.toLowerCase(), h.value]));
    if (settings.gmailEmail && (headers.from || '').toLowerCase().includes(settings.gmailEmail.toLowerCase())) return [];
    const sender = `${headers.from || ''}\n${headers.subject || ''}`;
    let text = (headers.subject || '') + '\n';
    const links = [];
    let html = '';
    for (const part of collectParts(msg.payload, [])) {
      if (part.type.startsWith('text/html')) {
        html += part.content;
        const r = htmlToText(part.content);
        text += r.text + '\n';
        links.push(...r.links);
      } else {
        text += part.content + '\n';
        links.push(...(part.content.match(/https?:\/\/[^\s<>"]+/g) || []));
      }
    }
    const date = msg.internalDate ? new Date(+msg.internalDate).toISOString() : null;
    return Carriers.detect({ text, links, sender, mail: true, html, date }).map(d => ({
      ...d, label: d.label || Carriers.shopName(senderName(headers.from), text), source: 'gmail', sourceRef: id,
    }));
  }

  // Analyse les mails récents par petits lots, pour rester sous le quota
  // Gmail par minute. Les mails restants sont lus aux passages suivants.
  async function scan({ force = false } = {}) {
    const settings = await Store.getSettings();
    if (!settings.gmailEnabled) return [];
    const now = Date.now();
    if (now < (await Store.get('gmailBackoffUntil', 0))) return [];
    // Des mails restent à lire (premier passage, mise à jour) : on enchaîne sans attendre 5 min.
    const backlog = await Store.get('gmailBacklog', false);
    if (!force && !backlog && now - (await Store.get('gmailLastScan', 0)) < MIN_INTERVAL) return [];
    await Store.set({ gmailLastScan: now });

    const token = await getToken(false);
    const seen = new Set(await Store.get('gmailSeen', []));
    const q = encodeURIComponent(`newer_than:${settings.gmailLookbackDays}d ${QUERY}`);
    const found = [];
    try {
      // Toute la boîte : tous les libellés, lus ou non (hors spam et corbeille), page par page.
      const ids = [];
      let page = '';
      do {
        const list = await api(`/messages?maxResults=100&q=${q}${page ? '&pageToken=' + encodeURIComponent(page) : ''}`, token);
        ids.push(...(list.messages || []).map(m => m.id));
        page = list.nextPageToken || '';
      } while (page && ids.length < MAX_LISTED);
      const todo = ids.filter(id => !seen.has(id));
      for (const id of todo.slice(0, PER_RUN)) {
        found.push(...await readMessage(id, token, settings));
        seen.add(id);
        await Store.set({ gmailSeen: [...seen].slice(-4000) });
        await new Promise(r => setTimeout(r, 250));
      }
      const remaining = todo.length > PER_RUN;
      await Store.set({ gmailBacklog: remaining });
      if (remaining) ext.alarms.create('gmail-more', { delayInMinutes: 1 });
    } catch (e) {
      if (!e.quota) throw e;
      // Quota atteint : on garde ce qui a été trouvé et on reprend plus tard.
      await Store.set({ gmailBackoffUntil: Date.now() + BACKOFF });
      ext.alarms.create('gmail-more', { delayInMinutes: BACKOFF / 60000 });
    }
    return found;
  }

  globalThis.Gmail = { connect, disconnect, scan, getToken, redirectUrl, htmlToText, QUERY };
})();
