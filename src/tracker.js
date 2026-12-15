// Statuts en temps réel via l'API 17TRACK (optionnelle, clé personnelle).
// Sans clé, l'extension fonctionne quand même : chaque colis renvoie
// vers la page de suivi officielle du transporteur.
(function () {
  const API = 'https://api.17track.net/track/v2.2';

  const MAP = {
    NotFound: 'unknown', InfoReceived: 'info', InTransit: 'transit',
    OutForDelivery: 'out', AvailableForPickup: 'pickup', Delivered: 'delivered',
    DeliveryFailure: 'failed', Undelivered: 'failed', Exception: 'exception', Alert: 'exception',
    Expired: 'expired',
  };

  async function call(endpoint, key, body) {
    const res = await fetch(`${API}/${endpoint}`, {
      method: 'POST',
      headers: { '17token': key, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error('17TRACK ' + res.status);
    const json = await res.json();
    if (json.code !== 0) throw new Error('17TRACK code ' + json.code);
    return json.data || {};
  }

  function chunks(arr, n) {
    const out = [];
    for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
    return out;
  }

  // Heure d'un événement. 17TRACK donne l'heure affichée par le transporteur (time_raw, ou les
  // chiffres de time_iso) et, si le transporteur n'indique pas de fuseau, en devine un pour
  // time_iso / time_utc. Ce fuseau deviné est parfois faux : des colis GLS apparaissaient
  // « demain » ou « à l'instant ». Ordre suivi :
  // 1. le fuseau donné par le transporteur ;
  // 2. transporteurs européens : l'heure du transporteur, lue à l'heure de Paris/Berlin ;
  // 3. l'heure calculée par 17TRACK.
  // Une heure dans le futur est écartée. Si toutes le sont, les événements du colis sont tous
  // reculés du même nombre d'heures : l'ordre et les écarts entre eux restent justes.
  const CET = new Set(['gls', 'dpd', 'colisprive', 'mondialrelay', 'chronopost', 'laposte', 'relaiscolis', 'bpost', 'postnl']);
  const SOON = 15 * 60e3;
  function zoneOffset(at, timeZone) {
    const f = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    const g = Object.fromEntries(f.formatToParts(new Date(at)).map(x => [x.type, +x.value]));
    return Date.UTC(g.year, g.month - 1, g.day, g.hour % 24, g.minute, g.second) - at;
  }
  function inZone(local, timeZone) {
    const guess = Date.parse(local + 'Z');
    if (!Number.isFinite(guess)) return NaN;
    const t = guess - zoneOffset(guess, timeZone);
    return t - (zoneOffset(t, timeZone) - zoneOffset(guess, timeZone));
  }
  // Heure du transporteur, sans fuseau (« 2026-12-17T18:40:00 »).
  function wallClock(e) {
    const r = e.time_raw || {};
    if (/^\d{4}-\d{2}-\d{2}$/.test(r.date || '')) {
      const hms = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(r.time || '');
      return `${r.date}T${hms ? `${hms[1].padStart(2, '0')}:${hms[2]}:${hms[3] || '00'}` : '12:00:00'}`;
    }
    const m = typeof e.time_iso === 'string' && /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(e.time_iso);
    return m ? `${m[1]}T${m[2]}:${m[3]}:${m[4] || '00'}` : null;
  }
  // Instant le plus sûr pour un événement (NaN si aucun). Peut être dans le futur si tout l'est.
  function eventInstant(e, carrier, now) {
    if (!e) return NaN;
    const local = wallClock(e);
    const tz = String(e.time_raw?.timezone || '').match(/([+-])(\d{1,2})(?::?(\d{2}))?/);
    const cands = [];
    if (local && tz) cands.push(Date.parse(`${local}${tz[1]}${tz[2].padStart(2, '0')}:${tz[3] || '00'}`));
    if (local && CET.has(carrier)) cands.push(inZone(local, 'Europe/Paris'));
    for (const v of [e.time_utc, e.time_iso]) {
      if (typeof v === 'string') cands.push(Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(v) ? v : (v === e.time_utc ? v + 'Z' : v)));
    }
    const ok = cands.filter(Number.isFinite);
    return ok.find(v => v <= now + SOON) ?? (ok.length ? ok[0] : NaN);
  }
  // Heures (ISO) d'une liste d'événements d'un même colis, jamais dans le futur.
  // Un fuseau faux décale au plus de 14 h. Au-delà, l'heure n'a pas de sens : elle est retirée.
  const TZ_MAX = 14 * 3600e3;
  function eventTimes(list, carrier, now = Date.now()) {
    const ts = list.map(e => eventInstant(e, carrier, now));
    const ahead = ts.map(v => Number.isFinite(v) ? v - now : -Infinity);
    const late = Math.max(0, ...ahead.filter(a => a <= TZ_MAX));
    const shift = late > SOON ? Math.ceil(late / 3600e3) * 3600e3 : 0;
    return ts.map((v, i) => Number.isFinite(v) && ahead[i] <= TZ_MAX ? new Date(v - shift).toISOString() : null);
  }
  const eventTime = (e, carrier, now) => eventTimes([e], carrier, now)[0];
  // Heures telles que 17TRACK les donne, gardées pour comprendre un décalage éventuel.
  const src17 = (e) => [e.time_raw?.date, e.time_raw?.time, e.time_raw?.timezone, e.time_iso, e.time_utc].map(v => v ?? '').join('|');

  function parse(item, carrier) {
    const info = item.track_info || {};
    const status = MAP[info.latest_status?.status] || 'unknown';
    const raw = (info.tracking?.providers || []).flatMap(p => p.events || []);
    const times = eventTimes([...raw, info.latest_event].filter(Boolean), carrier);
    const events = raw
      .map((e, i) => ({ time: times[i], text: e.description || '', place: e.location || '', t17: src17(e) }))
      .sort((a, b) => (Date.parse(b.time) || 0) - (Date.parse(a.time) || 0))
      .slice(0, 30);
    const latest = info.latest_event
      ? { time: times[raw.length], text: info.latest_event.description || '', place: info.latest_event.location || '' }
      : events[0] || null;
    const eta = info.time_metrics?.estimated_delivery_date || {};
    return { status, events, lastEvent: latest, estimate: eta.from || eta.to || null, estimateTo: eta.to || null };
  }

  // Codes transporteurs 17TRACK (annuaire 17track.net).
  // Toujours envoyés : la détection automatique échoue souvent sur ces numéros (8 à 12 chiffres).
  const CODES17 = { mondialrelay: 100304, gls: 100005, colisprive: 100027 };
  // Envoyés seulement si 17TRACK n'a pas reconnu le transporteur, ou si vous l'avez choisi vous-même.
  const FALLBACK17 = { ups: 100002, fedex: 100003, dpd: 100072, dhl: 7041, amazon: 101001, usps: 21051, royalmail: 11031, postnl: 14041, bpost: 2061, cainiao: 190271, chronopost: 100273, laposte: 6051 };

  // Erreurs 17TRACK ou réseau (en anglais) -> catégorie traduite dans l'interface.
  function errorKind(message = '') {
    if (/'param'|postal|zip ?code/i.test(message)) return 'postal';
    if (/carrier.{0,20}(cannot|can't|not).{0,10}(detect|identif|recogni)|unknown carrier/i.test(message)) return 'carrier';
    if (/invalid.{0,20}(number|tracking)|(number|tracking).{0,20}invalid|format/i.test(message)) return 'invalid';
    if (/quota|limit|exceed|insufficient|balance|too many/i.test(message)) return 'quota';
    if (/token|api ?key|unauthori[sz]ed|\b40[13]\b|forbidden/i.test(message)) return 'key';
    if (/fetch|network|timeout|timed out|\b5\d\d\b/i.test(message)) return 'network';
    return 'other';
  }
  const setError = (p, message) => { p.error = String(message || ''); p.errorCode = errorKind(p.error); };
  // Transporteurs pour lesquels 17TRACK exige le code postal de livraison…
  const PARAM_CARRIERS = ['mondialrelay'];
  // … et ceux qui donnent plus de détails avec (« postal_code » facultatif chez 17TRACK).
  const PARAM_OPTIONAL = ['gls', 'dpd', 'colisprive', 'dhl'];

  const STALE = 20 * 60000; // un même colis n'est pas réinterrogé avant 20 min

  function apply(p, r) {
    Object.assign(p, {
      status: r.status, events: r.events, lastEvent: r.lastEvent,
      updatedAt: Date.now(), error: null, errorCode: null,
    });
    if (r.status === 'pickup') p.viaPickup = true;
    if (r.carrier) p.carrier = r.carrier;
    if (r.relay) p.relayName = String(r.relay).slice(0, 120);
    // Date estimée du transporteur : prime sur celle du mail.
    const day = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null;
    const from = day(r.estimate);
    if (from) {
      const to = day(r.estimateTo);
      p.estimate = to && to !== from ? { date: from, to } : { date: from };
      // Créneau du jour (« 2026-12-18T09:30 » -> « 2026-12-18T11:15 »).
      const hm = (v) => typeof v === 'string' && /T\d{2}:\d{2}/.test(v) ? v.match(/T(\d{2}:\d{2})/)[1] : null;
      const a = hm(r.estimate), b = hm(r.estimateTo);
      if ((!to || to === from) && a && b && a !== b && a !== '00:00') p.estimate.time = [a, b];
      p.estimateSource = 'carrier';
    } else if (p.status !== 'delivered') {
      // Sinon, une date écrite dans un événement récent (« expected to be delivered on 18.12. »,
      // « Zustellung voraussichtlich am … »), plus à jour que celle du mail.
      for (const e of (r.events || []).slice(0, 6)) {
        const est = e.text && Carriers.estimateFrom(e.text, e.time ? new Date(e.time) : new Date());
        if (est) { p.estimate = est; p.estimateSource = 'carrier'; break; }
      }
    }
    // Colis repris par un autre transporteur sous un autre numéro (« last mile », « remis à … ») :
    // la synchronisation crée l'étape suivante et la suit à la place.
    if (!p.handover && r.handoverHint) {
      const h = Carriers.handoverNumbers(r.handoverHint, p.number)[0];
      if (h) p.handover = { number: h.number, carrier: h.carrier };
    }
    if (!p.handover) {
      for (const e of (r.events || []).slice(0, 12)) {
        const h = Carriers.handoverNumbers(e.text || '', p.number)[0];
        if (h) { p.handover = { number: h.number, carrier: h.carrier }; break; }
      }
    }
    // Nom de la boutique fourni par le transporteur (ex. « FNAC »), si le nom actuel ne dit rien.
    if (r.shop && !p.labelByUser && !Carriers.isGenericLabel(r.shop)
      && (!p.label || Carriers.isGenericLabel(p.label) || Carriers.agentOf(p.label))) {
      p.label = r.shop;
    }
  }

  // Statut donné par le transporteur, mais sans historique (GLS sans code postal) : il prime
  // sur celui de 17TRACK, souvent en retard, et son événement s'ajoute en tête s'il est plus récent.
  function withSummary(r, s) {
    const events = [...(r.events || [])];
    const e = s.lastEvent;
    const newest = Date.parse(events[0]?.time || '');
    if (e && !events.some(x => x.text === e.text)
      && (!events.length || (e.time && !(Date.parse(e.time) < newest)))) events.unshift(e);
    return {
      ...r, status: s.status, events, lastEvent: events[0] || r.lastEvent || null,
      estimate: s.estimate || r.estimate || null, estimateTo: s.estimate ? s.estimateTo || null : r.estimateTo || null,
      relay: s.relay || r.relay,
    };
  }

  // Met à jour les colis actifs. Renvoie le nombre de colis rafraîchis.
  // 1) services publics des transporteurs (sans clé) ; 2) 17TRACK si une clé est configurée.
  async function refresh(packages, key, { force = false, postalCode = '', forwarders = {} } = {}) {
    const active = Object.values(packages).filter(p => !p.archived && !p.deposit && p.status !== 'delivered');
    let updated = 0;
    // Code postal de livraison connu : celui du mail, sinon l'entrepôt du réexpéditeur (ColisExpat : 46284).
    const ownPostal = p => p.postal || (p.forwarder && globalThis.Forwarders?.warehouseFor(p, forwarders)) || '';
    // Codes postaux à essayer chez le transporteur, du plus sûr au moins sûr.
    const postalsFor = p => {
      const ws = p.forwarder && globalThis.Forwarders ? (Forwarders.normalize(forwarders)[p.forwarder] || []).map(w => w.postal) : [];
      return [ownPostal(p), ...(p.forwarder ? ws : [postalCode])].filter(Boolean);
    };

    const summaries = new Map();
    const fallback = new Set();
    const direct = active.filter(p => Providers.supports(p.carrier) && (force || !p.updatedAt || Date.now() - p.updatedAt > STALE));
    await Promise.all(direct.map(async (p) => {
      try {
        const r = await Providers.fetchStatus(p, { postals: postalsFor(p) });
        if (r && !r.summary) { apply(p, r); updated++; return; }
        if (r) {
          apply(p, withSummary({ events: p.events || [], lastEvent: p.lastEvent || null, estimate: null }, r));
          updated++;
          summaries.set(p.number, r);
        } else p.updatedAt = Date.now(); // numéro inconnu du transporteur
        if (key && Providers.fallsBack(p.carrier)) fallback.add(p.number);
      } catch (e) {
        if (key && Providers.fallsBack(p.carrier)) fallback.add(p.number); // 17TRACK prend le relais
        else {
          setError(p, e.message);
          // Un refus du transporteur (403…) n'a rien à voir avec votre clé 17TRACK.
          if (p.errorCode !== 'network') p.errorCode = 'other';
        }
      }
    }));

    if (!key) return updated;
    // Avec une clé, 17TRACK couvre tous les autres transporteurs (Mondial Relay, UPS, DPD…),
    // et ceux dont le service n'a pas répondu ou n'a pas donné l'historique (GLS).
    const viaApi = active.filter(p => !Providers.supports(p.carrier) || fallback.has(p.number));
    if (!viaApi.length) return updated;

    // Code transporteur 17TRACK quand on le connaît : évite une détection
    // automatique ratée sur les numéros courts (Mondial Relay : 8 chiffres).
    // Codes à essayer dans l'ordre (0 = détection automatique). Si 17TRACK refuse le premier,
    // on passe au suivant : GLS a un code « groupe » et un code « Allemagne », par exemple.
    const candidates = p => {
      if (p.carrier === 'gls') {
        const de = p.region === 'de' || /gls-pakete\.de/.test(p.url || '') || /paket/i.test(p.label || '');
        return de ? [101070, 100005, 0] : [100005, 101070, 0];
      }
      if (CODES17[p.carrier]) return p.carrier === 'mondialrelay' ? [CODES17[p.carrier]] : [CODES17[p.carrier], 0];
      if (!FALLBACK17[p.carrier]) return [0];
      return p.forceCode17 ? [FALLBACK17[p.carrier], 0] : [0, FALLBACK17[p.carrier]];
    };
    const code = p => candidates(p)[p.alt17 || 0] || 0;
    const nextCode = p => {
      if ((p.alt17 || 0) + 1 >= candidates(p).length) return false;
      p.alt17 = (p.alt17 || 0) + 1;
      return true;
    };
    const needsParam = r => /'param'|postal/i.test(r.error?.message || '');
    const errMsg = r => String(r.error?.message || (r.error?.code ?? ''));
    const needs = p => PARAM_CARRIERS.includes(p.carrier) || !!p.needsParam;
    // Code postal de livraison : celui du mail, sinon celui de l'entrepôt du réexpéditeur
    // (ColisExpat : 46284), sinon le vôtre quand le transporteur l'exige.
    const paramFor = p => {
      const own = ownPostal(p);
      if (needs(p)) return own || postalCode || '';
      return PARAM_OPTIONAL.includes(p.carrier) ? own : '';
    };
    // Requête pour un colis : numéro, code transporteur et code postal si utile.
    const req = p => {
      const o = { number: p.number };
      if (code(p)) o.carrier = code(p);
      const param = paramFor(p);
      if (param) o.param = param;
      return o;
    };

    // Colis déjà enregistrés sans le bon transporteur : on le corrige une fois.
    // (pas si 17TRACK avait déjà trouvé un transporteur lui-même, sauf choix de votre part)
    for (const p of viaApi.filter(p => p.registered && code(p) && p.carrier17 !== code(p) && (!p.carrier17 || p.forceCode17 || p.carrier === 'mondialrelay'))) {
      try {
        await call('changecarrier', key, [{ number: p.number, carrier_new: code(p) }]);
      } catch (e) { /* déjà le bon transporteur, ou limite atteinte */ }
      p.carrier17 = code(p);
    }

    // Code postal connu après l'enregistrement (mail relu, adresse de réexpédition) : 17TRACK ne
    // permet pas de le modifier. Le colis est retiré puis réenregistré avec, une seule fois par
    // code postal (1 colis de plus sur le quota 17TRACK).
    const sent = p => p.param17 ?? (needs(p) ? postalCode : '');
    const stale = viaApi.filter(p => p.registered && paramFor(p) && sent(p) !== paramFor(p) && p.paramRetry !== paramFor(p));
    for (const p of stale) {
      p.paramRetry = paramFor(p);
      try {
        await call('deletetrack', key, [{ number: p.number }]);
        p.registered = false;
      } catch (e) { /* on garde l'enregistrement actuel */ }
    }

    // Sans code postal, inutile de renvoyer un colis qui en exige un.
    const toRegister = viaApi.filter(p => !p.registered && (!needs(p) || paramFor(p)));
    for (const p of viaApi) if (!p.registered && needs(p) && !paramFor(p)) {
      p.error = t('err_postal');
      p.errorCode = 'postal';
    }
    // Transporteur non reconnu par 17TRACK : on renvoie aussitôt avec le nôtre, si on le connaît.
    const retry = [];
    const register = async (list) => {
    for (const batch of chunks(list, 40)) {
      try {
        const data = await call('register', key, batch.map(req));
        for (const r of data.accepted || []) {
          const p = packages[r.number];
          if (p) { p.registered = true; p.carrier17 = r.carrier || code(p); p.param17 = paramFor(p); p.error = null; p.errorCode = null; }
        }
        for (const r of data.rejected || []) {
          const p = packages[r.number];
          if (!p) continue;
          if (r.error?.code === -18019901) p.registered = true; // déjà enregistré
          else {
            setError(p, errMsg(r));
            if (needsParam(r)) p.needsParam = true;
            if (!p.needsParam && nextCode(p)) retry.push(p);
          }
        }
      } catch (e) {
        for (const p of batch) setError(p, e.message);
      }
    }
    };
    await register(toRegister);
    // Jusqu'à 3 tours : chaque colis refusé essaie le code suivant de sa liste.
    for (let round = 0; round < 3 && retry.length; round++) await register(retry.splice(0));

    // Interrogés seulement s'ils n'ont pas été mis à jour depuis 20 min (sauf actualisation demandée).
    const due = viaApi.filter(p => packages[p.number].registered && (force || fallback.has(p.number) || !p.updatedAt || Date.now() - p.updatedAt > STALE));
    for (const batch of chunks(due, 40)) {
      try {
        const data = await call('gettrackinfo', key, batch.map(req));
        for (const item of data.accepted || []) {
          const p = packages[item.number];
          if (!p) continue;
          const r = parse(item, p.carrier);
          // Juste après l'enregistrement, 17TRACK n'a pas encore de données :
          // on garde ce qu'on avait plutôt que d'effacer le statut.
          if (r.status === 'unknown' && !r.events.length) {
            p.updatedAt = Date.now();
            p.error = null;
            p.errorCode = null;
            p.pending17 = true;
            continue;
          }
          p.pending17 = false;
          const s = summaries.get(p.number);
          apply(p, s ? withSummary(r, s) : r);
          if (!s) updated++;
        }
        for (const r of data.rejected || []) {
          const p = packages[r.number];
          if (!p) continue;
          setError(p, errMsg(r));
          // Enregistré avec un transporteur que 17TRACK refuse maintenant : on réessaie avec le suivant.
          if (['carrier', 'invalid', 'other'].includes(p.errorCode) && nextCode(p)) {
            if (code(p)) await call('changecarrier', key, [{ number: p.number, carrier_new: code(p) }]).catch(() => {});
            else p.registered = false;
            p.carrier17 = code(p);
          }
        }
      } catch (e) {
        for (const p of batch) setError(p, e.message);
      }
    }
    return updated;
  }

  // Statut relevé sur une page de suivi ouverte par l'utilisateur.
  function applyPage(packages, number, events, relay = '') {
    const p = packages[number] || Object.values(packages).find(x => number.startsWith(x.number) || x.number.startsWith(number));
    if (!p) return false;
    const sorted = events.sort((a, b) => (Date.parse(b.time) || 0) - (Date.parse(a.time) || 0));
    apply(p, { status: Providers.statusFromText(sorted[0].text), events: sorted, lastEvent: sorted[0] });
    if (relay) p.relayName = String(relay).slice(0, 120);
    return true;
  }

  function applyRelay(packages, number, relay) {
    const p = packages[number] || Object.values(packages).find(x => number.startsWith(x.number) || x.number.startsWith(number));
    if (!p || !relay) return false;
    p.relayName = String(relay).slice(0, 120);
    return true;
  }

  globalThis.Tracker = { refresh, applyPage, applyRelay, eventTime, inZone };
})();
