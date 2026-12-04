"use strict";
/*
 * AMCO BIA 8.59 · Synchronisation entre les sites.
 *
 *  CE QUE ÇA RÈGLE. Jusqu'ici une modification faite à Marzin restait à Marzin. L'appareil gardait ses
 *  saisies, et le serveur ne servait que la page. Ce fichier donne un destinataire aux écritures : ce qui
 *  est modifié sur un site devient lisible depuis les autres.
 *
 *  COMMENT. L'application empile déjà chaque écriture dans `data.syncQueue` avec son identifiant
 *  d'enregistrement et son numéro de révision. On envoie cette file au service de synchronisation, avec
 *  l'instantané de chaque enregistrement touché, et on redemande au service ce que les autres appareils
 *  ont envoyé depuis la dernière fois. Chaque lot porte un numéro d'ordre : le curseur local retient
 *  jusqu'où on a lu.
 *
 *  POURQUOI DES INSTANTANÉS ET PAS DES OPÉRATIONS. Rejouer une opération demande que les deux appareils
 *  soient partis du même état, ce qu'on ne peut pas garantir avec des postes qui travaillent hors ligne.
 *  Un instantané converge sans cette hypothèse : le plus récent gagne, et on sait toujours dire lequel.
 *
 *  LA RÈGLE DE CONFLIT, DITE UNE FOIS. Entre deux versions d'un même enregistrement, la plus récemment
 *  modifiée gagne (`updated_at`, puis le numéro de lot en cas d'égalité). SAUF si l'appareil a lui-même
 *  une modification non encore envoyée sur cet enregistrement : dans ce cas le local est conservé et le
 *  conflit est inscrit dans le journal de réception, visible à l'écran. Perdre une saisie faite au poste
 *  sans le dire serait pire que tout.
 *
 *  CE QUI NE PART PAS. Les réglages (ils contiennent le jeton), les métadonnées, les files et les
 *  journaux de synchronisation. Les instantanés passent par `recordMeta`, qui ne résout que les
 *  collections métier : rien d'autre ne peut sortir par ce chemin.
 *
 *  CE QUE LE JETON N'EST PAS. Il est partagé par tous les appareils et vit dans le navigateur. Il barre
 *  la route à ce qui n'est pas l'application ; il n'identifie pas les personnes. Les comptes nominatifs
 *  sont l'étape suivante, et tant qu'ils ne sont pas là, une action confidentielle reste discrète, pas
 *  protégée.
 */

const SY_CONTRACT = "bia-lean-os-sync/v2";
const SY_PERIOD_MS = 60000;
const SY_INBOX_MAX = 300;

function syConfig() {
  data.settings ||= {};
  const c = (data.settings.sync ||= {});
  return { url: String(c.url || "").trim().replace(/\/+$/, ""), token: String(c.token || ""), label: String(c.label || ""), on: !!c.on };
}
function sySet(patch) {
  data.settings ||= {};
  data.settings.sync = { ...(data.settings.sync || {}), ...patch };
  save();
}
function syConfigured() { const c = syConfig(); return !!(c.url && c.token); }
function syDeviceId() {
  data.meta ||= {};
  if (!data.meta.device_id) { data.meta.device_id = `DEV-${Math.random().toString(36).slice(2, 8).toUpperCase()}${Date.now().toString(36).slice(-4).toUpperCase()}`; save(); }
  return data.meta.device_id;
}
function syDeviceLabel() {
  const c = syConfig();
  if (c.label) return c.label;
  return `${typeof getSiteName === "function" ? getSiteName(state.site === "group" ? "group" : state.site) : state.site}`;
}
function syCursor() { return Number(data.meta?.sync_cursor || 0) || 0; }

/* ---------- Ce qu'on envoie ---------- */

/* Les collections qui voyagent : tout ce que `data` porte comme liste d'enregistrements identifiés,
   sauf les files et journaux de la synchronisation elle-même. Dérivé à l'exécution, donc un module
   ajouté plus tard est couvert sans rien changer ici. `recordMeta` ne résout que douze collections :
   s'appuyer sur lui laissait les gains, les machines, les relevés TRS et les micro-arrêts au bord
   de la route. */
const SY_SKIP = new Set(["syncQueue", "syncLog", "syncInbox", "activity"]);
function syCollections() {
  return Object.keys(data).filter((key) => !SY_SKIP.has(key) && Array.isArray(data[key])
    && data[key].some((row) => row && typeof row === "object" && row.id));
}
function syFind(id) {
  for (const key of syCollections()) {
    const row = data[key].find((r) => r && r.id === id);
    if (row) return { key, row };
  }
  return null;
}
function syPendingItems() { return (data.syncQueue || []).filter((item) => item.status === "pending"); }
function syOutgoing() {
  const pending = syPendingItems();
  if (!pending.length) return null;
  const events = pending.map((item) => (data.activity || []).find((event) => event.id === item.event_id)).filter(Boolean);
  const ids = [...new Set(pending.map((item) => item.record_id).filter(Boolean))];
  const records = ids.map((id) => syFind(id)).filter(Boolean).map((info) => ({ collection: info.key, record: clone(info.row) }));
  return { items: pending, body: { contract: SY_CONTRACT, device_id: syDeviceId(), device_label: syDeviceLabel(),
    site_id: state.site || "group", app_version: typeof APP_VERSION === "string" ? APP_VERSION : "", events, records } };
}

async function syFetch(pathAndQuery, options = {}) {
  const c = syConfig();
  if (!c.url) throw Error("Aucune adresse de service renseignée.");
  const response = await fetch(`${c.url}${pathAndQuery}`, {
    ...options, cache: "no-store",
    headers: { ...(options.headers || {}), Authorization: `Bearer ${c.token}`, ...(options.body ? { "Content-Type": "application/json" } : {}) },
  });
  const text = await response.text();
  let payload = {};
  try { payload = text ? JSON.parse(text) : {}; } catch { throw Error(`Réponse illisible du service (HTTP ${response.status}).`); }
  if (!response.ok) throw Error(payload.error || `Le service a répondu HTTP ${response.status}.`);
  return payload;
}

async function syPush() {
  const out = syOutgoing();
  if (!out) return { sent: 0 };
  const answer = await syFetch("/events", { method: "POST", body: JSON.stringify(out.body) });
  const stamp = now();
  for (const item of out.items) { item.status = "sent"; item.sent_at = stamp; item.lot = answer.seq || null; }
  syLog(`${out.items.length} changement(s) envoyé(s).`);
  save();
  return { sent: out.items.length, seq: answer.seq || 0 };
}

/* ---------- Ce qu'on reçoit ---------- */

function syRecordDate(row) { return String(row?.updated_at || row?.created_at || ""); }
function syPendingRecordIds() { return new Set(syPendingItems().map((item) => item.record_id).filter(Boolean)); }

function syApplyLot(lot, blocked) {
  let applied = 0, conflicts = 0;
  for (const entry of lot.records || []) {
    const key = entry?.collection, incoming = entry?.record;
    if (!key || !incoming || !incoming.id || SY_SKIP.has(key)) continue;
    if (!Array.isArray(data[key])) data[key] = [];
    const at = index(data[key], incoming.id);
    const local = at < 0 ? null : data[key][at];
    if (local && blocked.has(incoming.id)) { syInbox(lot, key, incoming, "conflit"); conflicts++; continue; }
    if (local && syRecordDate(local) > syRecordDate(incoming)) { syInbox(lot, key, incoming, "ignoré"); continue; }
    if (at < 0) data[key].push(clone(incoming)); else data[key][at] = clone(incoming);
    syInbox(lot, key, incoming, local ? "modifié" : "nouveau");
    applied++;
  }
  return { applied, conflicts };
}
function index(rows, id) { return rows.findIndex((row) => row && row.id === id); }

function syInbox(lot, collection, record, kind) {
  data.syncInbox ||= [];
  data.syncInbox.push({ seq: lot.seq, at: lot.at, device_label: lot.device_label || lot.device_id, site_id: lot.site_id || "",
    collection, record_id: record.id, title: String(record.title || record.name || record.what || record.id).slice(0, 120), kind });
  if (data.syncInbox.length > SY_INBOX_MAX) data.syncInbox = data.syncInbox.slice(-SY_INBOX_MAX);
}
function syLog(message) {
  data.syncLog ||= [];
  data.syncLog.push({ at: now(), source: "Synchronisation", message });
  if (data.syncLog.length > 200) data.syncLog = data.syncLog.slice(-200);
}

async function syPull() {
  const answer = await syFetch(`/events?since=${syCursor()}&exclude_device=${encodeURIComponent(syDeviceId())}`);
  const lots = Array.isArray(answer.lots) ? answer.lots : [];
  if (!lots.length) { data.meta.sync_seen_at = now(); save(); return { applied: 0, conflicts: 0, lots: 0 }; }
  /* Les enregistrements que cet appareil n'a pas encore envoyés ne doivent pas être écrasés. */
  const blocked = syPendingRecordIds();
  let applied = 0, conflicts = 0, cursor = syCursor();
  for (const lot of lots) {
    if (typeof lot.seq !== "number") continue;
    const result = syApplyLot(lot, blocked);
    applied += result.applied; conflicts += result.conflicts;
    cursor = Math.max(cursor, lot.seq);
  }
  data.meta.sync_cursor = cursor;
  data.meta.sync_seen_at = now();
  if (applied || conflicts) syLog(`${applied} changement(s) reçu(s) des autres appareils${conflicts ? `, ${conflicts} conflit(s) gardé(s) en local` : ""}.`);
  save();
  return { applied, conflicts, lots: lots.length, more: !!answer.more };
}

let sySyncing = false;
async function sySync({ quiet = true } = {}) {
  if (sySyncing || !syConfigured() || !navigator.onLine) return null;
  sySyncing = true;
  try {
    const pushed = await syPush();
    const pulled = await syPull();
    data.meta.sync_error = "";
    save();
    if (!quiet) toast(`Synchronisé : ${pushed.sent} envoyé(s), ${pulled.applied} reçu(s)${pulled.conflicts ? `, ${pulled.conflicts} conflit(s)` : ""}.`);
    if (pushed.sent || pulled.applied || pulled.conflicts) render();
    return { pushed, pulled };
  } catch (error) {
    data.meta.sync_error = error.message || String(error);
    save();
    if (!quiet) toast(`Synchronisation impossible : ${data.meta.sync_error}`);
    return null;
  } finally { sySyncing = false; }
}
/* LA BASCULE. Un appareil qui a travaillé des mois a son contenu en local, mais sa file ne décrit
   que ce qui a bougé depuis qu'elle existe : les enregistrements jamais retouchés n'y sont pas. Ce
   bouton envoie tout le contenu de l'appareil une fois, au moment du changement d'adresse. Rien n'est
   détruit : le service ne fait qu'ajouter des lots, et la règle de conflit s'applique comme d'habitude. */
function syAllSnapshots() {
  const out = [];
  for (const key of syCollections())
    for (const row of data[key]) if (row && row.id) out.push({ collection: key, record: clone(row) });
  return out;
}
async function syPushAll() {
  if (!syConfigured()) return toast("Renseignez d’abord l’adresse du service et le jeton.");
  const snapshots = syAllSnapshots();
  if (!snapshots.length) return toast("Rien à envoyer : cet appareil n’a aucun enregistrement.");
  const size = 250;
  try {
    for (let i = 0; i < snapshots.length; i += size) {
      await syFetch("/events", { method: "POST", body: JSON.stringify({ contract: SY_CONTRACT,
        device_id: syDeviceId(), device_label: syDeviceLabel(), site_id: state.site || "group",
        app_version: typeof APP_VERSION === "string" ? APP_VERSION : "", events: [], records: snapshots.slice(i, i + size) }) });
      toast(`Envoi en cours… ${Math.min(i + size, snapshots.length)} / ${snapshots.length}`);
    }
  } catch (error) {
    data.meta.sync_error = error.message || String(error);
    save();
    return toast(`Envoi interrompu : ${data.meta.sync_error}. Rien n’est perdu, vous pouvez relancer.`);
  }
  const stamp = now();
  for (const item of syPendingItems()) { item.status = "sent"; item.sent_at = stamp; }
  data.meta.sync_error = "";
  syLog(`Envoi complet : ${snapshots.length} enregistrement(s) de ${syCollections().length} collection(s).`);
  save();
  toast(`${snapshots.length} enregistrement(s) envoyé(s). Les autres appareils les verront à leur prochaine synchronisation.`);
  render();
}

async function syTest() {
  const c = syConfig();
  if (!c.url) return toast("Renseignez d’abord l’adresse du service.");
  try {
    const response = await fetch(`${c.url}/health`, { cache: "no-store" });
    const payload = await response.json();
    if (payload.contract !== SY_CONTRACT) return toast(`Ce service annonce « ${payload.contract || "rien"} » : version incompatible.`);
    toast(`Service joignable · ${payload.seq} lot(s) au journal · ${(payload.devices || []).length} appareil(s) connu(s).`);
  } catch { toast("Service injoignable : vérifiez l’adresse, le port et le pare-feu."); }
}

/* ---------- Ce qu'on voit à l'écran ---------- */

function syStatusLine() {
  const pending = syPendingItems().length, error = data.meta?.sync_error || "", seen = data.meta?.sync_seen_at;
  if (!syConfigured()) return `<p class="hint sy-off"><b>Données non partagées.</b> Tant qu’aucun service n’est renseigné, ce que vous saisissez reste sur cet appareil. Les autres sites ne le voient pas.</p>`;
  if (!syConfig().on) return `<p class="hint sy-off"><b>Synchronisation en pause.</b> ${jnPlural(pending, "changement local attend", "changements locaux attendent")} d’être envoyé.</p>`;
  if (error) return `<p class="hint sy-bad"><b>Dernière tentative en échec :</b> ${esc(error)}. Les saisies ne sont pas perdues : ${jnPlural(pending, "changement attend", "changements attendent")} et repartira à la prochaine connexion.</p>`;
  return `<p class="hint sy-ok"><b>Données partagées.</b> ${pending ? `${jnPlural(pending, "changement", "changements")} en attente d’envoi. ` : "Tout est envoyé. "}Dernier échange ${seen ? shortDate(seen) : "jamais"} · lot ${syCursor()}.</p>`;
}

function sySettingsBlock() {
  const c = syConfig();
  return `<section class="panel section sy-block"><div class="section-title"><h2>Partage des données entre les sites</h2><span class="badge">${c.on && syConfigured() ? "Actif" : "Inactif"}</span></div>
    ${syStatusLine()}
    <form id="syForm" class="jn-form">
      <label class="field">Adresse du service<input id="syUrl" value="${esc(c.url)}" placeholder="https://amco-bia.bia.local:8787" inputmode="url"></label>
      <label class="field">Jeton partagé<input id="syToken" type="password" value="${esc(c.token)}" placeholder="Le secret défini au lancement du service" autocomplete="off"></label>
      <label class="field">Nom de cet appareil<input id="syLabel" value="${esc(c.label)}" placeholder="Ex. Marzin · poste débit"><span class="hint">C’est ce nom qui apparaîtra en face des changements venus d’ici.</span></label>
      <label class="field sy-switch"><input type="checkbox" id="sySwitch" ${c.on ? "checked" : ""}> Envoyer et recevoir automatiquement, toutes les minutes</label>
      <div class="form-actions"><button class="btn jn-big">Enregistrer</button>
        <button type="button" class="btn ghost" data-sy-test>Tester le service</button>
        <button type="button" class="btn ghost" data-sy-now>Synchroniser maintenant</button></div>
    </form>
    <div class="sy-switchover"><p class="hint"><b>Au moment de la bascule, une seule fois par appareil :</b> la file d’attente ne décrit que ce qui a bougé depuis qu’elle existe. Pour que le contenu déjà saisi ici parte aussi, envoyez-le en entier. Rien n’est détruit : le service ne fait qu’ajouter.</p>
      <button type="button" class="btn secondary" data-sy-all>Envoyer tout le contenu de cet appareil · ${syAllSnapshots().length} enregistrement(s)</button></div>
    <p class="hint sy-warn"><b>Ce que le jeton n’est pas :</b> il est le même pour tous les appareils et il vit dans le navigateur. Il empêche un inconnu d’écrire dans le journal ; il n’identifie pas les personnes. Tant qu’il n’y a pas de comptes nominatifs, une action confidentielle reste discrète, pas protégée.</p>
    <p class="hint">Identifiant de cet appareil : <code>${esc(syDeviceId())}</code></p></section>`;
}

function syInboxBlock() {
  const rows = (data.syncInbox || []).slice().reverse();
  if (!rows.length) return "";
  const conflicts = rows.filter((r) => r.kind === "conflit").length;
  const line = (r) => `<li class="sy-in sy-${esc(r.kind)}"><div class="pm-row-main"><b>${esc(r.title)}</b>
    <span>${esc(r.device_label)}${r.site_id ? ` · ${esc(getSiteName(r.site_id))}` : ""} · ${shortDate(r.at)}</span></div>
    <span class="badge">${esc(r.kind)}</span></li>`;
  return `<section class="panel section sy-inbox"><div class="section-title"><h2>Changements venus des autres appareils · ${rows.length}</h2></div>
    ${conflicts ? `<p class="hint sy-bad">${jnPlural(conflicts, "enregistrement a été modifié", "enregistrements ont été modifiés")} ici et ailleurs en même temps : la version de cet appareil a été gardée, celle d’en face n’a pas été appliquée. À regarder une par une.</p>` : ""}
    <ul class="pm-rows sy-rows">${rows.slice(0, 40).map(line).join("")}</ul></section>`;
}

/* ---------- Greffes ---------- */

{
  const basePage = cnPage;
  cnPage = function () {
    const html = basePage.apply(this, arguments);
    return typeof html === "string" ? `${html}${sySettingsBlock()}${syInboxBlock()}` : html;
  };

  const baseBind = cnBind;
  cnBind = function (root = document) {
    baseBind.apply(this, arguments);
    const form = root.querySelector("#syForm");
    if (form) form.onsubmit = (event) => {
      event.preventDefault();
      sySet({ url: root.querySelector("#syUrl").value.trim(), token: root.querySelector("#syToken").value,
        label: root.querySelector("#syLabel").value.trim(), on: !!root.querySelector("#sySwitch").checked });
      toast(syConfigured() ? "Réglages enregistrés." : "Réglages enregistrés : adresse et jeton sont tous deux nécessaires.");
      render();
      if (syConfigured() && syConfig().on) sySync({ quiet: false });
    };
    root.querySelectorAll("[data-sy-test]").forEach((b) => (b.onclick = () => {
      sySet({ url: root.querySelector("#syUrl").value.trim(), token: root.querySelector("#syToken").value });
      syTest();
    }));
    root.querySelectorAll("[data-sy-now]").forEach((b) => (b.onclick = () => sySync({ quiet: false })));
    root.querySelectorAll("[data-sy-all]").forEach((b) => (b.onclick = () => { b.disabled = true; syPushAll().finally(() => { b.disabled = false; }); }));
  };

  /* Le minuteur ne part qu'une fois, et ne fait rien tant qu'aucun service n'est renseigné. */
  const baseInit = osInit;
  let started = false;
  osInit = function () {
    const out = baseInit.apply(this, arguments);
    if (!started && typeof window !== "undefined") {
      started = true;
      setInterval(() => { if (syConfig().on) sySync(); }, SY_PERIOD_MS);
      window.addEventListener("online", () => { if (syConfig().on) sySync(); });
      setTimeout(() => { if (syConfig().on) sySync(); }, 1500);
    }
    return out;
  };
}
