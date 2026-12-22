const { test } = require("node:test");
const assert = require("node:assert/strict");
const { app } = require("./helpers.cjs");

/* Lignes inventées, au format exact de « Copier pour Excel » d'un plan de site : tabulation, champs entre guillemets,
 * retour à la ligne dans une cellule. Aucune donnée réelle. */
const q = (v) => '"' + String(v).replace(/"/g, '""') + '"';
const HEAD = ["Famille", "N°", "Priorité", "Sujet", "Action proposée", "Commentaire / preuve", "Lien", "Pilote", "Échéance", "État"];
const ROWS = [
  ["Sécurité", "S-1", "P1", "Sujet de sécurité", "Faire A\nPuis B", "Preuve vue sur place", "", "Marie", "", "À arbitrer"],
  ["Performance / maintenance", "P-1", "P2", "Sujet de maintenance", "Faire C", "", "", "Paul", "2027-02-01", "En cours"],
  ["Ergonomie / 5S", "E-1", "P3", "Sujet de 5S", "Faire D", "", "https://exemple.test/x", "À définir", "", "À arbitrer"],
  ["Management / AC", "M-1", "P4", "Sujet de management", "Faire E", "", "", "Léa", "", "À vérifier"],
];
const tab = (rows = ROWS, head = HEAD) => [head, ...rows].map((r) => r.map(q).join("\t")).join("\n");

function start(t) {
  const a = app(t);
  a.run('data=vgEmpty(null);state.role="lean";state.site="group";state.view="actions";state.actionView="todo";render()');
  return a;
}
function paste(a, text, site) {
  a.run("apImportForm()");
  a.fill("#apImportCsv", text);
  if (site !== undefined) a.fill("#apImportSite", site);
  a.submit("#apImportForm");
}
const acts = (a) => JSON.parse(a.run('JSON.stringify(data.actions.map(x=>({t:x.title,p:x.priority,s:x.status,c:x.category,o:x.owner,d:x.description,site:x.site_id,due:x.due_date})))'));

test("Import : l'export « Copier pour Excel » d'un plan de site (tabulation, guillemets, retours à la ligne) est lu", (t) => {
  const a = start(t);
  paste(a, tab(), "sodeplax");
  const r = acts(a);
  assert.equal(r.length, 4, "les quatre actions sont importées");
  assert.ok(r.every((x) => x.site === "sodeplax"), "sur le site choisi");
  const s = r.find((x) => x.t === "Sujet de sécurité");
  assert.equal(s.p, "Critique", "P1 devient Critique");
  assert.equal(s.c, "Sécurité");
  assert.equal(s.s, "Ouverte", "« À arbitrer » devient Ouverte");
  assert.equal(JSON.parse(a.run('JSON.stringify(data.actions.map(x=>x.ref))')).includes("S-1"), true, "le N° est gardé dans son champ");
  assert.match(s.d, /Action proposée : Faire A\nPuis B/, "le retour à la ligne dans la cellule est gardé");
  assert.match(s.d, /Commentaire \/ preuve : Preuve vue sur place/);
  assert.equal(r.find((x) => x.t === "Sujet de maintenance").p, "Haute", "P2 devient Haute");
  assert.equal(r.find((x) => x.t === "Sujet de maintenance").s, "En cours");
  assert.equal(r.find((x) => x.t === "Sujet de maintenance").due, "2027-02-01");
  assert.equal(r.find((x) => x.t === "Sujet de 5S").p, "Normale");
  assert.match(r.find((x) => x.t === "Sujet de 5S").d, /Lien : https:\/\/exemple\.test\/x/);
  assert.equal(r.find((x) => x.t === "Sujet de management").p, "Normale", "P4 ramené à Normale");
  assert.equal(r.find((x) => x.t === "Sujet de management").s, "À vérifier");
});

test("Import : les familles des plans de site sont rangées et annoncées, sans jamais perdre la sécurité", (t) => {
  const a = start(t);
  paste(a, tab(), "sodeplax");
  const fam = Object.fromEntries(acts(a).map((x) => [x.t, x.c]));
  assert.equal(fam["Sujet de sécurité"], "Sécurité");
  assert.equal(fam["Sujet de maintenance"], "Maintenance");
  assert.equal(fam["Sujet de 5S"], "Standard");
  assert.equal(fam["Sujet de management"], "Autre");
  const report = a.q("#modalContent").textContent;
  assert.match(report, /Performance \/ maintenance/, "le rangement est annoncé");
  assert.match(report, /P4/, "la priorité P4 est annoncée");
  /* Un libellé qui contient « sécurité » reste en sécurité. */
  const b = start(t);
  paste(b, tab([["Sécurité / ergonomie", "X", "P2", "Sujet mixte", "", "", "", "Paul", "", ""]]), "marzin");
  assert.equal(acts(b)[0].c, "Sécurité");
});

test("Import : sans colonne site depuis la vue Groupe, le site doit être choisi ; il n'est jamais deviné", (t) => {
  const a = start(t);
  paste(a, tab());
  assert.equal(acts(a).length, 0, "rien n'est importé sans site");
  assert.ok(a.q("#apImportForm"), "le formulaire reste ouvert");
});

test("Import : un CSV à point-virgule de l'ancien format passe toujours", (t) => {
  const a = start(t);
  paste(a, "titre;site;atelier;pilote;priorite;famille;statut;echeance;description\nChanger le guide;Marzin;;Yannick;Haute;Sécurité;Ouverte;2026-12-15;Guide fissuré, remplacement commandé");
  const r = acts(a);
  assert.equal(r.length, 1);
  assert.equal(r[0].site, "marzin"); assert.equal(r[0].p, "Haute"); assert.equal(r[0].c, "Sécurité");
  assert.equal(r[0].d, "Guide fissuré, remplacement commandé");
});

test("Import : coût, gain, difficulté, fiabilité et heures sont lus, rien n'est deviné ni inventé", (t) => {
  const a = start(t);
  const head = ["titre", "pilote", "cout", "gain_an", "difficulte", "fiabilite", "heures_an"];
  paste(a, [head, ["Action chiffrée", "Paul", "10 000", "24 000", "Facile", "Calculé", ""], ["Action non chiffrable", "Léa", "", "nc", "difficile", "", ""],
    ["Action en heures", "Max", "500", "", "moyenne", "mesuré", "120"], ["Action douteuse", "Eva", "abc", "xyz", "énorme", "peut-être", ""]].map((r) => r.join(";")).join("\n"), "marzin");
  const get = (title) => JSON.parse(a.run(`JSON.stringify(data.actions.find(x=>x.title==="${title}"))`));
  const c = get("Action chiffrée");
  assert.equal(c.amount, 10000); assert.equal(c.prio_gain, 24000); assert.equal(c.prio_diff, 1); assert.equal(c.prio_basis, "Calculé");
  const n = get("Action non chiffrable");
  assert.equal(n.prio_nochiffre, true); assert.equal(n.prio_gain, undefined); assert.equal(n.prio_diff, 3);
  const h = get("Action en heures");
  assert.equal(h.prio_hours, 120); assert.equal(h.prio_basis, "Mesuré"); assert.equal(h.amount, 500);
  const d = get("Action douteuse");
  assert.equal(d.amount, undefined); assert.equal(d.prio_gain, undefined); assert.equal(d.prio_diff, undefined); assert.equal(d.prio_basis, undefined);
  const report = a.q("#modalContent").textContent;
  assert.match(report, /coût « abc » invalide/);
  assert.match(report, /difficulté « énorme » inconnue/);
});

test("Import : les valeurs de priorité inconnues restent signalées", (t) => {
  const a = start(t);
  paste(a, "titre;pilote;priorite\nAction;Paul;Urgentissime", "marzin");
  assert.equal(acts(a)[0].p, "Normale");
  assert.match(a.q("#modalContent").textContent, /priorité « Urgentissime » inconnue/);
});

test("Priorisation : le gain en heures est valorisé au taux du site, jamais à celui d'un autre", (t) => {
  const a = start(t);
  paste(a, "titre;pilote;cout;heures_an;difficulte\nAction A;Paul;1000;100;facile", "marzin");
  paste(a, "titre;pilote;cout;heures_an;difficulte\nAction B;Paul;1000;100;facile", "sodeplax");
  const gain = (title) => a.run(`(()=>{const g=pzGain(data.actions.find(x=>x.title==="${title}"));return g?g.euros:null})()`);
  assert.equal(gain("Action A"), null, "sans taux, pas de gain calculé");
  a.run('state.actionView="prio";render()');
  assert.ok(a.q("#pzRatesForm"), "le formulaire des taux est proposé");
  a.q('[data-pz-rate="marzin"]').value = "50";
  a.submit("#pzRatesForm");
  assert.equal(a.run("data.settings.prio_rates.marzin"), 50);
  assert.equal(gain("Action A"), 5000, "100 h × 50 €/h");
  assert.equal(gain("Action B"), null, "l'autre site n'a pas de taux : rien n'est emprunté");
  a.q('[data-pz-rate="marzin"]').value = "";
  a.submit("#pzRatesForm");
  assert.equal(a.run("data.settings.prio_rates"), undefined, "un taux vide est retiré");
});

test("Priorisation : un gain non mesuré porte « indicatif », un gain calculé ou mesuré non", (t) => {
  const a = start(t);
  paste(a, "titre;pilote;cout;gain_an;difficulte;fiabilite\nHyp;Paul;1000;12000;facile;\nCalc;Paul;1000;12000;facile;calculé\nMes;Paul;1000;12000;facile;mesuré", "marzin");
  const badge = (title) => a.run(`(()=>{const x=data.actions.find(y=>y.title==="${title}");return pzBadge(x)})()`);
  assert.match(badge("Hyp"), /indicatif/);
  assert.match(badge("Hyp"), /soft/);
  assert.doesNotMatch(badge("Calc"), /indicatif/);
  assert.doesNotMatch(badge("Mes"), /indicatif/);
  assert.match(badge("Calc"), /Retour 1 mois/);
});

test("Priorisation : « gain non chiffrable » sort l'action de « À compléter » et la range par difficulté", (t) => {
  const a = start(t);
  paste(a, "titre;pilote;gain_an;difficulte\nSans euro;Paul;nc;facile\nSans euro ni difficulté;Paul;nc;\nVide;Paul;;", "marzin");
  a.run('state.actionView="prio";render()');
  assert.ok(a.q('.pz-matrix .pz-cell.nc-1 [data-ap-open]'), "rangée dans la ligne « non chiffrable », colonne Facile");
  const missing = a.all(".pz-block:not(.pz-safety) .pz-chip").map((c) => c.textContent);
  assert.ok(missing.some((x) => /Sans euro ni difficulté/.test(x) && /difficulté à renseigner/.test(x) && !/gain/.test(x.replace(/Sans euro ni difficulté/, ""))), "seule la difficulté est réclamée");
  assert.ok(missing.some((x) => /Vide/.test(x) && /gain et difficulté/.test(x)));
  assert.ok(!missing.some((x) => /^Sans euro(?! ni)/.test(x)), "l'action complète n'est plus à compléter");
});

test("Fiche : fiabilité, gain non chiffrable et heures s'enregistrent et laissent une trace", (t) => {
  const a = start(t);
  paste(a, "titre;pilote\nAction libre;Paul", "marzin");
  const id = a.run("data.actions[0].id");
  a.run(`apOpen("${id}")`);
  a.q("[data-pz-nc]").click();
  assert.equal(a.run("data.actions[0].prio_nochiffre"), true);
  a.run(`apOpen("${id}")`);
  a.fill("#pzGain", "6000");
  a.q("[data-pz-save]").click();
  assert.equal(a.run("data.actions[0].prio_nochiffre"), undefined, "chiffrer le gain retire « non chiffrable »");
  a.q('[data-pz-basis="Calculé"]').click();
  assert.equal(a.run("data.actions[0].prio_basis"), "Calculé");
  a.fill("#pzHours", "40");
  a.q("[data-pz-save]").click();
  assert.equal(a.run("data.actions[0].prio_hours"), 40);
  assert.ok(a.run("data.actions[0].history.some(h=>/Fiabilité du gain/.test(h.note||''))"));
});

test("Lecture seule : un profil sans droit d'écriture ne voit pas le formulaire des taux", (t) => {
  const a = start(t);
  a.run('state.role="dg";state.site="group";state.view="actions";state.actionView="prio";render()');
  assert.equal(a.q("#pzRatesForm"), null);
  assert.equal(a.run("pzSetRates({marzin:'50'})"), false);
});
