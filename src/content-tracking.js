// Pages de suivi sans service interrogeable (Global-e, Mondial Relay) : quand
// vous ouvrez la page, l'extension relève les événements affichés.
// Aucun appel réseau, rien d'autre n'est lu.
(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  const iso = (d, mo, y, h = '12', mi = '00') => `${y}-${mo}-${d}T${h}:${mi}:00`;


  // Lieu de retrait (point relais, locker, bureau de poste) affiché sur la page, sous
  // l'une des deux formes courantes. Renvoie « Nom, 69003 Lyon » ou ''.
  const tidy = (x) => x === x.toUpperCase() ? x.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()) : x;
  function relayFromText(text) {
    // 1) En ligne (Chronopost) : « Point de livraison : FOOD MARKET - 103 ROUTE DE LYON - 67400 - ILLKIRCH - FR »
    const inline = text.match(/(?:point de (?:livraison|retrait)|lieu de (?:retrait|livraison)|point relais)\s*:\s*([^\n]{3,160})/i);
    if (inline) {
      const parts = inline[1].split(/\s+-\s+/).map(x => x.trim()).filter(Boolean);
      const cp = parts.findIndex(x => /^\d{5}$/.test(x) || /^\d{5}\s/.test(x));
      const name = parts[0];
      const city = cp >= 0 ? (/^\d{5}$/.test(parts[cp]) ? parts[cp] + ' ' + (parts[cp + 1] || '') : parts[cp]).trim() : '';
      if (name && !/^\d/.test(name)) return [tidy(name), tidy(city)].filter(Boolean).join(', ');
    }
    // 2) En bloc (Mondial Relay) : « LIEU DE RETRAIT » puis le nom et l'adresse sur les lignes suivantes.
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    // « Lieu de retrait » en priorité : « Point Relais » apparaît aussi dans les menus des sites.
    let i = lines.findIndex(l => l.length < 45 && /^(votre |le )?(lieu de (retrait|livraison)|point de retrait|adresse de retrait)\s*:?$/i.test(l));
    if (i < 0) i = lines.findIndex(l => l.length < 30 && /^(votre |mon )(point relais|locker)\s*:?$/i.test(l));
    if (i < 0) return '';
    const next = lines.slice(i + 1, i + 6).filter(l => l.length < 70 && !/voir|itin[ée]raire|horaires|plan|changer|modifier|ouvert|ferm[ée]|^\d{2}\/\d{2}/i.test(l));
    const name = next[0] || '';
    const city = next.slice(1).find(l => /\b\d{5}\b/.test(l)) || '';
    return name ? [tidy(name), tidy(city.replace(/^.*?(\d{5}\s+.+)$/, '$1'))].filter(Boolean).join(', ') : '';
  }

  const PARSERS = {
    // Chronopost et La Poste : le statut vient déjà de leur service ; la page sert
    // seulement à connaître le point relais (que leur service ne nomme pas).
    'www.chronopost.fr': {
      number: () => new URLSearchParams(location.search).get('listeNumerosLT'),
      events: () => [],
      relay: relayFromText,
      history: false,
    },
    'www.laposte.fr': {
      number: () => new URLSearchParams(location.search).get('code'),
      events: () => [],
      relay: relayFromText,
      history: false,
    },
    // globale.cyrusfields.eu/tracking/39/GE…-1-36
    'globale.cyrusfields.eu': {
      number: () => location.pathname.split('/').filter(Boolean).pop(),
      events(text) {
        // « 14/12/2026 \n 18:29hs. \n IN - In transit »
        const out = [];
        const re = /(\d{2})\/(\d{2})\/(\d{4})\s*\n\s*(\d{2}):(\d{2})\s*hs?\.?\s*\n\s*([^\n]+)/g;
        let m;
        while ((m = re.exec(text))) {
          out.push({ time: iso(m[1], m[2], m[3], m[4], m[5]), text: m[6].replace(/^[A-Z]{2,3}\s*-\s*/, '').trim(), place: '' });
        }
        return out;
      },
    },
    // www.mondialrelay.fr/suivi-de-colis/?numeroExpedition=…
    'www.mondialrelay.fr': {
      number: () => new URLSearchParams(location.search).get('numeroExpedition'),
      events(text) {
        const out = [];
        const detail = text.split(/SUIVI D[ÉE]TAILL[ÉE]/i)[1] || '';
        // « 07/12/2026 \n Colis livré … » puis éventuellement « 17:16 »
        const re = /(\d{2})\/(\d{2})\/(\d{4})\s*\n+\s*([^\n]+)(?:\n+\s*(\d{2}):(\d{2}))?/g;
        let m;
        while ((m = re.exec(detail))) {
          out.push({ time: iso(m[1], m[2], m[3], m[5] || '12', m[6] || '00'), text: m[4].trim(), place: '' });
        }
        if (!out.length) {
          const status = (text.match(/STATUT\s*\n+\s*([^\n]+)/) || [])[1];
          const when = text.match(/Mis à jour le (\d{2})\/(\d{2})\/(\d{4}) à (\d{2}):(\d{2})/);
          if (status && when) out.push({ time: iso(when[1], when[2], when[3], when[4], when[5]), text: status.trim(), place: '' });
        }
        return out;
      },
      relay: relayFromText,
      history: true,
    },
  };

  const parser = PARSERS[location.hostname];
  const number = (parser?.number() || '').toUpperCase();
  if (!parser || !number) return;
  // La page se remplit après coup : on envoie l'historique dès qu'il est là, puis encore
  // une fois quand le lieu de retrait apparaît (jusqu'à 15 s).
  let tries = 0;
  let sent = '';
  const timer = setInterval(() => {
    const text = document.body?.innerText || '';
    const events = parser.events(text);
    const relay = parser.relay ? parser.relay(text) : '';
    const key = events.length + '|' + relay;
    if ((events.length || relay) && key !== sent) {
      sent = key;
      api.runtime.sendMessage(events.length ? { type: 'pageStatus', number, events, relay } : { type: 'pageRelay', number, relay }).catch(() => {});
    }
    const done = relay && (events.length || !parser.history);
    if (done || ++tries > 30) clearInterval(timer);
  }, 500);
})();
