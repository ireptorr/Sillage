// Script de contenu Gmail : analyse les mails que vous ouvrez, et signale à l'extension
// les mails de la liste qui parlent d'un envoi (même déjà lus). Aucun appel réseau ici.
(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  // Déjà actif dans cet onglet (le script est aussi injecté dans les onglets Gmail déjà
  // ouverts quand l'extension est installée ou mise à jour). Une copie dont l'extension
  // a été rechargée n'est plus « vivante » : la nouvelle prend le relais.
  if (globalThis.__sillageGmail?.alive()) return;
  globalThis.__sillageGmail = { alive: () => { try { return !!api.runtime?.id; } catch { return false; } } };
  let timer = null;

  // Clé de session « ik », utile pour lire le mail complet en arrière-plan.
  function captureIk() {
    for (const s of document.scripts) {
      const t = s.textContent;
      if (!t || !t.includes('GLOBALS')) continue;
      const m = t.match(/GLOBALS\s*=\s*\[([\s\S]{0,2000})/);
      if (!m) continue;
      const strings = m[1].split(',').map(x => x.trim());
      const ik = (strings[9] || '').replace(/"/g, '');
      if (/^[0-9a-f]{8,12}$/.test(ik)) {
        const account = (location.pathname.match(/\/u\/(\d+)/) || [])[1] || '0';
        api.runtime.sendMessage({ type: 'gmailIk', ik, account });
      }
      return;
    }
  }

  function scan() {
    const bodies = document.querySelectorAll('div.a3s:not([data-colis])');
    if (!bodies.length) return;
    const subject = document.querySelector('h2.hP')?.textContent || '';
    // Adresse du compte, visible dans le titre de l'onglet : « … - moi@gmail.com - Gmail ».
    const me = (document.title.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/) || [''])[0].toLowerCase();
    const items = [];
    for (const b of bodies) {
      b.setAttribute('data-colis', '1');
      const msg = b.closest('[data-message-id], .gs') || b;
      const gd = msg.querySelector('.gD');
      const from = gd?.getAttribute('name') || gd?.textContent || '';
      const email = (gd?.getAttribute('email') || '').toLowerCase();
      if (me && email === me) continue; // mail envoyé par vous-même
      items.push({
        sender: `${from} ${email}\n${subject}`,
        text: subject + '\n' + b.innerText.slice(0, 100000),
        links: [...b.querySelectorAll('a[href]')].map(a => a.href).slice(0, 500),
        // HTML pour retrouver le QR code, date du mail (« 15 déc. 2026, 21:55 ») pour les délais.
        html: b.innerHTML.length < 400000 ? b.innerHTML : '',
        dateText: msg.querySelector('.g3')?.getAttribute('title') || msg.querySelector('.g3')?.textContent || '',
        from,
      });
    }
    if (items.length) api.runtime.sendMessage({ type: 'gmailOpened', items }).catch(() => {});
  }

  // Lignes de la liste des mails (y compris les mails déjà lus, que le flux Atom ne donne pas).
  // On n'envoie que l'expéditeur, l'objet, l'aperçu et les identifiants : l'arrière-plan
  // lit le mail complet seulement s'il parle d'un envoi, une seule fois par mail.
  const doneRows = new Set();
  let lastRows = 0;
  function rows() {
    if (Date.now() - lastRows < 4000) return;
    lastRows = Date.now();
    const me = (document.title.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/) || [''])[0].toLowerCase();
    const out = [];
    for (const tr of document.querySelectorAll('tr.zA')) {
      const ref = tr.querySelector('[data-legacy-thread-id], [data-thread-id]');
      if (!ref) continue;
      const ids = [ref.getAttribute('data-legacy-last-message-id'), ref.getAttribute('data-legacy-last-non-draft-message-id'),
        ref.getAttribute('data-legacy-thread-id'), ref.getAttribute('data-thread-id')].filter(Boolean);
      const key = ids.join('|');
      if (!key || doneRows.has(key)) continue;
      const who = tr.querySelector('.yW [email]');
      const email = (who?.getAttribute('email') || '').toLowerCase();
      if (me && email === me) { doneRows.add(key); continue; }
      out.push({ key, ids, email, from: who?.getAttribute('name') || who?.textContent || '',
        title: tr.querySelector('.bog')?.textContent || '', summary: tr.querySelector('.y2')?.textContent || '' });
      if (out.length >= 60) break;
    }
    if (!out.length) return;
    const account = (location.pathname.match(/\/u\/(\d+)/) || [])[1] || '0';
    api.runtime.sendMessage({ type: 'gmailRows', rows: out, account })
      .then((r) => { for (const k of r?.result?.done || []) doneRows.add(k); })
      .catch(() => {});
  }

  let rowTimer = null;
  const observer = new MutationObserver(() => {
    // Extension rechargée ou désactivée : cette copie s'arrête.
    if (!globalThis.__sillageGmail?.alive()) { observer.disconnect(); return; }
    clearTimeout(timer);
    timer = setTimeout(scan, 800);
    clearTimeout(rowTimer);
    rowTimer = setTimeout(rows, 2500);
  });
  observer.observe(document.body, { childList: true, subtree: true });

  setTimeout(captureIk, 3000);
  setTimeout(rows, 3500);
})();
