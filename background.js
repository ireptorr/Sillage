// Arrière-plan : ne se réveille que sur alarme ou message, puis s'endort.
if (typeof importScripts === 'function') {
  importScripts('src/api.js', 'src/i18n.js', 'src/translate.js', 'src/carriers.js', 'src/codes.js', 'src/store.js', 'src/forwarders.js', 'src/gmail.js', 'src/gmail-session.js', 'src/providers.js', 'src/tracker.js', 'src/notify.js', 'src/sync.js');
}

// Les services de suivi attendent des requêtes venant de leur propre site :
// pour les requêtes de l'extension (hors onglets), on présente le site du transporteur.
async function installHeaderRules() {
  if (!ext.declarativeNetRequest?.updateSessionRules) return;
  const sites = [
    ['www.laposte.fr', 'https://www.laposte.fr/outils/suivre-vos-envois'],
    ['gls-group.com', 'https://gls-group.com/EU/en/parcel-tracking'],
    ['gls-group.eu', 'https://gls-group.eu/EU/en/parcel-tracking'],
    ['www.dhl.de', 'https://www.dhl.de/en/privatkunden/dhl-sendungsverfolgung.html'],
    ['www.mondialrelay.fr', 'https://www.mondialrelay.fr/suivi-de-colis/'],
    ['www.colisprive.com', 'https://www.colisprive.com/moncolis/'],
    ['relaiscolis.com', 'https://relaiscolis.com/colis/suivre'],
    ['global.cainiao.com', 'https://global.cainiao.com/newDetail.htm'],
  ];
  const rules = sites.map(([domain, page], i) => ({
    id: i + 1,
    priority: 1,
    action: {
      type: 'modifyHeaders',
      requestHeaders: [
        { header: 'origin', operation: 'set', value: 'https://' + domain },
        { header: 'referer', operation: 'set', value: page },
      ],
    },
    condition: { requestDomains: [domain], resourceTypes: ['xmlhttprequest'], tabIds: [-1] },
  }));
  await ext.declarativeNetRequest.updateSessionRules({ removeRuleIds: Array.from({ length: 12 }, (_, i) => i + 1), addRules: rules }).catch(() => {});
}
installHeaderRules();

ext.runtime.onInstalled.addListener(async ({ reason, previousVersion }) => {
  // 0.2.0 : détection plus stricte. On efface les colis détectés automatiquement
  // par l'ancienne version et on relit les mails avec les nouvelles règles.
  if (reason === 'update' && previousVersion && previousVersion < '0.2.0') {
    const packages = await Store.getPackages();
    for (const [n, p] of Object.entries(packages)) if (p.source !== 'manual') delete packages[n];
    await Store.set({ packages, ignored: [], gmailSeen: [], gmailSessionSeen: [], lastSync: null });
  }
  // 1.1.1 : retire les faux colis La Poste / Chronopost (numéros trop courts tirés de liens publicitaires).
  if (reason === 'update') {
    const packages = await Store.getPackages();
    let changed = false;
    for (const [n, p] of Object.entries(packages)) {
      if (p.source !== 'manual' && p.status !== 'delivered' && !Carriers.plausible(p)) { delete packages[n]; changed = true; }
    }
    if (changed) await Store.savePackages(packages);
  }
  // Colis envoyés par l'utilisateur (ventes, dépôts) : plus de cartes « À déposer », et les mails
  // des colis déjà affichés sont relus une fois avec la nouvelle règle (voir Sync).
  if ((await Store.get('outgoingRules', 0)) < 2) {
    const packages = await Store.getPackages();
    for (const [n, p] of Object.entries(packages)) if (p.deposit && p.source !== 'manual') delete packages[n];
    const refs = Object.values(packages).filter(p => p.source === 'gmail' && /^\d{10,25}$/.test(p.sourceRef || '')).map(p => p.sourceRef);
    // Mails de la liste Gmail et du mode avancé : relus une fois eux aussi.
    await Store.set({ packages, outgoingRules: 2, outgoingRecheck: [...new Set(refs)], gmailRowSeen: [], gmailSeen: [] });
  }
  // Date du mail et références de boutique (« Colis n° » d'un réexpéditeur) : les mails des cartes
  // qui n'ont pas encore de date de mail sont relus une fois (même file, voir Sync).
  if ((await Store.get('mailRules', 0)) < 1) {
    const packages = await Store.getPackages();
    const refs = Object.values(packages).filter(p => p.source === 'gmail' && !p.mailAt && /^\d{10,25}$/.test(p.sourceRef || '')).map(p => p.sourceRef);
    const queue = await Store.get('outgoingRecheck', []);
    await Store.set({ mailRules: 1, outgoingRecheck: [...new Set([...queue, ...refs])] });
  }
  await Sync.schedule();
  await Sync.updateBadge();
  // Après une mise à jour, les statuts sont relus tout de suite avec les nouvelles règles
  // (interroger 17TRACK sur un colis déjà enregistré ne coûte rien).
  if (reason === 'update') Sync.run({ force: true });
});
ext.runtime.onStartup.addListener(() => Sync.schedule());

// Les onglets Gmail déjà ouverts ne reçoivent pas tout seuls le script d'une extension
// qui vient d'être installée ou mise à jour : on l'y ajoute, sans recharger la page.
async function injectGmailTabs() {
  if (!ext.scripting?.executeScript || !ext.tabs?.query) return;
  const tabs = await ext.tabs.query({ url: 'https://mail.google.com/*' }).catch(() => []);
  for (const tab of tabs) {
    // Script de la page d'abord (en-têtes de Gmail), puis le script de contenu.
    await ext.scripting.executeScript({ target: { tabId: tab.id }, files: ['src/gmail-page.js'], world: 'MAIN' }).catch(() => {});
    ext.scripting.executeScript({ target: { tabId: tab.id }, files: ['src/content-gmail.js'] }).catch(() => {});
  }
}
ext.runtime.onInstalled.addListener(() => injectGmailTabs());

ext.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'sync') Sync.run();
  // Toutes les 2 minutes : nouveaux mails seulement (les transporteurs ne sont interrogés que s'il y a du nouveau).
  if (alarm.name === 'mail') {
    Sync.run({ mailOnly: true });
    Forwarders.background().catch(() => {});
  }
  if (alarm.name === 'gmail-more') Sync.run({ mailOnly: true });
});

ext.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  const handlers = {
    sync: () => Sync.run({ interactive: !!msg.interactive, force: !!msg.force }),
    // Adresses de réexpédition lues sur le compte de l'utilisateur (ColisExpat…).
    importForwarders: async () => {
      const r = await Forwarders.importAccount(msg.id);
      if (r.login) await Store.set({ forwarderImportPending: { id: msg.id, at: Date.now() } });
      if (r.ok) Sync.run();
      return r;
    },
    pageStatus: async () => {
      const packages = await Store.getPackages();
      const before = Notify.snapshot(packages);
      if (Tracker.applyPage(packages, String(msg.number || '').toUpperCase(), msg.events || [], msg.relay || '')) {
        await Translate.fill(Translate.needed(packages)).catch(() => 0);
        await Notify.changes(before, packages);
        await Store.savePackages(packages);
        await Sync.updateBadge();
      }
    },
    pageRelay: async () => {
      const packages = await Store.getPackages();
      if (Tracker.applyRelay(packages, String(msg.number || '').toUpperCase(), msg.relay || '')) await Store.savePackages(packages);
    },
    schedule: () => Sync.schedule(),
    badge: () => Sync.updateBadge(),
    gmailConnect: () => Gmail.connect(),
    gmailDisconnect: () => Gmail.disconnect(),
    // Clé de session d'un compte Gmail ouvert : retenue par compte (u/0, u/1…), tous sont lus.
    gmailIk: () => /^[0-9a-f]{8,12}$/.test(msg.ik || '') && GmailSession.saveIk(String(Number(msg.account) || 0), msg.ik),
    gmailOpened: () => addFromOpenedMail(msg.items || []),
    gmailRows: () => addFromRows(msg.rows || [], msg.account),
    // Recherche lancée par le script de Gmail dans toute la boîte (libellés, mails lus).
    gmailSearchPlan: async () => {
      const s = await Store.getSettings();
      return s.gmailSession ? { query: `newer_than:${s.gmailLookbackDays || 30}d ${Gmail.QUERY}` } : null;
    },
  };
  const h = handlers[msg?.type];
  if (!h) return false;
  Promise.resolve(h())
    .then((result) => sendResponse({ ok: true, result }))
    .catch((e) => sendResponse({ ok: false, error: e.message }));
  return true;
});

// Lignes de la liste Gmail (mails déjà lus compris) : lues une fois chacune en arrière-plan.
let rowsBusy = null;
async function addFromRows(rows, account) {
  if (rowsBusy) return { done: [] };
  rowsBusy = (async () => {
    const { found, done } = await GmailSession.scanRows(rows, account);
    let added = 0;
    for (const f of found) if (await Store.upsertPackage(f)) added++;
    if (found.length) await afterNewMail(added);
    return { done };
  })();
  try { return await rowsBusy; } finally { rowsBusy = null; }
}

// Après un mail lu hors synchronisation : statuts des nouveaux colis, noms, traduction, notifications.
async function afterNewMail(added) {
  const packages = await Store.getPackages();
  await Store.tidyLabels(packages).catch(() => false);
  const before = Notify.snapshot(packages);
  if (added) {
    const s = await Store.getSettings();
    await Tracker.refresh(packages, s.trackApiKey, { postalCode: s.postalCode, forwarders: s.forwarders }).catch(() => {});
    await Translate.fill(Translate.needed(packages)).catch(() => 0);
  }
  await Notify.changes(before, packages);
  await Store.savePackages(packages);
  await Sync.updateBadge();
}

// Mails ouverts dans Gmail (script de contenu).
async function addFromOpenedMail(items) {
  const { gmailSession } = await Store.getSettings();
  if (!gmailSession) return 0;
  let added = 0, found = 0;
  for (const item of items) {
    // Date du mail affichée par Gmail : « 15 déc. 2026, 21:55 », « Dec 15, 2026, 9:55 PM ».
    const day = item.dateText && Carriers.estimateFrom('livraison prévue le ' + item.dateText.replace(/^\D*?,\s*(?=\D)/, ''), new Date())?.date;
    const date = day ? day + 'T12:00:00' : null;
    for (const d of Carriers.detect({ text: item.text || '', links: item.links || [], sender: item.sender || '', mail: true, html: item.html || '', date })) {
      found++;
      const sourceRef = GmailSession.toDec(item.id) || null;
      if (await Store.upsertPackage({ ...d, label: d.label || Carriers.shopName(item.from || '', item.text || ''), source: 'gmail', sourceRef })) added++;
    }
  }
  if (found) await afterNewMail(added);
  return added;
}
