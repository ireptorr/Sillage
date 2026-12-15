// Codes de retrait, codes de dépôt et QR codes trouvés dans les mails.
// « CODE DE RETRAIT 383058 », « communiquez le code de retrait suivant : 254166 »,
// « Votre QR code de dépôt… » (Leboncoin, Vinted), Pickup Pass Chronopost…
// Tout reste dans le navigateur : on garde le code et l'adresse de l'image.
(function () {
  // Mots qui annoncent un code utile pour retirer ou déposer un colis.
  const CODE_KEY = /(code\s+(?:de\s+|d['’]\s*)?(?:retrait|collecte|r[ée]cup[ée]ration|d[ée]verrouillage|ouverture|s[ée]curit[ée]|confidentiel|locker|consigne|d[ée]p[ôo]t|envoi)|code\s+pin|pin\s+code|code\s+retrait|pickup\s+code|collection\s+code|unlock\s+code|locker\s+code|drop[- ]?off\s+code|retrieval\s+code|abholcode|abhol-?pin|c[óo]digo\s+de\s+(?:recogida|retirada))/gi;
  const STOP = /^(PASS|CODE|SUIVANT|CI|QR|PIN|LOCKER|RELAIS|POINT|VALID|VALIDE)$/;

  function codeFrom(text, numbers = []) {
    const flat = text.replace(/[ \t ]+/g, ' ');
    for (const m of flat.matchAll(CODE_KEY)) {
      const win = flat.slice(m.index + m[0].length, m.index + m[0].length + 90);
      let r = win.match(/^[\s:：*|"«»\-–]*([A-Z0-9]{4,12})\b/);
      // « code de retrait suivant au commerçant : *254166* »
      if (!r || !/\d/.test(r[1])) r = win.match(/^[^\n]{0,50}?[:：*|]\s*\**\s*([A-Z0-9]{4,12})\b/) || r;
      if (!r) continue;
      const code = r[1];
      if (STOP.test(code) || numbers.includes(code) || /^(19|20)\d\d$/.test(code)) continue;
      // Un code tout en lettres seulement s'il est annoncé par « : » (Micromania « Code Retrait : YRTFBF »).
      if (!/\d/.test(code) && !/^[\s*]*[:：]/.test(win)) continue;
      return code;
    }
    return '';
  }

  // ---- QR code / Pickup Pass dans le HTML du mail ----
  const HINT = /\bqr\b|qr[-_ ]?code|qrcode|pickup[-_ ]?pass|barcode|bar[-_]code|code[-_ ]?barre|datamatrix|\bpass\b/i;
  const JUNK = /logo|icon|facebook|twitter|instagram|tiktok|youtube|linkedin|pinterest|app-?store|google-?play|playstore|appstore|trustpilot|banner|spacer|pixel|tracking\.gif|1x1/i;
  const CONTEXT = /scann|qr ?code|pickup pass|pr[ée]sente[zr]|sans imprimer|show (this|the)|scan/i;

  const attr = (tag, name) => {
    const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
    return m ? (m[2] ?? m[3] ?? m[4] ?? '').replace(/&amp;/g, '&') : '';
  };
  const strip = (html) => html.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ');

  function qrFrom(html = '', cids = {}) {
    let best = null;
    for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
      const tag = m[0];
      let src = attr(tag, 'src');
      if (!src) continue;
      const alt = attr(tag, 'alt'), title = attr(tag, 'title');
      // Gmail passe les images par son proxy : « …googleusercontent.com/…#https://site/qr.png ».
      const original = (src.match(/#(https?:\/\/.+)$/) || [])[1] || '';
      const label = `${alt} ${title} ${decodeURIComponent(original || src).split('?')[0]}`;
      const w = parseInt(attr(tag, 'width') || (tag.match(/width:\s*(\d+)px/i) || [])[1] || '0', 10);
      const h = parseInt(attr(tag, 'height') || (tag.match(/height:\s*(\d+)px/i) || [])[1] || '0', 10);
      if ((w && w < 60) || (h && h < 60)) continue;
      const hinted = HINT.test(label);
      if (!hinted && JUNK.test(label)) continue;
      let score = hinted ? 3 : 0;
      const ctx = strip(html.slice(Math.max(0, m.index - 1500), m.index + 1500));
      if (CONTEXT.test(ctx)) score += 1;
      if (w && h && Math.abs(w - h) <= 4 && w >= 90) score += 1;
      if (score < 3 || (best && best.score >= score)) continue;
      if (src.startsWith('cid:')) {
        src = cids[src.slice(4).replace(/[<>]/g, '')] || '';
        if (!src) continue;
      }
      if (!/^(https:|data:image\/)/.test(src)) continue;
      best = { score, qr: original || src, qrProxy: original ? src : '' };
    }
    return best ? { qr: best.qr, qrProxy: best.qrProxy } : null;
  }

  // ---- Délai pour retirer ou déposer ----
  // « Vous avez 3 jours pour déposer », « RETRAIT JUSQU’AU 09/12 », « Récupérez votre colis jusqu’au 18 décembre 2026 ».
  function untilFrom(text, ref = new Date()) {
    const flat = text.replace(/\s+/g, ' ');
    const day = 864e5;
    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    let m = flat.match(/(\d{1,2})\s*jours?\s+pour\s+(?:le |la |votre colis |vos colis )?(?:d[ée]poser|retirer|r[ée]cup[ée]rer|venir)|(?:within|you have)\s+(\d{1,2})\s+days?\s+to\s+(?:drop|collect|pick)|(\d{1,2})\s+days?\s+to\s+(?:drop|collect|pick)/i);
    if (m) {
      const n = +(m[1] || m[2] || m[3]);
      if (n > 0 && n < 31) return iso(new Date(ref.getTime() + n * day));
    }
    for (const r of flat.matchAll(/(retrait|retirer|r[ée]cup[ée]re[zr]|d[ée]p[ôo]t|d[ée]poser|collect|pick ?up|drop)[^.!?]{0,40}?(?:jusqu['’]au|avant le|au plus tard le|until|before|by)\s+/gi)) {
      const est = Carriers.estimateFrom('livraison prévue le ' + flat.slice(r.index + r[0].length, r.index + r[0].length + 40), ref);
      if (est?.date) return est.date;
    }
    return '';
  }

  // Mail qui donne un QR code ou un code pour DÉPOSER un colis (vente Leboncoin, Vinted…).
  const DEPOSIT = /(qr\s*code|code)\s+(?:de\s+)?(?:d[ée]p[ôo]t|d['’]envoi|d['’]exp[ée]dition)|d[ée]posez\s+(?:votre colis|le colis|sans imprimer)|drop[- ]?off\s+(?:code|qr)|qr code to (?:drop|ship)|bordereau d[ée]mat[ée]rialis[ée]/i;

  function itemName(text) {
    const m = text.match(/pour (?:la commande|l['’]annonce|votre vente|l['’]article)\s+[«"“]?(.{3,90}?)[»"”]?\s+(?:est disponible|a été|!|\n)/i)
      || text.match(/(?:for|of) (?:the |your )?(?:order|item|sale)\s+[«"“]?(.{3,90}?)[»"”]?\s+(?:is (?:now )?available|has been|!|\n)/i);
    if (!m) return '';
    // « Carte son Focusrite Scarlett 16i16 – Neuve, jamais déballée » -> « Carte son Focusrite Scarlett 16i16 »
    let name = m[1].split(/\s[–—-]\s|\s\|\s/)[0].trim();
    return name.length > 70 ? name.slice(0, 70).replace(/\s+\S*$/, '') : name;
  }

  // Petite empreinte stable, pour donner un identifiant à un dépôt (il n'a pas encore de numéro).
  function hash(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36).toUpperCase();
  }

  function extract({ text = '', html = '', cids = {}, date = null, numbers = [] }) {
    const ref = date ? new Date(date) : new Date();
    const out = {};
    const code = codeFrom(text, numbers);
    if (code) out.code = code;
    const qr = html ? qrFrom(html, cids) : null;
    if (qr) Object.assign(out, qr);
    const until = untilFrom(text, isNaN(ref) ? new Date() : ref);
    if (until) out.until = until;
    if ((out.code || out.qr) && DEPOSIT.test(text)) {
      out.deposit = true;
      out.item = itemName(text);
      const key = (out.qr || '').match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0] || out.qr || out.code;
      out.depositId = 'DEPOT-' + hash(key);
    }
    return out;
  }

  globalThis.Codes = { extract, codeFrom, qrFrom, untilFrom };
})();
