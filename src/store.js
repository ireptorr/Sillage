// Stockage local (storage.local). Rien ne quitte le navigateur,
// sauf les numéros envoyés à 17TRACK si une clé API est configurée.
(function () {
  const DEFAULT_SETTINGS = {
    gmailSession: true,
    gmailAccountIndex: 0,
    gmailClientId: '',
    gmailEnabled: false,
    gmailEmail: '',
    gmailLookbackDays: 30,
    trackApiKey: '',
    postalCode: '',
    language: 'auto',
    refreshHours: 3,
    archiveDeliveredAfterDays: 3,
    notify: true,
    // Adresses de réexpédition (ColisExpat, Shipito…) : nom -> code postal de l'entrepôt.
    // Relevées en silence dans les mails des transporteurs, modifiables dans les réglages.
    forwarders: {},
    forwardersOff: [],
  };

  // step : position sur le parcours (0 préparé, 1 en route, 2 dernière étape, 3 livré).
  const STATUS = {
    unknown:   { label: 'En attente d’informations',  tone: 'neutral', step: -1 },
    info:      { label: 'Étiquette créée',            tone: 'neutral', step: 0 },
    transit:   { label: 'En route',                   tone: 'route',   step: 1 },
    out:       { label: 'En cours de livraison',      tone: 'route',   step: 2 },
    pickup:    { label: 'À retirer en point relais',  tone: 'relay',   step: 2 },
    delivered: { label: 'Livré',                      tone: 'ok',      step: 3 },
    failed:    { label: 'Échec de livraison',         tone: 'bad',     step: 2 },
    exception: { label: 'Incident',                   tone: 'bad',     step: 1 },
    expired:   { label: 'Suivi expiré',               tone: 'neutral', step: -1 },
    quiet:     { label: 'Sans nouvelles',             tone: 'neutral', step: -1 },
    todrop:    { label: 'À déposer',                  tone: 'relay',   step: 0 },
    dropped:   { label: 'Déposé',                     tone: 'ok',      step: 3 },
  };


  // ---- Retrait en point relais / locker ----
  const PICKUP_WORDS = /point relais|relais colis|relay|pickup point|parcel ?shop|access point|disponible|[àa] retirer|retrait|locker|consigne|ready for pick|available for pick/i;
  const LOCKER_WORDS = /locker|consigne|casier|packstation|parcel ?locker|lockerbox/i;
  const evs = (p) => [p.lastEvent, ...(p.events || [])].filter(Boolean);
  // Un transporteur a déjà donné au moins une nouvelle de ce colis.
  const hasNews = (p) => evs(p).length > 0 || !['unknown', 'quiet'].includes(p.status || 'unknown');
  const isLocker = (p) => evs(p).some(e => LOCKER_WORDS.test(e.text || '') || LOCKER_WORDS.test(e.place || ''));
  const wasPickup = (p) => ['mondialrelay', 'relaiscolis'].includes(p.carrier) || !!p.viaPickup || evs(p).some(e => PICKUP_WORDS.test(e.text || ''));
  const localDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  function daysUntil(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    return Math.round((new Date(y, m - 1, d) - today) / 864e5);
  }
  // Date limite de retrait : « 5 jours restants pour retirer le colis », « à retirer avant le 12/12 »,
  // « disponible jusqu'au 12 décembre », « available until Dec 12 ». Renvoie 'AAAA-MM-JJ' ou null.
  function pickupDeadline(p) {
    for (const e of evs(p)) {
      const text = e.text || '';
      const at = Date.parse(e.time || '') || Date.now();
      let m = text.match(/(\d{1,2})\s*(?:jours?\s*(?:restants?|pour (?:le )?retirer)|days?\s*(?:left|remaining|to collect|to pick))/i)
        || text.match(/(?:sous|pendant|dans les|within|for)\s+(\d{1,2})\s*(?:jours?|days?)/i);
      if (m && +m[1] < 30) return localDay(new Date(at + +m[1] * 864e5));
      m = text.match(/(?:jusqu['’]au|avant le|au plus tard le|until|before|by)\s+(.{3,40})/i);
      if (m && globalThis.Carriers?.estimateFrom) {
        const r = Carriers.estimateFrom('livraison prévue le ' + m[1], new Date(at));
        if (r?.date) return r.date;
      }
    }
    // Sinon le délai écrit dans le mail (« retrait jusqu'au 09/12 », « 3 jours pour déposer »).
    return p.pickupUntil || null;
  }

  // Code, QR code et délai trouvés dans un mail. Le plus récent remplace l'ancien.
  function mergeCodes(target, pkg) {
    if (pkg.code) target.code = pkg.code;
    if (pkg.qr) { target.qr = pkg.qr; target.qrProxy = pkg.qrProxy || ''; }
    if (pkg.until) target.pickupUntil = pkg.until;
  }

  async function get(key, fallback) {
    const r = await ext.storage.local.get(key);
    return r[key] ?? fallback;
  }
  const set = (obj) => ext.storage.local.set(obj);

  async function getSettings() {
    return { ...DEFAULT_SETTINGS, ...(await get('settings', {})) };
  }
  async function saveSettings(patch) {
    const s = { ...(await getSettings()), ...patch };
    await set({ settings: s });
    return s;
  }

  const getPackages = () => get('packages', {});
  const savePackages = (packages) => set({ packages });

  // ---- Nom des colis ----
  // Un nom générique (« GLS Paket ») n'est jamais gardé : la carte affiche le transporteur.
  // Un intermédiaire (« Global-E ») est remplacé par la boutique qu'il sert, si on n'en connaît qu'une.
  const C = () => globalThis.Carriers;
  const generic = (label) => !label || !!C()?.isGenericLabel(label);
  const agentOf = (label) => (label && C()?.agentOf(label)) || null;
  const AGENT_DAYS = 60 * 864e5;

  // Boutiques vues récemment derrière un intermédiaire (« Pokémon Center by Global-e »).
  function agentShop(agent, packages, shops) {
    const names = new Set();
    for (const [name, v] of Object.entries(shops[agent] || {})) if (Date.now() - v < AGENT_DAYS) names.add(name);
    for (const p of Object.values(packages)) {
      if (p.carrier === agent && p.label && !generic(p.label) && !agentOf(p.label) && Date.now() - (p.addedAt || 0) < AGENT_DAYS) names.add(p.label);
    }
    return names.size === 1 ? [...names][0] : null;
  }
  function resolveLabel(label, packages, shops) {
    if (generic(label)) return '';
    const agent = agentOf(label);
    return (agent && agentShop(agent, packages, shops)) || label.trim();
  }
  // Nom affiché : le nom du colis, ou le transporteur si ce nom ne dit rien.
  const displayName = (p) => (p.label && (p.labelByUser || !generic(p.label))) ? p.label : (C()?.carrierName(p.carrier) || p.number);
  // Le nouveau nom est-il plus parlant que l'ancien ?
  const betterLabel = (oldL, newL) => !!newL && !generic(newL)
    && (generic(oldL) || (!!agentOf(oldL) && !agentOf(newL)));

  // Relie deux étapes d'un même envoi : seule la carte de l'étape suivante reste visible.
  // by : 'mail' ou 'event' quand le numéro suivant est écrit noir sur blanc (lien sûr),
  // 'agent' quand il est déduit (même boutique, même intermédiaire) et peut être refait.
  function joinLegs(prev, next, by = 'mail') {
    if (!prev || !next || prev === next || prev.nextLeg || next.prevLeg || prev.mergedInto) return false;
    Object.assign(prev, { mergedInto: next.number, nextLeg: next.number, archived: true });
    next.prevLeg = prev.number;
    next.legBy = by;
    // Le nom et les codes de l'étape précédente ne se perdent pas.
    if (!next.labelByUser && prev.label && (generic(next.label) || agentOf(next.label))) {
      next.label = prev.label;
      if (prev.labelByUser) next.labelByUser = true;
    }
    if (!next.forwarder && prev.forwarder) next.forwarder = prev.forwarder;
    if (!next.postal && prev.postal) next.postal = prev.postal;
    return true;
  }

  // Numéro du transporteur suivant lu dans les événements (« last mile », « remis à Colissimo
  // sous le numéro … ») : on crée l'étape suivante, qui sera suivie à son tour.
  function addHandovers(packages) {
    let added = 0;
    for (const p of Object.values(packages)) {
      const h = p.handover;
      if (!h?.number || p.nextLeg || p.mergedInto) continue;
      let next = packages[h.number];
      if (!next) {
        next = packages[h.number] = {
          number: h.number, carrier: h.carrier || 'unknown', label: '', source: 'leg', sourceRef: p.number,
          url: null, addedAt: Date.now(), status: 'unknown', lastEvent: null, events: [],
          estimate: p.estimate || null, estimateSource: p.estimateSource || null,
          updatedAt: null, archived: false, registered: false,
        };
        added++;
      }
      joinLegs(p, next, 'event');
    }
    return added;
  }

  function unjoin(prev, next) {
    if (prev) { delete prev.mergedInto; delete prev.nextLeg; prev.archived = false; }
    delete next.prevLeg;
    delete next.legBy;
  }
  // Début d'une étape : son premier événement, sinon son ajout.
  const timeOf = (e) => { const v = Date.parse(e?.time || ''); return Number.isFinite(v) ? v : null; };
  function legStart(p) {
    const times = (p.events || []).map(timeOf).filter(v => v !== null);
    return times.length ? Math.min(...times) : (p.addedAt || 0);
  }
  // Moment où l'intermédiaire a confié le colis au transporteur suivant : l'événement qui le
  // nomme (« Les données du colis ont été enregistrées chez GLS »), sinon le début de l'étape.
  function handoffTime(prev, carrier) {
    const name = (C()?.carrierName(carrier) || carrier).toLowerCase();
    const times = (prev.events || []).filter(e => String(e.text || '').toLowerCase().includes(name)).map(timeOf).filter(v => v !== null);
    return times.length ? Math.min(...times) : legStart(prev);
  }
  // Lien déduit, qu'on peut refaire. Les liens d'avant ce champ venaient tous de l'intermédiaire.
  const guessed = (next, prev) => next.legBy === 'agent' || (!next.legBy && !!next.agent && prev?.carrier === next.agent);

  // Même envoi, étape suivante : un colis Global-e (« Pokémon Center ») est remis à un transporteur
  // local (GLS, « Versender Global-E »). On ne garde qu'une carte, celle du transporteur local,
  // qui donne le vrai suivi. La carte de l'intermédiaire est masquée (mergedInto), pas supprimée.
  // Aucun numéro commun : avec plusieurs commandes de la même boutique, chaque étape est associée
  // à celle dont la remise au transporteur est la plus proche dans le temps. Ces associations sont
  // refaites à chaque passage, quand de nouveaux événements arrivent.
  function pairAgentLegs(packages) {
    const groups = new Map();
    for (const p of Object.values(packages)) {
      if (!p.agent || p.carrier === p.agent || !p.label || p.mergedInto) continue;
      const prev = p.prevLeg ? packages[p.prevLeg] : null;
      if (p.prevLeg && !(prev && guessed(p, prev) && prev.label === p.label)) continue;
      const key = p.agent + '\n' + p.label;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(p);
    }
    let changed = false;
    for (const targets of groups.values()) {
      const { agent, label } = targets[0];
      const mine = new Set(targets.map(p => p.number));
      const prevs = Object.values(packages).filter(p => p.carrier === agent && p.label === label && !p.prevLeg
        && (p.nextLeg ? mine.has(p.nextLeg) && p.mergedInto === p.nextLeg : !p.mergedInto));
      if (!prevs.length) continue;
      // Paires les plus proches d'abord. Une remise plus d'un jour après le début de l'étape
      // suivante est peu probable : elle passe après les autres.
      const pairs = [];
      for (const t of targets) {
        const start = legStart(t);
        for (const p of prevs) {
          const at = handoffTime(p, t.carrier);
          pairs.push({ t, p, cost: Math.abs(start - at) + (at > start + 864e5 ? 1e13 : 0) });
        }
      }
      pairs.sort((a, b) => a.cost - b.cost || (a.p.addedAt || 0) - (b.p.addedAt || 0));
      const want = new Map(), used = new Set();
      for (const { t, p } of pairs) {
        if (want.has(t.number) || used.has(p.number)) continue;
        want.set(t.number, p);
        used.add(p.number);
      }
      for (const t of targets) {
        const target = want.get(t.number);
        if (t.prevLeg && t.prevLeg !== target?.number) { unjoin(packages[t.prevLeg], t); changed = true; }
      }
      for (const t of targets) {
        const target = want.get(t.number);
        if (target && t.prevLeg !== target.number && joinLegs(target, t, 'agent')) changed = true;
      }
    }
    return changed;
  }

  // Colis déjà enregistrés : on retire les noms génériques, on résout les intermédiaires
  // et on regroupe les étapes d'un même envoi. Ne touche jamais un nom choisi par l'utilisateur.
  async function tidyLabels(packages) {
    const shops = await get('agentShops', {});
    const settings = await getSettings();
    let changed = false;
    for (const p of Object.values(packages)) {
      // Colis livré à l'entrepôt d'un réexpéditeur connu (ajouté à la main, par exemple).
      if (!p.forwarder && p.postal) {
        const name = forwarderByPostal(settings, p.postal);
        if (name) { p.forwarder = name; changed = true; }
      }
      if (!p.labelByUser && p.label) {
        const agent = agentOf(p.label);
        if (agent && !p.agent) { p.agent = agent; changed = true; }
        const label = resolveLabel(p.label, packages, shops);
        if (label !== p.label) { p.label = label; changed = true; }
      }
    }
    if (pairAgentLegs(packages)) changed = true;
    return changed;
  }

  // Adresse de réexpédition vue dans un mail (« Empfänger … ColisExpat …, 46284 DORSTEN ») :
  // retenue pour les autres colis qui y vont. Un nom retiré par l'utilisateur n'est plus relevé.
  const F = () => globalThis.Forwarders;
  async function learnForwarder(name, postal, country = '') {
    const s = await getSettings();
    if (!F() || !name || !postal || (s.forwardersOff || []).includes(name)) return;
    const map = F().normalize(s.forwarders);
    const ws = map[name] || [];
    if (ws.some(w => w.postal === postal)) return;
    map[name] = [...ws, { postal, city: '', country: String(country || '').toUpperCase() }];
    await saveSettings({ forwarders: map });
  }
  // Réexpéditeur dont un entrepôt a ce code postal (y compris ceux ajoutés à la main).
  const forwarderByPostal = (s, postal) => F()?.byPostal(s.forwarders, postal) || '';

  // Ajoute ou met à jour un colis. Renvoie true s'il est nouveau.
  // Toutes les étapes d'un même envoi (précédentes et suivantes), le colis compris.
  function legChain(packages, number) {
    const out = [];
    const walk = (n) => {
      if (!n || !packages[n] || out.includes(n) || out.length > 10) return;
      out.push(n);
      walk(packages[n].prevLeg);
      walk(packages[n].nextLeg);
    };
    walk(number);
    return out;
  }

  async function upsertPackage(pkg) {
    if (pkg.forwarder && pkg.postal) await learnForwarder(pkg.forwarder, pkg.postal, pkg.region);
    else if (!pkg.forwarder && pkg.postal) {
      const name = forwarderByPostal(await getSettings(), pkg.postal);
      if (name) pkg = { ...pkg, forwarder: name };
    }
    const packages = await getPackages();
    const ignored = await get('ignored', []);
    const outgoing = await get('outgoing', []);
    // Colis que l'utilisateur expédie : numéro retenu, et la carte qu'un autre mail du même envoi
    // aurait déjà créée disparaît avec ses étapes (sauf un colis ajouté à la main).
    // Cartes retirées : les étapes voisines ne pointent plus vers elles.
    const unlink = (gone) => {
      for (const p of Object.values(packages)) {
        if (gone.includes(p.prevLeg)) { delete p.prevLeg; delete p.legBy; }
        if (gone.includes(p.nextLeg)) delete p.nextLeg;
        if (gone.includes(p.mergedInto)) { delete p.mergedInto; p.archived = false; }
      }
    };
    if (pkg.outgoing) {
      if (!pkg.number) return false;
      const gone = [];
      for (const n of legChain(packages, pkg.number)) {
        if (!outgoing.includes(n)) outgoing.push(n);
        if (packages[n].source !== 'manual') { gone.push(n); delete packages[n]; }
      }
      if (!outgoing.includes(pkg.number)) outgoing.push(pkg.number);
      unlink(gone);
      await set(gone.length ? { packages, outgoing: outgoing.slice(-500) } : { outgoing: outgoing.slice(-500) });
      return false;
    }
    // Référence de la boutique (« Colis n° » d'un réexpéditeur), citée à côté du vrai numéro de
    // suivi : jamais de carte. Celle qu'un mail précédent aurait créée part, si aucun transporteur
    // ne l'a jamais reconnue (aucune nouvelle) et qu'elle n'a pas été ajoutée à la main.
    if (pkg.ref) {
      if (!pkg.number) return false;
      const refs = await get('references', []);
      if (!refs.includes(pkg.number)) refs.push(pkg.number);
      const p = packages[pkg.number];
      const drop = p && p.source !== 'manual' && !hasNews(p);
      if (drop) { delete packages[pkg.number]; unlink([pkg.number]); }
      await set(drop ? { packages, references: refs.slice(-500) } : { references: refs.slice(-500) });
      return false;
    }
    // Boutique servie par un intermédiaire (colis Global-e « Pokémon Center ») : retenue pour
    // nommer les colis du transporteur suivant (GLS « Versender Global-E »).
    const shops = await get('agentShops', {});
    const seenShop = pkg.agentShop || (pkg.carrier === 'globale' && pkg.label && !generic(pkg.label) && !agentOf(pkg.label)
      ? { agent: 'globale', shop: pkg.label.trim() } : null);
    if (seenShop) {
      shops[seenShop.agent] = { ...(shops[seenShop.agent] || {}), [seenShop.shop]: Date.now() };
      await set({ agentShops: shops });
    }
    // Intermédiaire (« Global-E ») : retenu pour regrouper ce colis avec l'étape précédente.
    const agent = pkg.source !== 'manual' && agentOf(pkg.label);
    if (pkg.label && pkg.source !== 'manual') pkg = { ...pkg, label: resolveLabel(pkg.label, packages, shops) };
    // Code sans numéro de colis : on le donne au seul colis en attente de ce transporteur.
    if (pkg.codeOnly) {
      const waiting = Object.values(packages).filter(p => !p.archived && !p.deposit && ['pickup', 'out', 'transit'].includes(p.status)
        && (pkg.carrier === 'unknown' || p.carrier === pkg.carrier));
      const pickup = waiting.filter(p => p.status === 'pickup');
      const target = pickup.length === 1 ? pickup[0] : waiting.length === 1 ? waiting[0] : null;
      if (target && !target.code) { mergeCodes(target, pkg); await savePackages(packages); }
      return false;
    }
    if (!pkg.number) return false;
    if (pkg.source !== 'manual' && (ignored.includes(pkg.number) || outgoing.includes(pkg.number)
      || (await get('references', [])).includes(pkg.number))) return false;
    const existing = packages[pkg.number];
    if (existing) {
      packages[pkg.number] = {
        ...existing,
        label: existing.labelByUser ? existing.label : betterLabel(existing.label, pkg.label) ? pkg.label : existing.label,
        carrier: existing.carrier === 'unknown' ? pkg.carrier : existing.carrier,
        url: existing.url || pkg.url || null,
      };
      const cur = packages[pkg.number];
      if (!existing.sourceRef && pkg.sourceRef) cur.sourceRef = pkg.sourceRef;
      if (pkg.mailAt && !(existing.mailAt <= pkg.mailAt)) cur.mailAt = pkg.mailAt;
      if (agent && !existing.agent) cur.agent = agent;
      if (pkg.forwarder && !existing.forwarder) cur.forwarder = pkg.forwarder;
      if (pkg.postal && !existing.postal) cur.postal = pkg.postal;
      if (pkg.region && !existing.region) cur.region = pkg.region;
      if (pkg.prevNumber) joinLegs(packages[pkg.prevNumber], cur, 'mail');
      pairAgentLegs(packages);
      mergeCodes(packages[pkg.number], pkg);
      // Date estimée du mail, sauf si le transporteur en a déjà donné une.
      if (pkg.estimate && existing.estimateSource !== 'carrier') {
        packages[pkg.number].estimate = pkg.estimate;
        packages[pkg.number].estimateSource = 'mail';
      }
      await savePackages(packages);
      return false;
    }
    packages[pkg.number] = {
      number: pkg.number,
      carrier: pkg.carrier || 'unknown',
      label: pkg.label || '',
      labelByUser: pkg.source === 'manual' && !!pkg.label,
      source: pkg.source || 'manual',
      sourceRef: pkg.sourceRef || null,
      url: pkg.url || null,
      addedAt: Date.now(),
      mailAt: pkg.mailAt || null,
      status: 'unknown',
      lastEvent: null,
      events: [],
      estimate: pkg.estimate || null,
      estimateSource: pkg.estimate ? 'mail' : null,
      updatedAt: null,
      archived: false,
      registered: false,
    };
    const cur = packages[pkg.number];
    if (agent) cur.agent = agent;
    if (pkg.forwarder) cur.forwarder = pkg.forwarder;
    if (pkg.postal) cur.postal = pkg.postal;
    if (pkg.region) cur.region = pkg.region;
    if (pkg.prevNumber) joinLegs(packages[pkg.prevNumber], cur, 'mail');
    pairAgentLegs(packages);
    mergeCodes(packages[pkg.number], pkg);
    // Dépôt à faire : pas encore de numéro de suivi, seulement un QR code ou un code.
    if (pkg.deposit) Object.assign(packages[pkg.number], { deposit: true, status: 'todrop', registered: true });
    // Ajouté à la main : l'utilisateur veut le suivre, même supprimé, envoyé par lui ou pris
    // pour une référence de boutique.
    if (pkg.source === 'manual') {
      const refs = await get('references', []);
      if (ignored.includes(pkg.number) || outgoing.includes(pkg.number) || refs.includes(pkg.number)) {
        await set({ ignored: ignored.filter(n => n !== pkg.number), outgoing: outgoing.filter(n => n !== pkg.number),
          references: refs.filter(n => n !== pkg.number) });
      }
    }
    await savePackages(packages);
    return true;
  }

  async function updatePackage(number, patch) {
    const packages = await getPackages();
    if (!packages[number]) return;
    packages[number] = { ...packages[number], ...patch };
    await savePackages(packages);
  }

  // Remet un ou plusieurs colis supprimés (bouton « Annuler »).
  async function restorePackage(list) {
    list = [].concat(list).filter(Boolean);
    const packages = await getPackages();
    for (const p of list) packages[p.number] = p;
    const back = new Set(list.map(p => p.number));
    const ignored = (await get('ignored', [])).filter(n => !back.has(n));
    await set({ packages, ignored });
  }

  // Supprime un colis et ses étapes précédentes masquées (même envoi). Renvoie ce qui a été
  // supprimé, pour pouvoir l'annuler.
  async function removePackage(number) {
    const packages = await getPackages();
    const removed = [];
    for (let n = number, i = 0; n && packages[n] && i < 6; i++) {
      const p = packages[n];
      if (i > 0 && p.mergedInto !== removed[i - 1].number) break;
      removed.push(JSON.parse(JSON.stringify(p)));
      delete packages[n];
      n = p.prevLeg;
    }
    // L'étape suivante, s'il y en a une, n'a plus d'étape précédente.
    const first = removed[0];
    if (first?.nextLeg && packages[first.nextLeg]?.prevLeg === number) {
      delete packages[first.nextLeg].prevLeg;
      delete packages[first.nextLeg].legBy;
    }
    const ignored = await get('ignored', []);
    for (const p of removed) if (!ignored.includes(p.number)) ignored.push(p.number);
    await set({ packages, ignored: ignored.slice(-500) });
    return removed;
  }

  globalThis.Store = {
    DEFAULT_SETTINGS, STATUS, get, set,
    getSettings, saveSettings, getPackages, savePackages,
    upsertPackage, updatePackage, removePackage, pickupDeadline, daysUntil, isLocker, wasPickup, tidyLabels, displayName, addHandovers, restorePackage, joinLegs,
  };
})();
