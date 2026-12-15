// Script de la page Gmail elle-même (monde « MAIN »). Gmail signe ses requêtes de
// synchronisation avec deux en-têtes (jeton anti-CSRF, informations du client). On les relève
// au passage, sans rien modifier, et on les donne au script de contenu de Sillage : il peut
// alors lancer la même recherche que la barre de Gmail, dans toute la boîte. Aucun appel réseau ici.
(() => {
  if (window.__sillagePage) return;
  window.__sillagePage = true;
  const WANTED = ['X-Gmail-BTAI', 'X-Framework-Xsrf-Token'];
  const SYNC = /\/sync\/u\/\d+\/i\//;
  const kept = {};
  const share = () => {
    if (WANTED.every(k => kept[k])) document.dispatchEvent(new CustomEvent('sillage-gmail-headers', { detail: JSON.stringify(kept) }));
  };
  const note = (name, value) => {
    const k = WANTED.find(w => w.toLowerCase() === String(name).toLowerCase());
    if (!k || !value || kept[k] === value) return;
    kept[k] = String(value);
    share();
  };
  // Le script de contenu redemande les en-têtes quand il démarre (il peut arriver après eux).
  document.addEventListener('sillage-gmail-ask', share);

  const open = XMLHttpRequest.prototype.open;
  const setHeader = XMLHttpRequest.prototype.setRequestHeader;
  XMLHttpRequest.prototype.open = function (method, url) {
    this.__sillageSync = SYNC.test(String(url));
    return open.apply(this, arguments);
  };
  XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
    if (this.__sillageSync) note(name, value);
    return setHeader.apply(this, arguments);
  };
  const pageFetch = window.fetch;
  window.fetch = function (input, init) {
    try {
      const url = typeof input === 'string' ? input : input?.url || '';
      if (SYNC.test(url)) {
        const h = new Headers(init?.headers || (typeof input === 'object' ? input.headers : undefined));
        for (const k of WANTED) note(k, h.get(k));
      }
    } catch { /* jamais bloquant */ }
    return pageFetch.apply(this, arguments);
  };
})();
