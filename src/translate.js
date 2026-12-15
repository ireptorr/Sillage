// Traduction en français des messages des transporteurs qui ne sont pas dans le dictionnaire
// de i18n.js. 1) Traducteur intégré au navigateur, sur l'appareil (Chrome 138+, dans la fenêtre
// de l'extension). 2) Sinon Google Traduction : seul le texte du message est envoyé, jamais le
// numéro de suivi. Les traductions sont gardées (storage « eventTranslations ») : chaque phrase
// n'est traduite qu'une fois.
(function () {
  const MAX = 800;
  let busy = null;

  // Textes d'événements (statut, historique) encore à traduire.
  function needed(packages) {
    const out = new Set();
    for (const p of Object.values(packages || {})) {
      if (p.archived) continue;
      for (const e of [p.lastEvent, ...(p.events || [])]) if (e?.text && I18N.needsTranslation(e.text)) out.add(e.text);
    }
    return [...out].slice(0, 60);
  }

  async function onDevice(texts) {
    if (!globalThis.document || !('Translator' in globalThis)) return {};
    const out = {};
    try {
      const opts = { sourceLanguage: 'en', targetLanguage: 'fr' };
      if ((await Translator.availability(opts)) !== 'available') return {};
      const tr = await Translator.create(opts);
      for (const t of texts) {
        // Seulement l'anglais : le traducteur intégré ne devine pas la langue.
        if (!/\b(the|has|been|is|was|your|parcel|package|shipment|delivered)\b/i.test(t)) continue;
        try { out[t] = await tr.translate(t); } catch { /* suivant */ }
      }
    } catch { /* indisponible */ }
    return out;
  }

  async function online(texts) {
    const out = {};
    // Par paquets d'environ 1 500 caractères, une ligne par message.
    const batches = [];
    let cur = [];
    for (const t of texts) {
      const one = t.replace(/\s*\n\s*/g, ' ');
      if (cur.length && cur.map(c => c[1]).join('\n').length + one.length > 1500) { batches.push(cur); cur = []; }
      cur.push([t, one]);
    }
    if (cur.length) batches.push(cur);
    for (const batch of batches) {
      const url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=fr&dt=t&q=' + encodeURIComponent(batch.map(c => c[1]).join('\n'));
      const res = await fetch(url, { credentials: 'omit' });
      if (!res.ok) throw new Error('translate ' + res.status);
      const json = await res.json();
      const lines = (json?.[0] || []).map(c => c?.[0] || '').join('').split('\n');
      if (lines.length !== batch.length) continue; // découpage incertain : on n'invente rien
      batch.forEach(([orig], i) => { const fr = lines[i].trim(); if (fr) out[orig] = fr; });
    }
    return out;
  }

  // Traduit les textes donnés et les mémorise. Renvoie le nombre de nouvelles traductions.
  async function fill(texts) {
    if (!texts?.length || I18N.lang !== 'fr') return 0;
    if (busy) return busy;
    busy = (async () => {
      let got = await onDevice(texts);
      const rest = texts.filter(t => !got[t]);
      if (rest.length) {
        try { Object.assign(got, await online(rest)); } catch { /* hors ligne : on réessaiera */ }
      }
      // Petit nettoyage : « Le colis est en route vers le centre colis final. » -> sans point final.
      for (const k of Object.keys(got)) got[k] = got[k].replace(/\s*\.$/, '');
      const n = Object.keys(got).length;
      if (n) {
        const api = globalThis.chrome || globalThis.browser;
        const { eventTranslations = {} } = await api.storage.local.get('eventTranslations');
        const all = { ...eventTranslations, ...got };
        const keys = Object.keys(all);
        if (keys.length > MAX) for (const k of keys.slice(0, keys.length - MAX)) delete all[k];
        await api.storage.local.set({ eventTranslations: all });
        I18N.learn(got);
      }
      return n;
    })();
    try { return await busy; } finally { busy = null; }
  }

  globalThis.Translate = { needed, fill };
})();
