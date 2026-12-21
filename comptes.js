"use strict";
/*
 * AMCO BIA 8.68 · Comptes utilisateurs : un identifiant et un mot de passe par personne.
 *
 *  POURQUOI. Jusqu'ici l'application n'avait que des profils (DG, Responsable Lean, Directeur de site,
 *  Chef d'équipe, Opérateur) qu'on changeait d'un clic, avec deux codes à quatre chiffres écrits dans le
 *  code public. Dès que les sept sites partagent les mêmes données, il faut savoir QUI est devant l'écran :
 *  pour limiter chacun à son site, et pour que l'historique dise qui a fait quoi.
 *
 *  CE QUE C'EST. Des comptes créés dans l'application par le Responsable Lean (Compte → Comptes
 *  utilisateurs). Un compte = un identifiant, un mot de passe, un profil, un site et, au besoin, un
 *  atelier. Le profil donne les droits, le site fixe le périmètre : on réutilise ce que l'application
 *  faisait déjà pour un profil non-Groupe.
 *
 *  CE QUE CE N'EST PAS. Une protection forte. Les données sont copiées dans chaque navigateur et le mot
 *  de passe est vérifié DANS le navigateur : quelqu'un qui connaît les outils de développement peut
 *  contourner l'écran de connexion. C'est un choix assumé pour un usage interne de confiance (« comptes
 *  simples »). Une protection forte supposerait que le service de synchronisation vérifie lui-même les
 *  comptes et ne distribue à chacun que son périmètre.
 *
 *  LE MOT DE PASSE. Jamais stocké : seulement son empreinte (PBKDF2-SHA-256, sel propre à chaque compte,
 *  150 000 itérations), rangée dans un OBJET (`pw`). C'est voulu : le journal d'activité ne copie que les
 *  valeurs simples, donc l'empreinte n'y est jamais écrite. Les comptes voyagent avec les autres données
 *  par la synchronisation, comme n'importe quelle fiche.
 *
 *  ACTIVATION. Tant qu'aucun compte n'existe, rien ne change : l'application s'ouvre comme avant. Dès qu'un
 *  compte actif avec mot de passe existe, la connexion devient obligatoire sur l'appareil, y compris sur
 *  ceux qui le reçoivent plus tard par la synchronisation.
 */

const IDN_SESSION = "biaSession";
const IDN_FAILS = "biaLoginFails";
const IDN_ITER = 150000;
const IDN_SESSION_MS = 14 * 24 * 3600 * 1000;
const IDN_ROLE_ORDER = ["lean", "dg", "director", "teamlead", "operator"];

/* ---------- Empreinte du mot de passe ---------- */

function idnWebCrypto() {
  const c = typeof globalThis !== "undefined" ? globalThis.crypto : null;
  return c && c.subtle && typeof c.getRandomValues === "function" ? c : null;
}
function idnB64(bytes) { let s = ""; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); }
function idnUnb64(text) { const s = atob(text), out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; }
async function idnHash(password, saltB64, iter = IDN_ITER) {
  const c = idnWebCrypto();
  if (!c) throw Error("Ce navigateur ne permet pas la connexion par mot de passe sur cette adresse (une adresse https est nécessaire).");
  const salt = saltB64 ? idnUnb64(saltB64) : c.getRandomValues(new Uint8Array(16));
  const key = await c.subtle.importKey("raw", new TextEncoder().encode(String(password).normalize("NFC")), "PBKDF2", false, ["deriveBits"]);
  const bits = await c.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, key, 256);
  return { alg: "PBKDF2-SHA256", iter, salt: idnB64(salt), hash: idnB64(new Uint8Array(bits)) };
}
function idnSame(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function idnVerify(password, pw) {
  if (!pw || !pw.salt || !pw.hash) return false;
  const h = await idnHash(password, pw.salt, pw.iter || IDN_ITER);
  return idnSame(h.hash, pw.hash);
}
function idnGenerate(length = 10) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789", c = idnWebCrypto();
  const bytes = c ? c.getRandomValues(new Uint8Array(length)) : Array.from({ length }, () => Math.floor(Math.random() * 256));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}
function idnMinLen(roleId) { return ["operator", "teamlead"].includes(normalizeRoleId(roleId)) ? 6 : 8; }
function idnPolicy(password, login, roleId) {
  const p = String(password || ""), min = idnMinLen(roleId);
  if (p.length < min) return `Le mot de passe doit comporter au moins ${min} caractères.`;
  if (p.toLowerCase() === String(login || "").toLowerCase()) return "Le mot de passe ne doit pas être identique à l’identifiant.";
  if (/^(.)\1+$/.test(p)) return "Le mot de passe est trop simple.";
  return "";
}

/* ---------- Les comptes ---------- */

function idnUsers() { return (data.users || []).filter((u) => u && u.login && u.pw && !u.archived_at); }
function idnEnforced() { return idnUsers().some((u) => u.active !== false); }
function idnFind(login) {
  const key = String(login || "").trim().toLowerCase();
  return key ? idnUsers().find((u) => String(u.login).toLowerCase() === key) : null;
}
function idnAdminCount(exceptId) {
  return idnUsers().filter((u) => u.id !== exceptId && u.active !== false && normalizeRoleId(u.role) === "lean").length;
}
function idnLoginFromName(name) {
  return String(name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, ".").replace(/^\.+|\.+$/g, "").slice(0, 32);
}
function idnScopeLabel(u) {
  const site = !u.site_id || u.site_id === "group" ? "Groupe" : getSiteName(u.site_id);
  const shop = u.workshop_id ? (data.workshops || []).find((w) => w.id === u.workshop_id)?.name : "";
  return shop ? `${site} · ${shop}` : site;
}
function idnInitials(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

/* ---------- La session de cet appareil ---------- */

function idnPwv(u) { return String(u?.pw?.hash || "").slice(0, 12); }
function idnReadSession() {
  try { const s = JSON.parse(localStorage.getItem(IDN_SESSION) || "null"); return s && typeof s === "object" ? s : null; } catch { return null; }
}
function idnStartSession(u) {
  try { localStorage.setItem(IDN_SESSION, JSON.stringify({ uid: u.id, at: Date.now(), pwv: idnPwv(u) })); } catch { /* stockage plein : on reste connecté pour cette page */ }
}
function idnEndSession() { try { localStorage.removeItem(IDN_SESSION); } catch { /* */ } }
/* Une session ne vaut que si le compte existe encore, est actif et n'a pas changé de mot de passe
   (une réinitialisation par l'administration déconnecte donc tous les appareils). */
function idnSessionUser() {
  const s = idnReadSession();
  if (!s || !s.uid || !(Date.now() - Number(s.at) < IDN_SESSION_MS)) return null;
  const u = idnUsers().find((x) => x.id === s.uid);
  if (!u || u.active === false || s.pwv !== idnPwv(u)) return null;
  return u;
}
function idnWait() {
  try { const f = JSON.parse(localStorage.getItem(IDN_FAILS) || "{}"); return Math.max(0, Math.ceil((Number(f.until || 0) - Date.now()) / 1000)); } catch { return 0; }
}
function idnFail() {
  try {
    const f = JSON.parse(localStorage.getItem(IDN_FAILS) || "{}"), n = (Number(f.n) || 0) + 1;
    localStorage.setItem(IDN_FAILS, JSON.stringify(n >= 5 ? { n: 0, until: Date.now() + 60000 } : { n, until: 0 }));
  } catch { /* */ }
}
function idnClearFails() { try { localStorage.removeItem(IDN_FAILS); } catch { /* */ } }

/* Le profil et le périmètre viennent du compte, plus du sélecteur. Un profil hors Groupe reste sur son site. */
function idnApplyUser(u) {
  const roleId = normalizeRoleId(u.role), changed = state.role !== roleId;
  state.userId = u.id;
  state.role = roleId;
  if (changed) { state.interfaceMode = preferredInterfaceMode(roleId); state.dailyLevel = defaultDailyLevel(roleId); state.receipt = null; }
  try { localStorage.setItem("biaRole", roleId); } catch { /* */ }
  if (!canGroup()) {
    const site = u.site_id && u.site_id !== "group" && OPERATIONAL_SITES.some((s) => s.id === u.site_id) ? u.site_id : OPERATIONAL_SITES[0]?.id;
    if (site && state.site !== site) { state.site = site; try { localStorage.setItem("biaSite", site); } catch { /* */ } }
    if (u.workshop_id && state.workshop !== u.workshop_id) state.workshop = u.workshop_id;
  }
  if (!role().nav.includes(state.view)) state.view = visibleNav()[0]?.id || "home";
}

/* Les droits du profil DG sont en lecture seule : sauf pour changer SON mot de passe, que personne d'autre ne peut faire. */
function idnCommit(change) {
  const r = role(), was = r.readonly;
  r.readonly = false;
  try { return commitData(change); } finally { r.readonly = was; }
}

/* ---------- L'écran de connexion ---------- */

function idnStyle() {
  if ($("idnStyle")) return;
  const s = document.createElement("style");
  s.id = "idnStyle";
  s.textContent = `
body.idn-locked > *:not(#idnLogin){visibility:hidden!important}
#idnLogin{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:18px;background:var(--paper,#F6F2EC);overflow:auto}
.idn-card{width:min(420px,100%);display:grid;gap:14px;background:#fff;border:1px solid var(--line,#E2D9CD);border-top:4px solid var(--orange,#E8890C);border-radius:var(--radius,10px);box-shadow:var(--shadow,0 8px 30px rgba(59,42,32,.08));padding:26px 24px}
.idn-eyebrow{margin:0;font-size:11px;font-weight:900;letter-spacing:1.4px;text-transform:uppercase;color:var(--orange-ink,#A35200)}
.idn-card h1{margin:0;font-size:24px;color:var(--ink,#3B2A20)}
.idn-hint,.idn-foot{margin:0;font-size:13px;color:var(--muted,#6E5F52)}
.idn-field{display:grid;gap:5px;font-weight:700;font-size:13px;color:var(--ink-2,#4A3729)}
.idn-field input{padding:11px 12px;border:1px solid var(--line,#E2D9CD);border-radius:8px;font-size:16px;font-weight:400}
.idn-msg{min-height:20px;margin:0;font-size:13px;font-weight:700;color:var(--red,#b83232)}
.idn-chip{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px}
.idn-chip small{color:var(--muted,#6E5F52)}
body.idn-on .role-field select{display:none}
.idn-block code{background:var(--orange-soft,#FBEEDC);padding:1px 5px;border-radius:4px}
.idn-form{display:grid;gap:12px}
.idn-row{display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap}
.idn-row .field{flex:1 1 160px}
.idn-tag{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:99px;background:var(--amber-soft,#fff2d8);color:var(--amber,#a86500);font-size:11px;font-weight:800}
.idn-off td{color:var(--muted,#6E5F52)}
`;
  document.head.appendChild(s);
}
function idnShowLogin(message = "") {
  idnStyle();
  document.body.classList.add("idn-locked");
  let box = $("idnLogin");
  if (box) { const m = $("idnMsg"); if (m && message) m.textContent = message; return; }
  box = document.createElement("div");
  box.id = "idnLogin";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-labelledby", "idnTitle");
  box.innerHTML = `<form id="idnForm" class="idn-card" autocomplete="on">
    <p class="idn-eyebrow">AMCO BIA</p>
    <h1 id="idnTitle">Connexion</h1>
    <p class="idn-hint">Saisissez votre identifiant et votre mot de passe.</p>
    <label class="idn-field">Identifiant<input id="idnLoginInput" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required></label>
    <label class="idn-field">Mot de passe<input id="idnPwInput" name="password" type="password" autocomplete="current-password" required></label>
    <p id="idnMsg" class="idn-msg" role="alert">${esc(message)}</p>
    <button class="btn" id="idnGo">Se connecter</button>
    <p class="idn-foot">Mot de passe oublié ? Demandez une réinitialisation à votre responsable Lean.</p>
  </form>`;
  document.body.appendChild(box);
  $("idnForm").onsubmit = idnSubmit;
  setTimeout(() => $("idnLoginInput")?.focus(), 0);
}
function idnHideLogin() { $("idnLogin")?.remove(); document.body.classList.remove("idn-locked"); }
function idnSay(text) { const m = $("idnMsg"); if (m) m.textContent = text; }
let idnBusy = false;
async function idnSubmit(event) {
  event.preventDefault();
  if (idnBusy) return;
  const wait = idnWait();
  if (wait > 0) return idnSay(`Trop d’essais. Patientez ${wait} s avant de recommencer.`);
  const login = $("idnLoginInput").value, password = $("idnPwInput").value;
  idnBusy = true;
  $("idnGo").disabled = true;
  try {
    const user = idnFind(login);
    /* Même durée de réponse que le compte existe ou non. */
    const ok = user && user.active !== false ? await idnVerify(password, user.pw) : (await idnHash(password).catch(() => null), false);
    if (!ok) { idnFail(); return idnSay("Identifiant ou mot de passe incorrect."); }
    idnClearFails();
    idnStartSession(user);
    idnApplyUser(user);
    idnHideLogin();
    render();
    if (user.must_change) idnChangeForm(true);
  } catch (error) {
    idnSay(error.message || "Connexion impossible.");
  } finally {
    idnBusy = false;
    const go = $("idnGo"); if (go) go.disabled = false;
  }
}
function idnLogout() {
  if (!requestCloseModal()) return;
  idnEndSession();
  state.userId = null;
  render();
}

/* ---------- Ce qui s'affiche une fois connecté ---------- */

function idnDecorate() {
  const u = idnEnforced() ? idnSessionUser() : null;
  document.body.classList.toggle("idn-on", !!u);
  const field = document.querySelector(".role-field");
  let chip = $("idnChip");
  if (!u) { chip?.remove(); return; }
  if (field) {
    const label = field.querySelector("span");
    if (label) label.textContent = "Connecté";
    if (!chip) { chip = document.createElement("div"); chip.id = "idnChip"; chip.className = "idn-chip"; field.appendChild(chip); }
    chip.innerHTML = `<b>${esc(u.name)}</b><small>${esc(ROLES[normalizeRoleId(u.role)]?.label || "")}</small><button type="button" class="btn small ghost" data-idn-logout>Déconnexion</button>`;
    chip.querySelector("[data-idn-logout]").onclick = (e) => { e.preventDefault(); idnLogout(); };
  }
  const initials = $("profileInitials"); if (initials) initials.textContent = idnInitials(u.name);
  if (u.workshop_id) { const ws = $("osWorkshopSelect"); if (ws) ws.disabled = true; }
}

/* ---------- Changer son mot de passe ---------- */

function idnChangeForm(forced = false) {
  const me = idnSessionUser();
  if (!me) return;
  modal(forced ? "Choisissez votre mot de passe" : "Changer mon mot de passe", `<form id="idnPwForm" class="idn-form">
    ${forced ? "<p>Votre mot de passe est provisoire. Choisissez-en un nouveau pour continuer.</p>" : '<label class="field">Mot de passe actuel<input id="idnOld" type="password" autocomplete="current-password" required></label>'}
    <label class="field">Nouveau mot de passe<input id="idnNew" type="password" autocomplete="new-password" required><span class="hint">Au moins ${idnMinLen(me.role)} caractères.</span></label>
    <label class="field">Confirmer le nouveau mot de passe<input id="idnNew2" type="password" autocomplete="new-password" required></label>
    <p id="idnPwMsg" class="idn-msg" role="alert"></p>
    <div class="form-actions"><button class="btn">Enregistrer</button>${forced ? "" : '<button type="button" class="btn ghost" data-close-modal>Annuler</button>'}</div>
  </form>`);
  if (forced) modalSaver = () => false; /* impossible de fermer sans avoir choisi */
  $("idnPwForm").onsubmit = async (e) => {
    e.preventDefault();
    const say = (t) => { $("idnPwMsg").textContent = t; };
    try {
      if (!forced && !(await idnVerify($("idnOld").value, me.pw))) return say("Le mot de passe actuel est incorrect.");
      const next = $("idnNew").value;
      if (next !== $("idnNew2").value) return say("Les deux saisies ne sont pas identiques.");
      const problem = idnPolicy(next, me.login, me.role);
      if (problem) return say(problem);
      const pw = await idnHash(next);
      let ok;
      ok = idnCommit(() => {
        const row = data.users.find((x) => x.id === me.id);
        row.pw = pw; row.must_change = false; row.updated_at = now();
      });
      if (!ok) return;
      modalSaver = null;
      idnStartSession(data.users.find((x) => x.id === me.id));
      closeModal();
      toast("Mot de passe modifié.");
      render();
    } catch (error) { say(error.message || "Modification impossible."); }
  };
}

/* ---------- Gérer les comptes (administration Groupe) ---------- */

function idnRoleOptions(selected) {
  return IDN_ROLE_ORDER.map((id) => `<option value="${id}" ${id === selected ? "selected" : ""}>${esc(ROLES[id].label)}</option>`).join("");
}
function idnSiteOptions(selected) {
  return OPERATIONAL_SITES.map((s) => `<option value="${s.id}" ${s.id === selected ? "selected" : ""}>${esc(s.name)}</option>`).join("");
}
function idnWorkshopOptions(siteId, selected) {
  return '<option value="">Tous les ateliers du site</option>' + (data.workshops || []).filter((w) => w.site_id === siteId && !w.archived_at)
    .map((w) => `<option value="${w.id}" ${w.id === selected ? "selected" : ""}>${esc(w.name)}</option>`).join("");
}
function idnForm(id) {
  if (!osIsAdmin()) return toast("Réservé à l’administration Groupe.");
  const user = id ? data.users.find((u) => u.id === id) : null;
  const hasAccess = !!user?.login, first = !idnEnforced();
  const roleId = normalizeRoleId(user?.role || (first ? "lean" : "operator"));
  const siteId = user?.site_id && user.site_id !== "group" ? user.site_id : OPERATIONAL_SITES[0]?.id;
  const title = user ? (hasAccess ? `Compte · ${user.name}` : `Donner un accès · ${user.name}`) : first ? "Premier compte administrateur" : "Nouveau compte";
  modal(title, `<form id="idnAdminForm" class="idn-form">
    ${first ? '<p class="hint"><b>Premier compte.</b> Il doit être un compte <b>Responsable Lean</b> : c’est lui qui créera les autres. Dès qu’il existe, la connexion devient obligatoire.</p>' : ""}
    <div class="idn-row">
      <label class="field">Nom complet<input id="idnName" required value="${esc(user?.name || "")}"></label>
      <label class="field">Identifiant<input id="idnLoginNew" required ${hasAccess ? "readonly" : ""} autocapitalize="none" spellcheck="false" pattern="[a-z0-9._\\-]{3,32}" title="3 à 32 caractères : lettres minuscules, chiffres, point, tiret" value="${esc(user?.login || "")}"></label>
    </div>
    <div class="idn-row">
      <label class="field">Profil<select id="idnRole">${idnRoleOptions(roleId)}</select></label>
      <label class="field" id="idnSiteField">Site<select id="idnSite">${idnSiteOptions(siteId)}</select></label>
      <label class="field" id="idnShopField">Atelier<select id="idnShop">${idnWorkshopOptions(siteId, user?.workshop_id)}</select></label>
    </div>
    <label class="field">Courriel professionnel (facultatif)<input id="idnMail" type="email" value="${esc(user?.email || "")}"></label>
    ${hasAccess ? `<label class="field">Statut<select id="idnActive"><option value="true" ${user.active !== false ? "selected" : ""}>Actif</option><option value="false" ${user.active === false ? "selected" : ""}>Inactif</option></select></label>`
      : `<div class="idn-row"><label class="field">Mot de passe provisoire<input id="idnPw" type="text" required autocomplete="off" value="${esc(idnGenerate())}"></label><button type="button" class="btn ghost" id="idnGen">Générer</button></div>
         <label><input type="checkbox" id="idnMust" ${first ? "" : "checked"}> Imposer le choix d’un nouveau mot de passe à la première connexion</label>`}
    <p id="idnAdminMsg" class="idn-msg" role="alert"></p>
    <div class="form-actions"><button class="btn">${hasAccess ? "Enregistrer" : "Créer le compte"}</button><button type="button" class="btn ghost" data-close-modal>Annuler</button></div>
  </form>`);
  const f = $("idnAdminForm"), say = (t) => { $("idnAdminMsg").textContent = t; };
  const sync = () => {
    const group = ROLES[$("idnRole").value].scope === "group", shopRole = ROLES[$("idnRole").value].scope === "workshop";
    $("idnSiteField").hidden = group; $("idnShopField").hidden = !shopRole;
    $("idnShop").innerHTML = idnWorkshopOptions($("idnSite").value, shopRole ? user?.workshop_id : "");
  };
  $("idnRole").onchange = sync; $("idnSite").onchange = sync; sync();
  if (!hasAccess) {
    $("idnName").addEventListener("input", () => { if (!$("idnLoginNew").dataset.touched) $("idnLoginNew").value = idnLoginFromName($("idnName").value); });
    $("idnLoginNew").addEventListener("input", () => { $("idnLoginNew").dataset.touched = "1"; });
    $("idnGen").onclick = () => { $("idnPw").value = idnGenerate(); };
  }
  f.onsubmit = async (e) => {
    e.preventDefault();
    try {
      const name = $("idnName").value.trim(), login = $("idnLoginNew").value.trim().toLowerCase(), roleOut = $("idnRole").value;
      const group = ROLES[roleOut].scope === "group", shopRole = ROLES[roleOut].scope === "workshop";
      const site_id = group ? "group" : $("idnSite").value, workshop_id = shopRole ? $("idnShop").value || null : null;
      if (!name) return say("Le nom est obligatoire.");
      if (first && roleOut !== "lean") return say("Le premier compte doit être un compte Responsable Lean.");
      let pw = null, must = false;
      if (!hasAccess) {
        if (!/^[a-z0-9._-]{3,32}$/.test(login)) return say("Identifiant : 3 à 32 caractères, lettres minuscules, chiffres, point, tiret ou souligné.");
        const other = idnFind(login);
        if (other && other.id !== user?.id) return say("Cet identifiant est déjà utilisé.");
        const password = $("idnPw").value, problem = idnPolicy(password, login, roleOut);
        if (problem) return say(problem);
        pw = await idnHash(password); must = $("idnMust").checked;
      } else {
        const active = $("idnActive").value === "true", stillAdmin = active && roleOut === "lean";
        if (!stillAdmin && normalizeRoleId(user.role) === "lean" && user.active !== false && idnAdminCount(user.id) === 0)
          return say("Il doit rester au moins un administrateur actif (profil Responsable Lean).");
        if (!active && user.id === state.userId) return say("Vous ne pouvez pas désactiver votre propre compte.");
      }
      let saved;
      const ok = commitData(() => {
        const row = { ...(user || {}), name, role: roleOut, site_id, workshop_id, email: $("idnMail").value.trim(), id: user?.id };
        if (hasAccess) row.active = $("idnActive").value === "true";
        else { row.login = login; row.pw = pw; row.must_change = must; row.active = true; }
        saved = osUpsert("users", row);
      });
      if (!ok) return;
      closeModal();
      if (first && saved?.login) { idnStartSession(saved); idnApplyUser(saved); toast(`Compte créé. La connexion est maintenant obligatoire : vous êtes connecté en tant que ${saved.name}.`); }
      else toast(hasAccess ? "Compte enregistré." : `Compte créé. Communiquez l’identifiant « ${login} » et le mot de passe provisoire à ${name}.`);
      render();
    } catch (error) { say(error.message || "Enregistrement impossible."); }
  };
}
function idnResetForm(id) {
  if (!osIsAdmin()) return toast("Réservé à l’administration Groupe.");
  const user = data.users.find((u) => u.id === id);
  if (!user || !user.login) return;
  modal(`Réinitialiser le mot de passe · ${user.name}`, `<form id="idnResetForm" class="idn-form">
    <p>Un mot de passe provisoire est enregistré pour <b>${esc(user.name)}</b> (<code>${esc(user.login)}</code>). Il sera demandé de le remplacer à la prochaine connexion, et les appareils déjà connectés sur ce compte seront déconnectés.</p>
    <div class="idn-row"><label class="field">Mot de passe provisoire<input id="idnPw" type="text" required autocomplete="off" value="${esc(idnGenerate())}"></label><button type="button" class="btn ghost" id="idnGen">Générer</button></div>
    <p class="hint">Notez-le avant de valider : il ne sera plus affiché ensuite.</p>
    <p id="idnAdminMsg" class="idn-msg" role="alert"></p>
    <div class="form-actions"><button class="btn">Enregistrer</button><button type="button" class="btn ghost" data-close-modal>Annuler</button></div>
  </form>`);
  $("idnGen").onclick = () => { $("idnPw").value = idnGenerate(); };
  $("idnResetForm").onsubmit = async (e) => {
    e.preventDefault();
    try {
      const password = $("idnPw").value, problem = idnPolicy(password, user.login, user.role);
      if (problem) return ($("idnAdminMsg").textContent = problem);
      const pw = await idnHash(password);
      const ok = commitData(() => { const row = data.users.find((x) => x.id === id); row.pw = pw; row.must_change = true; row.updated_at = now(); });
      if (!ok) return;
      closeModal();
      toast(`Mot de passe de ${user.name} réinitialisé.`);
      render();
    } catch (error) { $("idnAdminMsg").textContent = error.message || "Réinitialisation impossible."; }
  };
}
function idnToggle(id) {
  if (!osIsAdmin()) return toast("Réservé à l’administration Groupe.");
  const user = data.users.find((u) => u.id === id);
  if (!user || !user.login) return;
  const target = user.active === false;
  if (!target) {
    if (user.id === state.userId) return toast("Vous ne pouvez pas désactiver votre propre compte.");
    if (normalizeRoleId(user.role) === "lean" && idnAdminCount(user.id) === 0) return toast("Il doit rester au moins un administrateur actif.");
  }
  if (commitData(() => { const row = data.users.find((x) => x.id === id); row.active = target; row.updated_at = now(); })) {
    toast(target ? `${user.name} est réactivé.` : `${user.name} est désactivé : la connexion lui est refusée.`);
    render();
  }
}

/* ---------- Les blocs de la page Compte ---------- */

function idnAccountBlock() {
  const me = idnEnforced() ? idnSessionUser() : null;
  let html = "";
  if (me) html += `<section class="panel section idn-block"><div class="section-title"><h2>Mon compte</h2><span class="badge">${esc(ROLES[normalizeRoleId(me.role)]?.label || "")}</span></div>
    <p class="hint"><b>${esc(me.name)}</b> · identifiant <code>${esc(me.login)}</code> · ${esc(idnScopeLabel(me))}</p>
    <div class="form-actions"><button type="button" class="btn ghost" data-idn-pw>Changer mon mot de passe</button><button type="button" class="btn ghost" data-idn-logout>Se déconnecter</button></div></section>`;
  if (osIsAdmin()) html += idnAdminBlock();
  return html;
}
function idnAdminBlock() {
  const enforced = idnEnforced();
  const withLogin = (data.users || []).filter((u) => u.login && !u.archived_at);
  const without = (data.users || []).filter((u) => !u.login && !u.archived_at);
  const rows = withLogin.map((u) => `<tr class="${u.active === false ? "idn-off" : ""}">
      <td><b>${esc(u.name)}</b>${u.must_change ? '<span class="idn-tag">mot de passe provisoire</span>' : ""}</td><td><code>${esc(u.login)}</code></td>
      <td>${esc(ROLES[normalizeRoleId(u.role)]?.label || "")}</td><td>${esc(idnScopeLabel(u))}</td><td>${u.active === false ? "Inactif" : "Actif"}</td>
      <td><button type="button" class="btn small ghost" data-idn-edit="${esc(u.id)}">Modifier</button>
          <button type="button" class="btn small ghost" data-idn-reset="${esc(u.id)}">Mot de passe</button>
          <button type="button" class="btn small ghost" data-idn-toggle="${esc(u.id)}">${u.active === false ? "Réactiver" : "Désactiver"}</button></td></tr>`).join("");
  return `<section class="panel section idn-block"><div class="section-title"><h2>Comptes utilisateurs</h2><span class="badge">${enforced ? "Connexion obligatoire" : "Non activée"}</span></div>
    ${enforced ? '<p class="hint">Chaque personne se connecte avec son identifiant. Son profil donne ses droits, son site limite ce qu’elle voit. Gardez au moins deux comptes administrateur.</p>'
      : '<p class="hint sy-off"><b>La connexion n’est pas encore activée.</b> Créez d’abord <b>votre compte Responsable Lean</b> : dès qu’il existe, l’identification devient obligatoire sur chaque appareil qui reçoit les données partagées.</p>'}
    ${withLogin.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Nom</th><th>Identifiant</th><th>Profil</th><th>Périmètre</th><th>État</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : ""}
    <div class="form-actions"><button type="button" class="btn" data-idn-new>${enforced ? "Créer un compte" : "Créer le premier compte administrateur"}</button></div>
    ${without.length ? `<details class="section"><summary>Personnes de la liste sans accès · ${without.length}</summary><div class="list">${without.slice(0, 60).map((u) => `<div class="row compact"><div><b>${esc(u.name)}</b><p>${esc(ROLES[normalizeRoleId(u.role)]?.label || "")} · ${esc(idnScopeLabel(u))}</p></div><button type="button" class="btn small ghost" data-idn-edit="${esc(u.id)}">Donner un accès</button></div>`).join("")}</div></details>` : ""}
  </section>`;
}

{
  /* Les blocs vivent dans la page Compte (comme le vidage de vierge.js) et se branchent après chaque rendu. */
  const basePage = renderAccount;
  renderAccount = function () {
    let html = basePage.apply(this, arguments);
    if (typeof html !== "string") return html;
    html = html.replace("L’authentification et le partage entre appareils ne sont pas encore connectés.",
      "Les comptes (identifiant et mot de passe) se gèrent plus bas ; le partage entre appareils se règle dans Connecteurs.");
    if (idnEnforced() && idnSessionUser()) html = html.replace("<h2>Profil de démonstration</h2>", "<h2>Profil connecté</h2>");
    const mark = '<div class="grid main-aside">';
    const at = html.indexOf(mark);
    const block = idnAccountBlock();
    return at < 0 ? `${html}${block}` : `${html.slice(0, at)}${block}${html.slice(at)}`;
  };
  const baseBind = bindExperience;
  bindExperience = function () {
    const out = baseBind.apply(this, arguments);
    const root = document;
    root.querySelectorAll("[data-idn-new],[data-new-account]").forEach((b) => (b.onclick = () => idnForm(null)));
    root.querySelectorAll("[data-idn-edit]").forEach((b) => (b.onclick = () => idnForm(b.dataset.idnEdit)));
    root.querySelectorAll("[data-idn-reset]").forEach((b) => (b.onclick = () => idnResetForm(b.dataset.idnReset)));
    root.querySelectorAll("[data-idn-toggle]").forEach((b) => (b.onclick = () => idnToggle(b.dataset.idnToggle)));
    root.querySelectorAll("[data-idn-pw]").forEach((b) => (b.onclick = () => idnChangeForm(false)));
    root.querySelectorAll("#appView [data-idn-logout]").forEach((b) => (b.onclick = () => idnLogout()));
    return out;
  };

  /* Le formulaire général des utilisateurs (Paramètres) ne doit pas pouvoir retirer le dernier administrateur. */
  const baseCheck = osCheckForm;
  osCheckForm = function (key, row, old) {
    if (key === "users" && old?.login && old.pw && old.active !== false && normalizeRoleId(old.role) === "lean") {
      const stays = row.active !== false && normalizeRoleId(row.role) === "lean";
      if (!stays && idnAdminCount(old.id) === 0) throw Error("Il doit rester au moins un administrateur actif (profil Responsable Lean).");
    }
    return baseCheck.apply(this, arguments);
  };

  /* La porte : tant qu'un compte existe, rien ne s'affiche sans session valide. */
  const baseRender = render;
  render = function () {
    if (idnEnforced()) {
      const u = idnSessionUser();
      if (!u) {
        try { closeModal(); } catch { /* */ }
        state.userId = null;
        if (!$("idnLogin")) idnShowLogin(idnReadSession() ? "Votre session n’est plus valide : reconnectez-vous." : "");
        return;
      }
      idnHideLogin();
      if (Date.now() - Number(idnReadSession()?.at || 0) > 3600000) idnStartSession(u);
      idnApplyUser(u);
    } else if ($("idnLogin")) idnHideLogin();
    const out = baseRender.apply(this, arguments);
    idnDecorate();
    return out;
  };
}
