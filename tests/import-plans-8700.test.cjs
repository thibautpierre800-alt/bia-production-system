const { test } = require("node:test");
const assert = require("node:assert/strict");
const { app } = require("./helpers.cjs");

/* Données inventées. Les semaines et les pilotes imitent la forme des plans de site, sans reprendre leur contenu. */
const q = (v) => '"' + String(v).replace(/"/g, '""') + '"';
const HEAD = ["titre", "site", "zone", "ref", "pilote", "priorite", "statut", "echeance", "chiffre", "action_proposee"];
const csv = (rows) => [HEAD, ...rows].map((r) => r.map(q).join(";")).join("\n");
function start(t) {
  const a = app(t);
  a.run('data=vgEmpty(null);state.role="lean";state.site="group";state.view="actions";state.actionView="todo";render()');
  return a;
}
function load(a, text, site = "marzin") {
  a.run("apImportForm()"); a.fill("#apImportCsv", text); a.fill("#apImportSite", site); a.submit("#apImportForm");
  return JSON.parse(a.run('JSON.stringify(data.actions)'));
}

test("Échéance : une semaine devient le vendredi ISO, le texte libre reste du texte", (t) => {
  const a = start(t);
  const f = (x) => JSON.parse(a.run(`JSON.stringify(apImportDue(${JSON.stringify(x)}, "2026-12-22"))`));
  assert.equal(f("S46").date, "2026-11-13", "S46 = 9 au 13 novembre 2026");
  assert.equal(f("S47-S50").date, "2026-12-11", "une plage prend la dernière semaine");
  assert.equal(f("S3 (janv. 2027)").date, "2027-01-22", "S3 2027 = 18 au 22 janvier");
  assert.equal(f("S3").date, "2027-01-22", "une semaine très en arrière dans l'année passe à l'an prochain");
  assert.equal(f("2027-02-05").date, "2027-02-05");
  assert.equal(f("08/01/2027").date, "2027-01-08");
  assert.equal(f("1er déc.").date, "2026-12-01");
  ["6 mois (recueil)", "À définir", "Après devis", "S48 ; 2027", "Relevé S48 ; décision début 2027", "attente retour guillaume"].forEach((x) => {
    const r = f(x); assert.equal(r.date, null, x + " : pas de date inventée"); assert.equal(r.text, x);
  });
  assert.equal(f("").date, null);
});

test("Pilote : le premier nom pilote, les autres appuient, le texte d'origine est gardé", (t) => {
  const a = start(t);
  const f = (x) => JSON.parse(a.run(`JSON.stringify(apImportOwner(${JSON.stringify(x)}))`));
  assert.deepEqual(f("Marie"), { owner: "Marie", support: "", split: false });
  assert.deepEqual(f("Marie + Paul"), { owner: "Marie", support: "Paul", split: true });
  assert.deepEqual(f("Léa, Paul"), { owner: "Léa", support: "Paul", split: true });
  assert.deepEqual(f("Marie / Paul"), { owner: "Marie", support: "Paul", split: true });
  assert.equal(f("Marie (proposé), avec la maintenance").owner, "Marie");
  assert.equal(f("Marie (proposé), avec la maintenance").support, "la maintenance");
  assert.equal(f("AB (pièce) ; Léa (autre)").support, "Léa");
  assert.equal(f("lionel?").owner, "lionel");
  assert.equal(f("À définir").owner, "À définir");
});

test("Import : N°, zone, chiffre, appui et échéance d'origine vont dans leurs champs", (t) => {
  const a = start(t);
  const r = load(a, csv([
    ["Convoyeur usé", "Marzin", "4 faces", "Z-101", "Marie + Paul", "Haute", "En cours", "S48-S50", "40 h par an", "Changer la bande"],
    ["Carter", "Marzin", "Débit", "Z-102", "À définir", "Critique", "", "6 mois (recueil)", "", ""],
  ]));
  assert.equal(r.length, 2);
  const x = r.find((v) => v.ref === "Z-101");
  assert.equal(x.zone, "4 faces"); assert.equal(x.figure, "40 h par an");
  assert.equal(x.owner, "Marie"); assert.equal(x.support, "Paul"); assert.equal(x.owner_raw, "Marie + Paul");
  assert.equal(x.due_date, "2026-12-11"); assert.equal(x.due_text, "S48-S50");
  assert.match(x.description, /Action proposée : Changer la bande/);
  assert.doesNotMatch(x.description, /40 h|Z-101/, "le chiffre et le N° ne sont plus noyés dans la description");
  const y = r.find((v) => v.ref === "Z-102");
  assert.equal(y.due_date, null); assert.equal(y.due_text, "6 mois (recueil)"); assert.equal(y.priority, "Critique");
  const rep = a.q("#modalContent").textContent;
  assert.match(rep, /converties en vendredi/); assert.match(rep, /texte libre/); assert.match(rep, /Pilotes multiples/);
});

test("Plan : le N° et la zone s'affichent, se cherchent et se regroupent ; « Mes actions » inclut l'appui", (t) => {
  const a = start(t);
  load(a, csv([["Convoyeur usé", "Marzin", "4 faces", "Z-101", "Marie + Paul", "Haute", "", "", "40 h", ""], ["Carter", "Marzin", "Débit", "Z-102", "Léa", "Haute", "", "", "", ""]]));
  a.run('state.site="marzin";state.view="actions";state.actionView="todo";state.actionGroup="zone";render()');
  const txt = a.q("main").textContent;
  assert.match(txt, /Z-101/); assert.match(txt, /4 faces/); assert.match(txt, /Débit/);
  assert.equal(a.run('apIsMine(data.actions.find(x=>x.ref==="Z-101"),"Paul")'), true, "Paul appuie Z-101");
  assert.equal(a.run('apIsMine(data.actions.find(x=>x.ref==="Z-102"),"Paul")'), false);
  a.run('apOpen(data.actions.find(x=>x.ref==="Z-101").id)');
  const fiche = a.q("#modalContent").textContent;
  assert.match(fiche, /Machine \/ zone/); assert.match(fiche, /40 h/); assert.match(fiche, /Avec.*Paul/s);
});
