// Notifications système quand un colis change d'étape (en cours de livraison, à retirer,
// livré, incident) et la veille de la date limite de retrait. Rien n'est envoyé ailleurs.
(function () {
  const ALERT = ['out', 'pickup', 'delivered', 'failed', 'exception'];
  const RECENT = 12 * 3600e3; // un colis découvert déjà livré depuis longtemps ne sonne pas

  const snapshot = (packages) => Object.fromEntries(Object.values(packages).map(p => [p.number, p.status]));

  function statusText(p) {
    return p.status === 'delivered' && Store.wasPickup(p) ? t('st_collected')
      : p.status === 'pickup' && Store.isLocker(p) ? t('st_pickup_locker') : t('st_' + p.status);
  }

  const norm = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, ' ').trim();

  function body(p, status) {
    let ev = p.lastEvent ? I18N.event(p.lastEvent.text) : '';
    // « Livré » puis « Votre colis est livré » : on ne répète pas le titre.
    const a = norm(ev), b = norm(status);
    if (a && b && (a.includes(b) || b.includes(a) || a.replace(/^(votre colis est|your parcel (is|has been)) /, '') === b)) ev = '';
    const time = Date.parse(p.lastEvent?.time || '');
    if (!ev && !isNaN(time)) ev = new Intl.DateTimeFormat(I18N.locale(), { weekday: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(time));
    const where = p.relayName || p.lastEvent?.place || '';
    const deadline = p.status === 'pickup' ? Store.pickupDeadline(p) : null;
    return [ev, where, p.code && p.status === 'pickup' ? t('n_code', p.code) : '', deadline ? t('n_until', deadlineText(deadline)) : ''].filter(Boolean).join('\n');
  }

  function deadlineText(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Intl.DateTimeFormat(I18N.locale(), { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(y, m - 1, d));
  }

  async function show(p, text, extra = '', status = '') {
    const id = 'sillage:' + p.number + ':' + Date.now();
    await ext.notifications.create(id, {
      type: 'basic', iconUrl: ext.runtime.getURL('icons/icon-128.png'),
      title: text, message: extra || body(p, status) || ' ',
    }).catch(() => {});
  }

  // Compare les statuts avant / après une mise à jour et prévient pour chaque changement utile.
  // Marque p.notified pour ne jamais prévenir deux fois de la même étape.
  async function changes(before, packages) {
    const settings = await Store.getSettings();
    if (settings.notify === false || !ext.notifications) return;
    if (globalThis.I18N) await I18N.init();
    for (const p of Object.values(packages)) {
      if (p.archived) continue;
      const prev = before[p.number];
      if (ALERT.includes(p.status) && prev !== p.status && p.notified !== p.status) {
        const time = Date.parse(p.lastEvent?.time || '');
        const fresh = prev && prev !== 'unknown' ? true : !isNaN(time) && Date.now() - time < RECENT;
        p.notified = p.status;
        if (fresh) { const st = statusText(p); await show(p, `${Store.displayName(p)} · ${st}`, '', st); }
      }
      // Veille ou jour de la date limite de retrait.
      if (p.status === 'pickup' || p.status === 'todrop') {
        const drop = p.status === 'todrop';
        const deadline = Store.pickupDeadline(p);
        if (deadline && p.notifiedDeadline !== deadline && Store.daysUntil(deadline) <= 1 && Store.daysUntil(deadline) >= 0) {
          p.notifiedDeadline = deadline;
          const left = Store.daysUntil(deadline) === 0 ? t(drop ? 'n_drop_last_day' : 'n_last_day') : t(drop ? 'n_drop_tomorrow' : 'n_tomorrow');
          await show(p, `${Store.displayName(p)} · ${left}`, [drop ? '' : p.relayName || p.lastEvent?.place || '', p.code && !drop ? t('n_code', p.code) : '', t(drop ? 'n_drop_until' : 'n_until', deadlineText(deadline))].filter(Boolean).join('\n'));
        }
      }
    }
  }

  // Clic sur la notification : la fenêtre de l'extension si possible, sinon la page de suivi.
  ext.notifications?.onClicked.addListener(async (id) => {
    const number = id.split(':')[1];
    ext.notifications.clear(id);
    try { await ext.action.openPopup(); return; } catch { /* pas de fenêtre active */ }
    const p = (await Store.getPackages())[number];
    if (p) ext.tabs.create({ url: Carriers.trackingUrl(p.carrier, p.number, p.url) });
  });

  globalThis.Notify = { snapshot, changes };
})();
