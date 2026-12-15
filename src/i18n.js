// Traductions FR / EN. La langue suit celle du navigateur (français si elle commence par « fr »,
// anglais sinon), sauf si l'utilisateur en choisit une dans les réglages.
(function () {
  const pl = (n, one, many) => `${n} ${n > 1 ? many : one}`;

  const fr = {
    // Statuts
    st_unknown: 'En attente d’informations', st_info: 'Étiquette créée', st_transit: 'En route',
    st_out: 'En cours de livraison', st_pickup: 'À retirer en point relais', st_delivered: 'Livré', st_collected: 'Retiré', n_until: (d) => `À retirer avant ${d}`, n_last_day: 'Dernier jour pour le retirer', n_tomorrow: 'À retirer avant demain soir', dl_until: (d) => `Avant ${d}`, dl_today: 'Dernier jour !', dl_tomorrow: 'Avant demain', dl_late: 'Délai dépassé',
    nt_h2: 'Notifications', nt_p: 'Une alerte quand un colis part en livraison, arrive en point relais, est livré ou a un souci, et la veille de la date limite de retrait.', nt_label: 'Activer les notifications', f_notify_on: 'Notifications activées.', f_notify_off: 'Notifications coupées.', nav_notify: 'Notifications', st_pickup_locker: 'À retirer en Locker', from_locker: 'en Locker', from_relay: 'en point relais', legend_locker: 'En locker', at_time: (h) => `à ${h}`,
    st_failed: 'Échec de livraison', st_exception: 'Incident', st_expired: 'Suivi expiré', st_quiet: 'Sans nouvelles',
    carrier_unknown: 'Transporteur inconnu',

    // Fenêtre
    add_title: 'Ajouter un numéro', scan_title: 'Chercher des numéros de suivi dans l’onglet actif',
    scan_label: 'Analyser la page', sync_title: 'Actualiser', settings_title: 'Réglages',
    add_number: 'Numéro de suivi', add_label: 'Nom (facultatif)', add_submit: 'Suivre',
    tab_active: 'En cours', tab_done: 'Terminés', close: 'Fermer',
    legend_ready: 'Préparé', legend_route: 'En route', legend_delivery: 'Livraison', legend_relay: 'Au relais', legend_done: 'Livré',
    copy: 'Copier', copied: 'Copié', field_name: 'Nom', field_carrier: 'Transporteur',
    open_carrier: 'Suivre chez le transporteur', archive: 'Marquer terminé', unarchive: 'Remettre en cours', remove: 'Supprimer',
    head_count: ' colis en chemin', head_none: 'Rien en chemin.',
    meta_today: (n) => `${pl(n, 'livraison', 'livraisons')} aujourd’hui`,
    meta_pickup: (n) => `${n} colis à retirer`,
    meta_todrop: (n) => `${n} à déposer`, st_todrop: 'À déposer', st_dropped: 'Déposé',
    pass_pickup: 'Code de retrait', pass_drop: 'Code de dépôt', pass_qr: 'QR code', pass_qr_hide: 'Masquer', pass_qr_show: 'Afficher le QR code de retrait', pass_qr_show_drop: 'Afficher le QR code de dépôt',
    pass_qr_fail: 'QR code introuvable. Ouvrez le mail pour l’afficher.', qr_hint_pickup: 'À présenter au point relais ou au locker',
    qr_hint_drop: 'À scanner au point relais ou au locker', qr_open: 'Ouvrir en grand', mark_dropped: 'C’est déposé',
    tl_todrop: 'En attente du dépôt. Le suivi commencera quand le colis sera déposé.', n_code: (c) => `Code de retrait : ${c}`,
    n_drop_until: (d) => `À déposer avant ${d}`, n_drop_tomorrow: 'À déposer avant demain soir', n_drop_last_day: 'Dernier jour pour le déposer',
    meta_updated: (t) => 'Mis à jour ' + t,
    rel_now: 'à l’instant', rel_min: (m) => `il y a ${m} min`, rel_h: (h) => `il y a ${h} h`, rel_d: (d) => `il y a ${d} j`,
    empty_done_t: 'Aucun colis terminé', empty_done: 'Les colis livrés arrivent ici automatiquement.',
    empty_gmail_t: 'Tout est arrivé', empty_gmail: 'Sillage surveille Gmail : vos prochains envois apparaîtront ici tout seuls.',
    empty_new_t: 'Bienvenue sur Sillage', empty_new: 'Connectez Gmail pour retrouver vos colis automatiquement, ou ajoutez un numéro avec le bouton +.',
    open_settings: 'Ouvrir les réglages',
    eta_on: (d) => `Arrive ${d}`, eta_today: 'Arrive aujourd’hui', eta_tomorrow: 'Arrive demain', eta_range: (a, b) => `Arrive entre le ${a} et le ${b}`,
    eta_late: (d) => `Prévu le ${d}`, eta_src_carrier: 'Date estimée par le transporteur', eta_src_mail: 'Date estimée indiquée dans le mail',
    via_forwarder: (f) => `Envoyé à votre adresse ${f}, qui le réexpédiera`, leg_before: (c) => `Avant : ${c}`,
    removed: (n) => `${n} supprimé.`, undo: 'Annuler',
    group_count: (n) => `${n} colis`, just_now: 'à l’instant', last_news: (d) => `Dernière nouvelle : ${d}`, added_on: (d) => `Ajouté le ${d}`, mail_on: (d) => `Mail reçu le ${d}`,
    lbl_open_page: 'Ouvrez le suivi pour l’actualiser', lbl_postal: 'Code postal requis',
    lbl_unavailable: 'Statut momentanément indisponible', lbl_pending: 'Suivi demandé, réponse sous peu',
    lbl_see_carrier: 'Voir le suivi chez le transporteur',
    tl_detail: 'Détail : ',
    lbl_carrier: 'Transporteur à préciser',
    err17_carrier: '17TRACK ne reconnaît pas le transporteur de ce numéro. Choisissez-le dans « Transporteur » juste en dessous, le suivi se relance aussitôt.',
    err17_invalid: '17TRACK refuse ce numéro. Vérifiez-le, ou suivez le colis chez le transporteur.',
    err17_quota: 'Quota 17TRACK atteint pour le moment. Le suivi reprendra tout seul plus tard.',
    err17_key: 'Clé 17TRACK refusée. Vérifiez-la dans les réglages (Statuts en direct).',
    err17_network: 'Service de suivi injoignable pour le moment. Nouvel essai au prochain passage.',
    err17_other: 'Le service de suivi n’a pas pu donner de nouvelles pour l’instant. Nouvel essai au prochain passage.', tl_page: 'Cliquez sur « Suivre chez le transporteur » : l’historique s’affichera ici.',
    tl_pending: '17TRACK interroge le transporteur, l’historique arrive dans quelques minutes.',
    tl_none: 'Pas encore d’événement.', tl_carrier: 'Historique disponible sur le site du transporteur.',
    n_new: (n) => n > 1 ? `${n} nouveaux colis détectés.` : '1 nouveau colis détecté.',
    bad_number: 'Ce numéro ne ressemble pas à un numéro de suivi.', already: 'Ce colis est déjà suivi.',
    scan_fail: 'Impossible d’analyser cette page.',
    found_n: (n) => n > 1 ? `${n} numéros trouvés sur la page` : '1 numéro trouvé sur la page',
    found_none: 'Aucun nouveau numéro sur cette page', add: 'Ajouter',

    // Messages d'arrière-plan
    err_postal: 'Code postal requis : renseignez-le dans les réglages (Statuts en direct).',
    err_gmail: 'Gmail : ', err_status: 'Statuts : ',
    err_session: 'session Gmail introuvable (connectez-vous à Gmail dans ce navigateur).',
    err_clientid: 'Client ID Google manquant (voir Réglages).',
    err_scope: 'accès à Gmail non autorisé. Reconnectez-vous et cochez la case « Consulter vos e-mails ».',
    err_reconnect: 'Reconnexion à Gmail nécessaire.', err_expired: 'Session Gmail expirée.',
    err_denied: (d) => `accès refusé par Google (${d}). Reconnectez Gmail dans les réglages en cochant l’accès aux e-mails.`,
    err_http: (s) => `erreur ${s}`,

    // Réglages
    o_title: 'Réglages · Sillage', tagline: 'La trace de vos colis.',
    nav_gmail: 'Gmail', nav_track: 'Statuts en direct', nav_webmails: 'Autres boîtes mail', nav_data: 'Données', nav_lang: 'Langue',
    privacy: 'Tout reste dans votre navigateur. Les mails sont lus en lecture seule et ne sont jamais conservés : seuls les numéros de suivi le sont.',
    o_h1: 'Réglages', o_lead: 'Deux minutes de configuration, et Sillage retrouve et suit vos colis tout seul.',
    g_h2: 'Gmail', g_p: 'Sillage lit vos mails d’expédition et en extrait les numéros de suivi.',
    g_auto: 'Détection automatique',
    g_auto_p: 'Aucune configuration : Sillage utilise votre session Gmail ouverte dans ce navigateur. Les nouveaux mails sont vérifiés toutes les 2 minutes, et les mails déjà lus le sont dès que Gmail est ouvert.',
    g_adv: 'Mode avancé : retrouver aussi les anciens mails déjà lus',
    g_adv_p: 'Passe par l’API officielle de Google. Environ 5 minutes, une seule fois.',
    g1_h: 'Créez un projet Google Cloud',
    g1_p: 'Connectez-vous avec le compte Gmail à suivre. Dans « Nom du projet », écrivez <b>Sillage</b>, puis cliquez sur <b>Créer</b>. Attendez la notification « Projet créé » (environ 10 secondes).',
    g1_btn: 'Ouvrir Google Cloud',
    g1_tip: 'En haut à gauche, vérifiez que le projet affiché est bien « Sillage ». Sinon, cliquez sur le nom du projet et choisissez-le.',
    g2_h: 'Activez l’API Gmail', g2_p: 'Sur la page « Gmail API », cliquez sur le bouton bleu <b>Activer</b>.', g2_btn: 'Ouvrir l’API Gmail',
    g3_h: 'Configurez l’écran de connexion', g3_p: 'Cliquez sur <b>Commencer</b>, puis remplissez les 4 étapes :',
    g3_a: '<b>Informations sur l’application</b> : nom <b>Sillage</b>, et votre adresse dans « Adresse e-mail d’assistance ». Cliquez sur <b>Suivant</b>.',
    g3_b: '<b>Cible</b> : choisissez <b>Externe</b>, puis <b>Suivant</b>.',
    g3_c: '<b>Coordonnées</b> : votre adresse e-mail, puis <b>Suivant</b>.',
    g3_d: '<b>Terminer</b> : cochez « J’accepte le règlement… », cliquez sur <b>Continuer</b>, puis sur <b>Créer</b>.',
    g3_btn: 'Ouvrir Google Auth Platform',
    g4_h: 'Ajoutez-vous comme utilisateur test',
    g4_p: 'Dans la page « Audience », descendez jusqu’à <b>Utilisateurs test</b>, cliquez sur <b>+ Add users</b>, saisissez votre adresse Gmail, puis <b>Enregistrer</b>.',
    g4_btn: 'Ouvrir Audience',
    g5_h: 'Créez l’identifiant de Sillage',
    g5_p: 'Dans « Type d’application », choisissez <b>Application Web</b> et nommez-le <b>Sillage</b>. Sous <b>URI de redirection autorisés</b>, cliquez sur <b>+ Ajouter un URI</b> et collez cette adresse :',
    g5_p2: 'Cliquez ensuite sur <b>Créer</b> en bas de la page.', g5_btn: 'Créer le client',
    g6_h: 'Collez l’ID client et connectez-vous',
    g6_p: 'Une fenêtre affiche votre <b>ID client</b> (il se termine par <code>.apps.googleusercontent.com</code>). Copiez-le ici :',
    g6_days: 'Analyser les mails des', days: (n) => `${n} derniers jours`,
    g_connect: 'Connecter Gmail', g_reconnect: 'Reconnecter', g_disconnect: 'Déconnecter', g_connected: 'Connecté',
    g6_tip: 'Google affiche « Google n’a pas validé cette application » : c’est normal, c’est votre propre application. Cliquez sur <b>Continuer</b>, autorisez la lecture de Gmail, puis <b>Continuer</b>.',
    t_h2: 'Statuts en direct',
    t_p: 'La Poste, Colissimo, Chronopost, GLS, DHL, Mondial Relay, Colis Privé, Relais Colis et Cainiao (AliExpress) sont suivis directement auprès du transporteur, sans rien configurer. Pour les autres (UPS, DPD, FedEx, Amazon…), et en secours si un transporteur ne répond pas, Sillage passe par <b>17TRACK</b>, gratuit avec une clé personnelle.',
    t_key: 'Clé API 17TRACK', t_key_ph: 'Collez votre clé ici', t_postal: 'Code postal de livraison', t_postal_ph: 'Ex. 75011',
    t_postal_hint: 'Demandé par Mondial Relay et Colis Privé pour afficher le suivi. GLS et DHL donnent plus de détails avec.',
    t_fwd: 'Adresses de réexpédition', t_fwd_name_ph: 'Nom (ex. ColisExpat)', t_fwd_postal_ph: 'Code postal', t_fwd_add: 'Ajouter', t_fwd_remove: 'Retirer', t_fwd_none: 'Aucune pour l’instant.',
    t_fwd_hint: 'Importées depuis votre compte en un clic, ou relevées toutes seules dans les mails des transporteurs. Le code postal de l’entrepôt sert à obtenir le suivi détaillé des colis qui y vont (GLS, DPD, DHL…).',
    f_fwd: 'Adresse enregistrée.', f_fwd_removed: 'Adresse retirée.', f_fwd_need: 'Indiquez un nom et un code postal.',
    t_fwd_import: (n) => `Importer mes adresses ${n}`, f_fwd_imported: (c, n) => `${c} adresse${c > 1 ? 's' : ''} ${n} importée${c > 1 ? 's' : ''}.`,
    f_fwd_login: (n) => `Connectez-vous à ${n} dans l’onglet ouvert : vos adresses seront importées toutes seules.`, f_fwd_failed: (n) => `Adresses ${n} introuvables. Réessayez dans un instant.`, t_refresh: 'Actualiser les statuts',
    every: (n) => n === 1 ? 'toutes les heures' : `toutes les ${n} heures`,
    t_guide: 'Comment obtenir ma clé 17TRACK ?', t_guide_p: 'Gratuit, environ 5 minutes. 200 colis offerts, les actualisations ne comptent pas.',
    k1_h: 'Créez un compte développeur', k1_p: 'Sur le site de l’API 17TRACK, cliquez sur <b>S’inscrire</b> (ou « Register »).', k1_btn: 'Ouvrir 17TRACK API',
    k1_tip: '<b>Important :</b> 17TRACK refuse les adresses Gmail, Outlook, Hotmail, Yahoo… Utilisez une adresse avec votre propre nom de domaine (par exemple <code>contact@votre-site.fr</code>).',
    k2_h: 'Remplissez le questionnaire', k2_p: 'Il n’engage à rien. Choisissez simplement les réponses les plus proches :',
    k2_a: '<b>Cas d’utilisation</b> : suivi de colis pour une boutique ou un usage personnel.',
    k2_b: '<b>Exigences fonctionnelles</b> : suivi et statut des colis.',
    k2_c: '<b>Transporteurs</b> : ceux que vous utilisez (La Poste, Mondial Relay, Chronopost, UPS, DPD…).',
    k2_d: '<b>Volume</b> : la plus petite tranche proposée.',
    k2_p2: 'Validez, puis confirmez votre adresse avec le lien reçu par e-mail.',
    k3_h: 'Copiez votre clé',
    k3_p: 'Connectez-vous au tableau de bord. Dans le menu de gauche, ouvrez <b>Paramètres</b>. Dans la section <b>Sécurité</b>, sur la ligne <b>Clé</b>, cliquez sur la petite icône de copie à droite.',
    k3_btn: 'Ouvrir les paramètres 17TRACK',
    k4_h: 'Collez-la dans Sillage',
    k4_p: 'Collez la clé dans le champ <b>Clé API 17TRACK</b> ci-dessus, puis votre code postal. C’est enregistré automatiquement, et vos colis se mettent à jour dans la minute.',
    w_h2: 'Autres boîtes mail',
    w_p1: 'Outlook, Yahoo, Proton, Orange, iCloud ou tout autre webmail : ouvrez le mail d’expédition, puis cliquez sur l’icône',
    w_p2: 'dans la fenêtre de Sillage. Les numéros trouvés vous sont proposés, sans accès permanent à vos pages.',
    d_h2: 'Données', d_p: 'Exportez vos colis au format JSON, ou repartez de zéro.', d_export: 'Exporter', d_reset: 'Tout effacer',
    d_confirm: 'Confirmer l’effacement', d_done: 'Données effacées.',
    l_h2: 'Langue', l_p: 'Par défaut, Sillage suit la langue de votre navigateur.', l_auto: 'Automatique (navigateur)',
    p_gmail_adv: 'Mode avancé actif', p_on: 'Actif', p_off: 'Désactivé', p_postal: 'Code postal manquant', p_laposte: 'Suivi direct seulement',
    q_free: '200 colis gratuits, les actualisations ne sont pas comptées.', q_saved: 'Clé enregistrée.',
    q_ok: (r, t) => `Clé valide · ${r} colis restants sur ${t}.`, q_bad: 'Clé refusée par 17TRACK : vérifiez qu’elle est complète.',
    f_denied: 'Autorisation refusée.', f_on: 'Activé. Vérification de Gmail…', f_off: 'Désactivé.',
    f_found: (n) => n > 1 ? `${n} colis détectés.` : `${n} colis détecté.`, f_saved: 'Enregistré.',
    f_key: 'Clé enregistrée.', f_key_removed: 'Clé retirée.', f_postal: 'Code postal enregistré.',
    f_need_id: 'Renseignez d’abord le Client ID.', f_connecting: 'Connexion…', f_conn_fail: 'Échec de la connexion : ',
    f_connected: 'Gmail connecté. Analyse des mails en cours…', f_disconnected: 'Gmail déconnecté.', f_copied: 'Adresse copiée.',
    f_lang: 'Langue enregistrée.',
  };

  const en = {
    st_unknown: 'Waiting for information', st_info: 'Label created', st_transit: 'On the way',
    st_out: 'Out for delivery', st_pickup: 'Ready for pickup', st_delivered: 'Delivered', st_collected: 'Collected', n_until: (d) => `Pick up before ${d}`, n_last_day: 'Last day to pick it up', n_tomorrow: 'Pick it up by tomorrow', dl_until: (d) => `By ${d}`, dl_today: 'Last day!', dl_tomorrow: 'By tomorrow', dl_late: 'Deadline passed',
    nt_h2: 'Notifications', nt_p: 'An alert when a parcel is out for delivery, ready for pickup, delivered or has a problem, and the day before the pickup deadline.', nt_label: 'Turn on notifications', f_notify_on: 'Notifications on.', f_notify_off: 'Notifications off.', nav_notify: 'Notifications', st_pickup_locker: 'Ready in a locker', from_locker: 'from a locker', from_relay: 'from a pickup point', legend_locker: 'In locker', at_time: (h) => `at ${h}`,
    st_failed: 'Delivery failed', st_exception: 'Exception', st_expired: 'Tracking expired', st_quiet: 'No news',
    carrier_unknown: 'Unknown carrier',

    add_title: 'Add a number', scan_title: 'Look for tracking numbers in the current tab',
    scan_label: 'Scan page', sync_title: 'Refresh', settings_title: 'Settings',
    add_number: 'Tracking number', add_label: 'Name (optional)', add_submit: 'Track',
    tab_active: 'In progress', tab_done: 'Done', close: 'Close',
    legend_ready: 'Ready', legend_route: 'On the way', legend_delivery: 'Delivery', legend_relay: 'Pickup', legend_done: 'Delivered',
    copy: 'Copy', copied: 'Copied', field_name: 'Name', field_carrier: 'Carrier',
    open_carrier: 'Track on carrier site', archive: 'Mark as done', unarchive: 'Move back', remove: 'Delete',
    head_count: (n) => n > 1 ? ' parcels on the way' : ' parcel on the way', head_none: 'Nothing on the way.',
    meta_today: (n) => n > 1 ? `${n} deliveries today` : '1 delivery today',
    meta_pickup: (n) => `${n} to pick up`,
    meta_todrop: (n) => `${n} to drop off`, st_todrop: 'To drop off', st_dropped: 'Dropped off',
    pass_pickup: 'Pickup code', pass_drop: 'Drop-off code', pass_qr: 'QR code', pass_qr_hide: 'Hide', pass_qr_show: 'Show pickup QR code', pass_qr_show_drop: 'Show drop-off QR code',
    pass_qr_fail: 'QR code not found. Open the email to see it.', qr_hint_pickup: 'Show it at the pickup point or locker',
    qr_hint_drop: 'Scan it at the pickup point or locker', qr_open: 'Open full size', mark_dropped: 'Dropped it off',
    tl_todrop: 'Waiting to be dropped off. Tracking starts once the parcel is dropped off.', n_code: (c) => `Pickup code: ${c}`,
    n_drop_until: (d) => `Drop off before ${d}`, n_drop_tomorrow: 'Drop it off by tomorrow', n_drop_last_day: 'Last day to drop it off',
    meta_updated: (t) => 'Updated ' + t,
    rel_now: 'just now', rel_min: (m) => `${m} min ago`, rel_h: (h) => `${h} h ago`, rel_d: (d) => `${d} d ago`,
    empty_done_t: 'No finished parcels', empty_done: 'Delivered parcels move here automatically.',
    empty_gmail_t: 'Everything has arrived', empty_gmail: 'Sillage is watching Gmail: your next shipments will show up here on their own.',
    empty_new_t: 'Welcome to Sillage', empty_new: 'Connect Gmail to find your parcels automatically, or add a number with the + button.',
    open_settings: 'Open settings',
    eta_on: (d) => `Arrives ${d}`, eta_today: 'Arrives today', eta_tomorrow: 'Arrives tomorrow', eta_range: (a, b) => `Arrives ${a} – ${b}`,
    eta_late: (d) => `Expected ${d}`, eta_src_carrier: 'Estimated by the carrier', eta_src_mail: 'Estimated date from the email',
    via_forwarder: (f) => `Sent to your ${f} address, which will forward it`, leg_before: (c) => `Before: ${c}`,
    removed: (n) => `${n} removed.`, undo: 'Undo',
    group_count: (n) => `${n} parcels`, just_now: 'just now', last_news: (d) => `Last update: ${d}`, added_on: (d) => `Added on ${d}`, mail_on: (d) => `Email received ${d}`,
    lbl_open_page: 'Open tracking to update it', lbl_postal: 'Postcode required',
    lbl_unavailable: 'Status temporarily unavailable', lbl_pending: 'Tracking requested, update soon',
    lbl_see_carrier: 'See tracking on carrier site',
    tl_detail: 'Details: ',
    lbl_carrier: 'Pick the carrier',
    err17_carrier: '17TRACK can’t tell which carrier this number belongs to. Pick it under “Carrier” just below and tracking restarts right away.',
    err17_invalid: '17TRACK rejects this number. Check it, or track the parcel on the carrier site.',
    err17_quota: '17TRACK quota reached for now. Tracking will resume on its own later.',
    err17_key: '17TRACK key rejected. Check it in the settings (Live status).',
    err17_network: 'The tracking service can’t be reached right now. Trying again next time.',
    err17_other: 'The tracking service has no update for now. Trying again next time.', tl_page: 'Click “Track on carrier site”: the history will show up here.',
    tl_pending: '17TRACK is asking the carrier, history will arrive in a few minutes.',
    tl_none: 'No events yet.', tl_carrier: 'History available on the carrier’s website.',
    n_new: (n) => n > 1 ? `${n} new parcels found.` : '1 new parcel found.',
    bad_number: 'This doesn’t look like a tracking number.', already: 'This parcel is already tracked.',
    scan_fail: 'This page can’t be scanned.',
    found_n: (n) => n > 1 ? `${n} numbers found on this page` : '1 number found on this page',
    found_none: 'No new numbers on this page', add: 'Add',

    err_postal: 'Postcode required: enter it in the settings (Live status).',
    err_gmail: 'Gmail: ', err_status: 'Status: ',
    err_session: 'no Gmail session found (sign in to Gmail in this browser).',
    err_clientid: 'Google Client ID missing (see Settings).',
    err_scope: 'Gmail access not granted. Reconnect and tick “View your email messages”.',
    err_reconnect: 'Please reconnect Gmail.', err_expired: 'Gmail session expired.',
    err_denied: (d) => `access denied by Google (${d}). Reconnect Gmail in the settings and allow email access.`,
    err_http: (s) => `error ${s}`,

    o_title: 'Settings · Sillage', tagline: 'Every parcel, traced.',
    nav_gmail: 'Gmail', nav_track: 'Live status', nav_webmails: 'Other mailboxes', nav_data: 'Data', nav_lang: 'Language',
    privacy: 'Everything stays in your browser. Emails are read-only and never stored: only tracking numbers are kept.',
    o_h1: 'Settings', o_lead: 'Two minutes of setup, and Sillage finds and tracks your parcels on its own.',
    g_h2: 'Gmail', g_p: 'Sillage reads your shipping emails and picks out the tracking numbers.',
    g_auto: 'Automatic detection',
    g_auto_p: 'No setup needed: Sillage uses the Gmail session open in this browser. New emails are checked every 2 minutes, and emails you already read are checked whenever Gmail is open.',
    g_adv: 'Advanced mode: also find parcels in older, already-read emails',
    g_adv_p: 'Uses Google’s official API. About 5 minutes, one time only.',
    g1_h: 'Create a Google Cloud project',
    g1_p: 'Sign in with the Gmail account you want to track. In “Project name”, type <b>Sillage</b>, then click <b>Create</b>. Wait for the “Project created” notification (about 10 seconds).',
    g1_btn: 'Open Google Cloud',
    g1_tip: 'At the top left, check that the selected project is “Sillage”. If not, click the project name and pick it.',
    g2_h: 'Enable the Gmail API', g2_p: 'On the “Gmail API” page, click the blue <b>Enable</b> button.', g2_btn: 'Open the Gmail API',
    g3_h: 'Set up the consent screen', g3_p: 'Click <b>Get started</b>, then fill in the 4 steps:',
    g3_a: '<b>App information</b>: name <b>Sillage</b>, and your address under “User support email”. Click <b>Next</b>.',
    g3_b: '<b>Audience</b>: choose <b>External</b>, then <b>Next</b>.',
    g3_c: '<b>Contact information</b>: your email address, then <b>Next</b>.',
    g3_d: '<b>Finish</b>: tick “I agree to the Google API Services: User Data Policy”, click <b>Continue</b>, then <b>Create</b>.',
    g3_btn: 'Open Google Auth Platform',
    g4_h: 'Add yourself as a test user',
    g4_p: 'On the “Audience” page, scroll down to <b>Test users</b>, click <b>+ Add users</b>, enter your Gmail address, then <b>Save</b>.',
    g4_btn: 'Open Audience',
    g5_h: 'Create Sillage’s client ID',
    g5_p: 'Under “Application type”, choose <b>Web application</b> and name it <b>Sillage</b>. Under <b>Authorized redirect URIs</b>, click <b>+ Add URI</b> and paste this address:',
    g5_p2: 'Then click <b>Create</b> at the bottom of the page.', g5_btn: 'Create the client',
    g6_h: 'Paste the client ID and connect',
    g6_p: 'A window shows your <b>Client ID</b> (it ends with <code>.apps.googleusercontent.com</code>). Paste it here:',
    g6_days: 'Scan emails from the', days: (n) => `last ${n} days`,
    g_connect: 'Connect Gmail', g_reconnect: 'Reconnect', g_disconnect: 'Disconnect', g_connected: 'Connected',
    g6_tip: 'Google shows “Google hasn’t verified this app”: that’s expected, it’s your own app. Click <b>Continue</b>, allow Gmail read access, then <b>Continue</b>.',
    t_h2: 'Live status',
    t_p: 'La Poste, Colissimo, Chronopost, GLS, DHL, Mondial Relay, Colis Privé, Relais Colis and Cainiao (AliExpress) are tracked straight from the carrier, with nothing to set up. For the others (UPS, DPD, FedEx, Amazon…), and as a backup when a carrier doesn’t answer, Sillage uses <b>17TRACK</b>, free with a personal key.',
    t_key: '17TRACK API key', t_key_ph: 'Paste your key here', t_postal: 'Delivery postcode', t_postal_ph: 'e.g. 75011',
    t_postal_hint: 'Required by Mondial Relay and Colis Privé to show tracking. GLS and DHL give more detail with it.',
    t_fwd: 'Forwarding addresses', t_fwd_name_ph: 'Name (e.g. ColisExpat)', t_fwd_postal_ph: 'Postcode', t_fwd_add: 'Add', t_fwd_remove: 'Remove', t_fwd_none: 'None yet.',
    t_fwd_hint: 'Imported from your account in one click, or picked up on their own from carrier emails. The warehouse postcode is used to get detailed tracking for parcels going there (GLS, DPD, DHL…).',
    f_fwd: 'Address saved.', f_fwd_removed: 'Address removed.', f_fwd_need: 'Enter a name and a postcode.',
    t_fwd_import: (n) => `Import my ${n} addresses`, f_fwd_imported: (c, n) => `${c} ${n} address${c > 1 ? 'es' : ''} imported.`,
    f_fwd_login: (n) => `Sign in to ${n} in the tab that just opened: your addresses will be imported on their own.`, f_fwd_failed: (n) => `Couldn’t find your ${n} addresses. Try again in a moment.`, t_refresh: 'Refresh statuses',
    every: (n) => n === 1 ? 'every hour' : `every ${n} hours`,
    t_guide: 'How do I get a 17TRACK key?', t_guide_p: 'Free, about 5 minutes. 200 parcels included, refreshes don’t count.',
    k1_h: 'Create a developer account', k1_p: 'On the 17TRACK API website, click <b>Register</b>.', k1_btn: 'Open 17TRACK API',
    k1_tip: '<b>Important:</b> 17TRACK rejects Gmail, Outlook, Hotmail, Yahoo… addresses. Use an address on your own domain (for example <code>contact@your-site.com</code>).',
    k2_h: 'Fill in the questionnaire', k2_p: 'It doesn’t commit you to anything. Just pick the closest answers:',
    k2_a: '<b>Use case</b>: parcel tracking for a shop or personal use.',
    k2_b: '<b>Functional requirements</b>: parcel tracking and status.',
    k2_c: '<b>Carriers</b>: the ones you use (La Poste, Mondial Relay, Chronopost, UPS, DPD…).',
    k2_d: '<b>Volume</b>: the smallest range offered.',
    k2_p2: 'Submit, then confirm your address with the link sent by email.',
    k3_h: 'Copy your key',
    k3_p: 'Sign in to the dashboard. In the left menu, open <b>Settings</b>. In the <b>Security</b> section, on the <b>Key</b> line, click the small copy icon on the right.',
    k3_btn: 'Open 17TRACK settings',
    k4_h: 'Paste it into Sillage',
    k4_p: 'Paste the key into the <b>17TRACK API key</b> field above, then your postcode. It saves automatically, and your parcels update within a minute.',
    w_h2: 'Other mailboxes',
    w_p1: 'Outlook, Yahoo, Proton, iCloud or any other webmail: open the shipping email, then click the',
    w_p2: 'icon in the Sillage window. Numbers found are offered to you, with no permanent access to your pages.',
    d_h2: 'Data', d_p: 'Export your parcels as JSON, or start over.', d_export: 'Export', d_reset: 'Delete everything',
    d_confirm: 'Confirm deletion', d_done: 'Data deleted.',
    l_h2: 'Language', l_p: 'By default, Sillage follows your browser’s language.', l_auto: 'Automatic (browser)',
    p_gmail_adv: 'Advanced mode on', p_on: 'On', p_off: 'Off', p_postal: 'Postcode missing', p_laposte: 'Direct tracking only',
    q_free: '200 free parcels, refreshes don’t count.', q_saved: 'Key saved.',
    q_ok: (r, t) => `Valid key · ${r} of ${t} parcels left.`, q_bad: '17TRACK rejected this key: check that it’s complete.',
    f_denied: 'Permission denied.', f_on: 'On. Checking Gmail…', f_off: 'Off.',
    f_found: (n) => n > 1 ? `${n} parcels found.` : `${n} parcel found.`, f_saved: 'Saved.',
    f_key: 'Key saved.', f_key_removed: 'Key removed.', f_postal: 'Postcode saved.',
    f_need_id: 'Enter the Client ID first.', f_connecting: 'Connecting…', f_conn_fail: 'Connection failed: ',
    f_connected: 'Gmail connected. Scanning emails…', f_disconnected: 'Gmail disconnected.', f_copied: 'Address copied.',
    f_lang: 'Language saved.',
  };

  const DICT = { fr, en };
  const browserLang = () => ((globalThis.chrome || globalThis.browser)?.i18n?.getUILanguage?.() || navigator.language || 'fr')
    .toLowerCase().startsWith('fr') ? 'fr' : 'en';


  // Événements de suivi en anglais (17TRACK, UPS, DHL…) traduits quand l'interface est
  // en français. Phrases les plus courantes des transporteurs ; le reste est laissé tel quel.
  // Synonymes utilisés par les transporteurs pour « le colis ».
  const P = '(?:the |your )?(?:parcel|package|shipment|consignment|item|order)';
  const R = (src) => new RegExp(src.replace(/\{P\}/g, P), 'i');
  const EVENTS_FR = [
    // Phrases sans intérêt, retirées du texte affiché.
    [R('for more information,? (?:please )?(?:see|check|refer to) the (?:detailed )?(?:shipment )?(?:tracking|history)(?: (?:below|above))?'), ''],
    [R('(?:please )?(?:see|check) (?:the )?(?:detailed )?tracking (?:below|history)'), ''],
    [R('shipper created a label,? (?:ups|the carrier|fedex|dhl)? ?has not received the package yet'), 'l’expéditeur a créé l’étiquette, le colis n’a pas encore été remis au transporteur'],
    [R('the parcel data was entered into the gls (?:it )?system; the parcel was not yet handed over to gls'), 'les données du colis ont été enregistrées chez GLS, le colis ne leur a pas encore été remis'],
    [R('the instruction data for this shipment (?:has|have) been provided by the sender(?: to \\w+)?(?: electronically)?'), 'l’expéditeur a transmis les informations du colis au transporteur'],
    [R('(?:order|shipment) information (?:has been )?(?:transmitted|sent|received)(?: to [\\w ]+)?'), 'informations d’expédition reçues'],
    [R('{P} (?:is|was) on (?:its|the) way to the (?:final|destination|delivery) (?:parcel )?(?:cent(?:er|re)|depot|hub)'), 'le colis est en route vers le centre de distribution final'],
    [R('{P} (?:is|was) on (?:its|the) way to the (?:parcel )?(?:cent(?:er|re)|depot|hub)'), 'le colis est en route vers le centre de tri'],
    [R('{P} (?:is|was) on (?:its|the) way to (?:the )?(?:destination country|country of destination)'), 'le colis est en route vers le pays de destination'],
    [R('{P} (?:is|was) on (?:its|the) way'), 'le colis est en route'],
    [R('{P} has left the (?:parcel |sorting |distribution )?(?:cent(?:er|re)|depot|hub|facility)'), 'le colis a quitté le centre de tri'],
    [R('{P} has (?:reached|arrived at) the (?:final |destination )?(?:parcel |sorting |distribution )?(?:cent(?:er|re)|depot|hub|facility)'), 'le colis est arrivé au centre de tri'],
    [R('{P} has been processed (?:in|at) the (?:parcel |sorting |distribution )?(?:cent(?:er|re)|depot|hub|facility)(?: of origin)?'), 'le colis a été traité au centre de tri'],
    [R('{P} (?:is|has been) stored (?:in|at) the (?:parcel )?(?:cent(?:er|re)|depot)'), 'le colis est stocké au centre de tri'],
    [R('{P} (?:is|will be) expected to be delivered (?:during the day|today)|{P} will be delivered (?:today|during the day)'), 'le colis devrait être livré dans la journée'],
    [R('{P} (?:has been|is being|was) loaded (?:onto|on|into) the delivery vehicle|loaded on(?:to)? delivery vehicle'), 'le colis est dans le véhicule de livraison'],
    [R('{P} (?:has been|was) (?:successfully )?delivered (?:at|to) the (?:gls )?(?:parcel ?shop|pickup point|access point|locker|parcel ?locker|packstation|post office|retail outlet)'), 'le colis a été déposé au point relais'],
    [R('{P} (?:has been|was) (?:successfully )?delivered(?: to the (?:recipient|consignee|addressee))?'), 'le colis a été livré'],
    [R('{P} (?:has been|was) delivered to (?:a )?neighbou?r'), 'le colis a été livré chez un voisin'],
    [R('{P} (?:has been|was) (?:left|deposited|placed) (?:at|in) (?:the )?(?:agreed|designated|safe) (?:place|location)'), 'le colis a été déposé à l’endroit convenu'],
    [R('{P} could not be delivered(?: as| because) the (?:consignee|recipient|addressee) (?:was|is) (?:absent|not (?:at home|available))'), 'le colis n’a pas pu être livré : destinataire absent'],
    [R('{P} could not be delivered'), 'le colis n’a pas pu être livré'],
    [R('{P} (?:has been|was) (?:picked up|collected|handed over|received)(?: by| to)? (?:gls|dhl|dpd|ups|fedex|the carrier|the courier)?'), 'le colis a été pris en charge par le transporteur'],
    [R('{P} (?:has been|was) posted(?: by the sender)?(?: at the (?:retail outlet|post office))?'), 'le colis a été déposé par l’expéditeur'],
    [R('{P} (?:has been|was) transferred to (?:the )?(?:partner|delivery partner|local carrier)(?: for delivery)?'), 'le colis a été confié au partenaire de livraison'],
    [R('{P} (?:has )?(?:arrived|is) in the (?:destination country|country of destination)'), 'le colis est arrivé dans le pays de destination'],
    [R('{P} (?:has )?(?:left|departed) the (?:country of origin|origin country)'), 'le colis a quitté le pays d’origine'],
    [R('{P} (?:is|will be) (?:ready|available) for (?:pick ?up|collection)(?: at the [\\w ]+)?'), 'le colis est disponible au point relais'],
    [R('{P} (?:has been|was) returned to (?:the )?sender|{P} is being returned(?: to (?:the )?sender)?'), 'le colis est retourné à l’expéditeur'],
    [R('delivery (?:has been|was) (?:rescheduled|postponed)|new delivery date'), 'livraison reportée'],
    [R('{P} (?:has been|was) (?:released|cleared) (?:by|from) customs'), 'le colis a été dédouané'],
    [R('{P} (?:is|has been) (?:held )?(?:in|at|with) customs'), 'le colis est en douane'],
    [R('warehouse released|left (?:the )?warehouse'), 'sorti de l’entrepôt'],
    [R('(?:order|package) (?:has been )?(?:shipped|dispatched)|shipped'), 'expédié'],
    [R('shipment information (?:received|sent to [\\w ]+)'), 'informations d’expédition reçues'],
    [R("we'?ve received your package|we have your package"), 'le colis a été pris en charge'],
    [R('(?:order processed: )?ready for (?:ups|carrier|pickup by carrier)'), 'prêt à être remis au transporteur'],
    [R('label created'), 'étiquette créée'],
    [R('out for delivery(?: today)?|with (?:delivery )?courier|on vehicle for delivery'), 'en cours de livraison'],
    [R('at (?:parcel )?delivery cent(?:re|er)|at (?:the )?(?:local )?depot'), 'au dépôt de livraison'],
    [R('at (?:the )?pick ?up (?:parcel ?shop|point)|at parcelshop'), 'disponible au point relais'],
    [R('delivered to (?:a |the )?(?:ups access point|pickup point|parcel ?shop|locker)'), 'livré en point relais'],
    [R('(?:ready|available) (?:for (?:pickup|collection)|at (?:the |your )?(?:pickup point|access point|parcel ?shop|locker))'), 'disponible au point relais'],
    [R('delivered,? (?:front door|porch|mailbox|mail ?room|reception|garage|back door|side door)[/\\w ]*'), 'livré devant la porte'],
    [R('delivered'), 'livré'],
    [R('delivery attempt(?:ed)?|attempted delivery'), 'tentative de livraison'],
    [R('arrived at (?:the )?(?:ups |dhl |carrier |sort(?:ing)? )?(?:facility|hub|sort facility|delivery facility|depot)'), 'arrivé au centre'],
    [R('departed (?:from )?(?:the )?(?:ups |dhl |carrier )?(?:facility|hub|sort facility)'), 'parti du centre'],
    [R('processing at (?:the )?(?:ups |dhl |carrier )?(?:facility|hub)|processed at (?:the )?(?:facility|hub)'), 'en traitement au centre'],
    [R('(?:package |shipment )?(?:picked up|pickup scan|collected)'), 'pris en charge'],
    [R('(?:package |shipment )?received by (?:the )?carrier|origin scan|accepted by (?:the )?carrier'), 'pris en charge par le transporteur'],
    [R('import scan|arrived in the destination country'), 'arrivé dans le pays de destination'],
    [R('export scan|departed from the origin country'), 'parti du pays d’origine'],
    [R('(?:held|in) customs|customs clearance (?:in progress|pending)'), 'en douane'],
    [R('cleared customs|customs clearance (?:completed|complete)|released by customs'), 'dédouané'],
    [R('on the way|in transit(?: to (?:the )?destination)?'), 'en transit'],
    [R("we'?re updating plans for your delivery|delivery (?:date )?(?:has been )?(?:updated|rescheduled)"), 'date de livraison mise à jour'],
    [R('address (?:information )?(?:is )?(?:incorrect|incomplete)'), 'adresse incorrecte ou incomplète'],
    [R('returned to (?:the )?sender|return to sender'), 'retourné à l’expéditeur'],
    [R('exception'), 'incident'],
  ];
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  // Traductions faites par le traducteur du navigateur ou en ligne (src/translate.js), gardées en mémoire.
  const learned = {};
  // Traduit phrase par phrase, puis segment par segment (virgules), et seulement les morceaux
  // reconnus en entier : jamais une phrase mi-anglaise mi-française. Sinon, traduction apprise.
  function translateEvent(text = '') {
    if (I18N.lang !== 'fr' || !/[a-z]/i.test(text)) return text;
    if (/[éèàùç]/i.test(text)) return text;
    const whole = (seg) => {
      const clean = seg.trim().replace(/[.!]+$/, '');
      if (!clean) return '';
      for (const [re, fr] of EVENTS_FR) if (new RegExp('^(?:your (?:parcel|package|shipment|order) (?:is |has been |was )?)?(?:' + re.source + ')$', 'i').test(clean)) return fr;
      return null;
    };
    const segment = (part) => {
      const all = whole(part);
      if (all !== null) return all;
      const segs = part.split(/\s*[,;]\s*/).filter(Boolean);
      const out = [];
      for (let i = 0; i < segs.length; i++) {
        // Phrases à virgule interne (« Shipper created a label, UPS has not… ») : on essaie les paires.
        const pair = i + 1 < segs.length ? whole(segs[i] + ', ' + segs[i + 1]) : null;
        if (pair !== null) { out.push(pair); i++; continue; }
        const one = whole(segs[i]);
        if (one === null) return null;
        out.push(one);
      }
      return [...new Set(out.filter(Boolean))].join(', ');
    };
    const sentences = text.split(/(?<=[.!?])\s+(?=[A-Z])/).filter(Boolean);
    const done = [];
    for (const sentence of sentences) {
      const fr = segment(sentence);
      if (fr === null) return learned[text] || learned[text.trim()] || text;
      if (fr) done.push(cap(fr));
    }
    return done.length ? done.join('. ') : (learned[text] || text);
  }
  // Texte de transporteur encore en anglais après le dictionnaire (à traduire autrement).
  const ENGLISH = /\b(the|was|has|been|is|are|your|parcel|package|shipment|delivered|delivery|arrived|departed|received|facility|transit|customs|carrier|not|yet|handed|released|warehouse|scan|out|for|at|to|from)\b/i;
  // Texte déjà en français (ou sans mots) : rien à faire. Sinon (anglais, allemand, espagnol…), on traduit.
  const FRENCH = /[éèàùçêâîô]|\b(le|la|les|du|des|votre|vos|colis|est|sont|été|livr[ée]e?s?|en cours|au|aux|pour|dans|vers|chez|avec|retrait|disponible)\b/i;
  const needsTranslation = (text = '') => I18N.lang === 'fr' && /[a-z]{3,}/i.test(text)
    && !FRENCH.test(text) && translateEvent(text) === text;

  const I18N = {
    lang: browserLang(),
    event(text) { return translateEvent(text); },
    needsTranslation,
    // Traductions venues du cache (storage « eventTranslations »).
    learn(map) { Object.assign(learned, map || {}); },
    // Applique le choix fait dans les réglages (« auto », « fr » ou « en »).
    async init() {
      try {
        const api = globalThis.chrome || globalThis.browser;
        const { settings } = await api.storage.local.get('settings');
        const pref = settings?.language;
        I18N.lang = pref === 'fr' || pref === 'en' ? pref : browserLang();
        const { eventTranslations } = await api.storage.local.get('eventTranslations');
        Object.assign(learned, eventTranslations || {});
      } catch { /* on garde la langue du navigateur */ }
      if (globalThis.document) document.documentElement.lang = I18N.lang;
      return I18N.lang;
    },
    t(key, ...args) {
      const v = DICT[I18N.lang][key] ?? fr[key] ?? key;
      return typeof v === 'function' ? v(...args) : v;
    },
    locale() { return I18N.lang === 'fr' ? 'fr-FR' : 'en-GB'; },
    // Remplit les éléments marqués data-i18n (texte), data-i18n-html (texte avec <b>/<code>)
    // et data-i18n-attr="placeholder:clé;title:clé".
    apply(root = document) {
      root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = I18N.t(el.dataset.i18n); });
      root.querySelectorAll('[data-i18n-html]').forEach(el => {
        const doc = new DOMParser().parseFromString(`<body>${I18N.t(el.dataset.i18nHtml)}</body>`, 'text/html');
        el.replaceChildren(...doc.body.childNodes);
      });
      root.querySelectorAll('[data-i18n-attr]').forEach(el => {
        for (const pair of el.dataset.i18nAttr.split(';')) {
          const [attr, key] = pair.split(':');
          el.setAttribute(attr, I18N.t(key));
        }
      });
    },
  };

  globalThis.I18N = I18N;
  globalThis.t = I18N.t;
})();
