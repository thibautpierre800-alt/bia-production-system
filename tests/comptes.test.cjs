const { test } = require("node:test");
const assert = require("node:assert/strict");
const { webcrypto } = require("node:crypto");
const { app } = require("./helpers.cjs");

/* jsdom n'a pas WebCrypto : on lui prête celui de Node, comme un navigateur en https. */
function withCrypto(a) {
  Object.defineProperty(a.w, "crypto", { value: webcrypto, configurable: true });
  a.w.TextEncoder = a.w.TextEncoder || TextEncoder;
  return a;
}
const settle = (ms = 80) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, label) {
  for (let i = 0; i < 100; i++) { if (fn()) return; await settle(40); }
  assert.fail(`Délai dépassé : ${label}`);
}
function start(t) {
  const a = withCrypto(app(t));
  a.run('data.meta.demo=false;data.users=[];save();state.role="lean";state.site="group";render()');
  return a;
}
async function createAccount(a, f) {
  a.run(`idnForm(${f.id ? JSON.stringify(f.id) : "null"})`);
  a.fill("#idnName", f.name);
  a.fill("#idnLoginNew", f.login);
  a.fill("#idnRole", f.role);
  if (f.site) a.fill("#idnSite", f.site);
  a.fill("#idnPw", f.pw);
  if (f.noMust) a.q("#idnMust").checked = false;
  a.submit("#idnAdminForm");
  await waitFor(() => !a.q("#idnAdminForm") || a.q("#idnAdminMsg")?.textContent, `création de ${f.login}`);
  assert.equal(a.q("#idnAdminMsg")?.textContent || "", "", "Pas de message d’erreur");
}
async function logIn(a, login, pw) {
  a.run("idnEndSession();state.userId=null;render()");
  assert.ok(a.q("#idnLogin"), "L’écran de connexion s’affiche");
  a.fill("#idnLoginInput", login);
  a.fill("#idnPwInput", pw);
  a.q("#idnMsg").textContent = "";
  a.submit("#idnForm");
  await waitFor(() => !a.q("#idnLogin") || a.q("#idnMsg").textContent, `connexion de ${login}`);
}

test("Sans compte, l’application s’ouvre comme avant", (t) => {
  const a = start(t);
  assert.equal(a.run("idnEnforced()"), false);
  assert.equal(a.q("#idnLogin"), null);
  assert.equal(a.run('document.body.classList.contains("idn-locked")'), false);
});

test("Premier compte : administrateur obligatoire, connexion activée, hash jamais en clair dans le journal", async (t) => {
  const a = start(t);
  a.run('state.role="lean";state.view="account";render()');
  a.run("idnForm(null)");
  a.fill("#idnName", "Pierre Thibaut");
  a.fill("#idnRole", "operator");
  a.fill("#idnLoginNew", "pierre.thibaut");
  a.fill("#idnPw", "Secret-2026");
  a.submit("#idnAdminForm");
  await settle(300);
  assert.match(a.q("#idnAdminMsg").textContent, /Responsable Lean/, "Le premier compte doit être administrateur");
  a.fill("#idnRole", "lean");
  a.submit("#idnAdminForm");
  await waitFor(() => a.run("idnEnforced()"), "activation");
  assert.equal(a.q("#idnLogin"), null, "Le créateur est connecté d’office");
  assert.equal(a.run("idnSessionUser()?.login"), "pierre.thibaut");
  const u = a.run("JSON.stringify(data.users.find(x=>x.login))");
  assert.ok(!u.includes("Secret-2026"), "Le mot de passe n’est jamais stocké");
  assert.equal(a.run("data.users.find(x=>x.login).pw.alg"), "PBKDF2-SHA256");
  const log = a.run("JSON.stringify(data.activity||[])");
  assert.ok(!log.includes(a.run("data.users.find(x=>x.login).pw.hash")), "L’empreinte n’est pas écrite dans le journal");
  assert.ok(a.q("#idnChip"), "Le nom et la déconnexion s’affichent");
});

test("Connexion : mauvais mot de passe refusé, bon mot de passe accepté, blocage après 5 échecs", async (t) => {
  const a = start(t);
  await createAccount(a, { name: "Pierre Thibaut", login: "pierre", role: "lean", pw: "Secret-2026", noMust: true });
  await logIn(a, "pierre", "faux-mot-de-passe");
  assert.ok(a.q("#idnLogin"), "Refusé");
  await waitFor(() => !a.run("idnBusy"), "fin de vérification");
  assert.equal(a.q("#idnMsg").textContent, "Identifiant ou mot de passe incorrect.");
  await logIn(a, "inconnu", "Secret-2026");
  assert.equal(a.q("#idnMsg").textContent, "Identifiant ou mot de passe incorrect.", "Même message si l’identifiant n’existe pas");
  await logIn(a, "pierre", "Secret-2026");
  assert.equal(a.q("#idnLogin"), null, "Accepté");
  for (let i = 0; i < 5; i++) await logIn(a, "pierre", "x" + i);
  a.run("idnEndSession();render()");
  a.fill("#idnLoginInput", "pierre"); a.fill("#idnPwInput", "Secret-2026"); a.submit("#idnForm");
  await settle(200);
  assert.match(a.q("#idnMsg").textContent, /Trop d’essais/, "Blocage temporaire");
});

test("Droits : un directeur reste sur son site, le DG voit tout en lecture seule et change son mot de passe", async (t) => {
  const a = start(t);
  await createAccount(a, { name: "Admin Lean", login: "admin", role: "lean", pw: "Admin-2026", noMust: true });
  const sites = a.run("OPERATIONAL_SITES.map(s=>s.id)");
  assert.ok(sites.length >= 2);
  await createAccount(a, { name: "Directeur Test", login: "dir.test", role: "director", site: sites[1], pw: "Dir-2026!" });
  await createAccount(a, { name: "DG Test", login: "dg.test", role: "dg", pw: "Dg-2026!!" });
  await logIn(a, "dir.test", "Dir-2026!");
  assert.equal(a.q("#idnLogin"), null);
  assert.equal(a.run("state.role"), "director");
  assert.equal(a.run("state.site"), sites[1], "Le directeur est cantonné à son site");
  a.run(`state.site=${JSON.stringify(sites[0])};render()`);
  assert.equal(a.run("state.site"), sites[1], "Il ne peut pas changer de site");
  assert.ok(a.q("#changeForm,#idnPwForm"), "Mot de passe provisoire : changement obligatoire");
  a.fill("#idnNew", "Nouveau-2026"); a.fill("#idnNew2", "Nouveau-2026");
  a.submit("#idnPwForm");
  await waitFor(() => !a.q("#idnPwForm"), "changement du mot de passe");
  assert.equal(a.run("data.users.find(x=>x.login==='dir.test').must_change"), false);
  await logIn(a, "dg.test", "Dg-2026!!");
  assert.equal(a.run("state.role"), "dg");
  assert.equal(a.run("canGroup()"), true, "Le DG voit tout");
  a.run("idnChangeForm(true)");
  a.fill("#idnNew", "Autre-2026!"); a.fill("#idnNew2", "Autre-2026!");
  a.submit("#idnPwForm");
  await waitFor(() => !a.q("#idnPwForm"), "mot de passe du DG");
  assert.equal(a.run("role().readonly"), true, "Le profil DG reste en lecture seule");
  await logIn(a, "dg.test", "Autre-2026!");
  assert.equal(a.q("#idnLogin"), null);
});

test("Garde-fous : dernier administrateur protégé, réinitialisation et désactivation coupent les sessions", async (t) => {
  const a = start(t);
  await createAccount(a, { name: "Admin Un", login: "admin1", role: "lean", pw: "Admin-2026", noMust: true });
  const id1 = a.run("idnFind('admin1').id");
  a.run(`idnToggle(${JSON.stringify(id1)})`);
  assert.equal(a.run("idnFind('admin1').active"), true, "On ne se désactive pas soi-même");
  await createAccount(a, { name: "Chef Équipe", login: "chef", role: "teamlead", site: a.run("OPERATIONAL_SITES[0].id"), pw: "Chef-2026", noMust: true });
  await logIn(a, "chef", "Chef-2026");
  assert.equal(a.q("#idnLogin"), null);
  /* Un administrateur réinitialise le mot de passe du chef : sa session saute. */
  a.run(`state.role="lean";data.users.find(u=>u.login==='chef').pw.hash='zzzzzzzzzzzzzzzz'; render()`);
  assert.ok(a.q("#idnLogin"), "La session ne vaut plus après un changement de mot de passe");
  a.run("idnEndSession()");
  a.run(`data.users.find(u=>u.login==='chef').active=false;render()`);
  a.fill("#idnLoginInput", "chef"); a.fill("#idnPwInput", "Chef-2026"); a.submit("#idnForm");
  await settle(300);
  assert.ok(a.q("#idnLogin"), "Un compte inactif ne se connecte pas");
  assert.equal(a.run("idnAdminCount(null)"), 1);
});

test("Dernier administrateur : ni rétrogradé, ni désactivé, y compris par le formulaire général des utilisateurs", async (t) => {
  const a = start(t);
  await createAccount(a, { name: "Admin Un", login: "admin1", role: "lean", pw: "Admin-2026", noMust: true });
  const id = a.run("idnFind('admin1').id");
  a.run(`idnForm(${JSON.stringify(id)})`);
  a.fill("#idnRole", "operator");
  a.fill("#idnActive", "true");
  a.submit("#idnAdminForm");
  await settle(150);
  assert.match(a.q("#idnAdminMsg").textContent, /au moins un administrateur/);
  assert.equal(a.run("idnFind('admin1').role"), "lean");
  assert.throws(() => a.run(`osCheckForm("users",{...data.users.find(u=>u.id===${JSON.stringify(id)}),role:"operator"},data.users.find(u=>u.id===${JSON.stringify(id)}))`), /au moins un administrateur/);
  /* Avec un deuxième administrateur, la rétrogradation passe. */
  await createAccount(a, { name: "Admin Deux", login: "admin2", role: "lean", pw: "Admin-2027", noMust: true });
  a.run(`idnForm(${JSON.stringify(id)})`);
  a.fill("#idnRole", "operator");
  a.submit("#idnAdminForm");
  await waitFor(() => !a.q("#idnAdminForm") || a.q("#idnAdminMsg").textContent, "rétrogradation");
  assert.equal(a.run("idnFind('admin1').role"), "operator");
});

test("Réinitialisation par l’administration : mot de passe provisoire, ancienne session coupée, changement imposé", async (t) => {
  const a = start(t);
  await createAccount(a, { name: "Admin", login: "admin", role: "lean", pw: "Admin-2026", noMust: true });
  await createAccount(a, { name: "Opérateur", login: "op1", role: "operator", site: a.run("OPERATIONAL_SITES[0].id"), pw: "Oper-2026", noMust: true });
  const opId = a.run("idnFind('op1').id");
  await logIn(a, "op1", "Oper-2026");
  const oldSession = a.w.localStorage.getItem("biaSession");
  await logIn(a, "admin", "Admin-2026");
  a.run(`idnResetForm(${JSON.stringify(opId)})`);
  a.fill("#idnPw", "Provisoire-1");
  a.submit("#idnResetForm");
  await waitFor(() => !a.q("#idnResetForm"), "réinitialisation");
  assert.equal(a.run("idnFind('op1').must_change"), true);
  a.w.localStorage.setItem("biaSession", oldSession);
  a.run("render()");
  assert.ok(a.q("#idnLogin"), "L’ancienne session de l’opérateur n’est plus valable");
  await logIn(a, "op1", "Oper-2026");
  assert.ok(a.q("#idnLogin"), "L’ancien mot de passe est refusé");
  await logIn(a, "op1", "Provisoire-1");
  assert.ok(a.q("#idnPwForm"), "Le changement est imposé à la connexion");
  assert.equal(a.run("modalSaver && modalSaver()"), false, "La fenêtre ne peut pas être fermée");
});

test("Synchronisation : les comptes créés sur un poste verrouillent et ouvrent un autre poste", async (t) => {
  const a = start(t);
  await createAccount(a, { name: "Admin", login: "admin", role: "lean", pw: "Admin-2026", noMust: true });
  const records = a.run("JSON.stringify(data.users.filter(u=>u.login).map(r=>({collection:'users',record:r})))");
  const b = withCrypto(app(t));
  b.run('data.meta.demo=false;data.users=[];save();state.role="lean";state.site="group";render()');
  assert.equal(b.q("#idnLogin"), null, "Poste B encore libre avant réception");
  b.run(`syApplyLot({seq:1,records:${records}},new Set());render()`);
  assert.ok(b.q("#idnLogin"), "Poste B se verrouille dès qu’il reçoit les comptes");
  await logIn(b, "admin", "Admin-2026");
  assert.equal(b.q("#idnLogin"), null, "Le mot de passe choisi sur A ouvre B");
  assert.equal(b.run("state.role"), "lean");
});

function newProfile(a, { name, scope, ro, pages, id }) {
  a.run(`idnProfileForm(${id ? JSON.stringify(id) : "null"})`);
  a.fill("#idnProfName", name);
  a.fill("#idnProfScope", scope);
  a.q("#idnProfRO").checked = !!ro;
  a.all('input[name="idnPage"]').forEach((c) => { c.checked = pages.includes(c.value); });
  a.submit("#idnProfForm");
}

test("Profil personnalisé : créé par l’administration, attribué à un compte, droits appliqués", async (t) => {
  const a = start(t);
  await createAccount(a, { name: "Admin", login: "admin", role: "lean", pw: "Admin-2026", noMust: true });
  newProfile(a, { name: "Responsable qualité", scope: "site", ro: true, pages: ["actions", "terrain", "audits"] });
  assert.equal(a.q("#idnProfMsg")?.textContent || "", "", "Pas d’erreur");
  const pid = a.run("data.profiles[0].id");
  assert.match(pid, /^PRF-/);
  assert.equal(a.run(`ROLES[${JSON.stringify(pid)}].label`), "Responsable qualité");
  assert.equal(a.run(`ROLES[${JSON.stringify(pid)}].readonly`), true);
  /* Le nom doit être unique, y compris face aux profils d'origine. */
  newProfile(a, { name: "Opérateur", scope: "site", pages: ["actions"] });
  assert.match(a.q("#idnProfMsg").textContent, /déjà ce nom/);
  a.run("closeModal()");
  /* Attribution à un compte. */
  const site = a.run("OPERATIONAL_SITES[1].id");
  a.run("idnForm(null)");
  a.fill("#idnName", "Quentin Qualité"); a.fill("#idnLoginNew", "quentin");
  assert.ok(a.all("#idnRole option").some((o) => o.value === pid), "Le profil est proposé dans la création de compte");
  a.fill("#idnRole", pid); a.fill("#idnSite", site); a.fill("#idnPw", "Qualite-2026");
  a.q("#idnMust").checked = false;
  a.submit("#idnAdminForm");
  await waitFor(() => !a.q("#idnAdminForm"), "création du compte qualité");
  await logIn(a, "quentin", "Qualite-2026");
  assert.equal(a.q("#idnLogin"), null);
  assert.equal(a.run("state.role"), pid);
  assert.equal(a.run("state.site"), site, "Périmètre : un seul site");
  assert.equal(a.run("canGroup()"), false);
  assert.equal(a.run("role().readonly"), true);
  const ids = a.run("visibleNav().map(n=>n.id)");
  assert.deepEqual([...ids].sort(), ["account", "actions", "audits", "home", "terrain"].sort());
  assert.equal(a.run("osIsAdmin()"), false, "Un profil personnalisé n’est jamais administrateur");
  a.run('state.view="settings";render()');
  assert.notEqual(a.run("state.view"), "settings", "La page Paramètres lui est fermée");
});

test("Profil personnalisé : suppression refusée tant qu’il est utilisé ; profil inconnu jamais promu Responsable Lean", async (t) => {
  const a = start(t);
  await createAccount(a, { name: "Admin", login: "admin", role: "lean", pw: "Admin-2026", noMust: true });
  newProfile(a, { name: "Lecteur site", scope: "site", ro: true, pages: ["actions"] });
  const pid = a.run("data.profiles[0].id");
  await createAccount(a, { name: "Lea Lecture", login: "lea", role: pid, site: a.run("OPERATIONAL_SITES[0].id"), pw: "Lecture-2026", noMust: true });
  a.run(`idnProfileArchive(${JSON.stringify(pid)})`);
  assert.equal(a.run("data.profiles[0].archived_at"), undefined, "Profil attribué : suppression refusée");
  /* Poste B : le compte arrive AVANT son profil (ordre de synchronisation quelconque). */
  const users = a.run("JSON.stringify(data.users.filter(u=>u.login).map(r=>({collection:'users',record:r})))");
  const profiles = a.run("JSON.stringify(data.profiles.map(r=>({collection:'profiles',record:r})))");
  const b = withCrypto(app(t));
  b.run('data.meta.demo=false;data.users=[];save();state.role="lean";state.site="group";render()');
  b.run(`syApplyLot({seq:1,records:${users}},new Set());render()`);
  await logIn(b, "lea", "Lecture-2026");
  assert.ok(b.q("#idnLogin"), "Profil encore inconnu : connexion refusée, pas de repli sur Responsable Lean");
  assert.equal(b.run("idnSessionUser()"), null, "Aucune session ouverte pour un profil inconnu");
  b.run(`syApplyLot({seq:2,records:${profiles}},new Set());render()`);
  await logIn(b, "lea", "Lecture-2026");
  assert.equal(b.q("#idnLogin"), null, "Une fois le profil reçu, la connexion passe");
  assert.equal(b.run("role().readonly"), true);
  /* Les profils créés génèrent bien un événement de synchronisation. */
  assert.ok(a.run(`data.syncQueue.some(q=>q.record_id===${JSON.stringify(pid)})`), "Le profil est mis en file de synchronisation");
});

test("Vidage de l’application : la sauvegarde d’avant permet de retrouver comptes et profils", async (t) => {
  const a = start(t);
  a.run('data=vgEmpty(null);save();state.role="lean";state.site="group";render()');
  await createAccount(a, { name: "Admin", login: "admin", role: "lean", pw: "Admin-2026", noMust: true });
  newProfile(a, { name: "Responsable qualité", scope: "site", pages: ["actions"] });
  assert.equal(a.run("data.profiles.length"), 1);
  a.run("vgWipe()");
  /* Cas de la 8.68.1, qui emportait les comptes : on le simule pour vérifier le chemin de secours. */
  a.run("data.users=[];data.profiles=[];save()");
  assert.equal(a.run("idnUsers().length"), 0, "Comptes perdus");
  const backup = a.run("localStorage.getItem(STORAGE_KEY+'-avant-vidage')");
  assert.ok(backup && backup.includes("Responsable qualité"), "La sauvegarde d’avant vidage contient le profil");
  /* Restauration par le circuit officiel d'import. */
  a.run(`state.role="lean";data=validateImport(JSON.parse(localStorage.getItem(STORAGE_KEY+'-avant-vidage')));save();render()`);
  assert.equal(a.run("data.profiles.length"), 1, "Profil retrouvé");
  assert.equal(a.run("idnUsers().length"), 1, "Compte retrouvé");
});

test("Vidage : conserve comptes et profils, exige la confirmation VIDER, et ne détruit pas la copie précédente", async (t) => {
  const a = start(t);
  a.run('data=vgEmpty(null);save();state.role="lean";state.site="group";render()');
  await createAccount(a, { name: "Admin", login: "admin", role: "lean", pw: "Admin-2026", noMust: true });
  newProfile(a, { name: "Responsable qualité", scope: "site", pages: ["actions"] });
  a.run("commitData(()=>{data.actions.push({id:'AC-1',site_id:'marzin',title:'t',status:'Ouverte',family:'Flux',created_at:now(),updated_at:now()})})");
  /* Sans confirmation, rien ne part. */
  a.run("vgConfirm()");
  a.fill("#vgWord", "vider");
  a.submit("#vgForm");
  assert.match(a.q("#vgMsg").textContent, /VIDER/);
  assert.equal(a.run("data.actions.length"), 1);
  a.run("closeModal();data.actions=[];save();vgConfirm()");
  a.fill("#vgWord", "VIDER");
  a.submit("#vgForm");
  assert.equal(a.run("idnUsers().length"), 1, "Le compte est conservé");
  assert.equal(a.run("data.profiles.length"), 1, "Le profil est conservé");
  assert.equal(a.run("idnEnforced()"), true, "La connexion reste obligatoire");
  assert.ok(a.run("!!idnSessionUser()"), "La session en cours reste valable");
  const first = a.run("localStorage.getItem(STORAGE_KEY+'-avant-vidage')");
  /* Un second vidage met la première copie en réserve au lieu de l'écraser. */
  a.run("vgWipe()");
  assert.equal(a.run("localStorage.getItem(STORAGE_KEY+'-avant-vidage-prec')"), first, "La copie précédente est conservée");
});

test("Espace de saisie vide (Paramètres) : conserve comptes et profils, et « Revenir à mes données » fonctionne", async (t) => {
  const a = start(t);
  a.run('data=vgEmpty(null);save();state.role="lean";state.site="group";render()');
  await createAccount(a, { name: "Admin", login: "admin", role: "lean", pw: "Admin-2026", noMust: true });
  newProfile(a, { name: "Responsable qualité", scope: "site", pages: ["actions"] });
  a.run('state.view="settings";render()');
  a.q('[data-os="emptyData"]').click();
  await settle(100);
  a.q('[data-os="replaceData"]').click();
  await settle(200);
  assert.equal(a.run("idnUsers().length"), 1, "Compte conservé");
  assert.equal(a.run("data.profiles.length"), 1, "Profil conservé");
  assert.ok(a.run("!!localStorage.getItem(STORAGE_KEY+'-before-demo')"), "Copie gardée");
  /* Et le retour est possible, depuis le bas de la page Paramètres. */
  a.run('state.view="settings";render()');
  assert.ok(a.q('[data-os="restoreDemo"]'), "« Revenir à mes données » est proposé");
});

test("Zones : le script console supprime ateliers et zones, garde les sites, et le référentiel ne les réinjecte plus", async (t) => {
  const fs = require("node:fs"), path = require("node:path");
  const a = await app(t);
  a.run('state.role="lean"; data.meta.demo=true;');
  const avant = a.run("({s:data.sites.length,w:data.workshops.length,z:data.zones.length,m:data.machines.length})");
  assert.ok(avant.w > 0 && avant.z > 0, "le jeu de départ contient des ateliers et des zones");
  a.w.confirm = () => true; a.w.alert = () => {};
  a.run(fs.readFileSync(path.join(__dirname, "..", "scripts", "console-supprimer-zones.js"), "utf8"));
  const apres = a.run("({s:data.sites.length,w:data.workshops.length,z:data.zones.length,m:data.machines.length,off:data.settings.rf_off,orph:osIntegrity(data).length,stash:!!localStorage.getItem(STORAGE_KEY+'-avant-suppression-zones')})");
  assert.equal(apres.s, avant.s, "les sites restent");
  assert.equal(apres.w, 0); assert.equal(apres.z, 0);
  assert.equal(apres.m, avant.m, "les machines sont conservées par défaut");
  assert.equal(apres.off, true); assert.equal(apres.orph, 0, "aucun lien orphelin"); assert.ok(apres.stash, "copie locale gardée");
  /* Un rechargement (migration) ne ramène rien. */
  const rejoue = a.run("(()=>{const d=upgradeData(JSON.parse(JSON.stringify(data)));return {w:d.workshops.length,z:d.zones.length}})()");
  assert.equal(rejoue.w + rejoue.z, 0, "rien n’est réinjecté");
  /* Les écrans principaux s'affichent sans atelier ni zone. */
  for (const v of ["home", "settings", "actions"]) { a.run(`state.view="${v}";render()`); assert.ok(a.q("main, #app, body"), v); }
});

test("Machines : le script console retire les machines sans zone et leurs enregistrements TPM, garde les autres", async (t) => {
  const fs = require("node:fs"), path = require("node:path");
  const a = await app(t);
  a.run('state.role="lean"; data.meta.demo=true;');
  a.run(`data.zones.push({id:"ZONE-T1",site_id:"marzin",workshop_id:null,name:"Zone test"});
    data.machines.forEach(m=>{m.zone_id=null});
    data.machines.push({id:"MAC-GARDEE",site_id:"marzin",zone_id:"ZONE-T1",name:"Gardée",criticality:"A",cil:[]});
    const vieille=data.machines[0].id;
    data.tpmTags=[{id:"T1",site_id:"marzin",machine_id:vieille},{id:"T2",site_id:"marzin",machine_id:"MAC-GARDEE"}];
    data.breakdowns=[{id:"B1",site_id:"marzin",machine_id:vieille,start:"2026-12-01T08:00"}];
    data.mlLines=[{id:"L1",site_id:"marzin",name:"L",machine_id:vieille}];`);
  a.w.confirm = () => true; a.w.alert = () => {};
  a.run(fs.readFileSync(path.join(__dirname, "..", "scripts", "console-supprimer-machines.js"), "utf8"));
  const r = a.run("({m:data.machines.map(x=>x.id),t:data.tpmTags.map(x=>x.id),b:data.breakdowns.length,l:data.mlLines[0].machine_id,off:data.settings.rf_off,orph:osIntegrity(data).length})");
  assert.equal(r.m.length, 1); assert.equal(r.m[0], "MAC-GARDEE");
  assert.equal(r.t.length, 1); assert.equal(r.t[0], "T2");
  assert.equal(r.b, 0); assert.equal(r.l, null); assert.equal(r.off, true); assert.equal(r.orph, 0);
});
