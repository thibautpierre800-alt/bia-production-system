"use strict";
/*
 * AMCO BIA 8.61 · Planche TOP 5, format A3.
 *
 *  POUR QUOI. Le plan d'actions se lit assis, à l'écran. Devant le panneau on est debout, à un mètre,
 *  cinq minutes, souvent à plusieurs. Ce n'est pas le même objet : il faut moins d'actions, des
 *  caractères plus grands, et de la place pour écrire au stylo. Cette planche extrait le plan d'un site
 *  sur une feuille A3 en paysage, faite pour être affichée et annotée.
 *
 *  CE QUI EST MONTRÉ, ET CE QUI EST LAISSÉ. Dix-huit actions au plus. Au-delà, le panneau devient un
 *  mur de texte que personne ne lit, et le nombre d'actions affichées n'a jamais fait avancer un plan.
 *  Priorité au retard, puis à l'échéance de la semaine, puis au reste. Ce qui ne tient pas est compté
 *  en pied de page, pour que personne ne croie voir tout le plan.
 *
 *  LA COLONNE VIDE. La dernière colonne est blanche, exprès. C'est là qu'on écrit au stylo pendant le
 *  point, et c'est ce qui fait qu'une planche sert : elle revient annotée, et les annotations se
 *  saisissent après. Une planche qui ne peut pas être écrite finit au mur sans être relue.
 *
 *  L'avancée figée est signalée ici comme ailleurs : une action à 60 % depuis trois semaines est le
 *  genre de chose qu'on ne voit qu'en la mettant sous les yeux de tout le monde.
 */

const TP_MAX = 18;

function tpOpenRows(siteId) {
  return (data.actions || []).filter((a) => a && a.site_id === siteId && isOpenAction(a)
    && (typeof cfVisible !== "function" || cfVisible(a)));
}
function tpDue(a) { const d = apDay(a.due_date); return d ? daysUntil(d) : null; }

function tpGroups(siteId) {
  const rows = tpOpenRows(siteId);
  const late = [], week = [], rest = [];
  for (const a of rows) {
    const n = tpDue(a);
    if (n !== null && n < 0) late.push(a);
    else if (n !== null && n <= 7) week.push(a);
    else rest.push(a);
  }
  const byDue = (x, y) => (tpDue(x) ?? 9999) - (tpDue(y) ?? 9999);
  late.sort(byDue); week.sort(byDue);
  rest.sort((x, y) => (tpDue(x) ?? 9999) - (tpDue(y) ?? 9999));
  const groups = [
    { id: "late", label: "En retard", hint: "à traiter aujourd’hui", rows: late },
    { id: "week", label: "Cette semaine", hint: "échéance dans les sept jours", rows: week },
    { id: "rest", label: "En cours", hint: "au-delà, ou sans échéance", rows: rest },
  ].filter((g) => g.rows.length);
  /* On garde dix-huit lignes en tout, en servant les groupes dans l'ordre. */
  let budget = TP_MAX, shown = 0;
  for (const g of groups) { g.shown = g.rows.slice(0, Math.max(0, budget)); budget -= g.shown.length; shown += g.shown.length; }
  return { groups, total: rows.length, shown, hidden: rows.length - shown };
}

function tpFigures(siteId) {
  const rows = tpOpenRows(siteId), month = String(today()).slice(0, 7);
  const closed = (data.actions || []).filter((a) => a && a.site_id === siteId && a.status === "Clôturée"
    && String(apLastUpdate(a)?.at || a.updated_at || "").startsWith(month));
  const engaged = typeof ivTotals === "function"
    ? ivTotals((data.actions || []).filter((a) => a.site_id === siteId)) : null;
  const frozen = typeof avFrozen === "function" ? rows.filter((a) => avFrozen(a)).length : 0;
  return [
    ["Ouvertes", String(rows.length), ""],
    ["En retard", String(rows.filter((a) => (tpDue(a) ?? 1) < 0).length), "échéance dépassée"],
    ["Clôturées", String(closed.length), "ce mois-ci"],
    ...(frozen ? [["Avancée figée", String(frozen), "depuis trois semaines ou plus"]] : []),
    ...(engaged && engaged.total ? [["Engagé", `${Math.round(engaged.total).toLocaleString("fr-FR")} €`, "dépenses et investissements"]] : []),
  ];
}

function tpLine(a, n) {
  const due = tpDue(a), progress = typeof avProgress === "function" ? avProgress(a) : null;
  const frozen = typeof avFrozen === "function" ? avFrozen(a) : 0;
  const when = a.due_date
    ? (due < 0 ? `<b class="tp-late">retard ${Math.abs(due)} j</b>` : due === 0 ? "<b>aujourd’hui</b>" : `${shortDate(a.due_date)}`)
    : `<span class="tp-nodate">sans date</span>`;
  return `<tr>
    <td class="tp-n">${n}</td>
    <td class="tp-what"><b>${esc(a.title || "—")}</b>${frozen ? `<span class="tp-frozen">figée à ${progress} % depuis ${frozen} j</span>` : ""}</td>
    <td class="tp-who">${esc(a.owner || "à désigner")}</td>
    <td class="tp-when">${when}</td>
    <td class="tp-prog">${progress === null ? "—" : `<span class="tp-bar"><i style="width:${progress}%"></i></span><span class="tp-pct">${progress} %</span>`}</td>
    <td class="tp-note"></td></tr>`;
}

function tpSheet(siteId) {
  const { groups, total, shown, hidden } = tpGroups(siteId);
  const figures = tpFigures(siteId);
  const body = groups.map((g) => `<tr class="tp-grouprow"><th colspan="6"><span>${g.label}</span> <small>${g.hint} · ${g.rows.length}</small></th></tr>
    ${g.shown.map((a, i) => tpLine(a, i + 1)).join("")}
    ${g.rows.length > g.shown.length ? `<tr class="tp-more"><td colspan="6">+ ${g.rows.length - g.shown.length} autre(s) dans ce groupe, à l’écran</td></tr>` : ""}`).join("");
  return `<article class="tp-sheet">
    <header class="tp-head">
      <div><p class="tp-eyebrow">AMCO BIA · plan d’actions</p><h1>${esc(getSiteName(siteId))}</h1>
        <p class="tp-date">Édité le ${shortDate(today())} · ${total} action(s) ouverte(s)</p></div>
      <div class="tp-figs">${figures.map(([label, value, hint]) => `<span><small>${label}</small><b>${value}</b>${hint ? `<i>${hint}</i>` : ""}</span>`).join("")}</div>
    </header>
    ${total ? `<table class="tp-table"><thead><tr>
        <th class="tp-n">#</th><th>Action</th><th>Pilote</th><th>Échéance</th><th>Avancée</th><th class="tp-note">Point du jour</th>
      </tr></thead><tbody>${body}</tbody></table>`
      : `<p class="tp-empty">Aucune action ouverte sur ce site. Rien à afficher au panneau, et c’est une bonne nouvelle à dire au point.</p>`}
    <footer class="tp-foot">
      <span>${hidden ? `${hidden} action(s) ouverte(s) ne tiennent pas sur la planche : elles sont à l’écran.` : "La planche montre toutes les actions ouvertes."}</span>
      <span>Écrivez dans la colonne de droite pendant le point, puis saisissez les notes dans l’application.</span>
    </footer></article>`;
}

/* La taille de page est posée tant que la planche est ouverte, et retirée à la fermeture :
   les autres impressions de l'application restent en A4. */
function tpPageStyle(on) {
  const existing = document.getElementById("tpPage");
  if (!on) { if (existing) existing.remove(); return; }
  if (existing) return;
  const style = document.createElement("style");
  style.id = "tpPage";
  style.textContent = "@page{size:A3 landscape;margin:8mm}";
  document.head.append(style);
}

function tpOpen(siteId) {
  const site = siteId && siteId !== "group" ? siteId : (state.pilotSite || OPERATIONAL_SITES[0].id);
  if (!allowedSite(site)) return toast("Ce site n’est pas dans votre périmètre.");
  modal(`Planche TOP 5 · ${getSiteName(site)}`, `<div class="tp-wrap">${tpSheet(site)}</div>
    <div class="form-actions tp-actions"><button class="btn jn-big" data-print>Imprimer en A3</button>
      <button type="button" class="btn ghost" data-close-modal>Fermer</button></div>`, "tp-modal");
  tpPageStyle(true);
  const root = $("modalContent");
  const print = root && root.querySelector("[data-print]");
  if (print) print.onclick = () => window.print();
}

/* ---------- Greffes ---------- */

{
  const baseRender = renderActions;
  renderActions = function () {
    const html = baseRender.apply(this, arguments);
    if (typeof html !== "string" || state.site === "group") return html;
    const button = `<div class="tp-call"><button type="button" class="btn secondary" data-tp-sheet="${esc(state.site)}">Planche TOP 5 · A3 pour le panneau</button>
      <span class="hint">Le plan de ce site sur une feuille, lisible debout, avec une colonne pour écrire au stylo.</span></div>`;
    return html.replace("</section>", `</section>${button}`);
  };

  const baseBind = apBind;
  apBind = function () {
    baseBind.apply(this, arguments);
    document.querySelectorAll("[data-tp-sheet]").forEach((b) => (b.onclick = () => tpOpen(b.dataset.tpSheet)));
  };

  if (typeof closeModal === "function") {
    const baseClose = closeModal;
    closeModal = function () { tpPageStyle(false); return baseClose.apply(this, arguments); };
  }
}
