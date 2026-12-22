const { test } = require("node:test");
const assert = require("node:assert/strict");
const { app } = require("./helpers.cjs");

/* Un jeu d'actions chiffrées, sans rien de réel : de quoi couvrir chaque couleur et chaque case de la matrice. */
const SEED = `
  data=vgEmpty(null); data.actions=[];
  const base={site_id:"marzin",workshop_id:null,owner:"Test",due_date:"2027-03-01",status:"Ouverte",priority:"Normale",created_at:"2026-12-01T08:00:00.000Z",origin_type:"Manuel"};
  const add=(id,title,extra)=>data.actions.push({...base,id,title,...extra});
  add("T-VERT","Retour court",{amount:10000,prio_gain:24000,prio_diff:1});
  add("T-ORANGE","Retour moyen",{amount:12000,prio_gain:24000,prio_diff:2});
  add("T-ROUGE","Retour long",{amount:60000,prio_gain:24000,prio_diff:3});
  add("T-PETIT","Petit gain facile",{amount:100,prio_gain:1000,prio_diff:1});
  add("T-SANSCOUT","Sans coût saisi",{prio_gain:5000,prio_diff:2});
  add("T-ZERO","Ne coûte rien",{amount:0,prio_gain:3000,prio_diff:1});
  add("T-SECU","Garde-corps",{category:"Sécurité",amount:8000});
  add("T-VIDE","Rien d'estimé",{});
  state.role="lean";state.site="group";state.view="actions";state.actionView="todo";render();
`;
function start(t) { const a = app(t); a.run(SEED); return a; }
const roi = (a, id) => a.run(`(()=>{const r=pzRoi(data.actions.find(x=>x.id==="${id}"));return JSON.stringify({s:r.state,m:r.months,t:r.tone,k:r.ratio})})()`);

test("Retour : coût ÷ (gain annuel ÷ 12), vert sous 6 mois, orange de 6 à 12, rouge au-delà", (t) => {
  const a = start(t);
  assert.deepEqual(JSON.parse(roi(a, "T-VERT")), { s: "ok", m: 5, t: "ok", k: 2.4 });
  const orange = JSON.parse(roi(a, "T-ORANGE"));
  assert.equal(orange.m, 6, "exactement 6 mois");
  assert.equal(orange.t, "warn", "6 mois n'est pas « moins de 6 mois »");
  assert.equal(JSON.parse(roi(a, "T-ROUGE")).t, "bad");
  const zero = JSON.parse(roi(a, "T-ZERO"));
  assert.equal(zero.m, 0); assert.equal(zero.t, "ok"); assert.equal(zero.k, null);
  assert.equal(JSON.parse(roi(a, "T-SANSCOUT")).s, "nocost", "un gain sans coût saisi ne donne pas de retour");
  assert.equal(JSON.parse(roi(a, "T-SECU")).s, "nogain");
  assert.equal(JSON.parse(roi(a, "T-VIDE")).s, "nogain");
});

test("Retour : un gain déclaré dans Voir › Gains passe avant l'estimation, et un gain ponctuel ne donne pas de mois", (t) => {
  const a = start(t);
  a.run(`data.gains.push({id:"G-T1",site_id:"marzin",source_id:"T-VERT",unit:"€",direction:"high",before:0,target:48000,per_year:1,recurring:true,family:"fin",status:"Estimé",created_at:"2026-12-01T08:00:00.000Z"})`);
  const m = JSON.parse(roi(a, "T-VERT"));
  assert.equal(m.m, 2.5, "48 000 € par an déclarés, coût 10 000 € : 2,5 mois");
  a.run(`data.gains.length=0; data.gains.push({id:"G-T2",site_id:"marzin",source_id:"T-SANSCOUT",unit:"€",direction:"high",before:0,target:9000,per_year:1,recurring:false,family:"fin",status:"Estimé",created_at:"2026-12-01T08:00:00.000Z"}); data.actions.find(x=>x.id==="T-SANSCOUT").prio_gain=null; data.actions.find(x=>x.id==="T-SANSCOUT").amount=4000;`);
  const p = JSON.parse(roi(a, "T-SANSCOUT"));
  assert.equal(p.s, "oneoff"); assert.equal(p.m, undefined);
});

test("Plan d'actions : la pastille de retour s'affiche dans les lignes avec sa couleur", (t) => {
  const a = start(t);
  const rows = a.all("[data-ap-open]");
  assert.ok(rows.length >= 8, "toutes les actions ouvertes sont listées");
  const badges = a.all(".pz-badge");
  assert.ok(badges.some((b) => b.classList.contains("ok")), "une pastille verte");
  assert.ok(badges.some((b) => b.classList.contains("warn")), "une pastille orange");
  assert.ok(badges.some((b) => b.classList.contains("bad")), "une pastille rouge");
  const vert = a.q('[data-ap-open="T-VERT"] .pz-badge');
  assert.match(vert.textContent, /Retour 5 mois/);
  assert.equal(a.q('[data-ap-open="T-VIDE"] .pz-badge'), null, "rien à afficher sans gain");
  assert.equal(a.q('[data-ap-open="T-SANSCOUT"] .pz-badge'), null, "rien sans coût");
});

test("Fiche action : on saisit le gain et la difficulté, le retour se calcule en direct et se conserve", (t) => {
  const a = start(t);
  a.run('apOpen("T-VIDE")');
  assert.ok(a.q("#pzGain"), "le champ de gain est proposé");
  assert.equal(a.q("#pzLive").textContent.includes("Gain à estimer"), true);
  /* Le coût d'abord, par le bloc existant, puis le gain. */
  a.fill("#ivAmount", "6000");
  a.q("[data-iv-save]").click();
  assert.equal(a.run('data.actions.find(x=>x.id==="T-VIDE").amount'), 6000);
  a.fill("#pzGain", "24000");
  a.q("#pzGain").dispatchEvent(new a.w.Event("input", { bubbles: true }));
  assert.match(a.q("#pzLive").textContent, /Retour 3 mois/, "aperçu avant enregistrement");
  a.q("[data-pz-save]").click();
  assert.equal(a.run('data.actions.find(x=>x.id==="T-VIDE").prio_gain'), 24000);
  a.q('[data-pz-diff="3"]').click();
  assert.equal(a.run('data.actions.find(x=>x.id==="T-VIDE").prio_diff'), 3);
  assert.ok(a.run('data.actions.find(x=>x.id==="T-VIDE").history.some(h=>/Difficulté/.test(h.note||h.text||JSON.stringify(h)))'), "l'historique garde la trace");
  a.fill("#pzGain", "-5");
  a.q("[data-pz-save]").click();
  assert.equal(a.run('data.actions.find(x=>x.id==="T-VIDE").prio_gain'), 24000, "un gain négatif est refusé");
});

test("Fiche action : un gain déclaré dans Voir › Gains verrouille le champ d'estimation", (t) => {
  const a = start(t);
  a.run(`data.gains.push({id:"G-T3",site_id:"marzin",source_id:"T-ROUGE",unit:"€",direction:"high",before:0,target:100000,per_year:1,recurring:true,family:"fin",status:"Estimé",created_at:"2026-12-01T08:00:00.000Z"}); apOpen("T-ROUGE")`);
  assert.equal(a.q("#pzGain").disabled, true);
  assert.equal(a.q("[data-pz-save]"), null);
  assert.match(a.q(".pz-field").textContent, /déclaré/);
});

test("Priorités : matrice gain × difficulté, seuil réglable, sécurité à part, actions à compléter", (t) => {
  const a = start(t);
  a.run('state.actionView="prio";render()');
  assert.ok(a.q(".pz-matrix"), "la matrice s'affiche");
  const inCell = (cls, id) => !!a.q(`.pz-cell.${cls} [data-ap-open="${id}"]`);
  /* Gains placés : 24000 ×3, 1000, 3000 ; médiane 24000 → élevé = 24000 et plus. */
  assert.ok(inCell("high-1", "T-VERT"));
  assert.ok(inCell("high-2", "T-ORANGE"));
  assert.ok(inCell("high-3", "T-ROUGE"));
  assert.ok(inCell("low-1", "T-PETIT"));
  assert.ok(inCell("low-1", "T-ZERO"));
  assert.equal(a.q('.pz-matrix [data-ap-open="T-SECU"]'), null, "la sécurité n'est pas dans la matrice");
  assert.ok(a.q('.pz-safety [data-ap-open="T-SECU"]'), "mais en tête, à part");
  assert.ok(a.q('.pz-block:not(.pz-safety) [data-ap-open="T-VIDE"]'), "à compléter");
  assert.match(a.q(".pz-matrix").textContent, /à partir de/);
  /* Un seuil fixé à la main déplace les actions. */
  a.fill("#pzSeuil", "2000");
  a.submit("#pzSeuilForm");
  assert.equal(a.run("data.settings.prio_gain_seuil"), 2000);
  assert.ok(inCell("high-1", "T-ZERO"), "3 000 € par an ≥ 2 000 : gain élevé");
  assert.ok(inCell("low-1", "T-PETIT"));
  a.q("[data-pz-seuil-reset]").click();
  assert.equal(a.run("data.settings.prio_gain_seuil"), undefined);
});

test("Priorités : le classement met les retours courts d'abord", (t) => {
  const a = start(t);
  a.run('state.actionView="prio";render()');
  const ids = a.all(".pz-table tbody tr button[data-ap-open]").map((b) => b.dataset.apOpen);
  assert.equal(ids[0], "T-ZERO", "retour immédiat en premier");
  assert.ok(ids.indexOf("T-VERT") < ids.indexOf("T-ORANGE"));
  assert.ok(ids.indexOf("T-ORANGE") < ids.indexOf("T-ROUGE"));
  assert.ok(ids.indexOf("T-ROUGE") < ids.indexOf("T-SANSCOUT"), "le coût manquant passe après les retours calculés");
  assert.ok(!ids.includes("T-VIDE") && !ids.includes("T-SECU"));
});

test("Lecture seule : le profil DG voit le résultat mais ne peut ni saisir ni régler le seuil", (t) => {
  const a = start(t);
  a.run('state.role="dg";state.site="group";state.view="actions";state.actionView="prio";render()');
  assert.ok(a.q(".pz-matrix"));
  assert.equal(a.q("#pzSeuilForm"), null);
  a.run('apOpen("T-VERT")');
  assert.equal(a.q("#pzGain"), null);
  assert.equal(a.q("[data-pz-diff]"), null);
});

test("Priorités : sans aucune estimation, l'écran guide au lieu de rester vide", (t) => {
  const a = app(t);
  a.run('data=vgEmpty(null);data.actions=[{id:"T-1",site_id:"marzin",title:"Une action",owner:"X",due_date:"2027-03-01",status:"Ouverte",priority:"Normale",created_at:"2026-12-01T08:00:00.000Z"}];state.role="lean";state.site="group";state.view="actions";state.actionView="prio";render()');
  assert.match(a.q(".pz-page").textContent, /Aucune action n’a encore une difficulté et un gain/);
  assert.ok(a.q('.pz-block [data-ap-open="T-1"]'), "elle est proposée à compléter");
});
