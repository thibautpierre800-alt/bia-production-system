const { test } = require("node:test");
const assert = require("node:assert/strict");
const { app } = require("./helpers.cjs");

function start(t) {
  const a = app(t);
  a.run('data=vgEmpty(null);data.actions=[];state.role="lean";state.site="group";state.view="actions";state.actionView="todo";render()');
  a.run(`data.actions.push(
    {id:"A-901",site_id:"marzin",workshop_id:null,title:"Action un",owner:"Marie",due_date:"2020-01-01",due_date_initial:"2020-01-01",priority:"Haute",status:"Ouverte",progress:0,description:"",category:null,origin_type:"Manuel",origin_id:null,updates:[],reschedules:[],created_at:"2026-01-01T08:00:00.000Z",updated_at:"2026-01-01T08:00:00.000Z",history:[]},
    {id:"A-902",site_id:"marzin",workshop_id:null,title:"Action deux",owner:"Paul",due_date:null,due_date_initial:null,priority:"Normale",status:"Ouverte",progress:0,description:"",category:null,origin_type:"Manuel",origin_id:null,updates:[],reschedules:[],created_at:"2026-01-01T08:00:00.000Z",updated_at:"2026-01-01T08:00:00.000Z",history:[]});render()`);
  return a;
}
const row = (a, id) => JSON.parse(a.run(`JSON.stringify(data.actions.find(x=>x.id==="${id}"))`));

test("Annuler une action exige un motif, la sort des listes et des retards, et garde la trace", (t) => {
  const a = start(t);
  assert.equal(a.run('apCancel("A-901","  ")'), false, "sans motif, rien ne se passe");
  assert.equal(row(a, "A-901").archived_at, undefined);
  assert.match(a.q("main").textContent, /Action un/);
  assert.equal(a.run('scoped(data.actions).filter(isLate).length'), 1, "A-901 est en retard avant annulation");
  assert.equal(a.run('apCancel("A-901","Doublon avec A-902")'), true);
  const r = row(a, "A-901");
  assert.ok(r.archived_at && r.cancelled_at); assert.equal(r.cancel_reason, "Doublon avec A-902");
  assert.equal(r.history.at(-1).note, "Annulée : Doublon avec A-902");
  a.run("render()");
  assert.doesNotMatch(a.q("main").textContent, /Action un/, "plus dans la liste");
  assert.equal(a.run('scoped(data.actions).filter(isLate).length'), 0, "plus en retard");
  assert.equal(a.run('data.actions.length'), 2, "rien n'est effacé");
});

test("Annulées : le bouton apparaît, la liste donne le motif, et on rétablit", (t) => {
  const a = start(t);
  assert.equal(a.q("[data-ap-cancelled]"), null, "pas de bouton tant que rien n'est annulé");
  a.run('apCancel("A-902","Plus d’actualité")'); a.run("render()");
  assert.ok(a.q("[data-ap-cancelled]"), "bouton Annulées (1)");
  assert.match(a.q("[data-ap-cancelled]").textContent, /Annulées \(1\)/);
  a.run("apCancelledModal()");
  assert.match(a.q("#modalContent").textContent, /Action deux/); assert.match(a.q("#modalContent").textContent, /Plus d’actualité/);
  a.click("[data-ap-restore]");
  const r = row(a, "A-902");
  assert.equal(r.archived_at, undefined); assert.equal(r.cancel_reason, undefined);
  assert.equal(r.history.at(-1).note, "Rétablie");
  assert.match(a.q("main").textContent, /Action deux/);
});

test("Fiche : le bouton Annuler demande le motif ; N°, zone, chiffre et appui se modifient", (t) => {
  const a = start(t);
  a.run('apOpen("A-901")');
  assert.ok(a.q("[data-ap-cancel]"), "bouton dans la fiche");
  a.fill("[data-ap-plan='ref']", "Z-7"); a.fill("[data-ap-plan='zone']", "Débit"); a.fill("[data-ap-plan='figure']", "12 h"); a.fill("[data-ap-plan='support']", "Léa");
  a.click("[data-ap-plan-save]");
  let r = row(a, "A-901");
  assert.deepEqual([r.ref, r.zone, r.figure, r.support], ["Z-7", "Débit", "12 h", "Léa"]);
  a.run('apOpen("A-901")'); a.fill("[data-ap-plan='zone']", ""); a.click("[data-ap-plan-save]");
  assert.equal(row(a, "A-901").zone, undefined, "un champ vidé est retiré");
  a.click("[data-ap-cancel]");
  a.click("[data-ap-cancel-confirm]");
  assert.equal(row(a, "A-901").archived_at, undefined, "sans motif, l'annulation est refusée");
  a.fill("#apCancelReason", "Décision de la direction"); a.click("[data-ap-cancel-confirm]");
  assert.equal(row(a, "A-901").cancel_reason, "Décision de la direction");
  assert.equal(a.q("#modalContent .ap-fiche"), null, "la fiche se ferme");
});

test("Lecture seule : ni annulation ni modification du plan d'origine", (t) => {
  const a = start(t);
  a.run('state.role="dg";render()');
  a.run('apOpen("A-901")');
  assert.equal(a.q("[data-ap-cancel]"), null); assert.equal(a.q("[data-ap-plan-save]"), null);
  assert.equal(a.run('apCancel("A-901","x")'), false);
});
