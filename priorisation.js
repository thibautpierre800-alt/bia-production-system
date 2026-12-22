"use strict";
/*
 * AMCO BIA 8.69 · Prioriser les actions : retour sur investissement et matrice gain/difficulté
 * (Agir › Plan d'actions › Priorités, et le bloc « Priorisation » de la fiche action).
 *  - Une action porte un gain annuel estimé (€ par an) et une difficulté (facile, moyenne, difficile). Son coût est celui
 *    déjà saisi dans le bloc « Coût » (investissements.js). Si un gain est déclaré pour cette action dans Voir › Gains,
 *    c'est lui qui est utilisé : un gain n'est jamais compté deux fois.
 *  - Retour en mois = coût ÷ (gain annuel ÷ 12). Vert sous 6 mois, orange de 6 à 12 mois, rouge au-delà. Un coût nul
 *    donne un retour immédiat. Sans gain ou sans coût, rien n'est calculé : l'écran dit ce qui manque.
 *  - Matrice : gain élevé ou faible (seuil réglable, par défaut la médiane des actions chiffrées) × difficulté.
 *  - La sécurité est mise à part : une action de la famille « Sécurité » se traite quel que soit son retour.
 * Données : actions[] gagnent { prio_gain, prio_diff } ; settings.prio_gain_seuil (facultatif). Rien n'est obligatoire.
 */

const PZ_SEUIL_MOIS = 6;
const PZ_LIMITE_MOIS = 12;
const PZ_DIFF = [[1, "Facile"], [2, "Moyenne"], [3, "Difficile"]];
const PZ_DIFF_HINT = {
  1: "Faisable par l’équipe, sans achat ni arrêt de production.",
  2: "Demande des moyens, un arrêt court ou plusieurs services.",
  3: "Investissement, étude ou changement important.",
};
const PZ_CELLS = {
  "high-1": "À faire en premier",
  "high-2": "À planifier",
  "high-3": "Projets à construire",
  "low-1": "Au fil de l’eau",
  "low-2": "À questionner",
  "low-3": "À écarter ou repenser",
};

function pzNum(v) { return v === "" || v === null || v === undefined ? null : Number.isFinite(Number(v)) ? Number(v) : null; }
function pzEuro(n) { return typeof gnEuro === "function" ? gnEuro(n) : `${Math.round(n)} €`; }
function pzMois(n) { return n === 0 ? "immédiat" : n < 1 ? "moins d’un mois" : `${smNum(n)} mois`; }
function pzCost(a) {
  if (typeof ivAmount === "function") return ivAmount(a);
  const n = pzNum(a && a.amount);
  return n === null || n < 0 ? null : n;
}
function pzDiff(a) { const n = Number(a && a.prio_diff); return [1, 2, 3].includes(n) ? n : null; }
function pzDiffLabel(n) { return (PZ_DIFF.find(([k]) => k === n) || [])[1] || ""; }

/* Gain déclaré dans Voir › Gains pour cette action : annuel (récurrent) et ponctuel. */
function pzDeclared(a) {
  const out = { annual: 0, oneoff: 0, any: false };
  if (!a || typeof gnValue !== "function") return out;
  (data.gains || []).filter((g) => !g.archived_at && g.source_id === a.id).forEach((g) => {
    const v = gnValue(g);
    if (!v || v.euros === null || v.euros === undefined || !Number.isFinite(v.euros) || v.euros <= 0) return;
    out.any = true;
    if (g.recurring === false) out.oneoff += v.euros; else out.annual += v.euros;
  });
  return out;
}

/* Le gain retenu pour la priorisation : déclaré d'abord, estimé sinon. */
function pzGain(a) {
  const d = pzDeclared(a);
  if (d.annual > 0) return { euros: d.annual, source: "declared", oneoff: false };
  const est = pzNum(a && a.prio_gain);
  if (est !== null && est > 0) return { euros: est, source: "estimated", oneoff: false };
  if (d.oneoff > 0) return { euros: d.oneoff, source: "declared", oneoff: true };
  return null;
}

function pzRoi(a) {
  const gain = pzGain(a), cost = pzCost(a);
  if (!gain) return { state: "nogain", gain: null, cost };
  if (cost === null) return { state: "nocost", gain, cost: null };
  if (gain.oneoff) return { state: "oneoff", gain, cost, net: gain.euros - cost };
  const months = cost === 0 ? 0 : cost / (gain.euros / 12);
  const tone = months < PZ_SEUIL_MOIS ? "ok" : months <= PZ_LIMITE_MOIS ? "warn" : "bad";
  return { state: "ok", gain, cost, months, ratio: cost === 0 ? null : gain.euros / cost, tone };
}

function pzIsSafety(a) { return typeof apInfo === "function" && apInfo(a).safety; }

/* ---------- La pastille : dans les lignes du plan et sur la fiche ---------- */

const PZ_MARK = { ok: "✓", warn: "~", bad: "!" };
function pzBadgeFor(r) {
  if (!r || r.state !== "ok") return "";
  const label = r.months === 0 ? "Retour immédiat" : `Retour ${pzMois(r.months)}`;
  const zone = r.tone === "ok" ? `moins de ${PZ_SEUIL_MOIS} mois` : r.tone === "warn" ? `entre ${PZ_SEUIL_MOIS} et ${PZ_LIMITE_MOIS} mois` : `plus de ${PZ_LIMITE_MOIS} mois`;
  return `<span class="pz-badge ${r.tone}" title="${esc(`${label} : ${zone}`)}"><span aria-hidden="true">${PZ_MARK[r.tone]}</span> ${esc(label)}</span>`;
}
function pzBadge(a) { return a && isOpenAction(a) ? pzBadgeFor(pzRoi(a)) : ""; }

function pzSummary(r) {
  if (r.state === "nogain") return "Gain à estimer : sans gain, le retour ne se calcule pas.";
  if (r.state === "nocost") return `Gain ${pzEuro(r.gain.euros)}${r.gain.oneoff ? "" : " par an"} · coût à renseigner (0 si l’action ne coûte rien).`;
  if (r.state === "oneoff") return `Gain ponctuel ${pzEuro(r.gain.euros)} pour un coût de ${pzEuro(r.cost)} : bilan ${r.net >= 0 ? "+" : "−"}${pzEuro(Math.abs(r.net))}. Pas de retour en mois pour un gain ponctuel.`;
  const ratio = r.ratio === null ? "sans coût" : `gain ${smNum(r.ratio)} fois le coût chaque année`;
  return `${pzBadgeFor(r)} · coût ${pzEuro(r.cost)}, gain ${pzEuro(r.gain.euros)} par an (${ratio}).`;
}

/* ---------- Enregistrer ---------- */

function pzSetGain(id, value) {
  const a = data.actions.find((x) => x.id === id), v = String(value).trim();
  const n = v === "" ? null : pzNum(v);
  if (v !== "" && (n === null || n < 0)) { toast("Un gain annuel en euros, ou rien."); return false; }
  const before = pzNum(a && a.prio_gain);
  if (before === n) return true;
  return apPatch(id, (row) => { if (n === null) delete row.prio_gain; else row.prio_gain = n; },
    `Gain annuel estimé : ${before === null ? "non estimé" : pzEuro(before)} → ${n === null ? "non estimé" : pzEuro(n)}`);
}
function pzSetDiff(id, value) {
  const a = data.actions.find((x) => x.id === id), n = Number(value);
  if (!a || ![1, 2, 3].includes(n)) return false;
  if (pzDiff(a) === n) return true;
  const was = pzDiff(a);
  return apPatch(id, (row) => { row.prio_diff = n; }, `Difficulté : ${was ? pzDiffLabel(was) : "non évaluée"} → ${pzDiffLabel(n)}`);
}
function pzSetSeuil(value) {
  const v = String(value).trim(), n = v === "" ? null : pzNum(v);
  if (v !== "" && (n === null || n <= 0)) { toast("Un seuil en euros par an, supérieur à zéro, ou rien pour la médiane."); return false; }
  if (role().readonly) { toast("Modification non autorisée."); return false; }
  return commitData(() => {
    data.settings = data.settings || {};
    if (n === null) delete data.settings.prio_gain_seuil; else data.settings.prio_gain_seuil = n;
  });
}

/* ---------- Le bloc sur la fiche action ---------- */

function pzFicheBlock(a, edit) {
  const r = pzRoi(a), d = pzDiff(a), decl = pzDeclared(a);
  if (!edit) {
    if (r.state === "nogain" && d === null) return "";
    return `<div class="ap-field pz-field"><span class="metric-label">Priorisation</span><p>${esc(d ? `Difficulté ${pzDiffLabel(d).toLowerCase()}` : "Difficulté à évaluer")}</p>
      <p>${pzSummary(r)}</p></div>`;
  }
  const est = pzNum(a.prio_gain), declared = decl.annual > 0;
  const chips = PZ_DIFF.map(([k, l]) => `<button type="button" class="chip${k === d ? " active" : ""}" data-pz-diff="${k}" aria-pressed="${k === d}">${esc(l)}</button>`).join("");
  return `<div class="ap-field pz-field"><span class="metric-label">Priorisation · retour et difficulté</span>
    <div class="form-grid"><label>Gain annuel estimé (€ par an)<input type="number" min="0" step="1" id="pzGain" ${declared ? "disabled" : ""} value="${est === null ? "" : esc(String(est))}" placeholder="Ce que l’action fait gagner en un an"></label></div>
    ${declared ? `<p class="hint">Un gain de ${esc(pzEuro(decl.annual))} par an est déclaré pour cette action dans Voir › Gains : c’est lui qui est utilisé.</p>` : ""}
    <div class="filters" role="group" aria-label="Difficulté">${chips}</div>
    <p class="hint" id="pzDiffHint">${esc(d ? PZ_DIFF_HINT[d] : "Choisis la difficulté : facile, moyenne ou difficile.")}</p>
    <div class="pz-live" id="pzLive" aria-live="polite">${pzSummary(r)}</div>
    <p class="hint">Retour en mois = coût ÷ (gain annuel ÷ 12). Le coût se saisit dans le bloc « Coût ».</p>
    ${declared ? "" : `<button type="button" class="btn dark" data-pz-save>Enregistrer le gain</button>`}</div>`;
}

if (typeof apOpen === "function") {
  const baseOpen = apOpen;
  apOpen = function (id) {
    baseOpen.apply(this, arguments);
    const a = data.actions.find((x) => x.id === id);
    if (!a) return;
    const host = $("modalContent") && $("modalContent").querySelector(".ap-fiche");
    if (!host) return;
    const edit = apCanEdit(a) && a.status !== "Clôturée";
    const block = pzFicheBlock(a, edit);
    if (!block) return;
    const journal = Array.from(host.children).find((el) =>
      el.classList.contains("ap-field") && /Journal/.test(el.querySelector(".metric-label")?.textContent || ""));
    const wrap = document.createElement("div");
    wrap.innerHTML = block;
    const node = wrap.firstElementChild;
    if (journal) host.insertBefore(node, journal); else host.appendChild(node);
    const after = (ok) => { if (ok) { render(); apOpen(id); } };
    node.querySelectorAll("[data-pz-diff]").forEach((b) => (b.onclick = () => after(pzSetDiff(id, b.dataset.pzDiff))));
    const input = node.querySelector("#pzGain"), live = node.querySelector("#pzLive");
    if (input && live) input.oninput = () => {
      const n = pzNum(input.value), probe = { ...a, prio_gain: n !== null && n >= 0 ? n : null };
      live.innerHTML = pzSummary(pzRoi(probe));
    };
    const save = node.querySelector("[data-pz-save]");
    if (save) save.onclick = () => after(pzSetGain(id, input ? input.value : ""));
  };
}

/* La pastille dans les lignes du plan d'actions. */
if (typeof apRow === "function") {
  const baseRow = apRow;
  apRow = function (a) {
    const html = baseRow.apply(this, arguments), badge = pzBadge(a);
    if (!badge || typeof html !== "string") return html;
    return html.replace('<span class="ap-row-side">', `<span class="ap-row-side">${badge}`);
  };
}

/* ---------- La vue Priorités ---------- */

function pzChip(a) {
  const r = pzRoi(a);
  return `<button type="button" class="pz-chip" data-ap-open="${esc(a.id)}" title="${esc(`${a.id} · ${getSiteName(a.site_id)} · ${a.title}`)}"><span class="pz-chip-t">${esc(a.title)}</span>${pzBadgeFor(r)}</button>`;
}
function pzSortKey(a) {
  const r = pzRoi(a);
  return [r.state === "ok" ? r.months : Infinity, -(r.gain ? r.gain.euros : 0)];
}
function pzCompare(a, b) { const x = pzSortKey(a), y = pzSortKey(b); return x[0] - y[0] || x[1] - y[1] || String(a.id).localeCompare(String(b.id)); }
function pzMedian(values) {
  if (!values.length) return null;
  const s = values.slice().sort((x, y) => x - y), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function pzModel(base) {
  const open = base.filter((a) => isOpenAction(a));
  const safety = open.filter(pzIsSafety), rest = open.filter((a) => !pzIsSafety(a));
  const placed = rest.filter((a) => pzGain(a) && pzDiff(a) !== null);
  const stored = pzNum(data.settings && data.settings.prio_gain_seuil);
  const median = pzMedian(placed.map((a) => pzGain(a).euros));
  const seuil = stored !== null && stored > 0 ? stored : median;
  const cells = {};
  placed.forEach((a) => {
    const key = `${pzGain(a).euros >= seuil ? "high" : "low"}-${pzDiff(a)}`;
    (cells[key] = cells[key] || []).push(a);
  });
  Object.values(cells).forEach((list) => list.sort(pzCompare));
  const missing = rest.filter((a) => !pzGain(a) || pzDiff(a) === null).sort((x, y) => String(x.id).localeCompare(String(y.id)));
  return { open, safety, rest, placed, cells, seuil, stored: stored !== null && stored > 0 ? stored : null, median, missing };
}

function pzMatrix(m) {
  if (!m.placed.length) return `<div class="empty">Aucune action n’a encore un gain et une difficulté. Ouvre une action et renseigne le bloc « Priorisation ».</div>`;
  const cell = (row, d) => {
    const key = `${row}-${d}`, list = m.cells[key] || [];
    return `<td class="pz-cell ${row}-${d}${key === "high-1" ? " first" : ""}"><div class="pz-cell-h"><b>${esc(PZ_CELLS[key])}</b><span>${list.length}</span></div>
      ${list.map(pzChip).join("") || '<span class="pz-none">Aucune</span>'}</td>`;
  };
  return `<table class="pz-matrix"><caption class="ap-sr">Matrice gain par difficulté des actions ouvertes</caption>
    <thead><tr><th scope="col" class="pz-corner"><span class="ap-sr">Gain annuel</span></th>${PZ_DIFF.map(([k, l]) => `<th scope="col">${esc(l)}<small>${esc(PZ_DIFF_HINT[k])}</small></th>`).join("")}</tr></thead>
    <tbody><tr><th scope="row">Gain élevé<small>à partir de ${esc(pzEuro(m.seuil))} par an</small></th>${PZ_DIFF.map(([k]) => cell("high", k)).join("")}</tr>
    <tr><th scope="row">Gain faible<small>sous ${esc(pzEuro(m.seuil))} par an</small></th>${PZ_DIFF.map(([k]) => cell("low", k)).join("")}</tr></tbody></table>`;
}

function pzRanking(m) {
  const rows = m.rest.filter((a) => pzGain(a)).sort(pzCompare).slice(0, 25);
  if (!rows.length) return "";
  const body = rows.map((a) => {
    const r = pzRoi(a), d = pzDiff(a);
    const ret = r.state === "ok" ? pzBadgeFor(r) : r.state === "nocost" ? '<span class="pz-miss">Coût à renseigner</span>' : r.state === "oneoff" ? "Gain ponctuel" : "";
    return `<tr><th scope="row"><button type="button" class="link" data-ap-open="${esc(a.id)}">${esc(a.title)}</button><small>${esc(a.id)} · ${esc(getSiteName(a.site_id))}</small></th>
      <td>${esc(pzEuro(r.gain.euros))}${r.gain.oneoff ? "" : " / an"}${r.gain.source === "declared" ? " <small>déclaré</small>" : ""}</td>
      <td>${r.cost === null ? "—" : esc(pzEuro(r.cost))}</td><td>${ret}</td><td>${d ? esc(pzDiffLabel(d)) : '<span class="pz-miss">À évaluer</span>'}</td></tr>`;
  }).join("");
  return `<section class="pz-block"><h3>Classement par retour</h3><p class="hint">Les retours les plus courts d’abord, puis les actions dont il manque le coût. ${m.rest.filter((a) => pzGain(a)).length > 25 ? "Les 25 premières." : ""}</p>
    <div class="table-wrap"><table class="pz-table"><thead><tr><th scope="col">Action</th><th scope="col">Gain</th><th scope="col">Coût</th><th scope="col">Retour</th><th scope="col">Difficulté</th></tr></thead><tbody>${body}</tbody></table></div></section>`;
}

function pzPage(all, base) {
  const m = pzModel(base || scoped(data.actions));
  const edit = !role().readonly;
  const safety = m.safety.length ? `<section class="pz-block pz-safety"><h3>Sécurité d’abord · ${m.safety.length}</h3>
    <p class="hint">Ces actions se traitent quel que soit leur retour : la sécurité ne se rentabilise pas.</p><div class="pz-chips">${m.safety.sort(pzCompare).map(pzChip).join("")}</div></section>` : "";
  const missing = m.missing.length ? `<section class="pz-block"><h3>À compléter · ${m.missing.length}</h3>
    <p class="hint">Il manque le gain ou la difficulté : ces actions ne sont pas dans la matrice.</p><div class="pz-chips">${m.missing.slice(0, 20).map((a) => {
      const need = [!pzGain(a) ? "gain" : "", pzDiff(a) === null ? "difficulté" : ""].filter(Boolean).join(" et ");
      return `<button type="button" class="pz-chip" data-ap-open="${esc(a.id)}"><span class="pz-chip-t">${esc(a.title)}</span><span class="pz-miss">${esc(need)} à renseigner</span></button>`;
    }).join("")}</div>${m.missing.length > 20 ? `<p class="hint">Et ${m.missing.length - 20} autres.</p>` : ""}</section>` : "";
  const control = m.placed.length && edit ? `<form class="pz-seuil" id="pzSeuilForm"><label>Seuil de gain élevé (€ par an)
    <input type="number" min="1" step="1" id="pzSeuil" value="${m.stored === null ? "" : esc(String(m.stored))}" placeholder="${m.median === null ? "" : esc(`Médiane : ${Math.round(m.median)}`)}"></label>
    <button class="btn secondary">Appliquer</button>${m.stored === null ? "" : '<button type="button" class="btn ghost" data-pz-seuil-reset>Revenir à la médiane</button>'}
    <span class="hint">${m.stored === null ? "Par défaut, la médiane des actions chiffrées." : "Seuil fixé à la main."}</span></form>` : "";
  return `<section class="panel section pz-page" aria-labelledby="pzTitle"><div class="section-title"><div><h2 id="pzTitle">Priorités : gain et difficulté</h2>
    <p class="hint">Retour en mois = coût ÷ (gain annuel ÷ 12). ✓ vert : moins de ${PZ_SEUIL_MOIS} mois · ~ orange : ${PZ_SEUIL_MOIS} à ${PZ_LIMITE_MOIS} mois · ! rouge : plus de ${PZ_LIMITE_MOIS} mois.</p></div></div>
    ${safety}${control}${pzMatrix(m)}${pzRanking(m)}${missing}</section>`;
}

if (typeof apBind === "function") {
  const baseBind = apBind;
  apBind = function () {
    const out = baseBind.apply(this, arguments);
    if (state.view !== "actions") return out;
    const form = $("pzSeuilForm");
    if (form) form.onsubmit = (e) => { e.preventDefault(); if (pzSetSeuil($("pzSeuil").value)) render(); };
    document.querySelectorAll("[data-pz-seuil-reset]").forEach((b) => (b.onclick = () => { if (pzSetSeuil("")) render(); }));
    return out;
  };
}
