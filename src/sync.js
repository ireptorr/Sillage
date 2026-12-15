// Orchestration : lecture des mails, mise à jour des statuts, badge.
(function () {
  const DAY = 86400000;

  async function updateBadge() {
    const packages = await Store.getPackages();
    const n = Object.values(packages).filter(p => !p.archived && p.status !== 'delivered').length;
    await ext.action.setBadgeText({ text: n ? String(n) : '' });
    await ext.action.setBadgeBackgroundColor({ color: '#1A1814' });
    if (ext.action.setBadgeTextColor) await ext.action.setBadgeTextColor({ color: '#ffffff' });
  }

  // Une seule synchronisation à la fois. Une synchro complète demandée pendant une simple
  // vérification des mails attend la fin de celle-ci, puis démarre.
  let current = null, currentFull = false;
  function run(opts = {}) {
    if (current && (currentFull || opts.mailOnly)) return current;
    const start = () => {
      currentFull = !opts.mailOnly;
      current = doRun(opts).finally(() => { current = null; });
      return current;
    };
    return current ? current.then(start, start) : start();
  }

  async function doRun({ interactive = false, force = false, mailOnly = false } = {}) {
    if (globalThis.I18N) await I18N.init();
    const settings = await Store.getSettings();
    const errors = [];
    let added = 0;

    if (settings.gmailSession) {
      try {
        for (const f of await GmailSession.scan()) {
          if (await Store.upsertPackage(f)) added++;
        }
      } catch (e) {
        errors.push(t('err_gmail') + e.message);
      }
    }

    if (settings.gmailEnabled) {
      try {
        if (interactive) await Gmail.getToken(true);
        for (const f of await Gmail.scan({ force: interactive })) {
          if (await Store.upsertPackage(f)) added++;
        }
      } catch (e) {
        errors.push(t('err_gmail') + e.message);
      }
    }

    // Vérification rapide des mails : rien de nouveau, on n'interroge pas les transporteurs.
    if (mailOnly && !added) return { added, errors };

    // Colis en cours venus d'un mail, sans code postal de livraison (GLS, DPD… en donnent plus
    // avec) : leur mail est relu une fois pour le relever. GLS est suivi sans clé.
    if (settings.gmailSession) {
      const carriers = settings.trackApiKey ? ['gls', 'dpd', 'colisprive', 'dhl', 'mondialrelay'] : ['gls'];
      const refs = Object.values(await Store.getPackages())
        .filter(p => !p.archived && !p.mergedInto && p.status !== 'delivered' && p.source === 'gmail' && p.sourceRef && !p.postal
          && carriers.includes(p.carrier))
        .map(p => p.sourceRef);
      try {
        for (const f of await GmailSession.reread(refs)) await Store.upsertPackage(f);
      } catch (e) { /* relu au prochain passage */ }
    }

    const packages = await Store.getPackages();
    // Noms génériques (« GLS Paket ») retirés, intermédiaires (« Global-E ») remplacés par la boutique.
    await Store.tidyLabels(packages).catch(() => false);
    const before = Notify.snapshot(packages);
    try {
      await Tracker.refresh(packages, settings.trackApiKey, { force, postalCode: settings.postalCode, forwarders: settings.forwarders });
    } catch (e) {
      errors.push(t('err_status') + e.message);
    }

    // Étapes suivantes annoncées dans les événements (« remis à Colissimo sous le numéro … ») :
    // créées puis suivies tout de suite.
    if (Store.addHandovers(packages)) {
      await Tracker.refresh(packages, settings.trackApiKey, { postalCode: settings.postalCode, forwarders: settings.forwarders }).catch(() => 0);
    }

    // Messages des transporteurs en anglais/allemand… : traduits avant les notifications.
    await Translate.fill(Translate.needed(packages)).catch(() => 0);

    // Archive automatiquement les colis livrés depuis quelques jours.
    const limit = settings.archiveDeliveredAfterDays * DAY;
    for (const p of Object.values(packages)) {
      const t = p.lastEvent?.time ? Date.parse(p.lastEvent.time) : p.updatedAt;
      if (p.status === 'delivered' && !p.archived && t && Date.now() - t > limit) p.archived = true;
      // Dépôt dont le délai est passé depuis plus d'un jour : la vente est annulée ou le colis est parti.
      if (p.deposit && !p.archived && p.pickupUntil && Store.daysUntil(p.pickupUntil) < -1) p.archived = true;
    }
    await Notify.changes(before, packages);
    await Store.savePackages(packages);
    await Store.set({ lastSync: { at: Date.now(), errors, added } });
    await updateBadge();
    return { added, errors };
  }

  async function schedule() {
    const { refreshHours } = await Store.getSettings();
    await ext.alarms.clear('sync');
    await ext.alarms.create('sync', { periodInMinutes: Math.max(30, refreshHours * 60), delayInMinutes: 1 });
    // Nouveaux mails toutes les 2 minutes : un mail lu ailleurs (téléphone) avant le passage
    // suivant n'apparaît plus dans le flux des non lus (il sera repris dans la liste Gmail).
    await ext.alarms.create('mail', { periodInMinutes: 2, delayInMinutes: 1 });
  }

  globalThis.Sync = { run, schedule, updateBadge };
})();
