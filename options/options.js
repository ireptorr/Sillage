const $ = (s) => document.querySelector(s);
const send = (msg) => ext.runtime.sendMessage(msg);

function flash(text, isError) {
  const el = $('#saved');
  el.textContent = text;
  el.classList.toggle('bad', !!isError);
  el.classList.add('show');
  clearTimeout(flash.t);
  flash.t = setTimeout(() => el.classList.remove('show'), isError ? 6000 : 2600);
}

function pill(id, text, state) {
  const el = $(id);
  el.textContent = text;
  el.className = 'pill' + (state ? ' ' + state : '');
}

function translatePage() {
  I18N.apply();
  document.title = t('o_title');
  for (const o of document.querySelectorAll('#gmail-days option')) o.textContent = t('days', Number(o.value));
  for (const o of document.querySelectorAll('#refresh option')) o.textContent = t('every', Number(o.value));
}

async function load() {
  const s = await Store.getSettings();
  $('#language').value = s.language || 'auto';
  $('#gmail-session').checked = s.gmailSession;
  $('#notify').checked = s.notify !== false;
  $('#nav-notify').classList.toggle('on', s.notify !== false);
  $('#gmail-client').value = s.gmailClientId;
  $('#gmail-days').value = String(s.gmailLookbackDays);
  $('#track-key').value = s.trackApiKey;
  $('#postal-code').value = s.postalCode || '';
  $('#refresh').value = String(s.refreshHours);
  showForwarders(s);
  $('#redirect-url').textContent = ext.identity.getRedirectURL();

  const state = $('#gmail-state');
  state.textContent = s.gmailEnabled ? t('g_connected') : '';
  state.title = s.gmailEnabled ? s.gmailEmail : '';
  state.classList.toggle('on', s.gmailEnabled);
  $('#gmail-connect').textContent = s.gmailEnabled ? t('g_reconnect') : t('g_connect');
  $('#gmail-disconnect').hidden = !s.gmailEnabled;

  const gmailOn = s.gmailSession || s.gmailEnabled;
  pill('#pill-gmail', s.gmailEnabled ? t('p_gmail_adv') : gmailOn ? t('p_on') : t('p_off'), gmailOn ? 'on' : '');
  $('#nav-gmail').className = 'dot' + (gmailOn ? ' on' : '');

  const trackOn = !!s.trackApiKey;
  const half = trackOn && !s.postalCode;
  pill('#pill-track', trackOn ? (half ? t('p_postal') : t('p_on')) : t('p_laposte'), trackOn ? (half ? 'half' : 'on') : 'half');
  $('#nav-track').className = 'dot ' + (trackOn && !half ? 'on' : 'half');
  $('#guide-17').open = !trackOn;
  if (trackOn) showQuota(s.trackApiKey);
  else $('#quota').textContent = t('q_free');
}

// Quota restant chez 17TRACK (affichage indicatif, sans bloquer si l'appel échoue).
async function showQuota(key) {
  const el = $('#quota');
  el.className = '';
  el.textContent = t('q_saved');
  try {
    const res = await fetch('https://api.17track.net/track/v2.2/getquota', {
      method: 'POST', headers: { '17token': key, 'Content-Type': 'application/json' }, body: '{}',
    });
    const json = await res.json().catch(() => null);
    const d = json?.data;
    if (res.ok && json?.code === 0 && d && d.quota_remain != null) {
      el.textContent = t('q_ok', d.quota_remain, d.quota_total);
      el.className = 'ok';
    } else if (res.status === 401) {
      el.textContent = t('q_bad');
      el.className = 'bad';
    }
  } catch { /* hors ligne : on garde « Clé enregistrée » */ }
}

// Firefox traite les host_permissions comme optionnelles : on les demande ici.
async function ensureHosts(origins) {
  // Appel direct (sans await préalable) pour conserver le geste utilisateur.
  if (!ext.permissions?.request) return Promise.resolve(true);
  return ext.permissions.request({ origins }).catch(() => false);
}

$('#gmail-session').addEventListener('change', async (e) => {
  const on = e.target.checked;
  if (on && !(await ensureHosts(['https://mail.google.com/*']))) {
    e.target.checked = false;
    return flash(t('f_denied'), true);
  }
  await Store.saveSettings({ gmailSession: on });
  await load();
  flash(on ? t('f_on') : t('f_off'));
  if (on) {
    const r = await send({ type: 'sync' });
    if (r?.ok && r.result.errors.length) flash(r.result.errors.join(' · '), true);
    else if (r?.ok) flash(t('f_found', r.result.added));
  }
});
$('#gmail-client').addEventListener('change', async (e) => {
  await Store.saveSettings({ gmailClientId: e.target.value.trim() });
  flash(t('f_saved'));
});
$('#gmail-days').addEventListener('change', async (e) => {
  await Store.saveSettings({ gmailLookbackDays: Number(e.target.value) });
  await Store.set({ gmailSeen: [] });
  flash(t('f_saved'));
});
$('#track-key').addEventListener('change', async (e) => {
  const key = e.target.value.trim();
  if (key && !(await ensureHosts(['https://api.17track.net/*']))) return flash(t('f_denied'), true);
  await Store.saveSettings({ trackApiKey: key });
  flash(key ? t('f_key') : t('f_key_removed'));
  await load();
  if (key) send({ type: 'sync' });
});
// Adresses de réexpédition : importées depuis le compte, relevées dans les mails, ou ajoutées à la main.
const regionName = (code) => {
  try { return code ? new Intl.DisplayNames([I18N.locale()], { type: 'region' }).of(code) : ''; } catch { return code; }
};
function showForwarders(s) {
  // Un bouton par compte que Sillage sait lire : un clic, rien à saisir.
  const box = $('#fwd-import');
  box.replaceChildren(...Object.entries(Forwarders.IMPORTERS).map(([id, imp]) => {
    const btn = document.createElement('button');
    btn.className = 'btn signal';
    btn.textContent = t('t_fwd_import', imp.name);
    btn.addEventListener('click', () => importForwarders(id, imp, btn));
    return btn;
  }));
  const list = $('#fwd-list');
  const all = Forwarders.list(s.forwarders).sort((a, b) => a.name.localeCompare(b.name) || regionName(a.country).localeCompare(regionName(b.country)));
  list.replaceChildren(...all.map((w) => {
    const li = document.createElement('li');
    const b = document.createElement('b');
    b.textContent = w.name;
    const where = document.createElement('span');
    where.className = 'fwd-where';
    where.textContent = [regionName(w.country), w.city].filter(Boolean).join(' · ');
    const code = document.createElement('code');
    code.textContent = w.postal;
    const remove = document.createElement('button');
    remove.className = 'link';
    remove.textContent = t('t_fwd_remove');
    remove.addEventListener('click', async () => {
      const cur = await Store.getSettings();
      const forwarders = Forwarders.normalize(cur.forwarders);
      forwarders[w.name] = (forwarders[w.name] || []).filter(x => x.postal !== w.postal);
      const patch = { forwarders };
      // Plus aucun entrepôt : ce réexpéditeur n'est plus relevé automatiquement dans les mails.
      if (!forwarders[w.name].length) {
        delete forwarders[w.name];
        patch.forwardersOff = [...new Set([...(cur.forwardersOff || []), w.name])];
      }
      await Store.saveSettings(patch);
      flash(t('f_fwd_removed'));
      await load();
    });
    li.append(b, where, code, remove);
    return li;
  }));
  if (!all.length) {
    const li = document.createElement('li');
    li.className = 'none';
    li.textContent = t('t_fwd_none');
    list.append(li);
  }
}
async function importForwarders(id, imp, btn) {
  // Demandé tout de suite, pendant le clic : le navigateur l'exige.
  const granted = ensureHosts([imp.origin]);
  if (!(await granted)) return flash(t('f_denied'), true);
  btn.disabled = true;
  try {
    const r = (await send({ type: 'importForwarders', id }))?.result || {};
    if (r?.ok) flash(t('f_fwd_imported', r.count, r.name));
    else if (r?.login) {
      // Pas connecté : on ouvre la connexion, l'import se fait tout seul ensuite.
      ext.tabs.create({ url: r.url });
      flash(t('f_fwd_login', imp.name));
    } else flash(t('f_fwd_failed', imp.name), true);
  } finally {
    btn.disabled = false;
    await load();
  }
}
$('#fwd-add').addEventListener('click', async () => {
  const name = $('#fwd-name').value.trim();
  const postal = $('#fwd-postal').value.replace(/\s/g, '').toUpperCase();
  if (!name || !postal) return flash(t('f_fwd_need'), true);
  const cur = await Store.getSettings();
  const forwarders = Forwarders.normalize(cur.forwarders);
  const ws = forwarders[name] || [];
  if (!ws.some(w => w.postal === postal)) ws.push({ postal, city: '', country: '' });
  forwarders[name] = ws;
  await Store.saveSettings({ forwarders, forwardersOff: (cur.forwardersOff || []).filter(n => n !== name) });
  $('#fwd-name').value = '';
  $('#fwd-postal').value = '';
  flash(t('f_fwd'));
  await load();
  send({ type: 'sync' });
});
$('#postal-code').addEventListener('change', async (e) => {
  await Store.saveSettings({ postalCode: e.target.value.replace(/\s/g, '') });
  flash(t('f_postal'));
  await load();
  send({ type: 'sync' });
});
$('#refresh').addEventListener('change', async (e) => {
  await Store.saveSettings({ refreshHours: Number(e.target.value) });
  await send({ type: 'schedule' });
  flash(t('f_saved'));
});

$('#gmail-connect').addEventListener('click', async () => {
  const clientId = $('#gmail-client').value.trim();
  if (!clientId) return flash(t('f_need_id'), true);
  const granted = ensureHosts(['https://gmail.googleapis.com/*']);
  if (!(await granted)) return flash(t('f_denied'), true);
  await Store.saveSettings({ gmailClientId: clientId });
  flash(t('f_connecting'));
  try {
    await Gmail.connect();
  } catch (err) {
    return flash(t('f_conn_fail') + err.message, true);
  }
  flash(t('f_connected'));
  await load();
  const s = await send({ type: 'sync' });
  if (s?.ok) flash(t('f_found', s.result.added));
});
$('#gmail-disconnect').addEventListener('click', async () => {
  await Gmail.disconnect();
  await load();
  flash(t('f_disconnected'));
});
$('#copy-redirect').addEventListener('click', async (e) => {
  await navigator.clipboard.writeText(ext.identity.getRedirectURL());
  e.target.textContent = t('copied');
  flash(t('f_copied'));
});

$('#export').addEventListener('click', async () => {
  const packages = await Store.getPackages();
  const blob = new Blob([JSON.stringify(Object.values(packages), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'sillage-colis.json';
  a.click();
  URL.revokeObjectURL(a.href);
});
$('#reset').addEventListener('click', async () => {
  const btn = $('#reset');
  if (btn.dataset.confirm !== '1') {
    btn.dataset.confirm = '1';
    btn.textContent = t('d_confirm');
    setTimeout(() => { btn.dataset.confirm = ''; btn.textContent = t('d_reset'); }, 4000);
    return;
  }
  // On oublie aussi les mails déjà lus par l'extension : la prochaine synchronisation
  // retrouve les colis encore présents dans la boîte mail.
  await Store.set({
    packages: {}, ignored: [], gmailSeen: [], gmailSessionSeen: [], gmailSessionRetry: {},
    gmailRowSeen: [], gmailRowRetry: {}, gmailReread: [], gmailRereadTries: {}, agentShops: {}, lastSync: null,
  });
  await send({ type: 'badge' });
  send({ type: 'sync' });
  btn.dataset.confirm = '';
  btn.textContent = t('d_reset');
  flash(t('d_done'));
});

$('#notify').addEventListener('change', async (e) => {
  await Store.saveSettings({ notify: e.target.checked });
  $('#nav-notify').classList.toggle('on', e.target.checked);
  flash(t(e.target.checked ? 'f_notify_on' : 'f_notify_off'));
});

$('#language').addEventListener('change', async (e) => {
  await Store.saveSettings({ language: e.target.value });
  await I18N.init();
  translatePage();
  await load();
  flash(t('f_lang'));
});

translatePage();
load();
I18N.init().then(() => { translatePage(); load(); });
