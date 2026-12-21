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
