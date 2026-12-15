const $ = (s) => document.querySelector(s);
let tab = 'active';
let openNumber = null;

const send = (msg) => ext.runtime.sendMessage(msg);

function relTime(ts) {
  if (!ts) return '';
  const diff = Date.now() - ts;
  const m = Math.round(diff / 60000);
  if (m < 1) return t('rel_now');
  if (m < 60) return t('rel_min', m);
  const h = Math.round(m / 60);
  if (h < 24) return t('rel_h', h);
  return t('rel_d', Math.round(h / 24));
}

let dateFmt, dateTimeFmt, dayFmt, timeFmt;
function makeFormats() {
  timeFmt = new Intl.DateTimeFormat(I18N.locale(), { hour: '2-digit', minute: '2-digit' });
  dayFmt = new Intl.DateTimeFormat(I18N.locale(), { weekday: 'short', day: 'numeric', month: 'short' });
  dateFmt = new Intl.DateTimeFormat(I18N.locale(), { day: 'numeric', month: 'short' });
  dateTimeFmt = new Intl.DateTimeFormat(I18N.locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

// « Arrive jeu. 18 déc. », « Arrive demain », « Arrive 17–19 déc. ».
function etaText(p) {
  const e = p.estimate;
  if (!e?.date || ['delivered', 'expired'].includes(p.status) || p.archived) return '';
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const at = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
  const from = at(e.date), to = e.to ? at(e.to) : null;
  const days = Math.round((from - today) / 864e5);
  if ((to || from) < today) return t('eta_late', dayFmt.format(to || from));
  if (to && to > from) {
    const same = from.getMonth() === to.getMonth();
    return t('eta_range', same ? String(from.getDate()) : dateFmt.format(from), dateFmt.format(to));
  }
  const base = days <= 0 ? t('eta_today') : days === 1 ? t('eta_tomorrow') : t('eta_on', dayFmt.format(from));
  // Créneau horaire annoncé (« 9h30–11h15 »).
  return e.time?.length === 2 ? `${base}, ${hm(e.time[0])}–${hm(e.time[1])}` : base;
}
// « 09:30 » -> « 9h30 » en français, « 9:30 » en anglais.
function hm(v) {
  const [h, m] = String(v).split(':');
  return I18N.lang === 'fr' ? `${+h}h${m}` : `${+h}:${m}`;
}

// Coin de la carte : depuis quand on n'a pas eu de nouvelles (« il y a 3 h », « hier »), pour
// ne pas confondre avec la date d'arrivée. Colis terminé : le jour de sa dernière étape.
function freshness(p) {
  const last = Date.parse(p.lastEvent?.time || '');
  // Sans nouvelle du transporteur : la date du mail (un vieil envoi retrouvé dans la boîte
  // n'est pas « il y a 5 min »), sinon le moment où le colis a été ajouté.
  const at = Number.isFinite(last) ? last : (p.mailAt || p.addedAt || Date.now());
  const title = t(Number.isFinite(last) ? 'last_news' : p.mailAt ? 'mail_on' : 'added_on', dateTimeFmt.format(at));
  if (isDone(p)) return [dateFmt.format(at), title];
  // Une heure dans le futur vient d'un fuseau mal indiqué par le transporteur : « à l'instant ».
  const diff = Math.max(0, Date.now() - at);
  const rtf = new Intl.RelativeTimeFormat(I18N.locale(), { numeric: 'auto', style: 'short' });
  const day = (v) => { const d = new Date(v); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const days = Math.round((day(Date.now()) - day(Math.min(at, Date.now()))) / 864e5);
  // Événement daté d'un jour sans heure (Colis Privé) : « aujourd'hui », « hier »…
  const text = p.lastEvent?.day && Number.isFinite(last) ? (days < 30 ? rtf.format(-days, 'day') : dateFmt.format(at))
    : diff < 60e3 ? t('just_now')
    : diff < 3600e3 ? rtf.format(-Math.round(diff / 60e3), 'minute')
    : diff < 864e5 ? rtf.format(-Math.round(diff / 3600e3), 'hour')
    : days < 30 ? rtf.format(-days, 'day')
    : dateFmt.format(at);
  return [text, title];
}


let noticeTimer = null;
function notice(text, isError = false, action = '', onAction = null) {
  const el = $('#notice');
  el.textContent = text;
  el.classList.toggle('error', isError);
  el.hidden = !text;
  clearTimeout(noticeTimer);
  if (text && action && onAction) {
    const b = document.createElement('button');
    b.className = 'undo';
    b.textContent = action;
    b.addEventListener('click', onAction, { once: true });
    el.append(b);
    noticeTimer = setTimeout(() => { if (el.contains(b)) notice(''); }, 8000);
  }
}

function isDone(p) { return p.archived || p.status === 'delivered' || p.status === 'dropped'; }

function sortKey(p) {
  return Date.parse(p.lastEvent?.time || '') || p.mailAt || p.addedAt;
}

// Logos : icône officielle du site de chaque transporteur (service d'icônes de Google, qui
// ne reçoit que le nom du site). Si le site n'a pas de vraie icône (image par défaut de
// 16 px renvoyée), on garde les initiales.
const LOGO_SITES = {
  laposte: 'laposte.fr', chronopost: 'chronopost.fr', mondialrelay: 'mondialrelay.fr', gls: 'gls-group.eu',
  colisprive: 'colisprive.fr', relaiscolis: 'relaiscolis.com', amazon: 'amazon.fr', royalmail: 'royalmail.com',
  postnl: 'postnl.nl', cainiao: 'cainiao.com', bpost: 'bpost.be', ups: 'ups.com', dhl: 'dhl.de',
  fedex: 'fedex.com', dpd: 'dpd.fr', usps: 'usps.com', globale: 'global-e.com', imx: 'imxpostal.fr',
};
// Sites dont la vraie icône ne fait que 16 px (ailleurs, 16 px = image par défaut de Google).
const SMALL_OK = ['relaiscolis', 'bpost'];
// Logos sans fond, à texte sombre : posés sur une pastille claire en mode sombre.
const PLATE = ['fedex'];
// Logo officiel publié par le transporteur lui-même, sans fond, quand son icône de site
// en a un (celle d'UPS est un bouclier sur un carré blanc).
const LOGO_URLS = { ups: 'https://www.ups.com/webassets/icons/logo.svg' };
// Le service d'icônes de Google garde une icône par adresse, et il lui arrive de ne plus en avoir
// pour l'une (« colisprive.fr ») alors qu'une autre marche (« https://www.colisprive.fr ») :
// on essaie ces adresses dans l'ordre, en commençant par celle qui a marché la dernière fois.
const faviconUrls = (site) => [
  `https://www.google.com/s2/favicons?domain_url=${encodeURIComponent('https://www.' + site)}&sz=64`,
  `https://www.google.com/s2/favicons?domain=${site}&sz=64`,
  `https://www.google.com/s2/favicons?domain_url=${encodeURIComponent('https://' + site)}&sz=64`,
];
const logoCache = new Map();
const logoOrder = new Map();
const LOGO_PREF = 'sillage.logo.';
function carrierLogo(el, carrier, attempt = 0) {
  const direct = LOGO_URLS[carrier];
  const site = direct || LOGO_SITES[carrier];
  if (!site) return;
  const known = logoCache.get(site);
  if (known === false) return;
  // Adresse qui a marché la dernière fois d'abord (retenue d'une ouverture à l'autre).
  if (!logoOrder.has(site)) {
    let urls = direct ? [direct] : faviconUrls(site);
    const pref = Number(localStorage.getItem(LOGO_PREF + site));
    if (!direct && pref > 0 && pref < urls.length) urls = [urls[pref], ...urls.filter((_, i) => i !== pref)];
    logoOrder.set(site, urls);
  }
  const urls = logoOrder.get(site);
  const src = typeof known === 'string' ? known : urls[attempt];
  if (!src) { logoCache.set(site, false); return; }
  const img = new Image();
  img.alt = '';
  img.decoding = 'async';
  const next = () => {
    if (typeof known === 'string') { logoCache.delete(site); carrierLogo(el, carrier, 0); return; }
    if (direct) { delete LOGO_URLS[carrier]; carrierLogo(el, carrier, 0); return; }
    carrierLogo(el, carrier, attempt + 1);
  };
  img.onload = () => {
    // Image par défaut de Google (16 px) : pas de vraie icône à cette adresse, on essaie la suivante.
    if (!direct && img.naturalWidth < 32 && !SMALL_OK.includes(carrier)) { next(); return; }
    logoCache.set(site, src);
    if (!direct) {
      const index = faviconUrls(site).indexOf(src);
      try { if (index >= 0) localStorage.setItem(LOGO_PREF + site, String(index)); } catch { /* sans importance */ }
    }
    el.replaceChildren(img);
    el.classList.add('logo-site');
    if (PLATE.includes(carrier)) el.classList.add('plate');
    if (direct) el.classList.add('vector');
  };
  img.onerror = next;
  img.src = src;
}

const MONO = {
  laposte: 'LP', chronopost: 'CH', ups: 'UPS', dhl: 'DHL', fedex: 'FX', gls: 'GLS', dpd: 'DPD',
  mondialrelay: 'MR', colisprive: 'CP', relaiscolis: 'RC', amazon: 'AMZ', usps: 'US', royalmail: 'RM',
  cainiao: 'CN', postnl: 'NL', imx: 'IMX', globale: 'GE', bpost: 'BP', unknown: '?',
};


// Plusieurs colis de la même boutique chez le même transporteur : un seul en-tête, une ligne par colis.
const groupKey = (p) => [Store.displayName(p).toLowerCase(), p.carrier, isDone(p) ? '' : (p.forwarder || '')].join('|');
let fitObserver = null;
async function render() {
  const [packages, settings, lastSync] = await Promise.all([
    Store.getPackages(), Store.getSettings(), Store.get('lastSync', null),
  ]);
  // Les étapes déjà reprises par un autre transporteur sont masquées : une carte par envoi.
  const all = Object.values(packages).filter(p => !p.mergedInto);
  const active = all.filter(p => !isDone(p));
  const done = all.filter(isDone);
  $('#count-active').textContent = active.length || '';
  $('#count-done').textContent = done.length || '';

  const headline = $('#headline');
  headline.replaceChildren();
  // Les dépôts à faire ne sont pas « en chemin » : ils ont leur propre mention.
  const moving = active.filter(p => !p.deposit).length;
  if (moving) {
    const em = document.createElement('em');
    em.textContent = moving;
    headline.append(em, t('head_count', moving));
  } else {
    headline.textContent = t('head_none');
  }
  const pickup = active.filter(p => p.status === 'pickup').length;
  const today = active.filter(p => p.status === 'out').length;
  const meta = [];
  const strong = (t) => { const b = document.createElement('b'); b.textContent = t; return b; };
  if (today) meta.push(strong(t('meta_today', today)));
  if (pickup) meta.push(strong(t('meta_pickup', pickup)));
  const todrop = active.filter(p => p.status === 'todrop').length;
  if (todrop) meta.push(strong(t('meta_todrop', todrop)));
  if (lastSync) meta.push(t('meta_updated', relTime(lastSync.at)));
  $('#sync-meta').replaceChildren(...meta.flatMap((m, i) => i ? [' · ', m] : [m]));

  const items = (tab === 'active' ? active : done).sort((a, b) => sortKey(b) - sortKey(a));
  const groups = new Map();
  for (const p of items) {
    const k = groupKey(p);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p);
  }
  // Un groupe prend la place de son colis le plus haut dans la liste.
  $('#list').replaceChildren(...[...groups.values()].map(members => members.length > 1
    ? group(members, settings, packages) : row(members[0], settings, packages)));
  translateVisible(packages);
  // Un lieu écrasé à 1 ou 2 lettres n'apporte rien : on le masque (il reste en info-bulle).
  const fitWhere = () => document.querySelectorAll('#list .where:not([hidden])').forEach(w => {
    const row = w.closest('.chip-row').getBoundingClientRect(), r = w.getBoundingClientRect();
    if (Math.min(row.right, r.right) - r.left >= 44) return;
    w.hidden = true;
    // Plus de place à côté de la puce (date limite, date estimée) : le lieu passe sur la
    // ligne du dessous si elle est libre, sinon il reste en info-bulle.
    const sub = w.closest('.pkg-body')?.querySelector('.pkg-sub');
    if (sub && sub.hidden) { sub.textContent = w.textContent; sub.hidden = false; }
    else w.closest('.chip-row').title = w.textContent;
  });
  fitWhere(); document.fonts?.ready.then(fitWhere);
  // La police de marque arrive parfois juste après : on revérifie quand une ligne change de taille.
  fitObserver?.disconnect();
  fitObserver = new ResizeObserver(fitWhere);
  document.querySelectorAll('#list .where:not([hidden])').forEach(w => fitObserver.observe(w));

  const empty = $('#empty');
  empty.hidden = items.length > 0;
  const action = $('#empty-action');
  action.hidden = true;
  if (!items.length) {
    if (tab === 'done') {
      $('#empty-title').textContent = t('empty_done_t');
      $('#empty-text').textContent = t('empty_done');
    } else if (settings.gmailSession || settings.gmailEnabled) {
      $('#empty-title').textContent = t('empty_gmail_t');
      $('#empty-text').textContent = t('empty_gmail');
    } else {
      $('#empty-title').textContent = t('empty_new_t');
      $('#empty-text').textContent = t('empty_new');
      action.textContent = t('open_settings');
      action.hidden = false;
      action.onclick = () => ext.runtime.openOptionsPage();
    }
  }

  if (lastSync?.errors?.length && !document.querySelector('#notice .undo')) notice(lastSync.errors.join(' · '), true);
}

// Statut suivi automatiquement : La Poste, Chronopost, GLS, DHL, Mondial Relay, Colis Privé,
// Relais Colis et Cainiao sans clé ; les autres avec une clé 17TRACK ; Global-e quand on ouvre sa page.
const DIRECT = ['laposte', 'chronopost', 'gls', 'dhl', 'mondialrelay', 'colisprive', 'relaiscolis', 'cainiao', 'globale'];
function canTrack(p, settings) {
  return DIRECT.includes(p.carrier) || !!settings.trackApiKey;
}
// Statut lu seulement sur la page du transporteur : Global-e, et Mondial Relay sans code postal.
function pageOnly(p, settings) {
  if (settings.trackApiKey) return false;
  return p.carrier === 'globale' || (p.carrier === 'mondialrelay' && !settings.postalCode && !p.postal);
}

// Colis livré dans un point relais et récupéré : « Retiré » plutôt que « Livré ».
const PICKUP_WORDS = /point relais|relais colis|relay|pickup point|parcel ?shop|access point|disponible|[àa] retirer|retrait|locker|consigne|ready for pick|available for pick/i;
function pickupEvent(p) {
  return (p.events || []).find(e => PICKUP_WORDS.test(e.text || '')) || null;
}
const isLocker = (p) => Store.isLocker(p);

// Nom du relais écrit dans un événement : « Disponible au Pickup Station : TABAC X »,
// « Delivered to UPS Access Point™ - SHOP Y », « Livré au point relais PRESSING Z ».
function relayFromEvents(p) {
  for (const e of [p.lastEvent, ...(p.events || [])]) {
    const m = (e?.text || '').match(/(?:point relais|relais|pickup point|pickup station|access point(?:™)?|parcel ?shop|locker|consigne|bureau de poste)\s*(?::|-|–|\(|\bde\b|\bdu\b)?\s*([A-Z0-9][^.,;()\n]{2,60})/i);
    if (m && /[A-Z]{2}/.test(m[1]) && !/^(le|la|les|du|de|the|your|votre)\b/i.test(m[1])) return m[1].trim();
  }
  return '';
}
function collected(p) {
  return p.status === 'delivered' && Store.wasPickup(p);
}

// Erreurs des services de suivi, souvent en anglais : on affiche une phrase claire (le texte d'origine reste en info-bulle).
const ERROR_KINDS = ['postal', 'carrier', 'invalid', 'quota', 'key', 'network'];
function errorText(p) {
  const kind = ERROR_KINDS.includes(p.errorCode) ? p.errorCode : 'other';
  return kind === 'postal' ? t('err_postal') : t('err17_' + kind, Carriers.carrierName(p.carrier));
}

function statusLabel(p, st, settings) {
  if (collected(p)) return t('st_collected');
  if (p.status === 'pickup' && isLocker(p)) return t('st_pickup_locker');
  if (p.status !== 'unknown') return t('st_' + p.status);
  if (pageOnly(p, settings)) return t('lbl_open_page');
  if (p.errorCode === 'postal') return t('lbl_postal');
  if (p.errorCode === 'carrier') return t('lbl_carrier');
  if (p.error) return t('lbl_unavailable');
  if (p.pending17) return t('lbl_pending');
  return canTrack(p, settings) ? t('st_unknown') : t('lbl_see_carrier');
}

// Événement qui ne dit rien de plus que le statut affiché : « Votre colis est livré. »,
// « Livraison effectuée », « In transit »… On le reconnaît à son sens, pas au mot près.
const STATUS_WORDS = [
  ['delivered', /livr[ée]|livraison effectu|remis au destinataire|delivered|zugestellt/i],
  ['out', /en cours de livraison|en distribution|avec (le|notre) livreur|out for delivery/i],
  ['pickup', /disponible|à retirer|a retirer|point relais|point retrait|ready (for|at)|available (for|at)/i],
  ['info', /[ée]tiquette|label created|information(s)? (re[çc]ue?s?|received)|annonc[ée]|pr[ée]par/i],
  ['transit', /^(en |in )?transit$|^on the way$|^en route$|^en cours d['’]acheminement$|^acheminement en cours$/i],
];
const FILLER = /\b(votre|vos|ton|le|la|les|l|du|de|des|au|aux|à|a|est|été|sont|a été|bien|colis|envoi|commande|your|the|a|an|is|has|been|was|parcel|package|shipment|order|to|recipient|destinataire|par|by|today|aujourd['’]hui)\b/gi;
function repeatsStatus(text, status) {
  const x = (text || '').trim().replace(/[.!]+$/, '');
  const rule = STATUS_WORDS.find(([st]) => st === status);
  if (!rule || !rule[1].test(x)) return false;
  // Seulement si la phrase est courte : sinon elle apporte un détail (lieu, raison…).
  const rest = x.replace(rule[1], ' ').replace(FILLER, ' ').replace(/[^\p{L}\d]+/gu, ' ').trim();
  return rest.split(' ').filter(Boolean).length <= 2;
}

// Messages des transporteurs : dictionnaire de i18n.js, puis traductions apprises (src/translate.js).
const eventText = (text) => I18N.event(text);
// Après l'affichage : traduit ce qui reste en langue étrangère, puis réaffiche une seule fois.
let translating = false;
async function translateVisible(packages) {
  if (translating) return;
  const todo = Translate.needed(packages);
  if (!todo.length) return;
  translating = true;
  try { if (await Translate.fill(todo)) render(); } finally { translating = false; }
}

// En-tête commun (logo, boutique, réexpédition, nombre de colis), puis les colis sans leur nom :
// chacun garde son statut, sa date d'arrivée, sa dernière nouvelle et son détail.
function group(members, settings, packages) {
  const first = members[0];
  const li = document.createElement('li');
  li.className = 'pkg-group';
  const head = document.createElement('div');
  head.className = 'group-head';
  const mono = document.createElement('span');
  mono.className = 'mono';
  mono.textContent = MONO[first.carrier] || MONO.unknown;
  mono.title = Carriers.carrierName(first.carrier);
  carrierLogo(mono, first.carrier);
  const name = document.createElement('span');
  name.className = 'pkg-name';
  name.textContent = Store.displayName(first);
  if (first.forwarder && !isDone(first)) {
    const via = document.createElement('span');
    via.className = 'pkg-via';
    via.textContent = '→ ' + first.forwarder;
    via.title = t('via_forwarder', first.forwarder);
    name.append(via);
  }
  const count = document.createElement('span');
  count.className = 'group-count';
  count.textContent = t('group_count', members.length);
  head.append(mono, name, count);
  const list = document.createElement('ul');
  list.className = 'group-list';
  list.append(...members.map(p => row(p, settings, packages, true)));
  li.append(head, list);
  return li;
}

function row(p, settings, packages = {}, inGroup = false) {
  const node = $('#row').content.firstElementChild.cloneNode(true);
  I18N.apply(node);
  const st = Store.STATUS[p.status] || Store.STATUS.unknown;
  node.classList.add('tone-' + st.tone);
  const mono = node.querySelector('.mono');
  mono.textContent = MONO[p.carrier] || MONO.unknown;
  mono.title = Carriers.carrierName(p.carrier);
  carrierLogo(mono, p.carrier);
  const nameEl = node.querySelector('.pkg-name');
  nameEl.textContent = Store.displayName(p);
  // Envoyé à un service de réexpédition : on le dit tant que le colis n'y est pas arrivé.
  if (p.forwarder && !isDone(p) && !inGroup) {
    const via = document.createElement('span');
    via.className = 'pkg-via';
    via.textContent = '→ ' + p.forwarder;
    via.title = t('via_forwarder', p.forwarder);
    nameEl.append(via);
  }
  const dateEl = node.querySelector('.pkg-date');
  [dateEl.textContent, dateEl.title] = freshness(p);
  node.querySelector('.chip').textContent = statusLabel(p, st, settings);
  const etaEl = node.querySelector('.eta');
  // À retirer : la date limite remplace la date estimée (orange la veille, rouge si dépassée).
  const deadline = (p.status === 'pickup' || p.status === 'todrop') && !p.archived ? Store.pickupDeadline(p) : null;
  if (deadline) {
    const left = Store.daysUntil(deadline);
    const [y, mo, d] = deadline.split('-').map(Number);
    etaEl.textContent = left < 0 ? t('dl_late') : left === 0 ? t('dl_today') : left === 1 ? t('dl_tomorrow') : t('dl_until', dayFmt.format(new Date(y, mo - 1, d)));
    etaEl.classList.add('deadline');
    etaEl.classList.toggle('urgent', left <= 1);
    etaEl.hidden = false;
    etaEl.title = t('n_until', dayFmt.format(new Date(y, mo - 1, d)));
  }
  const eta = deadline ? '' : etaText(p);
  if (eta) {
    etaEl.textContent = eta;
    etaEl.hidden = false;
    etaEl.title = t(p.estimateSource === 'carrier' ? 'eta_src_carrier' : 'eta_src_mail');
  }
  const step = p.status === 'delivered' ? 3 : st.step;
  node.querySelectorAll('.rail i').forEach((el, i) => {
    el.classList.toggle('on', i <= step);
    el.classList.toggle('now', i === step && step < 3);
  });
  node.querySelectorAll('.legend li').forEach((el, i) => el.classList.toggle('on', i <= step));
  if (p.status === 'pickup' || collected(p)) node.querySelector('.legend .third').textContent = t(isLocker(p) ? 'legend_locker' : 'legend_relay');
  if (collected(p)) node.querySelector('.legend li:last-child').textContent = t('st_collected');
  const sub = p.lastEvent
    ? [eventText(p.lastEvent.text), p.lastEvent.place].filter(Boolean).join(' · ')
    : Store.displayName(p) !== Carriers.carrierName(p.carrier) ? `${Carriers.carrierName(p.carrier)} · ${p.number}` : p.number;
  // Pas de deuxième ligne quand le dernier événement répète le statut.
  const evText = p.lastEvent ? eventText(p.lastEvent.text) : '';
  const same = !!p.lastEvent && (repeatsStatus(evText, p.status) || repeatsStatus(p.lastEvent.text, p.status));
  const subEl = node.querySelector('.pkg-sub');
  // Si l'événement répète le statut, son lieu (point relais, ville) passe sur la ligne du
  // statut et la deuxième ligne disparaît : rien n'est perdu, la carte est plus courte.
  const whereEl = node.querySelector('.where');
  // Colis livré : on garde seulement « où » et « quand » (« Dans votre boîte aux lettres »,
  // « Au gardien », le point relais, sinon l'heure), jamais une phrase qui répète le statut.
  const GENERIC = /^(au|to the|to) (destinataire|recipient|addressee|client|customer)$/i;
  const detailOf = (text) => {
    const m = (text || '').match(/(?:livr[ée]e?s?|d[ée]pos[ée]e?|remis|delivered|left)\s+((?:dans|en|au|aux|à|a|chez|in|at|to|with)\s.+?)[.!]?$/i);
    if (!m || GENERIC.test(m[1].trim())) return '';
    // « dans votre boîte aux lettres » -> « Boîte aux lettres »
    const d = m[1].replace(/^(dans (votre|la|le|les)|in (your|the)|en)\s+/i, '');
    return d.charAt(0).toUpperCase() + d.slice(1);
  };
  let where = '';
  let dropped = false;
  if (p.status === 'delivered') {
    const detail = detailOf(evText) || (p.events || []).map(e => detailOf(eventText(e.text))).find(Boolean) || '';
    const time = Date.parse(p.lastEvent?.time || '');
    const hour = !isNaN(time) && !p.lastEvent.day && /T\d\d:\d\d/.test(p.lastEvent.time) ? t('at_time', timeFmt.format(time)) : '';
    // Une seule ligne : l'heure d'abord, puis le lieu (sans code postal, coupé au besoin).
    const short = (x) => (x || '').replace(/\b\d{5}\s+/, '');
    let place;
    if (collected(p)) {
      place = short(p.relayName || relayFromEvents(p) || pickupEvent(p)?.place || p.lastEvent?.place || '') || t(isLocker(p) ? 'from_locker' : 'from_relay');
    } else {
      place = detail || short(p.lastEvent?.place);
    }
    where = [hour, place].filter(Boolean).join(' · ');
    dropped = true;
  } else if (same) {
    where = (p.status === 'pickup' && (p.relayName || relayFromEvents(p))) || p.lastEvent.place || '';
  } else if (p.status === 'pickup' && (p.relayName || relayFromEvents(p))) {
    where = p.relayName || relayFromEvents(p);
  }
  if (where) { whereEl.textContent = where; whereEl.hidden = false; whereEl.title = where; }
  subEl.textContent = same || dropped || p.deposit ? '' : sub;
  subEl.hidden = !subEl.textContent;
  // Dans un groupe, le nom est dans l'en-tête : la dernière nouvelle passe au bout de la 2e ligne.
  if (inGroup) {
    node.classList.add('in-group');
    const line = document.createElement('span');
    line.className = 'sub-row';
    subEl.before(line);
    line.append(subEl, dateEl);
  }

  const main = node.querySelector('.pkg-main');
  const detail = node.querySelector('.pkg-detail');
  const expanded = openNumber === p.number;
  detail.hidden = !expanded;
  node.classList.toggle('open', expanded);
  main.setAttribute('aria-expanded', String(expanded));
  main.addEventListener('click', () => {
    openNumber = openNumber === p.number ? null : p.number;
    render();
  });

  passBar(node, p);
  node.querySelector('.pkg-number code').textContent = p.number;
  node.querySelector('.pkg-number').hidden = !!p.deposit;
  node.querySelector('.copy').addEventListener('click', async (e) => {
    await navigator.clipboard.writeText(p.number);
    e.target.textContent = t('copied');
  });

  const rename = node.querySelector('.rename-input');
  rename.value = p.label;
  rename.placeholder = Carriers.carrierName(p.carrier);
  // Un nom tapé par l'utilisateur n'est plus jamais remplacé automatiquement.
  rename.addEventListener('change', () => {
    const label = rename.value.trim();
    Store.updatePackage(p.number, { label, labelByUser: !!label }).then(render);
  });

  const select = node.querySelector('.carrier-select');
  for (const [id, c] of Object.entries(Carriers.CARRIERS)) {
    select.add(new Option(c.name, id, false, id === p.carrier));
  }
  // Transporteur choisi à la main : on l'impose à 17TRACK et on relance le suivi tout de suite.
  select.addEventListener('change', async () => {
    await Store.updatePackage(p.number, { carrier: select.value, url: null, forceCode17: true, alt17: 0, error: null, errorCode: null, updatedAt: null });
    render();
    sync(false);
  });

  const tl = node.querySelector('.timeline');
  if (p.events?.length) {
    for (const ev of p.events) {
      const li = document.createElement('li');
      const time = document.createElement('time');
      const t = Date.parse(ev.time);
      time.textContent = isNaN(t) ? '' : (ev.day ? dateFmt : dateTimeFmt).format(t);
      const shown = eventText(ev.text);
      li.append(time, shown);
      if (shown !== ev.text) li.title = ev.text;
      if (ev.place) {
        const place = document.createElement('span');
        place.className = 'place';
        place.textContent = ' · ' + ev.place;
        li.append(place);
      }
      tl.append(li);
    }
  } else {
    const li = document.createElement('li');
    li.className = 'none';
    if (p.error) li.title = p.error;
    const page = pageOnly(p, settings);
    li.textContent = p.deposit ? t('tl_todrop') : p.error && !page ? errorText(p)
      : page ? t('tl_page')
      : p.pending17 ? t('tl_pending')
      : canTrack(p, settings) ? t('tl_none') : t('tl_carrier');
    tl.append(li);
  }

  // Étapes précédentes du même envoi, avec leur lien de suivi.
  const legs = node.querySelector('.legs');
  for (let n = p.prevLeg, i = 0; n && packages[n] && i < 5; n = packages[n].prevLeg, i++) {
    const prev = packages[n];
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = Carriers.trackingUrl(prev.carrier, prev.number, prev.url);
    a.target = '_blank';
    a.rel = 'noopener';
    const code = document.createElement('code');
    code.textContent = prev.number;
    a.append(code);
    li.append(t('leg_before', Carriers.carrierName(prev.carrier)), ' ', a);
    legs.append(li);
  }
  legs.hidden = !legs.children.length;

  node.querySelector('.open').href = Carriers.trackingUrl(p.carrier, p.number, p.url);
  node.querySelector('.open').hidden = !!p.deposit;
  const archive = node.querySelector('.archive');
  archive.textContent = p.archived ? t('unarchive') : p.deposit ? t('mark_dropped') : t('archive');
  archive.addEventListener('click', () => Store.updatePackage(p.number, p.deposit
    ? { archived: !p.archived, status: p.archived ? 'todrop' : 'dropped' }
    : { archived: !p.archived }).then(afterChange));
  node.querySelector('.remove').addEventListener('click', async () => {
    const name = Store.displayName(packages[p.number] || p);
    const removed = await Store.removePackage(p.number);
    await afterChange();
    // Suppression annulable quelques secondes (avec les étapes précédentes du même envoi).
    notice(t('removed', name), false, t('undo'), async () => {
      await Store.restorePackage(removed);
      notice('');
      afterChange();
    });
  });
  return node;
}

// Code de retrait / de dépôt et QR code, visibles sans ouvrir la carte.
let openQr = null;
function passBar(node, p) {
  const bar = node.querySelector('.pass');
  if (!(p.code || p.qr) || isDone(p)) return;
  bar.hidden = false;
  node.classList.add('has-pass');
  const drop = p.status === 'todrop';
  bar.querySelector('.pass-label').textContent = t(p.code ? (drop ? 'pass_drop' : 'pass_pickup') : 'pass_qr');
  const code = bar.querySelector('.pass-code');
  const copy = bar.querySelector('.pass-copy');
  if (p.code) {
    code.textContent = p.code;
    copy.addEventListener('click', async () => { await navigator.clipboard.writeText(p.code); copy.textContent = t('copied'); });
  } else { code.hidden = true; copy.hidden = true; bar.querySelector('.pass-label').hidden = true; bar.classList.add('qr-only'); }
  if (!p.qr) return;
  const btn = bar.querySelector('.pass-qr-btn');
  const box = node.querySelector('.pass-qr');
  const shown = openQr === p.number;
  btn.hidden = false;
  btn.querySelector('span').textContent = shown ? t('pass_qr_hide') : p.code ? 'QR' : t(drop ? 'pass_qr_show_drop' : 'pass_qr_show');
  btn.setAttribute('aria-expanded', String(shown));
  btn.addEventListener('click', () => { openQr = shown ? null : p.number; render(); });
  if (!shown) return;
  box.hidden = false;
  box.querySelector('.qr-hint').textContent = t(drop ? 'qr_hint_drop' : 'qr_hint_pickup');
  const img = box.querySelector('img');
  const link = box.querySelector('.qr-frame');
  const sources = [p.qr, p.qrProxy].filter(Boolean);
  const load = () => {
    const src = sources.shift();
    if (!src) { box.querySelector('.qr-hint').textContent = t('pass_qr_fail'); img.hidden = true; return; }
    img.src = src;
    if (src.startsWith('https:')) { link.href = src; link.title = t('qr_open'); } else link.removeAttribute('href');
  };
  img.addEventListener('error', load);
  load();
}

async function afterChange() {
  openNumber = null;
  await send({ type: 'badge' });
  render();
}

async function sync(interactive) {
  const btn = $('#btn-sync');
  btn.classList.add('spin');
  try {
    const r = await send({ type: 'sync', interactive, force: interactive });
    if (r?.ok && r.result.added) notice(t('n_new', r.result.added));
  } finally {
    btn.classList.remove('spin');
    render();
  }
}

$('#add-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const number = $('#add-number').value.replace(/[\s-]/g, '').toUpperCase();
  if (!/^[A-Z0-9]{6,40}$/.test(number)) {
    notice(t('bad_number'), true);
    return;
  }
  const label = $('#add-label').value.trim();
  const isNew = await Store.upsertPackage({ number, label, carrier: Carriers.guessCarrier(number), source: 'manual' });
  if (!isNew && label) await Store.updatePackage(number, { label, labelByUser: true });
  $('#add-number').value = '';
  $('#add-label').value = '';
  $('#add-form').hidden = true;
  $('#btn-add').setAttribute('aria-expanded', 'false');
  notice(isNew ? '' : t('already'));
  tab = 'active';
  selectTab();
  await send({ type: 'badge' });
  render();
  if (isNew) sync(false);
});

document.querySelectorAll('[role=tab]').forEach(b => b.addEventListener('click', () => {
  tab = b.dataset.tab;
  openNumber = null;
  selectTab();
  render();
}));
function selectTab() {
  document.querySelectorAll('[role=tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
}

$('#btn-sync').addEventListener('click', () => sync(true));
$('#btn-add').addEventListener('click', () => {
  const form = $('#add-form');
  form.hidden = !form.hidden;
  $('#btn-add').setAttribute('aria-expanded', String(!form.hidden));
  if (!form.hidden) $('#add-number').focus();
});
$('#btn-settings').addEventListener('click', () => ext.runtime.openOptionsPage());

// Analyse de l'onglet actif (n'importe quel webmail : Outlook, Yahoo, Proton…).
// Utilise activeTab : aucun accès permanent aux pages.
$('#btn-scan').addEventListener('click', async () => {
  const [active] = await ext.tabs.query({ active: true, currentWindow: true });
  let result;
  try {
    [result] = await ext.scripting.executeScript({
      target: { tabId: active.id, allFrames: true },
      func: () => ({
        text: document.body ? document.body.innerText.slice(0, 200000) : '',
        links: [...document.links].map(a => a.href).slice(0, 2000),
        html: document.body && document.body.innerHTML.length < 600000 ? document.body.innerHTML : '',
      }),
    }).then(rs => [rs.reduce((acc, r) => ({
      text: acc.text + '\n' + (r.result?.text || ''),
      links: acc.links.concat(r.result?.links || []),
      html: acc.html + (r.result?.html || ''),
    }), { text: '', links: [], html: '' })]);
  } catch {
    notice(t('scan_fail'), true);
    return;
  }
  const packages = await Store.getPackages();
  const all = Carriers.detect({ ...result, mail: false });
  // Code ou QR code pour un colis déjà suivi : ajouté sans rien demander.
  let gotCode = false;
  for (const f of all) if ((f.code || f.qr) && (f.codeOnly || packages[f.number])) { await Store.upsertPackage({ ...f, source: 'page' }); gotCode = true; }
  if (gotCode) render();
  const found = all.filter(f => f.number && !packages[f.number]);
  showFound(found, active.title);
});

function showFound(found, pageTitle) {
  const box = $('#found');
  const list = $('#found-list');
  $('#found-title').textContent = found.length
    ? t('found_n', found.length)
    : t('found_none');
  list.replaceChildren(...found.map(f => {
    const li = document.createElement('li');
    const left = document.createElement('span');
    const code = document.createElement('code');
    code.textContent = f.number;
    const carrier = document.createElement('span');
    carrier.className = 'carrier';
    carrier.textContent = Carriers.carrierName(f.carrier);
    left.append(code, carrier);
    const add = document.createElement('button');
    add.className = 'btn';
    add.textContent = t('add');
    add.addEventListener('click', async () => {
      await Store.upsertPackage({ ...f, label: f.label || '', source: 'page', sourceRef: pageTitle });
      li.remove();
      if (!list.children.length) box.hidden = true;
      await send({ type: 'badge' });
      render();
      sync(false);
    });
    li.append(left, add);
    return li;
  }));
  box.hidden = false;
}
$('#found-close').addEventListener('click', () => { $('#found').hidden = true; });

ext.storage.onChanged.addListener((changes) => {
  const editing = document.activeElement?.closest?.('.pkg-detail');
  if ((changes.packages || changes.lastSync) && !editing) render();
});

I18N.init().then(() => {
  I18N.apply();
  makeFormats();
  return render();
}).then(async () => {
  const last = await Store.get('lastSync', null);
  if (!last || Date.now() - last.at > 15 * 60000) sync(false);
});
