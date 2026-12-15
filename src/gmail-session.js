// Lecture Gmail sans Client ID : utilise la session Gmail déjà ouverte
// dans le navigateur (comme les extensions de notification Gmail).
//  - flux Atom officiel des mails non lus (boîte de réception + onglets)
//  - corps complet du mail via « Afficher l'original » quand c'est possible
(function () {
  const FEEDS = ['', '^smartlabel_notification', '^smartlabel_promo'];
  // Mails dont on lit le contenu complet (objet ou aperçu). En plusieurs langues : un mail
  // « Dein GLS Paket ist unterwegs! » doit être lu comme « Votre colis est en route ».
  const KEYWORDS = /suivi|tracking|colis|exp[ée]di|shipped|shipping|livraison|livr[ée]|delivery|delivered|envoi|parcel|package|commande|order|track|retrait|relais|locker|qr ?code|sendung|paket|zustell|versand|versendet|lieferung|env[ií]o|pedido|paquete|entrega|spedizion|spedit|pacco|consegna|ordine|zending|pakket|bezorg|przesy[łl]k|paczk|encomenda/i;

  const unescapeXml = (s) => s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCharCode(d))
    .replace(/&amp;/g, '&');

  const tag = (xml, name) => {
    const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
    return m ? unescapeXml(m[1]).trim() : '';
  };

  function parseFeed(xml) {
    return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => {
      const href = unescapeXml((e.match(/<link[^>]*href="([^"]+)"/) || [])[1] || '');
      return {
        id: tag(e, 'id').split(':').pop(),                       // identifiant décimal
        hexId: (href.match(/message_id=([0-9a-f]+)/i) || [])[1] || '',
        title: tag(e, 'title'),
        summary: tag(e, 'summary'),
        from: tag(e, 'name'),
        email: tag(e, 'email').toLowerCase(),
        issued: tag(e, 'issued') || tag(e, 'modified'),
      };
    });
  }

  // ---- Décodage MIME minimal (message brut « original ») ----
  function decodeQP(s) {
    const bytes = [];
    const str = s.replace(/=\r?\n/g, '');
    for (let i = 0; i < str.length; i++) {
      if (str[i] === '=' && /^[0-9A-F]{2}$/i.test(str.substr(i + 1, 2))) {
        bytes.push(parseInt(str.substr(i + 1, 2), 16));
        i += 2;
      } else bytes.push(str.charCodeAt(i) & 0xff);
    }
    return new Uint8Array(bytes);
  }
  function decodeBody(body, encoding, charset) {
    let bytes;
    encoding = (encoding || '').toLowerCase();
    if (encoding === 'base64') {
      try { bytes = Uint8Array.from(atob(body.replace(/\s+/g, '')), c => c.charCodeAt(0)); } catch { return ''; }
    } else if (encoding === 'quoted-printable') bytes = decodeQP(body);
    else {
      // 7bit / 8bit : le texte de « Afficher l'original » est souvent déjà décodé (« Empfänger »).
      // On ne le décode que s'il a l'air d'octets UTF-8 bruts (« EmpfÃ¤nger »).
      if (/[^\x00-\x7f]/.test(body) && (!charset || /utf-?8/i.test(charset))) {
        if (/[^\x00-\xff]/.test(body)) return body;
        try { return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(body, c => c.charCodeAt(0))); } catch { return body; }
      }
      bytes = Uint8Array.from(body, c => c.charCodeAt(0) & 0xff);
    }
    try { return new TextDecoder(charset || 'utf-8').decode(bytes); } catch { return new TextDecoder().decode(bytes); }
  }
  // En-tête encodé (« =?UTF-8?Q?Preuve_de_d=C3=A9p=C3=B4t?= », « =?utf-8?B?…?= »).
  function decodeHeader(v = '') {
    return v.replace(/\?=\s+=\?/g, '?==?').replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=/gi, (all, charset, enc, data) => {
      try {
        return enc.toLowerCase() === 'b' ? decodeBody(data, 'base64', charset) : decodeBody(data.replace(/_/g, ' '), 'quoted-printable', charset);
      } catch { return all; }
    });
  }
  function parseMime(raw, out = []) {
    const split = raw.search(/\r?\n\r?\n/);
    if (split < 0) return out;
    const head = raw.slice(0, split).replace(/\r?\n[ \t]+/g, ' ');
    const body = raw.slice(split).replace(/^\r?\n\r?\n/, '');
    const h = (name) => (head.match(new RegExp(`^${name}:\\s*(.*)$`, 'im')) || [])[1] || '';
    const type = h('Content-Type').toLowerCase() || 'text/plain';
    const boundary = (h('Content-Type').match(/boundary="?([^";]+)"?/i) || [])[1];
    if (type.startsWith('multipart/') && boundary) {
      for (const part of body.split('--' + boundary).slice(1)) {
        if (part.startsWith('--')) break;
        parseMime(part.replace(/^\r?\n/, ''), out);
      }
    } else if (type.startsWith('image/') && h('Content-ID') && /base64/i.test(h('Content-Transfer-Encoding')) && body.length < 120000) {
      // Image intégrée au mail (souvent le QR code) : gardée pour la retrouver par son « cid: ».
      out.push({ type: type.split(';')[0], cid: h('Content-ID').replace(/[<>\s]/g, ''), data: body.replace(/\s+/g, '') });
    } else if (type.startsWith('text/')) {
      const charset = (type.match(/charset="?([^";\s]+)/) || [])[1];
      out.push({ type, content: decodeBody(body, h('Content-Transfer-Encoding'), charset) });
    }
    return out;
  }

  // Récupère le message brut. Nécessite la clé « ik » de la session (une par compte Gmail),
  // relevée par le script de contenu, ou lue dans la page Gmail elle-même.
  const rechecked = new Set();
  const accountOf = (base) => (base.match(/\/u\/(\d+)/) || [])[1] || '0';
  async function findIk(base) {
    try {
      const res = await fetch(`${base}/`, { credentials: 'include' });
      if (!res.ok) return '';
      const html = await res.text();
      const m = html.match(/GLOBALS\s*=\s*\[([\s\S]{0,2000})/);
      const ik = m ? (m[1].split(',')[9] || '').replace(/["\s]/g, '') : '';
      if (/^[0-9a-f]{8,12}$/.test(ik)) { await saveIk(accountOf(base), ik); return ik; }
    } catch { /* hors ligne */ }
    return '';
  }
  async function saveIk(account, ik) {
    const iks = await Store.get('gmailIks', {});
    iks[account] = ik;
    const accounts = new Set(await Store.get('gmailAccounts', [0]));
    accounts.add(Number(account) || 0);
    await Store.set({ gmailIks: iks, gmailAccounts: [...accounts].sort().slice(0, 6) });
  }
  async function ikFor(base) {
    const account = accountOf(base);
    const iks = await Store.get('gmailIks', {});
    return iks[account] || (account === '0' ? await Store.get('gmailIk', '') : '') || findIk(base);
  }

  async function fetchOriginal(base, entry, retry = true) {
    const ik = await ikFor(base);
    const urls = [];
    if (ik && entry.id) urls.push(`${base}/?ik=${ik}&view=om&permmsgid=msg-f:${entry.id}`);
    if (entry.hexId) urls.push(`${base}/?ui=2&view=om&th=${entry.hexId}`);
    for (const url of urls) {
      try {
        const res = await fetch(url, { credentials: 'include' });
        if (!res.ok) continue;
        let text = await res.text();
        const pre = text.match(/<pre[^>]*id="?raw_message_text"?[^>]*>([\s\S]*?)<\/pre>/i);
        if (pre) text = unescapeXml(pre[1]);
        if (/^(Delivered-To|Received|Return-Path|MIME-Version|From):/im.test(text.slice(0, 4000))) {
          const parts = parseMime(text);
          // En-têtes utiles quand on ne part que d'une ligne de la liste Gmail.
          const head = text.slice(0, Math.max(0, text.search(/\r?\n\r?\n/))).replace(/\r?\n[ \t]+/g, ' ');
          const date = Date.parse((head.match(/^Date:\s*(.+)$/im) || [])[1] || '');
          if (!isNaN(date)) parts.date = new Date(date).toISOString();
          const fromLine = decodeHeader((head.match(/^From:\s*(.+)$/im) || [])[1] || '');
          parts.from = fromLine.replace(/<[^>]*>/, '').replace(/^"|"\s*$/g, '').trim();
          parts.email = ((fromLine.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/) || [''])[0]).toLowerCase();
          parts.subject = decodeHeader((head.match(/^Subject:\s*(.+)$/im) || [])[1] || '').trim();
          return parts;
        }
      } catch { /* on essaie l'URL suivante */ }
    }
    // Clé périmée (nouvelle session) : on la relit, une seule fois par compte et par passage.
    if (retry && ik && !rechecked.has(base)) {
      rechecked.add(base);
      if (await findIk(base)) return fetchOriginal(base, entry, false);
    }
    return null;
  }

  // Lit un mail : objet et aperçu, puis le contenu complet s'il peut parler d'un envoi.
  // ok = false si ce contenu complet n'a pas pu être lu (on réessaiera).
  async function readMail(base, entry, force = false) {
    let sender = `${entry.from} ${entry.email}\n${entry.title}`;
    const fromCarrier = !!Carriers.carrierFromHints(`${entry.from} ${entry.email}`, true);
    let text = `${entry.title}\n${entry.summary}`;
    const links = [];
    let html = '';
    const cids = {};
    let ok = true, date = entry.issued || null, from = entry.from || '';
    if (force || fromCarrier || KEYWORDS.test(text) || Carriers.detect({ text }).length) {
      const parts = await fetchOriginal(base, entry);
      if (!parts) ok = false;
      else {
        date = date || parts.date || null;
        from = from || parts.from || '';
        // Mail relu à partir de son seul identifiant : expéditeur et objet pris dans ses en-têtes.
        if (!entry.title && !entry.email) {
          sender = `${parts.from || ''} ${parts.email || ''}\n${parts.subject || ''}`;
          text = `${parts.subject || ''}\n${text}`;
        }
      }
      for (const part of parts || []) {
        if (part.cid) { cids[part.cid] = `data:${part.type};base64,${part.data}`; continue; }
        if (part.type.startsWith('text/html')) {
          html += part.content;
          const r = Gmail.htmlToText(part.content);
          text += '\n' + r.text;
          links.push(...r.links);
        } else {
          text += '\n' + part.content;
          links.push(...(part.content.match(/https?:\/\/[^\s<>"]+/g) || []));
        }
      }
    }
    const found = Carriers.detect({ text, links, sender, mail: true, html, cids, date })
      .map(d => ({ ...d, label: d.label || Carriers.shopName(from, text), source: 'gmail', sourceRef: entry.id }));
    return { found, ok };
  }

  // Identifiant Gmail décimal (« msg-f:1884… ») à partir de l'hexadécimal de la liste (« 1a27f0… »).
  function toDec(v) {
    v = String(v || '').replace(/^#?(thread|msg)-f:/, '');
    if (/^\d{10,25}$/.test(v)) return v;
    if (/^[0-9a-f]{8,20}$/i.test(v)) { try { return BigInt('0x' + v).toString(); } catch { /* ignoré */ } }
    return '';
  }

  // Mails déjà lus : le flux Atom ne donne que les non lus. Quand Gmail est ouvert, le script
  // de contenu envoie les lignes visibles de la liste ; on lit celles qui parlent d'un envoi.
  async function scanRows(rows = [], account) {
    const settings = await Store.getSettings();
    if (!settings.gmailSession) return { found: [], done: rows.map(r => r.key) };
    const base = `https://mail.google.com/mail/u/${Number(account ?? settings.gmailAccountIndex) || 0}`;
    const seen = new Set(await Store.get('gmailRowSeen', []));
    const fails = await Store.get('gmailRowRetry', {});
    const found = [], done = [];
    let fetched = 0;
    rechecked.clear();
    for (const row of rows.slice(0, 60)) {
      const fresh = [...new Set((row.ids || []).map(toDec).filter(Boolean))].filter(id => !seen.has(id));
      if (!fresh.length) { done.push(row.key); continue; }
      const text = `${row.title || ''}\n${row.summary || ''}`;
      const shipping = Carriers.carrierFromHints(`${row.from || ''} ${row.email || ''}`, true) || KEYWORDS.test(text) || Carriers.detect({ text }).length;
      // Mails trouvés par la recherche de colis de Gmail : toujours lus.
      if (!shipping && !row.searched) { fresh.forEach(id => seen.add(id)); done.push(row.key); continue; }
      if (fetched >= 12) continue; // la suite au prochain envoi de la liste
      let all = true;
      for (const id of fresh) {
        fetched++;
        const r = await readMail(base, { id, from: row.from || '', email: (row.email || '').toLowerCase(), title: row.title || '', summary: row.summary || '' });
        found.push(...r.found);
        if (r.ok || (fails[id] = (fails[id] || 0) + 1) >= 3) { seen.add(id); delete fails[id]; } else all = false;
      }
      if (all) done.push(row.key);
    }
    await Store.set({ gmailRowSeen: [...seen].slice(-8000), gmailRowRetry: fails });
    return { found, done };
  }

  async function scan() {
    const settings = await Store.getSettings();
    if (!settings.gmailSession) return [];
    // Tous les comptes Gmail ouverts dans ce navigateur (u/0, u/1…) déjà vus par l'extension.
    const accounts = [...new Set([Number(settings.gmailAccountIndex) || 0, ...(await Store.get('gmailAccounts', [0]))])];
    const seen = new Set(await Store.get('gmailSessionSeen', []));
    const retries = await Store.get('gmailSessionRetry', {});
    rechecked.clear();
    // Règles de lecture élargies (mails en allemand, espagnol…, colis envoyés par vous) : on relit une fois les non lus.
    if ((await Store.get('gmailScanRules', 0)) < 5) { seen.clear(); await Store.set({ gmailScanRules: 5 }); }
    const found = [];
    let reachable = false;
    for (const [account, label] of accounts.flatMap(a => FEEDS.map(f => [a, f]))) {
      const base = `https://mail.google.com/mail/u/${account}`;
      let xml;
      try {
        const res = await fetch(`${base}/feed/atom/${encodeURIComponent(label)}`, { credentials: 'include', cache: 'no-store' });
        if (!res.ok) continue;
        xml = await res.text();
      } catch { continue; }
      if (!xml.includes('<feed')) continue;
      reachable = true;
      const me = (xml.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/) || [''])[0].toLowerCase();
      for (const entry of parseFeed(xml)) {
        if (!entry.id || seen.has(entry.id)) continue;
        seen.add(entry.id);
        if (me && entry.email === me) continue; // mail envoyé par vous-même
        const r = await readMail(base, entry);
        // Contenu illisible pour l'instant : on retentera ce mail aux 5 prochains passages.
        if (!r.ok) {
          retries[entry.id] = (retries[entry.id] || 0) + 1;
          if (retries[entry.id] <= 5) seen.delete(entry.id);
        } else delete retries[entry.id];
        found.push(...r.found);
      }
    }
    if (!reachable) throw new Error(t('err_session'));
    for (const id of Object.keys(retries)) if (seen.has(id) && retries[id] > 5) delete retries[id];
    await Store.set({ gmailSessionSeen: [...seen].slice(-2000), gmailSessionRetry: retries });
    return found;
  }

  // Colis déjà connus à qui il manque une information relevée depuis (code postal de livraison) :
  // leur mail est relu une fois, en fond, d'après son identifiant.
  // key : liste des mails déjà relus pour ce motif (code postal, colis envoyés…).
  async function reread(refs = [], key = 'gmailReread', max = 6) {
    const settings = await Store.getSettings();
    if (!settings.gmailSession || !refs.length) return [];
    const done = new Set(await Store.get(key, []));
    const tries = await Store.get(key + 'Tries', {});
    const accounts = [...new Set([Number(settings.gmailAccountIndex) || 0, ...(await Store.get('gmailAccounts', [0]))])];
    const found = [];
    for (const ref of [...new Set(refs)].filter(r => /^\d{10,25}$/.test(r) && !done.has(r)).slice(0, max)) {
      let ok = false;
      for (const a of accounts) {
        const r = await readMail(`https://mail.google.com/mail/u/${a}`, { id: ref, from: '', email: '', title: '', summary: '' }, true);
        ok = ok || r.ok;
        if (r.found.length) { found.push(...r.found); break; }
      }
      if (ok || (tries[ref] = (tries[ref] || 0) + 1) >= 3) { done.add(ref); delete tries[ref]; }
    }
    await Store.set({ [key]: [...done].slice(-1000), [key + 'Tries']: tries });
    return found;
  }

  globalThis.GmailSession = { scan, scanRows, reread, saveIk, parseFeed, parseMime, toDec };
})();
