// Détection des transporteurs et des numéros de suivi.
// Trois niveaux de confiance :
//   1. liens de suivi des transporteurs (le plus fiable)
//   2. formats distinctifs (1Z…, XX123456789FR, TBA…)
//   3. numéros génériques, retenus seulement près d'un mot-clé de suivi
(function () {
  const CARRIERS = {
    laposte:     { name: 'La Poste / Colissimo', url: 'https://www.laposte.fr/outils/suivre-vos-envois?code={n}' },
    chronopost:  { name: 'Chronopost',           url: 'https://www.chronopost.fr/tracking-no-cms/suivi-page?listeNumerosLT={n}' },
    ups:         { name: 'UPS',                  url: 'https://www.ups.com/track?loc=fr_FR&tracknum={n}' },
    dhl:         { name: 'DHL',                  url: 'https://www.dhl.com/fr-fr/home/suivi.html?tracking-id={n}' },
    fedex:       { name: 'FedEx',                url: 'https://www.fedex.com/fedextrack/?trknbr={n}' },
    gls:         { name: 'GLS',                  url: 'https://gls-group.com/FR/fr/suivi-colis?match={n}' },
    dpd:         { name: 'DPD',                  url: 'https://trace.dpd.fr/fr/trace/{n}' },
    mondialrelay:{ name: 'Mondial Relay',        url: 'https://www.mondialrelay.fr/suivi-de-colis/?numeroExpedition={n}' },
    colisprive:  { name: 'Colis Privé',          url: 'https://www.colisprive.com/moncolis/pages/detailColis.aspx?numColis={n}' },
    relaiscolis: { name: 'Relais Colis',         url: 'https://www.relaiscolis.com/suivi-de-colis/?reference={n}' },
    amazon:      { name: 'Amazon Logistics',     url: 'https://track.amazon.fr/tracking/{n}' },
    usps:        { name: 'USPS',                 url: 'https://tools.usps.com/go/TrackConfirmAction?tLabels={n}' },
    royalmail:   { name: 'Royal Mail',           url: 'https://www.royalmail.com/track-your-item#/tracking-results/{n}' },
    cainiao:     { name: 'Cainiao',              url: 'https://global.cainiao.com/newDetail.htm?mailNoList={n}' },
    postnl:      { name: 'PostNL',               url: 'https://jouw.postnl.nl/track-and-trace/{n}' },
    imx:         { name: 'IMX (ColisExpat)',     url: 'https://www.imxpostal.fr/suivi/colis/suivi/{n}/redirect/' },
    globale:     { name: 'Global-e',             url: 'https://t.17track.net/fr#nums={n}' },
    bpost:       { name: 'bpost',                url: 'https://track.bpost.cloud/btr/web/#/search?itemCode={n}' },
    unknown:     { name: 'Transporteur inconnu', url: 'https://t.17track.net/fr#nums={n}' },
  };

  // Domaine d'un lien de suivi -> transporteur
  const LINK_DOMAINS = [
    [/(^|\.)laposte\.fr$|(^|\.)colissimo\.(fr|entreprise\.fr)$/, 'laposte'],
    [/(^|\.)chronopost\.fr$/, 'chronopost'],
    [/(^|\.)ups\.com$/, 'ups'],
    [/(^|\.)dhl\.(com|fr|de)$|(^|\.)dhlparcel\./, 'dhl'],
    [/(^|\.)fedex\.com$/, 'fedex'],
    [/(^|\.)gls-(group\.(com|eu)|france\.com|pakete\.de)$|(^|\.)gls-info\.nl$|(^|\.)gls-italy\.com$/, 'gls'],
    [/(^|\.)dpd\.(fr|com|de)$/, 'dpd'],
    [/(^|\.)mondialrelay\.(fr|com|be|es)$/, 'mondialrelay'],
    [/(^|\.)colisprive\.(com|fr)$/, 'colisprive'],
    [/(^|\.)relaiscolis\.com$/, 'relaiscolis'],
    [/^track\.amazon\./, 'amazon'],
    [/(^|\.)usps\.com$/, 'usps'],
    [/(^|\.)royalmail\.com$/, 'royalmail'],
    [/(^|\.)cainiao\.com$/, 'cainiao'],
    [/(^|\.)postnl\.(nl|be|post)$/, 'postnl'],
    [/(^|\.)bpost\.(be|cloud)$/, 'bpost'],
    [/(^|\.)imxpostal\.fr$/, 'imx'],
    [/(^|\.)cyrusfields\.eu$|(^|\.)global-e\.com$/, 'globale'],
  ];

  const LINK_PARAMS = ['code', 'tracknum', 'trknbr', 'tracking-id', 'trackingnumber', 'tracking_number',
    'numcolis', 'numeroexpedition', 'listenumeroslt', 'match', 'parcelnumber', 'mailnolist',
    'tlabels', 'reference', 'awb', 'exp', 'id', 'n', 'q', 'shipmentnumber', 'colis', 'barcode'];

  // Formats distinctifs : fiables même sans contexte.
  const STRONG = [
    [/\bGE\d{11}[A-Z]{2}-\d{1,3}-\d{1,3}\b/g, 'globale'],   // Global-e : GE14906886184GB-1-36
    [/\b1Z[0-9A-Z]{16}\b/g, 'ups'],
    [/\bTBA\d{12}\b/g, 'amazon'],
    [/\b[A-Z]{2}\d{9}FR\b/g, 'laposte'],
    [/\b[A-Z]{2}\d{9}GB\b/g, 'royalmail'],
    [/\b[A-Z]{2}\d{9}US\b/g, 'usps'],
    [/\b[A-Z]{2}\d{9}NL\b/g, 'postnl'],
    [/\b[A-Z]{2}\d{9}BE\b/g, 'bpost'],
    [/\b[A-Z]{2}\d{9}(?!FR|GB|US|NL|BE)[A-Z]{2}\b/g, 'unknown'],
    [/\b[0-9][A-Z]\d{11}\b/g, 'laposte'],          // Colissimo : 6A12345678901
    [/\bJ[JV]D\d{10,20}\b/g, 'dhl'],
    [/\bJVGL\d{10,20}\b/g, 'dhl'],
    [/\b(?:LP|YT|UB|CNFR)\d{12,16}\b/g, 'cainiao'],
    [/\b9[2-5]\d{20,24}\b/g, 'usps'],
  ];

  // Numéros génériques : seulement s'ils suivent un mot-clé de suivi.
  const KEYWORD = /(suivi|suivre|tracking|track(ing)? (number|no|id|#)|n[°o]\s*(de )?(colis|exp[ée]dition|envoi)|num[ée]ro (de )?(colis|suivi|d'exp[ée]dition|d['’]envoi)|sendungsnummer|paketnummer|sendungs-?nr|lettre de transport|parcel (number|id)|colis|seguimiento|n[úu]mero de env[ií]o|tracciamento|numero di spedizione|zendingnummer|track ?& ?trace|przesy[łl]ki)/i;
  const GENERIC = /\b[A-Z0-9]{8,30}\b/g;

  // Mots qui désignent un transporteur dans le texte du mail.
  const NAME_HINTS = [
    [/colissimo|la poste|lettre suivie/i, 'laposte'],
    [/chronopost/i, 'chronopost'],
    [/\bups\b/i, 'ups'],
    [/\bdhl\b/i, 'dhl'],
    [/fedex/i, 'fedex'],
    [/\bgls\b/i, 'gls'],
    [/\bdpd\b/i, 'dpd'],
    [/mondial ?relay/i, 'mondialrelay'],
    [/colis ?priv[ée]/i, 'colisprive'],
    [/relais ?colis/i, 'relaiscolis'],
    [/amazon logistics/i, 'amazon'],
    [/cainiao|aliexpress standard/i, 'cainiao'],
    [/global-e/i, 'globale'],
  ];

  const STOP = /^(?:\d{1,7}|[A-Z]+|0+|(?:19|20)\d{6})$/; // trop court, que des lettres, dates AAAAMMJJ

  function looksLikeTracking(s) {
    if (s.length < 8 || s.length > 30) return false;
    if (!/\d/.test(s)) return false;
    if (STOP.test(s)) return false;
    const digits = s.replace(/\D/g, '').length;
    return digits >= 6;
  }

  // Transporteur cité dans un texte. Renvoie null si aucun ou plusieurs
  // transporteurs différents sont cités (texte ambigu, ex. récapitulatif).
  function carrierFromHints(text, allowMany = false) {
    const found = new Set();
    for (const [re, id] of NAME_HINTS) if (re.test(text)) found.add(id);
    if (found.size === 1 || (allowMany && found.size)) return [...found][0];
    return null;
  }

  function strongCarrier(number) {
    for (const [re, id] of STRONG) {
      re.lastIndex = 0;
      const m = re.exec(number);
      if (m && m[0] === number) return id;
    }
    return null;
  }

  // sender : nom et adresse de l'expéditeur + objet (indice le plus fiable).
  function guessCarrier(number, sender = '', body = '') {
    const strong = strongCarrier(number);
    if (strong) return strong;
    const hint = (sender && carrierFromHints(sender, true)) || (body && carrierFromHints(body));
    if (hint) return hint;
    if (/^\d{14}$/.test(number)) return 'dpd';
    if (/^\d{12}$/.test(number) || /^\d{15}$/.test(number)) return 'fedex';
    if (/^\d{10}$/.test(number)) return 'dhl';
    return 'unknown';
  }

  // Les liens des mails passent souvent par un service de suivi de clics
  // (Mandrill, SendGrid…) qui encode l'adresse réelle en base64.
  function innerUrls(u) {
    const out = [];
    for (const [, v] of u.searchParams) {
      if (/^https?:\/\//.test(v)) { out.push(v); continue; }
      if (v.length < 40) continue;
      let decoded = '';
      try { decoded = atob(v.replace(/-/g, '+').replace(/_/g, '/').replace(/\.+$/, '')); } catch { continue; }
      for (let i = 0; i < 2; i++) {
        for (const m of decoded.replace(/\\+\//g, '/').matchAll(/https?:\/\/[^"'\s\\]+/g)) out.push(m[0]);
        // Charge utile JSON imbriquée (ex. Mandrill : {"p": "{\"url\": …}"}).
        if (out.length) break;
        try { decoded = JSON.parse(decoded).p || ''; } catch { break; }
      }
    }
    return out;
  }

  const TRACK_LINK = /suivi|suivre|track|trace|sendung|colis|parcel|shipment|exp[ée]dition|detail/i;

  // Longueurs plausibles par transporteur (La Poste, Colissimo, Chronopost : 11 à 15 caractères).
  const LENGTHS = { laposte: [11, 15], chronopost: [11, 15] };
  const plausible = (c) => !LENGTHS[c.carrier] || (c.number.replace(/-/g, '').length >= LENGTHS[c.carrier][0] && c.number.replace(/-/g, '').length <= LENGTHS[c.carrier][1]);

  function fromLinks(links, depth = 0) {
    const out = [];
    for (const href of links) {
      let u;
      try { u = new URL(href); } catch { continue; }
      if (depth < 3) {
        const inner = innerUrls(u).filter(x => x !== href);
        if (inner.length) out.push(...fromLinks(inner, depth + 1));
      }
      const host = u.hostname.toLowerCase();
      const entry = LINK_DOMAINS.find(([re]) => re.test(host));
      if (!entry) continue;
      const carrier = entry[1];
      // Seuls les vrais liens de suivi comptent : un lien publicitaire ou de désinscription
      // sur un domaine de transporteur (ex. t1.…info.laposte.fr/r/?id=…) n'est pas un suivi.
      if (!TRACK_LINK.test(host + u.pathname + u.hash)) continue;
      const candidates = [];
      for (const [k, v] of u.searchParams) {
        if (LINK_PARAMS.includes(k.toLowerCase())) candidates.push(...v.split(/[,;\s]+/));
      }
      for (const seg of (u.pathname + '/' + u.hash).split(/[\/#=?&]/)) candidates.push(seg);
      for (const c of candidates) {
        let n = c.trim().toUpperCase();
        try { n = decodeURIComponent(n); } catch { /* garde tel quel */ }
        if (/^[A-Z0-9][A-Z0-9-]{6,38}[A-Z0-9]$/.test(n) && looksLikeTracking(n.replace(/-/g, ''))) {
          // On garde le lien d'origine seulement s'il n'existe pas de page de suivi générique.
          out.push({ number: n, carrier, confidence: 3, url: carrier === 'globale' ? href : undefined });
        }
      }
    }
    return out;
  }

  // Numéro présenté comme un numéro de suivi (« N° de suivi », « Tracking number »…), et pas
  // seulement comme un « Colis n° », qui peut être la référence d'une boutique.
  const EXPLICIT = /(suivi|tracking|track|sendungsnummer|sendungsverfolgung|seguimiento|tracciamento|lettre de transport|track ?& ?trace)/i;

  // Mots qui précèdent un numéro qui n'est PAS un numéro de suivi.
  const NOT_TRACKING = /(commande|order|facture|invoice|r[ée]f[ée]rence|reference|client|customer|compte|account|t[ée]l[ée]phone|phone|t[ée]l\b|mobile|fax|siret|siren|tva|vat|iban|carte|card|code de retrait|pin)/gi;
  const TRACKING_WORD = /(suivi|tracking|track|colis|parcel|envoi|lettre de transport|exp[ée]dition|sendung|paket|seguimiento|env[ií]o|tracciamento|spedizione|zending|przesy[łl]k)/gi;

  function lastIndex(re, s) {
    re.lastIndex = 0;
    let i = -1, m;
    while ((m = re.exec(s))) i = m.index;
    return i;
  }

  function fromText(text, sender) {
    const out = [];
    const upper = text.toUpperCase();
    for (const [re, carrier] of STRONG) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(upper))) {
        const before = text.slice(Math.max(0, m.index - 40), m.index);
        // « Order number: GE…GB » est une commande, pas un colis.
        if (lastIndex(NOT_TRACKING, before) > lastIndex(TRACKING_WORD, before)) continue;
        out.push({ number: m[0], carrier, confidence: 2 });
      }
    }
    GENERIC.lastIndex = 0;
    let m;
    while ((m = GENERIC.exec(upper))) {
      const n = m[0];
      if (!looksLikeTracking(n)) continue;
      const before = text.slice(Math.max(0, m.index - 70), m.index);
      if (!KEYWORD.test(before)) continue;
      // Numéro de téléphone (+33…, +49…) ou collé à d'autres chiffres.
      if (/[+\d]\s?$/.test(before)) continue;
      // Le mot le plus proche décide : commande/téléphone… ou suivi/colis.
      const near = before.slice(-45);
      if (lastIndex(NOT_TRACKING, near) > lastIndex(TRACKING_WORD, near)) continue;
      const carrier = guessCarrier(n, sender, text);
      // Un numéro court sans transporteur identifié est trop ambigu.
      if (carrier === 'unknown' && n.length < 10) continue;
      out.push({ number: n, carrier, confidence: 1, explicit: EXPLICIT.test(near) });
    }
    return out;
  }

  // Point d'entrée : renvoie une liste dédoublonnée { number, carrier, url? }.
  // sender : nom/adresse de l'expéditeur et objet du mail, si connus.
  // Un mail n'est retenu que s'il parle réellement d'un envoi (FR, EN, DE, ES).
  // Les pubs et newsletters qui parlent de « colis » en général ne passent pas.
  const SHIPPING = new RegExp([
    'num[ée]ro (de |du )?(suivi|colis|tracking|d.exp[ée]dition)',
    'n[°o]\\s*(de suivi|du colis|de colis|colis|d.exp[ée]dition)',
    'suivi (de |du )?(votre|la|mon|ton) (colis|commande|envoi|livraison|paquet)',
    'suivre (votre|mon|le|ton) (colis|envoi|commande|paquet|livraison)',
    'votre (colis|commande|envoi|paquet|r[ée]exp[ée]dition|livraison)[^.\\n]{0,80}(exp[ée]di|en route|en cours|livr[ée]|disponible|pris en charge|achemin|arriv|remis|transit|d[ée]pos|impr[ée]vu|retard|part)',
    'chercher votre colis', 'votre colis n[°o]', '(a|ont) [ée]t[ée] (exp[ée]di|remis au transporteur)',
    'avons (effectu[ée]|proc[ée]d[ée] [àa]) l.exp[ée]dition', 'lettre de transport',
    'tracking (number|no\\b|#|id|code|link)', 'has (been )?(shipped|dispatched|delivered)', 'on (its|the) way',
    'out for delivery', 'track your (order|package|parcel|shipment)',
    'your (order|package|parcel|shipment)[^.\\n]{0,60}(shipped|dispatched|delivered|on the way|in transit|arriv)',
    'delivery (update|attempt|exception)', 'sendungsnummer', '(ihr|dein) (gls |dhl |dpd |ups |hermes )?paket', '(ihre|deine) sendung', 'sendungsverfolgung',
    'sendung verfolgen', 'paketnummer', 'voraussichtliche zustellung', 'paket ist unterwegs',
    'n[uú]mero de seguimiento', 'tu (pedido|paquete|env[ií]o)', 'numero di (tracciamento|spedizione)', 'la tua spedizione', 'il tuo (pacco|ordine)',
    '(je|uw|jouw) (pakket|zending)', 'track (&|and) trace',
  ].join('|'), 'i');
  // Mail promotionnel (désinscription + vocabulaire marketing) : seuls les liens de suivi
  // et les formats distinctifs comptent, jamais un numéro « générique ».
  const isShippingMail = (text, sender) => SHIPPING.test(sender + '\n' + text);

  // ---- Colis que l'utilisateur expédie lui-même ----
  // Vente sur n'importe quel site, envoi à un proche, dépôt en relais… Le mail est écrit pour
  // l'expéditeur : l'autre partie est « l'acheteur » ou « votre destinataire », vous avez vendu,
  // déposé ou expédié, on vous donne un bordereau d'envoi ou un délai pour expédier, une preuve
  // de dépôt. Formes précises seulement (possessifs, 2e personne) : un mail adressé au
  // destinataire (« remis au destinataire », « déposé chez un voisin ») ne doit jamais en faire partie.
  // Les retours ne sont pas visés : beaucoup de mails de livraison citent « votre étiquette retour ».
  const Q = "['’]";
  const OUTGOING = new RegExp([
    // Français
    `\\bvers l${Q}acheteu(?:r|se)\\b`, `\\b(?:envoy|exp[ée]di|livr|remis|transmis|communiqu|achemin)\\S* [àa] l${Q}acheteu(?:r|se)\\b`,
    `\\b(?:ton|ta|votre) acheteu(?:r|se)\\b`,
    `\\bl${Q}acheteu(?:r|se) (?:a (?:effectu|pay|confirm|re[çc]u|bien re[çc]u|r[ée]cup[ée]r|retir)|vient d|recevra|va recevoir)`,
    `\\ba achet[ée] (?:ton|ta|tes|votre|vos)\\b`,
    `\\b(?:livr[ée]e?|remise?|distribu[ée]e?) (?:[àa]|chez) (?:votre|ton) destinataire`,
    `\\b(?:votre|ton) destinataire (?:a |l${Q}a |vient |va |n${Q}a )`,
    `\\b(?:achemin[ée]e?|envoy[ée]e?|exp[ée]di[ée]e?|en route|part) vers (?:votre|ton) destinataire\\b`,
    `\\b(?:tu as|vous avez) (?:bien |d[ée]j[àa] )?vendu\\b`,
    `\\b(?:tu as|vous avez) (?:bien |d[ée]j[àa] )?(?:exp[ée]di[ée]|envoy[ée]|d[ée]pos[ée]|post[ée]) (?:(?:un|une|le|la|l${Q}|ton|ta|votre|ce|cet|cette|vos|tes)\\s?)?(?:colis|paquet|article|objet|envoi|lot)\\b`,
    `\\b(?:colis|paquet|article|objet|envoi|lot) que (?:tu as|vous avez) (?:d[ée]pos[ée]|exp[ée]di[ée]|envoy[ée]|post[ée]|vendu)`,
    `\\b(?:ton|ta|tes|votre|vos) (?:article|objet|annonce|lot)s? (?:s${Q}est |a [ée]t[ée] |est )?vendue?s?\\b`,
    `\\b(?:tu as|vous avez) re[çc]u (?:un |le |ton |votre )?paiement\\b`,
    `\\b(?:ton|votre) bordereau (?:d${Q}|de )(?:envoi|affranchissement|d[ée]p[ôo]t)`,
    `\\b(?:obten|obtien|imprim|t[ée]l[ée]charg|utilis)\\w* (?:un |le |ton |votre |l${Q})?(?:bordereau|[ée]tiquette) (?:d${Q}|de )(?:envoi|exp[ée]dition|affranchissement)`,
    `\\b(?:ton|votre|ta) [ée]tiquette (?:d${Q}|de )(?:envoi|affranchissement)`,
    `\\b(?:colis|article|objet|paquet|lot) [àa] (?:envoyer|exp[ée]dier|d[ée]poser|poster) avant\\b`,
    `\\b(?:envoyez|exp[ée]diez|d[ée]posez|postez)(?:-le|-la|-les)? (?:(?:le|votre|ce|cet|l${Q})\\s?(?:colis|paquet|article|objet|commande) )?(?:avant|d${Q}ici|sous \\d)`,
    `\\b(?:envoie|envoyez|exp[ée]die|exp[ée]diez|d[ée]pose|d[ée]posez|poste|postez|emballe|emballez)-(?:le|la|les)\\b`,
    `\\bd[ée]posez (?:votre|le) colis\\b`, `\\bemballez\\b`,
    // « Preuve de dépôt » seulement en objet ou annoncée : le bas des mails Chronopost reçus
    // parle aussi de « votre preuve de dépôt ».
    `\\bconfirmation (?:de |du )?d[ée]p[ôo]t\\b`, `(?:^|\\n)\\s*(?:preuve|justificatif|attestation|re[çc]u) (?:de |du )?d[ée]p[ôo]t\\b`,
    `\\b(?:fait office de|sert de|servira de|vaut|tient lieu de) (?:preuve|justificatif|re[çc]u) (?:de |d${Q}|du )(?:d[ée]p[ôo]t|envoi|exp[ée]dition)`,
    `\\bconfirmons le d[ée]p[ôo]t de (?:votre|ton) (?:colis|envoi|paquet)\\b`, `\\b(?:est|constitue) (?:votre|ta) preuve de d[ée]p[ôo]t\\b`, `\\bpris en compte (?:le|votre) d[ée]p[ôo]t\\b`,
    `\\bpour r[ée]aliser (?:votre|ton) envoi\\b`,
    `\\b(?:vient de confirmer|a confirm[ée]) (?:la )?(?:bonne )?r[ée]ception de (?:votre|ton) (?:colis|article|objet|envoi|paquet)`,
    `\\bmerci (?:d${Q}avoir|pour avoir) (?:d[ée]pos[ée]|exp[ée]di[ée]|envoy[ée])`,
    `\\b(?:qr ?code|code) (?:de )?d[ée]p[ôo]t\\b`,
    // English
    `\\b(?:to|toward|towards) (?:the|your) buyer\\b`, `\\byour buyer\\b`,
    `\\bthe buyer (?:has (?:paid|received|confirmed|picked|collected)|paid|received|confirmed|will (?:receive|get))`,
    `\\b(?:bought|purchased) your (?:item|listing|\\w+ listing)\\b`,
    `\\b(?:delivered|handed|given) to your recipient\\b`, `\\byour recipient (?:has|received|picked|collected|signed)\\b`,
    `\\byou(?:['’]ve| have)? (?:just )?sold\\b`, `\\byou made a sale\\b`, `\\byour (?:item|items|listing) (?:has |have )?sold\\b`,
    `\\byou(?:['’]ve| have)? (?:received|got|been sent) (?:a )?payment for\\b`, `\\byou(?:['’]ve| have)? (?:got|been) paid\\b`,
    `\\b(?:parcel|package|item|shipment) you (?:shipped|sent|dropped off|posted)\\b`,
    `\\byou(?:['’]ve| have)? (?:shipped|sent|dropped off|posted) (?:a|an|the|your|this) (?:parcel|package|item|shipment)\\b`,
    `\\b(?:print|download|buy|purchase) (?:your |the |a )?(?:shipping|postage) label\\b`, `\\byour (?:shipping|postage) label\\b`,
    `\\b(?:it['’]s|it is) time to ship\\b`,
    `\\bproof of (?:postage|drop[- ]?off|posting)\\b`, `\\bdrop[- ]?off (?:confirmation|receipt|code|qr)\\b`, `\\bthanks? (?:you )?for dropping off\\b`,
    // Deutsch
    `\\ban (?:den|deinen|ihren) k[äa]ufer\\b`, `\\b(?:dein|deinem|deinen|ihr|ihrem|ihren) (?:k[äa]ufer|empf[äa]nger)\\b`, `\\bder k[äa]ufer hat\\b`,
    `\\b(?:du hast|sie haben) [^.!?\\n]{0,40}\\b(?:verkauft|versendet|verschickt|eingeliefert)\\b`,
    `\\b(?:du hast|sie haben) (?:ein|das|dein|ihr) (?:paket|p[äa]ckchen|sendung) [^.!?\\n]{0,30}\\b(?:aufgegeben|abgegeben)\\b`,
    `\\b(?:dein|ihr) artikel (?:wurde|ist) verkauft\\b`, `\\bhat (?:deinen|ihren) artikel gekauft\\b`,
    `\\b(?:dein|ihr|deine|ihre) (?:versandetikett|paketmarke|versandlabel)\\b`, `\\beinlieferungs(?:beleg|best[äa]tigung|quittung)\\b`,
    `\\bbitte versende\\b`,
    // Español
    `\\b(?:a tu|a su|tu) comprador\\b`, `\\bel comprador (?:ha|ya)\\b`,
    `\\bhas (?:vendido|enviado|depositado)\\b`, `\\bvendiste\\b`, `\\bha comprado tu\\b`,
    `\\b(?:tu|su) etiqueta de env[ií]o\\b`, `\\bcomprobante de (?:env[ií]o|dep[óo]sito)\\b`, `\\ba tu destinatario\\b`,
    // Italiano
    `\\bil tuo acquirente\\b`, `\\bl${Q}acquirente ha\\b`, `\\bhai (?:venduto|spedito)\\b`, `\\bha acquistato il tuo\\b`,
    `\\b(?:la tua|la sua) etichetta di spedizione\\b`, `\\bricevuta di (?:spedizione|deposito)\\b`, `\\b(?:al|il) tuo destinatario\\b`,
    // Nederlands
    `\\bnaar de koper\\b`, `\\b(?:je|jouw|uw) koper\\b`, `\\bde koper heeft\\b`,
    `\\b(?:je hebt|u heeft) [^.!?\\n]{0,30}\\b(?:verkocht|verzonden|verstuurd)\\b`, `\\b(?:je|jouw|uw) verzendlabel\\b`, `\\b(?:je|jouw|uw) ontvanger\\b`,
    // Polski, português
    `\\bdo kupuj[ąa]cego\\b`, `\\bkupuj[ąa]cy (?:otrzyma|potwierdzi|odebra)`, `\\b(?:sprzeda|wys[łl]a|nada)[łl](?:e[śs]|a[śs])`, `\\bpotwierdzenie nadania\\b`,
    `\\b(?:seu|o seu) comprador\\b`, `\\bvoc[êe] vendeu\\b`, `\\bcomprova(?:tivo|nte) de envio\\b`,
  ].join('|'), 'i');
  // « À envoyer avant le : 28/12 » : en tête de ligne ou d'étiquette seulement (avec la majuscule),
  // pas « nous nous engageons à expédier avant le 20 ».
  const OUT_LABEL = /(?:^|[\s|:*•])À (?:envoyer|exp[ée]dier|d[ée]poser|poster) avant\b/;
  const isOutgoing = (text, sender = '') => {
    const all = sender + '\n' + text.replace(/\s+/g, ' ');
    return OUTGOING.test(all) || OUT_LABEL.test(all);
  };


  // ---- Date de livraison estimée écrite dans un mail ----
  // « Livraison prévue le jeudi 18 décembre », « entre le 17 et le 19 déc. »,
  // « Estimated delivery: Thu, Dec 18 », « Arriving tomorrow »… Renvoie
  // { date: 'AAAA-MM-JJ', to?: 'AAAA-MM-JJ' } ou null.
  const MONTHS = [
    ['janv', 'jan'], ['f[ée]v', 'feb'], ['mars', 'mar'], ['avr', 'apr'], ['mai', 'may'], ['juin', 'jun'],
    ['juil', 'jul'], ['ao[uû]', 'aug'], ['sept?', 'sep'], ['oct', 'oct'], ['nov', 'nov'], ['d[ée]c', 'dec'],
  ];
  const MONTH_RE = '(janv(?:ier)?|f[ée]v(?:rier)?|mars|avr(?:il)?|mai|juin|juil(?:let)?|ao[uû]t?|sept?(?:embre)?|oct(?:obre)?|nov(?:embre)?|d[ée]c(?:embre)?|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|j[äa]n(?:uar|ner)?|februar|m[äa]rz|juni|juli|okt(?:ober)?|dez(?:ember)?)\.?';
  // Mois allemands (« 18. Dezember ») en plus du français et de l'anglais.
  const MONTHS_DE = ['j[äa]n', 'feb', 'm[äa]r', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dez'];
  const monthIndex = (m) => MONTHS.findIndex(([fr, en], i) => new RegExp('^(' + fr + '|' + en + '|' + MONTHS_DE[i] + ')', 'i').test(m));
  // « 1 bis 3 Werktage », « sous 2 à 4 jours ouvrés », « 3-5 business days » : jours ouvrés ajoutés à la date du mail.
  const WORKDAYS = /^\W{0,6}(?:sous |dans |en |within |in )?(\d{1,2})\s*(?:bis|à|a|-|–|to|y)\s*(\d{1,2})\s*(?:werktagen?|arbeitstagen?|jours? ouvr[ée]s?|business days|working days|d[ií]as h[áa]biles)/i;
  function addWorkdays(ref, n) {
    const d = new Date(ref.getTime());
    while (n > 0) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) n--; }
    return isoDay(d.getFullYear(), d.getMonth(), d.getDate());
  }
  const ETA_TRIGGER = /(livraison (?:pr[ée]vue|estim[ée]e|pr[ée]visionnelle)|date (?:de livraison |d['’]arriv[ée]e )?(?:pr[ée]vue|estim[ée]e)|arriv[ée]e (?:pr[ée]vue|estim[ée]e)|(?:sera|devrait [êe]tre|vous sera) (?:livr[ée]e?s?|distribu[ée]e?)|devrait (?:arriver|vous parvenir)|livr[ée]e?s? (?:entre|d'ici|avant|le)|arrive(?:ra)?|estimated (?:delivery|arrival)|expected (?:delivery|arrival|by|on)|scheduled (?:delivery|for)|delivery (?:date|estimate|expected|by)|arriving|arrives|will (?:be delivered|arrive)|get it by|expected to (?:be delivered|arrive)(?: on| by)?|delivery (?:is )?(?:planned|scheduled)(?: for| on)?|(?:planned|scheduled) delivery|livraison planifi[ée]e|voraussichtlich(?:e)?(?: zustellung)?(?: am)?|zustellung (?:ist )?(?:geplant|voraussichtlich)(?: am| f[üu]r)?|entrega (?:estimada|prevista))(?![a-zà-ÿ])/ig;
  // Créneau horaire après la date : « 18. Dezember, 09:30 - 11:15 », « entre 9h30 et 11h15 ».
  const TIME_WIN = /^[\s,;:–-]{0,4}(?:(?:entre|zwischen|between|de|von|from)\s+)?(\d{1,2})[:h.](\d{2})\s*(?:uhr\s*)?(?:-|–|et|à|a|bis|und|and|to)\s*(\d{1,2})[:h.](\d{2})/i;
  function withTime(res, rest = '') {
    const t = rest.match(TIME_WIN);
    if (res && t && +t[1] < 24 && +t[3] < 24 && +t[2] < 60 && +t[4] < 60 && t[1] + t[2] !== t[3] + t[4]) {
      res.time = [t[1].padStart(2, '0') + ':' + t[2], t[3].padStart(2, '0') + ':' + t[4]];
    }
    return res;
  }

  function isoDay(y, m, d) {
    const dt = new Date(Date.UTC(y, m, d));
    if (dt.getUTCMonth() !== m || dt.getUTCDate() !== d) return null;
    return dt.toISOString().slice(0, 10);
  }
  // Année absente : la date la plus proche de la date du mail (pas plus de 2 mois dans le passé).
  function withYear(m, d, y, ref) {
    if (y) return isoDay(y < 100 ? 2000 + y : y, m, d);
    const base = ref.getFullYear();
    for (const yy of [base, base + 1]) {
      const iso = isoDay(yy, m, d);
      if (iso && Date.parse(iso) > ref.getTime() - 60 * 864e5) return iso;
    }
    return null;
  }

  function estimateFrom(text = '', ref = new Date()) {
    const flat = text.replace(/\s+/g, ' ');
    const day = 864e5;
    const local = (n) => { const d = new Date(ref.getTime() + n * day); return isoDay(d.getFullYear(), d.getMonth(), d.getDate()); };
    for (const m of flat.matchAll(ETA_TRIGGER)) {
      const win = flat.slice(m.index + m[0].length, m.index + m[0].length + 70);
      let r;
      if ((r = win.match(/^\W{0,6}(aujourd['’]hui|today|heute|hoy)\b/i))) return withTime({ date: local(0) }, win.slice(r[0].length));
      if ((r = win.match(/^\W{0,6}(demain|tomorrow|morgen|ma[ñn]ana)\b/i))) return withTime({ date: local(1) }, win.slice(r[0].length));
      // 17 et 19 décembre / 17-19 déc. / 17 au 19 décembre 2026
      if ((r = win.match(WORKDAYS)) && +r[1] <= +r[2] && +r[2] < 15) return { date: addWorkdays(ref, +r[1]), to: addWorkdays(ref, +r[2]) };
      if ((r = win.match(new RegExp('^\\D{0,30}?\\b(\\d{1,2})(?:er|\\.)?\\s*(?:et le|et|au|bis(?: zum)?|-|–|à)\\s*(?:le )?(\\d{1,2})(?:er|\\.)?\\s+' + MONTH_RE + '(?:\\s+(\\d{4}))?', 'i')))) {
        const mi = monthIndex(r[3]); const y = r[4] && +r[4];
        const a = withYear(mi, +r[1], y, ref), b = withYear(mi, +r[2], y, ref);
        if (a && b) return { date: a, to: b };
      }
      // Dec 17 - Dec 19 / December 17–19
      if ((r = win.match(new RegExp('^\\D{0,30}?\\b' + MONTH_RE + '\\s+(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:-|–|and|to)\\s*(?:' + MONTH_RE + '\\s+)?(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?', 'i')))) {
        const m1 = monthIndex(r[1]); const m2 = r[3] ? monthIndex(r[3]) : m1; const y = r[5] && +r[5];
        const a = withYear(m1, +r[2], y, ref), b = withYear(m2, +r[4], y, ref);
        if (a && b) return { date: a, to: b };
      }
      // 18 décembre 2026 / jeudi 18 déc.
      if ((r = win.match(new RegExp('^\\D{0,30}?\\b(\\d{1,2})(?:er|st|nd|rd|th|\\.)?\\s+' + MONTH_RE + '(?:\\s+(\\d{4}))?', 'i')))) {
        const iso = withYear(monthIndex(r[2]), +r[1], r[3] && +r[3], ref);
        if (iso) return withTime({ date: iso }, win.slice(r[0].length));
      }
      // Thursday, December 18, 2026 / Dec 18
      if ((r = win.match(new RegExp('^\\D{0,30}?\\b' + MONTH_RE + '\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?', 'i')))) {
        const iso = withYear(monthIndex(r[1]), +r[2], r[3] && +r[3], ref);
        if (iso) return withTime({ date: iso }, win.slice(r[0].length));
      }
      // 18/12/2026, 18.12.
      if ((r = win.match(/^\D{0,30}?\b(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?\b/))) {
        const iso = withYear(+r[2] - 1, +r[1], r[3] && +r[3], ref);
        if (iso) return withTime({ date: iso }, win.slice(r[0].length));
      }
    }
    return null;
  }

  function detect({ text = '', links = [], sender = '', mail = false, date = null, html = '', cids = {} }) {
    const found = detectNumbers({ text, links, sender, mail, date });
    // Code de retrait, QR code, délai : rattachés aux colis du même mail.
    const extra = globalThis.Codes ? Codes.extract({ text, html, cids, date, numbers: found.map(f => f.number) }) : {};
    const { deposit, ...codes } = extra;
    // Colis que vous expédiez (vente, envoi, QR code de dépôt) : rien n'est créé. Ses numéros
    // sont renvoyés marqués « outgoing », pour retirer la carte qu'un autre mail du même envoi
    // aurait déjà créée et ne plus jamais la recréer.
    // Une page analysée à la demande n'est pas concernée, sauf un QR code de dépôt.
    if (deposit || (mail && isOutgoing(text, sender))) {
      return mail ? found.map(f => ({ number: f.number, carrier: f.carrier, outgoing: true })) : [];
    }
    if (found.length) {
      for (const f of found) Object.assign(f, codes);
      if (mail || html) {
        // Colis envoyé à un service de réexpédition (ColisExpat, Shipito…) : on le signale sur la carte.
        const forwarder = forwarderFrom(text);
        // Code postal de livraison écrit dans le mail : GLS, DPD… donnent plus de détails avec.
        const postal = recipientPostal(text);
        // GLS Allemagne : utile pour choisir le bon code chez 17TRACK.
        const de = /gls-pakete\.de/i.test(sender + ' ' + links.join(' '));
        // Même envoi repris par un autre transporteur dans le même mail (« remis à Colissimo
        // sous le numéro … ») : le second numéro est l'étape suivante du premier.
        // Liés seulement si les transporteurs diffèrent, ou si la phrase de reprise se trouve
        // entre les deux numéros (« A a été remis à Colissimo sous le numéro B »).
        const up = text.toUpperCase();
        const legs = found.length === 2 && HANDOVER.test(text)
          ? [...found].sort((a, b) => up.indexOf(a.number) - up.indexOf(b.number)) : null;
        if (legs && legs[0].carrier === legs[1].carrier) {
          const between = text.slice(up.indexOf(legs[0].number) + legs[0].number.length, up.indexOf(legs[1].number));
          if (!HANDOVER.test(between)) legs.length = 0;
        }
        const agentShop = agentShopFrom(sender);
        for (const f of found) {
          if (agentShop) f.agentShop = agentShop;
          if (forwarder) f.forwarder = forwarder;
          if (postal) f.postal = postal;
          if (de && f.carrier === 'gls') f.region = 'de';
        }
        // L'étape précédente d'abord : elle doit exister quand la suivante est enregistrée.
        if (legs?.length === 2 && up.indexOf(legs[0].number) >= 0) { legs[1].prevNumber = legs[0].number; found.splice(0, 2, ...legs); }
      }
      // Date du mail : affichée tant que le transporteur n'a rien dit, et sert à reconnaître
      // un vieil envoi retrouvé dans la boîte.
      const at = date ? Date.parse(date) : NaN;
      if (mail && Number.isFinite(at)) for (const f of found) f.mailAt = at;
      // Références de la boutique citées à côté du vrai numéro : jamais de carte pour elles.
      return [...found, ...(found.refs || []).map(number => ({ number, carrier: 'unknown', ref: true }))];
    }
    // Pas de numéro : un code à rattacher plus tard au colis en attente.
    const carrier = carrierFromHints(sender + '\n' + text, true) || carrierFromHints(links.map(l => { try { return new URL(l).hostname; } catch { return ''; } }).join(' '), true) || 'unknown';
    if (codes.code && (mail || html) && isShippingMail(text, sender)) return [{ number: '', carrier, codeOnly: true, ...codes }];
    return [];
  }

  // Commande ou réexpédition pas encore partie (« en cours de préparation », « sera expédiée »,
  // « commande confirmée ») : le « Colis n° » d'une boutique ou d'un réexpéditeur est alors sa
  // référence interne, pas un numéro de transporteur. Ne vaut pas pour les mails des transporteurs.
  const NOT_SHIPPED = new RegExp([
    'en cours de pr[ée]paration', 'est en (cours de )?pr[ée]paration', 'en attente d.exp[ée]dition',
    '(sera|seront|va [êe]tre|vont [êe]tre) (bient[ôo]t |prochainement |rapidement )?(exp[ée]di|envoy|r[ée]exp[ée]di)',
    'proc[ée]der [àa] (sa|la|leur) pr[ée]paration', 'pr[ée]parons (votre|ton) (colis|commande|envoi)',
    'commande (a [ée]t[ée] |est )?(bien )?(confirm[ée]e|valid[ée]e|enregistr[ée]e|re[çc]ue)', 'demande de r[ée]exp[ée]dition[^.\\n]{0,40}valid[ée]e',
    'being prepared', 'preparing your (order|package|parcel|shipment)', '(will|\'ll) (be )?(ship|dispatch|send)',
    'order (has been |is )?(confirmed|received|placed)', 'thank(s| you) for your (order|purchase)',
    'wird (gerade )?(vorbereitet|bearbeitet)', 'bestellbest[äa]tigung', '(wird|werden) (in k[üu]rze |bald )?versendet',
    'en preparaci[óo]n', 'ser[áa]n? enviad', 'pedido (ha sido )?confirmado', 'in preparazione', '(verr[àa]|saranno) spedit',
    'ordine ([èe] stato )?confermato', 'wordt (voorbereid|verwerkt)', 'bestelbevestiging',
  ].join('|'), 'i');
  // … sauf si le mail dit que c'est parti.
  const SHIPPED = new RegExp([
    '(a|ont|avons) (bien )?[ée]t[ée] (exp[ée]di|r[ée]exp[ée]di|remis|envoy|confi|pris en charge)',
    'est (parti|en route|en chemin|exp[ée]di|en transit)', 'vient d.[êe]tre (exp[ée]di|remis|envoy|confi|d[ée]pos)',
    'avons (effectu[ée]|proc[ée]d[ée] [àa]) l.(exp[ée]dition|envoi)', 'r[ée]exp[ée]dition a [ée]t[ée] (r[ée]alis|effectu)',
    'en cours (de livraison|d.acheminement)', 'has (been )?(shipped|dispatched|sent)', '(is|are) on (its|their|the) way',
    'wurde (versendet|versandt|verschickt|übergeben)', 'ist unterwegs', 'ha sido enviad', '[èe] stato spedit', 'is verzonden',
  ].join('|'), 'i');
  const notShippedYet = (text, sender) => NOT_SHIPPED.test(sender + '\n' + text) && !SHIPPED.test(sender + '\n' + text);

  // Numéros précédés de « colis », « suivi »… qui n'ont pas été retenus dans ce mail. Si le mail
  // donne par ailleurs un vrai numéro de suivi (lien du transporteur, format reconnu), ce sont
  // des références de la boutique (« Colis n° : 18257261 » chez un réexpéditeur).
  function referenceNumbers(text, kept) {
    const out = new Set();
    const upper = text.toUpperCase();
    GENERIC.lastIndex = 0;
    let m;
    while ((m = GENERIC.exec(upper))) {
      const n = m[0];
      if (!/\d{6}/.test(n) || /^(?:19|20)\d{6}$/.test(n)) continue;
      const before = text.slice(Math.max(0, m.index - 45), m.index);
      if (!KEYWORD.test(before) || /[+\d]\s?$/.test(before) || EXPLICIT.test(before.slice(-30))) continue;
      if (kept.some(k => k.number === n || k.number.includes(n) || n.includes(k.number))) continue;
      out.add(n);
    }
    return [...out];
  }

  function detectNumbers({ text = '', links = [], sender = '', mail = false, date = null }) {
    if (mail && !isShippingMail(text, sender)) return [];
    const promo = mail && /(se d[ée]sabonner|d[ée]sinscri|unsubscribe)/i.test(text) && /(code promo|soldes|black friday|r[ée]duction|offre|astuces|d[ée]couvrez|newsletter|\d+\s?%)/i.test(text);
    let all = [...fromLinks(links), ...fromText(text, sender)];
    if (promo) all = all.filter(c => c.confidence >= 2);
    // Pas encore expédié, et le mail ne vient pas d'un transporteur : seuls les liens de suivi
    // et les formats propres à un transporteur comptent.
    // Un numéro présenté comme « N° de suivi » reste.
    if (mail && !carrierFromHints(sender, true) && notShippedYet(text, sender)) all = all.filter(c => c.confidence >= 2 || c.explicit);
    const best = new Map();
    for (const c of all) {
      // Le transporteur de l'expéditeur prime sur une supposition.
      if (c.confidence === 1 || c.carrier === 'unknown') {
        const s = sender && carrierFromHints(sender, true);
        if (s && !strongCarrier(c.number)) c.carrier = s;
      }
      const prev = best.get(c.number);
      if (!prev || c.confidence > prev.confidence) best.set(c.number, c);
      else if (c.explicit) prev.explicit = true;
    }
    // Un numéro contenu dans un autre plus long est un faux positif.
    const list = [...best.values()].filter(plausible);
    const kept = list.filter(a => !list.some(b => b !== a && b.number.length > a.number.length && b.number.includes(a.number)));
    if (mail && kept.length) {
      const eta = estimateFrom(text, date ? new Date(date) : new Date());
      if (eta) for (const k of kept) k.estimate = eta;
    }
    for (const k of kept) delete k.explicit;
    // Références de la boutique, seulement si ce mail donne un vrai numéro de suivi.
    kept.refs = mail && kept.some(k => k.confidence >= 2) ? referenceNumbers(text, kept) : [];
    return kept;
  }

  // ---- Étapes d'un même envoi ----
  // Mots qui annoncent un changement de transporteur : « last mile », « remis à Colissimo »,
  // « handed over to GLS », « an DHL übergeben », « nouveau numéro de suivi »…
  const HANDOVER = /(last[ -]?mile|derni[eè]r[e]? kilom[eè]tre|handed over to|transferred to|tendered to|delivered to (?:the )?(?:local|destination) (?:carrier|courier)|remis[e]? (?:à|au|aux) (?:la |l['’])?(?:transporteur|poste|colissimo|chronopost|gls|dpd|dhl|ups|mondial|relais|colis)|confi[ée]e? (?:à|au) (?:la |l['’])?(?:transporteur|poste|colissimo|chronopost|gls|dpd|dhl|ups)|transmis (?:à|au) (?:la |l['’])?(?:transporteur|poste)|[üu]bergeben an|new tracking (?:number|no)|nouveau num[ée]ro|neue sendungsnummer|local (?:carrier|courier) tracking|tracking number (?:of|from) (?:the )?(?:local|destination|partner))/i;
  // Numéro du transporteur suivant cité dans un événement de suivi (autre que le colis lui-même).
  function handoverNumbers(text = '', own = '') {
    if (!HANDOVER.test(text)) return [];
    const ownN = String(own).toUpperCase();
    return detectNumbers({ text, mail: false })
      .filter(f => f.number !== ownN && !ownN.includes(f.number) && !f.number.includes(ownN));
  }

  // Services de réexpédition : le colis est livré chez eux, puis réexpédié avec un autre numéro.
  const FORWARDERS = [
    [/colis ?expat/i, 'ColisExpat'], [/shipito/i, 'Shipito'], [/\bmyus\b/i, 'MyUS'], [/stackry/i, 'Stackry'],
    [/planet ?express/i, 'Planet Express'], [/forward2me/i, 'Forward2me'], [/parcel ?forwarding/i, 'Parcel Forwarding'],
    [/\bshopandship|shop and ship/i, 'Shop and Ship'], [/\bmeest\b/i, 'Meest'], [/\bpaquetexpress|eshopex/i, 'Eshopex'],
  ];
  // Cherché seulement près du destinataire (« Empfänger », « Destinataire », « Ship to »…).
  const RECIPIENT = /(empf[äa]nger|zustelladresse|lieferadresse|destinataire|adresse de livraison|livr[ée]e? (?:à|chez)|recipient|ship(?:ping)? to|deliver(?:y|ed)? to|delivery address|destinatario|direcci[óo]n de entrega|indirizzo di consegna|ontvanger|afleveradres|odbiorca|adres dostawy)/gi;
  function nearRecipient(text, size, fn) {
    const flat = text.replace(/\s+/g, ' ');
    const re = new RegExp(RECIPIENT.source, 'gi');
    let m;
    while ((m = re.exec(flat))) {
      const hit = fn(flat.slice(m.index, m.index + size));
      if (hit) return hit;
    }
    return '';
  }
  function forwarderFrom(text = '') {
    return nearRecipient(text, 180, (win) => (FORWARDERS.find(([r]) => r.test(win)) || [])[1]);
  }
  // Code postal du destinataire : « …, 46284 DORSTEN », « 75011 Paris », « 1012 AB Amsterdam ».
  // 4 ou 5 chiffres isolés, suivis d'une ville (un numéro client à 7 chiffres ne compte pas).
  function recipientPostal(text = '') {
    return nearRecipient(text, 220, (win) => {
      const m = win.slice(8).match(/(?<![\d.,:/-])(?:[A-Z]{1,2}-)?(\d{5}|\d{4}(?: ?[A-Z]{2}(?![a-z]))?)(?![\d.,:/-])\s*,?\s+(?!(?:jours?|days?|tage|stück|colis|parcels?|pakete?|kg|g|cm|mm|€|eur)\b)\p{Lu}[\p{L}'’ -]{1,30}/u);
      return m ? m[1].replace(/\s/g, '') : '';
    });
  }

  // Noms qui ne disent rien du colis : « GLS Paket », « Votre colis », « Chronopost Pickup »,
  // « DPD France », « no-reply ». Un nom est générique s'il ne reste rien une fois retirés
  // le transporteur et ces mots courants.
  const CARRIER_WORDS = /\b(?:la poste|poste|colissimo|lettre suivie|chronopost|ups|dhl|fedex|gls|general logistics systems|dpd|mondial ?relay|colis ?priv[ée]|relais ?colis|amazon logistics|usps|royal ?mail|cainiao|postnl|bpost|imx|hermes|evri|inpost|correos|budbee)\b/gi;
  const FILLER = /(?:^|[^\p{L}\p{N}])(?:paket|pakete|paketdienst|paketshop|packstation|sendung|sendungen|package|packages|parcel|parcels|colis|envoi|envois|exp[ée]dition|exp[ée]ditions|livraison|livraisons|delivery|deliveries|shipment|shipments|shipping|tracking|track|trace|suivi|commande|commandes|order|orders|pickup|relais|point|locker|retrait|station|express|premium|business|international|worldwide|logistics|logistique|solutions|systems|service|services|client|clients|customer|care|support|team|[ée]quipe|kundenservice|info|infos|information|informations|notification|notifications|alert|alerts|update|updates|news|newsletter|mail|e-?mail|no-?reply|noreply|donotreply|do-not-reply|ne-?pas-?r[ée]pondre|nepasrepondre|gmbh|ltd|limited|sas|sa|bv|inc|llc|co|kg|ohg|your|votre|vos|ton|tes|mon|my|dein|deine|ihr|ihre|the|le|la|les|de|du|des|d|l|et|and|und|f[üu]r|for|en|in|france|fr|deutschland|germany|uk|gb|europe|eu|belgique|espa[ñn]a|italia|nederland)(?=$|[^\p{L}\p{N}])/giu;
  function isGenericLabel(label = '') {
    let rest = String(label).toLowerCase().replace(CARRIER_WORDS, ' ');
    for (let i = 0; i < 3; i++) rest = rest.replace(FILLER, ' ');
    return rest.replace(/[^\p{L}\p{N}]+/gu, '').length < 2;
  }
  // Intermédiaires qui expédient pour une boutique (« Versender Global-E »,
  // « Smart GL Logistics » pour Pokémon Center…). La vraie boutique est retrouvée ailleurs.
  // Comparés sans forme juridique ni pays : « Smart GL Logistics Limited », « Global-e UK Ltd ».
  const AGENTS = [
    [/^(?:global[\s-]?e|smart\s*gl(?:obal)?(?:\s*logistics)?)$/i, 'globale'],
    [/^(?:esw|e-?shop\s?world)$/i, 'esw'],
    [/^borderfree$/i, 'borderfree'],
  ];
  const LEGAL = /[\s,.]+(?:limited|ltd|gmbh|co|kg|ohg|b\.?v|s\.?a\.?s?|s\.?a\.?r\.?l|inc|llc|ag|plc|s\.?l|s\.?p\.?a|pty|logistics|logistik|uk|us|usa|eu|europe|ireland|deutschland|germany|france|&)\.?$/i;
  function bareName(label = '') {
    let n = String(label).trim();
    for (let i = 0; i < 6; i++) { const m = n.replace(LEGAL, '').trim(); if (m === n || !m) break; n = m; }
    return n;
  }
  // « Pokémon Center by Global-e » (objet ou expéditeur) : la boutique servie par l'intermédiaire.
  function agentShopFrom(sender = '') {
    const m = sender.match(/([^\n\-–|:]{2,40}?)\s+(?:by|via|par)\s+(global-?e|eshopworld|esw|borderfree)\b/i);
    if (!m) return null;
    const agent = agentOf(m[2]);
    const shop = m[1].replace(/^.*?(?:from|chez|bei)\s+/i, '').trim();
    return agent && shop && !isGenericLabel(shop) ? { agent, shop } : null;
  }
  const agentOf = (label = '') => (AGENTS.find(([re]) => re.test(bareName(label))) || [])[1] || null;

  // Nom affiché pour un colis : la boutique plutôt que le transporteur.
  // « La Poste-Colissimo » + « Votre colis FNAC a subi… » -> « FNAC ».
  // Renvoie '' si on ne trouve qu'un nom générique (« GLS Paket ») : la carte affiche alors le transporteur.
  function shopName(fromName = '', text = '') {
    const name = fromName.replace(/\s+(by|via|par)\s+.*$/i, '').trim();
    if (name && !carrierFromHints(name, true) && !/no-?reply|ne-?pas-?r[ée]pondre/i.test(name) && !isGenericLabel(name)) return name;
    const m = text.match(/[Vv]otre (?:colis|commande|envoi)\s*\*?\s*([A-Z0-9][\w&'’.-]*(?: [A-Z0-9][\w&'’.-]*){0,2})\s*\*?\s*(?:a |est |arrive|vous|sera|exp[ée]di)/);
    if (m && !/^(N°|NO|NUM)/i.test(m[1])) return m[1].trim();
    // Mail du transporteur : l'expéditeur du colis (« Versender Smart GL Logistics Limited »,
    // « Expéditeur FNAC », « Shipper: … »), plus parlant que « GLS Paket ».
    const v = text.match(/(?:^|\n)\s*\**\s*(?:Versender|Absender|Exp[ée]diteur|Shipper|Sender|Sent by|Remitente|Mittente|Afzender)\s*\**\s*[:：]?\s*\**\s*\n?\s*\**([A-Z0-9][^\n*]{1,50})/i);
    if (v) {
      const shop = v[1].replace(/\s*\(.*$/, '').replace(/[,;].*$/, '')
        .replace(/\s+(limited|ltd\.?|gmbh(?: & co\.? (?:kg|ohg))?|b\.?v\.?|s\.?a\.?s?\.?|s\.?a\.?r\.?l\.?|inc\.?|llc|ag|plc|s\.?l\.?|s\.?p\.?a\.?)$/i, '').trim();
      const hint = carrierFromHints(shop, true);
      if (shop.length >= 2 && !/^\d/.test(shop) && (!hint || hint !== carrierFromHints(name, true)) && !isGenericLabel(shop)) return shop;
    }
    return isGenericLabel(name) ? '' : name;
  }

  function trackingUrl(carrier, number, url) {
    if (url) return url;
    const c = CARRIERS[carrier] || CARRIERS.unknown;
    const link = c.url.replace('{n}', encodeURIComponent(number));
    // Pages de suivi en anglais quand l'interface est en anglais.
    if (globalThis.I18N?.lang === 'en') {
      return link.replace('t.17track.net/fr#', 't.17track.net/en#').replace('loc=fr_FR', 'loc=en_GB')
        .replace('dhl.com/fr-fr/home/suivi.html', 'dhl.com/gb-en/home/tracking.html').replace('track.amazon.fr', 'track.amazon.com');
    }
    return link;
  }

  function carrierName(carrier) {
    if (!CARRIERS[carrier] || carrier === 'unknown') return globalThis.I18N ? I18N.t('carrier_unknown') : CARRIERS.unknown.name;
    return CARRIERS[carrier].name;
  }

  globalThis.Carriers = {
    estimateFrom, carrierFromHints, isGenericLabel, agentOf, handoverNumbers, forwarderFrom, recipientPostal,
    plausible, isShippingMail, isOutgoing, CARRIERS, detect, shopName, guessCarrier, trackingUrl, carrierName, looksLikeTracking };
})();
