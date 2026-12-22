"use strict";
/*
 * Plan d'actions 7.6 : liste « À traiter », compteurs-filtres, fiche rapide,
 * point de la semaine, reports tracés, revue guidée, saisie éclair et panneau.
 * Champs ajoutés aux actions (migration additive, aucun champ supprimé) :
 *   updates[]          {at, text, by}            points d'avancement
 *   due_date_initial   "AAAA-MM-JJ"              date promise au départ
 *   reschedules[]      {at, from, to, reason, by} reports d'échéance
 *   category           famille (liste paramétrable des catégories)
 */

const AP_PRIOS = [["Critique", 1], ["Haute", 2], ["Normale", 3]];
const AP_FILTERS = [
  ["late", "En retard"],
  ["week", "Cette semaine"],
  ["verify", "À vérifier"],
  ["safety", "Sécurité ouvertes"],
  ["stale", "Sans nouvelle"],
  ["standby", "Standby"],
  ["all", "Toutes ouvertes"],
];
const AP_STALE_DAYS = 14;

function apDay(value) { return String(value || "").slice(0, 10); }
function apShiftDay(day, n) { const d = new Date(day + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }
function apEndOfMonth(day) { const d = new Date(day + "T12:00:00"); return new Date(Date.UTC(d.getFullYear(), d.getMonth() + 1, 0)).toISOString().slice(0, 10); }
function apAgo(value) { const n = Math.max(0, -daysUntil(apDay(value) || today())); return n === 0 ? "aujourd’hui" : n === 1 ? "hier" : `il y a ${n} j`; }
function apPromised(a) { return a.due_date_initial || a.due_date || ""; }
// Historique d’une action, du plus récent au plus ancien : points, reports, changements de statut.
function apJournal(a) {
  const out = [
    ...(a.updates || []).map((u) => ({ at: u.at, text: u.text, by: u.by, kind: "point" })),
    ...(a.reschedules || []).map((r) => ({ at: r.at, text: `Échéance déplacée du ${shortDate(r.from)} au ${shortDate(r.to)}${r.reason ? " : " + r.reason : ""}`, by: r.by, kind: "report" })),
  ];
  let last = null;
  for (const h of [...(a.history || [])].sort((x, y) => String(x.at).localeCompare(String(y.at)))) {
    if (h.status && h.status !== last) { const note = String(h.note || ""); out.push({ at: h.at, text: `Statut : ${h.status}${note && !/^Point :|^Échéance/.test(note) ? ` · ${note}` : ""}`, by: h.by || "", kind: "statut" }); }
    last = h.status || last;
  }
  return out.filter((x) => x.at).sort((x, y) => String(y.at).localeCompare(String(x.at)));
}
function apJournalHtml(rows, max = 6) {
  if (!rows.length) return '<p class="hint">Aucun point enregistré pour l’instant.</p>';
  return `<ol class="ap-hist">${rows.slice(0, max).map((x) => `<li class="ap-hist-${x.kind}"><span class="ap-hist-date">${esc(shortDate(String(x.at).slice(0, 10)))}</span><span>${esc(x.text)}${x.by ? ` <small>· ${esc(x.by)}</small>` : ""}</span></li>`).join("")}</ol>${rows.length > max ? `<p class="hint">${rows.length - max} point${rows.length - max > 1 ? "s" : ""} plus ancien${rows.length - max > 1 ? "s" : ""} dans la fiche de l’action.</p>` : ""}`;
}
function apLastUpdate(a) { return (a.updates || []).at(-1) || null; }
function apSilence(a) { const ref = apDay(apLastUpdate(a)?.at || a.created_at) || today(); return Math.max(0, -daysUntil(ref)); }
function apOwnerless(a) { return !a.owner || a.owner === "À désigner"; }
function apCanEdit(a) { return !!a && !role().readonly && allowedSite(a.site_id, true); }
function apPrioRank(a) { return priorityRank(a.priority); }

function actionFamily(a) {
  if (a.category) return a.category;
  const g = data.gembas.find((x) => x.id === a.origin_id),
    o = g && gembaObservations(g).find((x) => x.id === a.observation_id);
  if (o?.category) return o.category;
  const signal = data.signals.find((s) => s.id === a.origin_id);
  if (signal?.type) return signal.type;
  const problem = data.problems.find((p) => p.id === a.origin_id || p.id === a.problem_id);
  const linked = problem && data.signals.find((s) => (problem.signal_ids || []).includes(s.id));
  return linked?.type || "Non classée";
}

function apInfo(a) {
  const d = daysUntil(a.due_date),
    open = isOpenAction(a),
    active = open && (a.status === "Ouverte" || a.status === "En cours"),
    late = isLate(a),
    silence = apSilence(a);
  return {
    d, open, active, late, silence,
    week: active && !late && d !== null && d >= 0 && d <= 7,
    month: active && !late && d !== null && d > 7 && d <= 30,
    later: active && !late && d !== null && d > 30,
    noDate: active && !a.due_date,
    safety: open && a.status !== "Standby" && actionFamily(a) === "Sécurité",
    stale: active && silence > AP_STALE_DAYS,
  };
}

function apRank(a) {
  const i = apInfo(a),
    bucket = i.late ? 0 : i.week ? 1 : i.month ? 2 : i.later ? 3 : i.noDate ? 4 : a.status === "À vérifier" ? 5 : a.status === "Standby" ? 6 : 7;
  return bucket * 1e6 + (i.d === null ? 5e5 : i.d + 1e5) * 10 + apPrioRank(a);
}

function apMatches(filter, a) {
  const i = apInfo(a);
  return {
    all: i.open,
    late: i.late,
    week: i.week,
    verify: i.open && a.status === "À vérifier",
    safety: i.safety,
    stale: i.stale,
    standby: i.open && a.status === "Standby",
  }[filter] ?? i.open;
}

function apDueBadge(a, i = apInfo(a)) {
  if (a.status === "Clôturée") { const at = a.closed_at || a.verified_at; return { cls: "done", label: at ? `Close le ${shortDate(at)}` : "Clôturée" }; }
  if (i.late) return { cls: "late", label: `Retard ${-i.d} j` };
  if (!a.due_date) return { cls: "none", label: "Sans date" };
  if (i.d === 0) return { cls: "soon", label: "Aujourd’hui" };
  if (i.d === 1) return { cls: "soon", label: "Demain" };
  if (i.d > 1 && i.d <= 7 && a.status !== "Standby") return { cls: "soon", label: `Dans ${i.d} j` };
  return { cls: "", label: shortDate(a.due_date) };
}

function apWarnings(a, i = apInfo(a)) {
  const out = [];
  if (i.open && apOwnerless(a)) out.push("Sans pilote");
  if (i.noDate) out.push("Sans date");
  if (i.open && (a.reschedules || []).length) out.push(`Reportée ${(a.reschedules || []).length} fois`);
  if (i.stale) out.push(apLastUpdate(a) ? `Sans nouvelle depuis ${i.silence} j` : `Aucun point depuis ${i.silence} j`);
  if (a.status === "Standby" && a.hold_reason) out.push(`En attente : ${a.hold_reason}`);
  return out;
}

function apRow(a, compact = false) {
  const i = apInfo(a), due = apDueBadge(a, i), warn = apWarnings(a, i), u = apLastUpdate(a), p = apPrioRank(a);
  const origin = `${a.origin_type || "Manuel"}${a.origin_id ? " " + a.origin_id : ""}`;
  return `<button type="button" class="ap-row${compact ? " compact" : ""}" data-search-row data-ap-open="${esc(a.id)}" aria-label="${esc(`${a.title}, ${a.owner || "À désigner"}, ${due.label}, ${a.status}`)}">
    <span class="ap-row-main"><span class="ap-row-top"><span class="ap-prio p${p}">P${p}</span><span class="ap-title">${esc(a.title)}</span></span>
    <span class="ap-meta">${a.ref ? `<b>${esc(a.ref)}</b> · ` : ""}${esc(a.id)} · ${esc(getSiteName(a.site_id))}${a.zone ? ` · ${esc(a.zone)}` : ""} · ${esc(actionFamily(a))} · ${esc(origin)}</span>
    ${u && !compact ? `<span class="ap-news"><b>Dernier point</b> (${apAgo(u.at)}) : ${esc(u.text)}</span>` : ""}
    ${warn.length ? `<span class="ap-warns">${warn.map((w) => `<span class="ap-warn">${esc(w)}</span>`).join("")}</span>` : ""}</span>
    <span class="ap-row-side"><span class="ap-due ${due.cls}">${esc(due.label)}</span>${a.status === "Clôturée" ? "" : pill(a.status, actionTone(a))}<span class="ap-owner">${esc(a.owner || "À désigner")}</span></span>
  </button>`;
}

function apScopeRows(all) {
  let rows = all;
  if (state.actionOwner === "me" && typeof apMe === "function" && !apMe()) state.actionOwner = "all";
  if (state.actionOwner && state.actionOwner !== "all") rows = rows.filter((a) => (state.actionOwner === "none" ? apOwnerless(a) : state.actionOwner === "me" ? apIsMine(a) : a.owner === state.actionOwner));
  if (state.actionFamily && state.actionFamily !== "all") rows = rows.filter((a) => actionFamily(a) === state.actionFamily);
  if (state.actionSite && state.actionSite !== "all") rows = rows.filter((a) => a.site_id === state.actionSite);
  return rows;
}

function apReviewQueue(rows = scoped(data.actions)) {
  const queue = [], add = (a, reason, tone) => { if (!queue.some((q) => q.id === a.id)) queue.push({ id: a.id, reason, tone }); };
  const open = rows.filter((a) => isOpenAction(a) && a.status !== "Standby").sort((x, y) => apRank(x) - apRank(y));
  open.filter((a) => apInfo(a).safety).forEach((a) => add(a, "Sécurité", "critical"));
  open.filter(isLate).forEach((a) => add(a, `En retard de ${-daysUntil(a.due_date)} j`, "open"));
  open.filter((a) => apInfo(a).week).forEach((a) => add(a, "Échéance cette semaine", "progress"));
  open.filter((a) => a.status === "À vérifier").forEach((a) => add(a, "À vérifier", "progress"));
  open.filter((a) => apInfo(a).stale).forEach((a) => add(a, "Sans nouvelle", "neutral"));
  return queue;
}

function apOwners(all = scoped(data.actions)) {
  const names = new Set();
  all.forEach((a) => { if (!apOwnerless(a)) names.add(a.owner); });
  (data.people || []).filter((p) => p.name && allowedSite(p.site_id)).forEach((p) => { if (![...names].some((n) => n === p.name || n.startsWith(p.name + " ·"))) names.add(p.name); });
  return [...names].sort((x, y) => x.localeCompare(y, "fr"));
}

function renderActions() {
  const all = scoped(data.actions),
    base = apScopeRows(all),
    readonly = role().readonly,
    view = ["todo", "status", "board", "prio"].includes(state.actionView) ? state.actionView : "todo",
    filter = AP_FILTERS.some(([k]) => k === state.actionFilter) ? state.actionFilter : "all",
    group = ["due", "owner", "family", "site", "zone"].includes(state.actionGroup) ? state.actionGroup : "due",
    queue = apReviewQueue(all);
  const short = { all: "Toutes", late: "En retard", week: "Cette semaine", verify: "À vérifier", safety: "Sécurité", stale: "Sans nouvelle", standby: "Standby" };
  const counters = ["all", "late", "week", "verify", "safety", "stale", "standby"].map((k) => {
    const n = base.filter((a) => apMatches(k, a)).length, on = filter === k, alarm = (k === "late" || k === "safety") && n > 0;
    if (!n && !on && k !== "all") return "";
    return `<button type="button" class="ap-counter${on ? " active" : ""}${alarm ? " alarm" : ""}" data-action-filter="${k}" aria-pressed="${on}"><span>${short[k]}</span><b>${n}</b></button>`;
  }).join("");
  const scope = [
    state.actionFamily && state.actionFamily !== "all" ? state.actionFamily : "",
    state.actionSite && state.actionSite !== "all" ? getSiteName(state.actionSite) : "",
  ].filter(Boolean).join(" × ");
  const owners = apOwners(all);
  const rows = base.filter((a) => apMatches(filter, a) || (filter === "all" && a.status === "Clôturée" && !a.archived_at && -daysUntil(apDay(a.closed_at || a.verified_at || a.updated_at)) <= 30)).sort((x, y) => apRank(x) - apRank(y));
  let body;
  if (view === "board") body = apBoard(all);
  else if (view === "prio") body = typeof pzPage === "function" ? pzPage(all, base) : "";
  else if (view === "status") {
    body = `<div class="ap-kanban">${ACTION_STATES.map((st) => {
      const list = rows.filter((a) => a.status === st);
      return `<section class="ap-col" aria-label="${esc(st)}"><h3>${esc(st)}<span class="badge">${list.length}</span></h3>${list.map((a) => apRow(a, true)).join("") || '<p class="ap-empty">Aucune action</p>'}</section>`;
    }).join("")}</div>`;
  } else {
    let sections;
    if (group === "due") {
      sections = [
        ["En retard", "À traiter en premier.", (a) => isLate(a), "late"],
        ["Cette semaine", "Échéance dans les 7 jours.", (a) => apInfo(a).week, ""],
        ["Ce mois-ci", "Échéance dans 8 à 30 jours.", (a) => apInfo(a).month, ""],
        ["Plus tard", "", (a) => apInfo(a).later, ""],
        ["Sans date", "Fixer une date en revue.", (a) => apInfo(a).noDate, ""],
        ["À vérifier", "Faites : il manque la preuve d’efficacité.", (a) => a.status === "À vérifier" && !isLate(a), ""],
        ["Standby", "Bloquées, avec leur motif.", (a) => a.status === "Standby", ""],
        ["Clôturées récemment", "30 derniers jours.", (a) => a.status === "Clôturée", "done"],
      ].map(([title, hint, test, tone]) => ({ title, hint, tone, list: rows.filter(test) }));
    } else {
      const key = group === "owner" ? (a) => a.owner || "À désigner" : group === "family" ? actionFamily : group === "zone" ? (a) => a.zone || "Non classée" : (a) => getSiteName(a.site_id);
      const keys = [...new Set(rows.filter(isOpenAction).map(key))].sort((x, y) => (x === "À désigner" || x === "Non classée") - (y === "À désigner" || y === "Non classée") || x.localeCompare(y, "fr"));
      sections = keys.map((k) => ({ title: k, hint: "", tone: "", list: rows.filter((a) => isOpenAction(a) && key(a) === k) }));
    }
    body = sections.filter((s) => s.list.length).map((s) => `<section class="ap-section" aria-label="${esc(s.title)}"><div class="ap-section-head"><h2 class="${s.tone}">${esc(s.title)} · ${s.list.length}</h2>${s.hint ? `<span class="hint">${esc(s.hint)}</span>` : ""}</div>${s.list.map((a) => apRow(a)).join("")}</section>`).join("")
      || `<div class="empty">Aucune action pour ce filtre. <button type="button" class="chip" data-ap-clear>Tout afficher</button></div>`;
  }
  const buttons = readonly ? "" : `<div class="ap-head-actions">${queue.length ? '<button type="button" class="btn secondary" data-ap-review>Faire le point</button>' : ""}<button type="button" class="btn secondary" data-ap-import>Importer</button>${apCancelled().length ? `<button type="button" class="btn ghost" data-ap-cancelled>Annulées (${apCancelled().length})</button>` : ""}<button type="button" class="btn" data-ap-quick>+ Action</button></div>`;
  const me = apMe(), ownerPick = `<label class="ap-owner-pick"><span class="ap-sr">Pilote</span><select data-action-owner-filter aria-label="Pilote"><option value="all">Tous pilotes</option>${me ? `<option value="me" ${state.actionOwner === "me" ? "selected" : ""}>Mes actions</option>` : ""}${owners.map((o) => `<option value="${esc(o)}" ${state.actionOwner === o ? "selected" : ""}>${esc(o)}</option>`).join("")}<option value="none" ${state.actionOwner === "none" ? "selected" : ""}>À désigner</option></select></label>`;
  const more = view === "board" ? "" : `<details class="ap-more"${state.apMoreOpen ? " open" : ""}><summary>Filtres</summary><div class="ap-more-body">
      ${view === "todo" ? `<label class="inline-filter">Regrouper par <select data-action-group>${[["due", "Échéance"], ["owner", "Pilote"], ["family", "Famille"], ["zone", "Machine / zone"], ["site", "Site"]].map(([v, l]) => `<option value="${v}" ${group === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>` : ""}
      ${readonly ? "" : apMeSelect()}
      <button type="button" class="chip" data-ap-ics-view title="Fichier agenda des échéances affichées, avec rappel la veille">Ajouter à l’agenda (.ics)</button>
      ${listSearch("Rechercher une action")}</div></details>`;
  return `<div class="ap-page">${pageHead("Plan d’actions", "Plan d’actions", "Les actions des Gemba, signaux, audits et A3, au même endroit.", buttons)}
    <div class="ap-toolbar">
      <div class="filters" role="group" aria-label="Vue">${[["todo", "À traiter"], ["status", "Par statut"], ["prio", "Priorités"], ["board", "Panneau"]].map(([id, label]) => `<button type="button" class="chip ${view === id ? "active" : ""}" data-action-view="${id}" aria-pressed="${view === id}">${label}</button>`).join("")}</div>
    </div>
    ${view === "board" || view === "prio" ? "" : `<div class="ap-filterbar">${ownerPick}<div class="ap-counters" role="group" aria-label="Filtrer">${counters}</div>${scope ? `<button type="button" class="chip active" data-ap-scope-clear aria-label="Retirer le filtre ${esc(scope)}">${esc(scope)} ✕</button>` : ""}</div>${more}`}
    ${body}</div>`;
}

/* ---------- Panneau ---------- */

function apBoard(all) {
  if (!all.length) return empty("Aucune action à afficher");
  const open = all.filter(isOpenAction),
    sites = [...new Set(all.map((a) => a.site_id))],
    cols = state.actionBoardCols === "owner" || (state.actionBoardCols !== "site" && sites.length < 2) ? "owner" : "site",
    families = actionFamilies(all),
    closed = all.filter((a) => a.status === "Clôturée" && (a.closed_at || a.verified_at) && -daysUntil(apDay(a.closed_at || a.verified_at)) <= 60),
    onTime = closed.filter((a) => !apPromised(a) || apDay(a.closed_at || a.verified_at) <= apPromised(a)).length,
    slipped = open.filter((a) => (a.reschedules || []).length).length,
    safety = open.filter((a) => apInfo(a).safety),
    stale = open.filter((a) => apInfo(a).stale);
  const heads = cols === "site"
    ? sites.map((s) => ({ key: s, label: getSiteName(s), match: (a) => a.site_id === s, attrs: `data-site="${esc(s)}"` }))
    : [...new Set(open.map((a) => a.owner || "À désigner"))].sort((x, y) => (x === "À désigner") - (y === "À désigner") || x.localeCompare(y, "fr"))
        .map((o) => ({ key: o, label: o, match: (a) => (a.owner || "À désigner") === o, attrs: `data-owner="${esc(o)}"` }));
  const cell = (fam, h) => {
    const list = all.filter((a) => actionFamily(a) === fam && h.match(a)), act = list.filter(isOpenAction);
    let cls = "none", label = "aucune", count = "—";
    if (act.length) {
      count = act.length;
      if (act.some(isLate)) { cls = "late"; label = "en retard"; }
      else if (act.some((a) => a.priority === "Critique" && apInfo(a).active)) { cls = "critical"; label = "P1 en cours"; }
      else if (act.every((a) => a.status === "Standby")) { cls = "hold"; label = "standby"; }
      else if (act.every((a) => a.status === "À vérifier" || a.status === "Standby")) { cls = "verify"; label = "à vérifier"; }
      else { cls = "work"; label = "dans les temps"; }
    } else if (list.length) { cls = "done"; label = "tout clos"; count = 0; }
    return `<button type="button" class="pb-cell ${cls}" data-board-cell ${h.attrs} data-family="${esc(fam)}" ${list.length ? "" : "disabled"} aria-label="${esc(fam)}, ${esc(h.label)} : ${act.length ? `${act.length} action(s) ouverte(s), ${label}` : label}"><b>${count}</b><span>${label}</span></button>`;
  };
  const grid = `grid-template-columns:minmax(170px,1.4fr) repeat(${heads.length},minmax(96px,1fr));min-width:${190 + heads.length * 104}px`;
  const loads = [...new Set(open.map((a) => a.owner || "À désigner"))].sort((x, y) => (x === "À désigner") - (y === "À désigner") || x.localeCompare(y, "fr")).map((name) => {
    const mine = open.filter((a) => (a.owner || "À désigner") === name).sort((x, y) => apRank(x) - apRank(y));
    const late = mine.filter(isLate).length, week = mine.filter((a) => apInfo(a).week).length;
    const dots = mine.map((a) => `<span class="ap-dot ${isLate(a) ? "late" : apInfo(a).week ? "soon" : a.status === "À vérifier" ? "verify" : a.status === "Standby" ? "hold" : ""}"></span>`).join("");
    return `<div class="ap-load"><span class="ap-load-name">${esc(name)}</span><span class="ap-load-dots" aria-hidden="true">${dots}</span><span class="ap-load-text">${mine.length} ouverte(s)${late ? ` · ${late} en retard` : ""}${week ? ` · ${week} cette semaine` : ""}</span></div>`;
  }).join("");
  return `<div class="pb">
    <div class="ap-tiles">
      <article class="pb-safety"><div class="metric-label">Sécurité d’abord</div><b>${safety.length}</b><small>action(s) de sécurité ouvertes. Elles passent en premier dans chaque revue.</small></article>
      <article class="card"><div class="metric-label">Tenue des délais</div><div class="metric-value">${closed.length ? Math.round((onTime / closed.length) * 100) + " %" : "—"}</div><p class="hint">${closed.length ? `${onTime} sur ${closed.length} action(s) closes en 60 jours l’ont été à la date promise au départ, pas à la date reportée.` : "Aucune action close sur les 60 derniers jours."}</p></article>
      <article class="card"><div class="metric-label">Glissement</div><div class="metric-value">${slipped} / ${open.length}</div><p class="hint">actions ouvertes déjà reportées au moins une fois. Un report répété est un signal à traiter.</p></article>
      <article class="card"><div class="metric-label">Sans nouvelle depuis ${AP_STALE_DAYS} jours</div><div class="metric-value">${stale.length}</div><p class="hint">Actions ouvertes sans point d’avancement. À demander au pilote.</p></article>
    </div>
    <section class="panel section"><div class="ap-board-head"><h2>Famille × ${cols === "site" ? "site" : "pilote"}</h2><div class="filters" role="group" aria-label="Colonnes">${sites.length > 1 ? `<button type="button" class="chip ${cols === "site" ? "active" : ""}" data-board-cols="site" aria-pressed="${cols === "site"}">par site</button>` : ""}<button type="button" class="chip ${cols === "owner" ? "active" : ""}" data-board-cols="owner" aria-pressed="${cols === "owner"}">par pilote</button></div></div>
      <p class="hint">Le chiffre compte les actions ouvertes. Le mot dit pourquoi la case a cette couleur. Cliquez une case pour voir les actions.</p>
      <div class="pb-scroll"><div class="pb-grid" style="${grid}"><div></div>${heads.map((h) => `<div class="pb-head">${esc(h.label)}</div>`).join("")}${families.map((f) => `<div class="pb-fam">${esc(f)}</div>${heads.map((h) => cell(f, h)).join("")}`).join("")}</div></div>
      <div class="pb-legend"><span><i class="late"></i>En retard</span><span><i class="critical"></i>P1 en cours</span><span><i class="work"></i>Dans les temps</span><span><i class="verify"></i>À vérifier</span><span><i class="hold"></i>Standby</span><span><i class="done"></i>Tout clos</span></div></section>
    <section class="panel section"><h2>Charge par pilote</h2><p class="hint">Un point par action ouverte. Le texte à droite donne les mêmes chiffres.</p>${loads || '<p class="hint">Aucune action ouverte.</p>'}</section>
  </div>`;
}

/* ---------- Écritures ---------- */

function apPatch(id, change, note) {
  const a = data.actions.find((x) => x.id === id);
  if (!apCanEdit(a)) { toast("Modification non autorisée sur cette action."); return false; }
  return commitData(() => { const row = data.actions.find((x) => x.id === id); change(row); row.updated_at = now(); if (note) recordHistory(row, row.status, note); });
}
/* Annuler = archiver avec un motif : l'action sort des listes et des compteurs, reste dans la sauvegarde et se rétablit. */
function apCancel(id, reason) {
  const why = String(reason || "").trim();
  if (!why) { toast("Indiquez pourquoi l’action est annulée."); return false; }
  return apPatch(id, (row) => { row.archived_at = now(); row.cancelled_at = row.archived_at; row.cancel_reason = why; row.cancelled_by = osActor(); }, `Annulée : ${why}`);
}
function apRestore(id) {
  return apPatch(id, (row) => { delete row.archived_at; delete row.cancelled_at; delete row.cancel_reason; delete row.cancelled_by; }, "Rétablie");
}
function apCancelled() {
  return data.actions.filter((a) => a.archived_at && a.cancel_reason && allowedSite(a.site_id) && (state.site === "group" || a.site_id === state.site));
}
function apCancelledModal() {
  const rows = apCancelled().sort((x, y) => String(y.cancelled_at).localeCompare(String(x.cancelled_at))), canEdit = !role().readonly;
  modal("Actions annulées", rows.length ? `<ul class="ap-cancelled">${rows.map((a) => `<li><div><b>${esc(a.ref ? a.ref + " · " : "")}${esc(a.title)}</b><span class="hint">${esc(getSiteName(a.site_id))} · annulée le ${esc(shortDate(apDay(a.cancelled_at)))}${a.cancelled_by ? " par " + esc(a.cancelled_by) : ""} · ${esc(a.cancel_reason)}</span></div>${canEdit && allowedSite(a.site_id, true) ? `<button type="button" class="btn secondary" data-ap-restore="${esc(a.id)}">Rétablir</button>` : ""}</li>`).join("")}</ul>` : '<p class="hint">Aucune action annulée.</p>');
  $("modalContent").querySelectorAll("[data-ap-restore]").forEach((b) => (b.onclick = () => { if (apRestore(b.dataset.apRestore)) { render(); apCancelledModal(); toast("Action rétablie."); } }));
}
const AP_PLAN_FIELDS = [["ref", "N°"], ["zone", "Machine / zone"], ["figure", "Chiffre"], ["support", "Avec"]];
function apSetPlan(id, values) {
  return apPatch(id, (row) => { AP_PLAN_FIELDS.forEach(([k]) => { const v = String(values[k] ?? "").trim(); if (v) row[k] = v; else delete row[k]; }); }, "Plan d’origine modifié");
}
function apAddUpdate(id, text) {
  const t = String(text || "").trim();
  if (!t) { toast("Écrivez le point d’avancement."); return false; }
  return apPatch(id, (a) => { (a.updates ||= []).push({ at: now(), text: t, by: osActor() }); }, `Point : ${t}`);
}
function apReschedule(id, to, reason = "") {
  const a = data.actions.find((x) => x.id === id);
  if (!a) return false;
  if (to && !/^\d{4}-\d{2}-\d{2}$/.test(to)) { toast("Date invalide."); return false; }
  if ((a.due_date || "") === (to || "")) return true;
  return apPatch(id, (row) => {
    if (row.due_date) { row.due_date_initial ||= row.due_date; (row.reschedules ||= []).push({ at: now(), from: row.due_date, to: to || null, reason: reason || "", by: osActor() }); }
    else if (!row.due_date_initial && to) row.due_date_initial = to;
    row.due_date = to || null;
  }, `Échéance : ${shortDate(a.due_date)} → ${shortDate(to)}${reason ? " · " + reason : ""}`);
}
function apSetStatus(id, status, reason = "") {
  const a = data.actions.find((x) => x.id === id);
  if (!a || a.status === status) return true;
  if (status === "Standby" && !reason.trim()) { toast("Indiquez le motif de mise en attente."); return false; }
  return apPatch(id, (row) => {
    row.status = status;
    row.progress = { Ouverte: 0, "En cours": 50, Standby: row.progress || 0, "À vérifier": 90 }[status] ?? row.progress;
    row.hold_reason = status === "Standby" ? reason.trim() : "";
    row.closed_at = null;
  }, status === "Standby" ? `Standby : ${reason.trim()}` : `Statut : ${status}`);
}
function apCloseError(a, evidence, verifier) {
  if (a.required_person_ids?.length && !osChain(a).complete) return "Standard publié et compétences validées sur sa version courante requis avant clôture.";
  if (a.sustainment && osReviewStatus(a).label === "Efficacité non tenue") return "Un contrôle reste inefficace : documentez un nouveau contrôle concluant avant clôture.";
  if (!evidence || !verifier) return "Pour clore : résultat constaté et vérificateur requis.";
  return "";
}
function apClose(id, evidence, verifier) {
  const a = data.actions.find((x) => x.id === id), e = String(evidence || "").trim(), v = String(verifier || "").trim();
  if (!a) return false;
  const error = apCloseError(a, e, v);
  if (error) { toast(error); return false; }
  return apPatch(id, (row) => {
    row.status = "Clôturée"; row.progress = 100; row.closed_at = now(); row.hold_reason = "";
    row.effectiveness = e; row.verified_by = v; row.verified_at = today();
  }, e);
}
function apSetField(id, field, value) {
  const labels = { owner: "Pilote", priority: "Priorité", category: "Famille" }, a = data.actions.find((x) => x.id === id);
  const v = String(value || "").trim();
  if (!a || !labels[field] || (a[field] || "") === v) return true;
  if (field === "owner" && !v) { toast("Indiquez un pilote ou « À désigner »."); return false; }
  if (field === "priority" && !AP_PRIOS.some(([p]) => p === v)) return false;
  return apPatch(id, (row) => { row[field] = v; }, `${labels[field]} : ${a[field] || "vide"} → ${v}`);
}

/* ---------- Fiche rapide ---------- */

function apChips(items, attr, current) {
  return items.map(([value, label]) => `<button type="button" class="chip ${value === current ? "active" : ""}" ${attr}="${esc(value)}" aria-pressed="${value === current}">${esc(label)}</button>`).join("");
}
function apDueChips(attr) {
  const t = today();
  return [["Dans 1 semaine", apShiftDay(t, 7)], ["Dans 2 semaines", apShiftDay(t, 14)], ["Fin du mois", apEndOfMonth(t)]]
    .map(([label, d]) => `<button type="button" class="chip" ${attr}="${d}">${label} (${shortDate(d).slice(0, 5)})</button>`).join("");
}

function apPlanEdit(a) {
  return `<details class="ap-plan-edit"><summary>Modifier N°, machine / zone, chiffre, avec</summary><div class="form-grid">${AP_PLAN_FIELDS.map(([k, l]) => `<label>${l}<input data-ap-plan="${k}" value="${esc(a[k] || "")}"></label>`).join("")}</div><button type="button" class="btn secondary" data-ap-plan-save>Enregistrer</button></details>`;
}
function apPlanBlock(a) {
  const rows = [["N°", a.ref], ["Machine / zone", a.zone], ["Chiffre", a.figure], ["Avec", a.support], ["Pilote d’origine", a.owner_raw && a.owner_raw !== a.owner ? a.owner_raw : ""], ["Échéance d’origine", a.due_text]].filter(([, v]) => v);
  return rows.length ? `<dl class="ap-plan">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>` : "";
}
function apOpen(id, ask = "") {
  const a = data.actions.find((x) => x.id === id);
  if (!a || !allowedSite(a.site_id)) return;
  const edit = apCanEdit(a) && a.status !== "Clôturée", i = apInfo(a), due = apDueBadge(a, i);
  const journal = apJournal(a);
  const slip = (a.reschedules || []).length ? `Reportée ${(a.reschedules || []).length} fois · date promise au départ : ${shortDate(apPromised(a))}` : a.due_date ? "Date promise au départ, jamais reportée." : "";
  const owners = apOwners().slice(0, 8);
  const askBox = ask === "hold"
    ? `<div class="ap-ask hold"><label class="field">Pourquoi en standby ?<input id="apHoldReason" placeholder="Ex. en attente de l’export SEQUOIA"></label><button type="button" class="btn dark" data-ap-hold-confirm>Mettre en standby</button></div>`
    : ask === "close"
      ? `<div class="ap-ask close"><label class="field">Preuve d’efficacité (mesure, photo, relevé)<textarea id="apProof" rows="2" placeholder="Ex. 0 défaut sur trois lots contrôlés"></textarea></label><label class="field">Vérifié par<input id="apVerifier" value="${esc(osActor())}"></label><button type="button" class="btn dark" data-ap-close-confirm>Clôturer avec cette preuve</button></div>`
      : ask === "cancel"
        ? `<div class="ap-ask cancel"><label class="field">Pourquoi annuler cette action ?<input id="apCancelReason" placeholder="Ex. doublon, plus d’actualité, décision de la direction"></label><p class="hint">Elle sort des listes et des compteurs, reste dans la sauvegarde et peut être rétablie.</p><button type="button" class="btn dark" data-ap-cancel-confirm>Annuler l’action</button></div>`
        : "";
  const editor = edit ? `
    <div class="ap-field"><span class="metric-label">Statut</span><div class="filters">${apChips(ACTION_STATES.map((s) => [s, s]), "data-ap-status", a.status)}</div>${askBox}</div>
    <div class="ap-field"><span class="metric-label">Pilote</span><div class="filters">${apChips(owners.map((o) => [o, o]).concat([["À désigner", "À désigner"]]), "data-ap-owner", a.owner || "À désigner")}</div>
      <label class="field">Autre pilote<input id="apOwnerInput" list="ownerList" placeholder="Nom ou équipe">${ownerDatalist()}</label></div>
    <div class="ap-field"><span class="metric-label">Échéance · ${esc(a.due_date ? shortDate(a.due_date) : "sans date")} <span class="ap-due ${due.cls}">${esc(due.label)}</span></span>
      <div class="filters">${apDueChips("data-ap-due")}</div>
      <div class="form-grid"><label>Autre date<input type="date" id="apDueInput" value="${esc(a.due_date || "")}"></label><label>Motif du changement<input id="apDueReason" placeholder="Facultatif, conservé dans le journal"></label></div>
      ${slip ? `<p class="hint">${esc(slip)}</p>` : ""}</div>
    <div class="ap-field"><span class="metric-label">Priorité</span><div class="filters">${apChips(AP_PRIOS.map(([p, n]) => [p, `P${n} · ${p}`]), "data-ap-prio", a.priority || "Normale")}</div></div>
    <div class="ap-field"><span class="metric-label">Famille</span><div class="filters">${apChips(SIGNAL_TYPES.map((f) => [f, f]), "data-ap-family", a.category || "")}</div>${!a.category ? `<p class="hint">Famille déduite de l’origine : ${esc(actionFamily(a))}.</p>` : ""}</div>
    <div class="ap-field"><label class="field">Point de la semaine<input id="apNote" placeholder="Où en est-on ? Une phrase suffit."></label><button type="button" class="btn dark" data-ap-note>Ajouter le point</button></div>`
    : `<p>${pill(a.status, actionTone(a))} <span class="ap-due ${due.cls}">${esc(due.label)}</span> · ${esc(a.owner || "À désigner")} · ${esc(priorityLabel(a.priority))}</p>${slip ? `<p class="hint">${esc(slip)}</p>` : ""}${a.status === "Clôturée" && a.effectiveness ? `<p><b>Preuve :</b> ${esc(a.effectiveness)} · ${esc(a.verified_by || "")}</p>` : ""}`;
  modal(`${a.id} · Fiche action`, `<div class="ap-fiche">
    <p class="eyebrow">${esc(getSiteName(a.site_id))} · ${esc(actionFamily(a))} · ${esc(a.origin_type || "Manuel")}${a.origin_id ? " " + esc(a.origin_id) : ""}</p>
    <h3 class="ap-fiche-title">${esc(a.title)}</h3>
    ${apPlanBlock(a)}${edit ? apPlanEdit(a) : ""}
    ${a.finding && a.finding !== a.title ? `<p class="hint"><b>Constat :</b> ${esc(a.finding)}</p>` : ""}${a.description ? `<p class="hint">${esc(a.description)}</p>` : ""}
    ${editor}
    <div class="ap-field"><span class="metric-label">Journal</span>${journal.length ? `<ol class="ap-journal">${journal.map((j) => `<li><b>${shortDate(j.at)}</b><span>${esc(j.text)}${j.by ? ` · ${esc(j.by)}` : ""}</span></li>`).join("")}</ol>` : '<p class="hint">Aucun point pour l’instant.</p>'}</div>
    <div class="form-actions"><button type="button" class="btn secondary" data-ap-full>Fiche complète</button>${edit ? '<button type="button" class="btn ghost" data-ap-cancel>Annuler l’action</button>' : ""}${a.origin_id ? recordLink(a.origin_id, "Origine") : ""}<button type="button" class="btn ghost" data-close-modal>Fermer</button></div>
  </div>`);
  const after = (ok) => { if (ok) { render(); apOpen(id); } };
  const q = (sel) => $("modalContent").querySelectorAll(sel);
  q("[data-ap-status]").forEach((b) => (b.onclick = () => {
    const s = b.dataset.apStatus;
    if (s === a.status) return;
    if (s === "Standby") return apOpen(id, "hold");
    if (s === "Clôturée") return apOpen(id, "close");
    after(apSetStatus(id, s));
  }));
  q("[data-ap-hold-confirm]").forEach((b) => (b.onclick = () => after(apSetStatus(id, "Standby", $("apHoldReason").value))));
  q("[data-ap-close-confirm]").forEach((b) => (b.onclick = () => after(apClose(id, $("apProof").value, $("apVerifier").value))));
  q("[data-ap-owner]").forEach((b) => (b.onclick = () => after(apSetField(id, "owner", b.dataset.apOwner))));
  const ownerInput = $("apOwnerInput");
  if (ownerInput) ownerInput.onchange = () => { if (ownerInput.value.trim()) after(apSetField(id, "owner", ownerInput.value)); };
  q("[data-ap-due]").forEach((b) => (b.onclick = () => after(apReschedule(id, b.dataset.apDue, $("apDueReason")?.value.trim() || ""))));
  const dueInput = $("apDueInput");
  if (dueInput) dueInput.onchange = () => { if (dueInput.value) after(apReschedule(id, dueInput.value, $("apDueReason")?.value.trim() || "")); };
  q("[data-ap-prio]").forEach((b) => (b.onclick = () => after(apSetField(id, "priority", b.dataset.apPrio))));
  q("[data-ap-family]").forEach((b) => (b.onclick = () => after(apSetField(id, "category", b.dataset.apFamily))));
  q("[data-ap-note]").forEach((b) => (b.onclick = () => after(apAddUpdate(id, $("apNote").value))));
  const note = $("apNote");
  if (note) note.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); after(apAddUpdate(id, note.value)); } };
  q("[data-ap-full]").forEach((b) => (b.onclick = () => { closeModal(); actionForm(data.actions.find((x) => x.id === id)); }));
  q("[data-ap-cancel]").forEach((b) => (b.onclick = () => apOpen(id, "cancel")));
  q("[data-ap-cancel-confirm]").forEach((b) => (b.onclick = () => { if (apCancel(id, $("apCancelReason").value)) { closeModal(); render(); toast("Action annulée. Elle se rétablit depuis « Annulées »."); } }));
  q("[data-ap-plan-save]").forEach((b) => (b.onclick = () => {
    const v = {}; q("[data-ap-plan]").forEach((i) => (v[i.dataset.apPlan] = i.value));
    after(apSetPlan(id, v));
  }));
  if (ask) setTimeout(() => $(ask === "hold" ? "apHoldReason" : ask === "cancel" ? "apCancelReason" : "apProof")?.focus(), 0);
}

/* ---------- Saisie éclair ---------- */

function apQuickForm() {
  if (role().readonly) return;
  const sites = OPERATIONAL_SITES.filter((s) => allowedSite(s.id, true)),
    defaultSite = state.site !== "group" && allowedSite(state.site, true) ? state.site : sites[0]?.id,
    owners = apOwners().slice(0, 8), firstDue = apShiftDay(today(), 7);
  if (!defaultSite) return toast("Aucun site autorisé pour créer une action.");
  modal("Nouvelle action", `<form id="apQuickForm" class="ap-quick">
    <label class="field">Quoi ?<input id="apqTitle" required placeholder="Commencer par un verbe : Fixer, Délimiter, Mesurer…"></label>
    <div class="ap-field"><span class="metric-label">Qui ?</span><div class="filters">${apChips(owners.map((o) => [o, o]).concat([["À désigner", "Plus tard"]]), "data-apq-owner", "")}</div>
      <label class="field">Autre pilote<input id="apqOwner" list="ownerList" placeholder="Nom ou équipe">${ownerDatalist()}</label></div>
    <div class="ap-field"><span class="metric-label">Pour quand ?</span><div class="filters">${[["Dans 1 semaine", firstDue], ["Dans 2 semaines", apShiftDay(today(), 14)], ["Fin du mois", apEndOfMonth(today())], ["Sans date", ""]].map(([l, d]) => `<button type="button" class="chip ${d === firstDue ? "active" : ""}" data-apq-due="${d}" aria-pressed="${d === firstDue}">${l}</button>`).join("")}</div>
      <label class="field">Autre date<input type="date" id="apqDue" value="${firstDue}"></label></div>
    <div class="ap-field"><span class="metric-label">Famille</span><div class="filters">${apChips(SIGNAL_TYPES.map((f) => [f, f]), "data-apq-family", "")}</div><input type="hidden" id="apqFamily" value=""></div>
    <div class="form-grid"><div class="ap-field"><span class="metric-label">Priorité</span><div class="filters">${apChips(AP_PRIOS.map(([p, n]) => [p, `P${n}`]), "data-apq-prio", "Normale")}</div><input type="hidden" id="apqPrio" value="Normale"></div>
      ${sites.length > 1 ? `<label>Site<select id="apqSite">${sites.map((s) => `<option value="${s.id}" ${s.id === defaultSite ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label>` : `<input type="hidden" id="apqSite" value="${esc(defaultSite)}">`}</div>
    <p class="hint">Le reste (constat, origine, preuve) se complète plus tard dans la fiche. Une action sans pilote ou sans date est signalée dans la liste.</p>
    <div class="form-actions"><button class="btn">Créer l’action</button><button type="button" class="btn secondary" data-ap-full-form>Formulaire complet</button><button type="button" class="btn ghost" data-close-modal>Annuler</button></div>
  </form>`);
  const root = $("modalContent"), pick = (attr, apply) => root.querySelectorAll(`[${attr}]`).forEach((b) => (b.onclick = () => {
    root.querySelectorAll(`[${attr}]`).forEach((x) => { x.classList.toggle("active", x === b); x.setAttribute("aria-pressed", x === b); });
    apply(b.getAttribute(attr));
  }));
  pick("data-apq-owner", (v) => ($("apqOwner").value = v));
  pick("data-apq-due", (v) => ($("apqDue").value = v));
  pick("data-apq-family", (v) => ($("apqFamily").value = v));
  pick("data-apq-prio", (v) => ($("apqPrio").value = v));
  root.querySelector("[data-ap-full-form]").onclick = () => { closeModal(); actionForm(null, {}); };
  $("apQuickForm").onsubmit = (e) => {
    e.preventDefault();
    const title = $("apqTitle").value.trim(), siteId = $("apqSite").value, due = $("apqDue").value;
    if (!title) return toast("Précisez l’action.");
    if (!allowedSite(siteId, true)) return toast("Site hors de votre périmètre.");
    if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) return toast("Date invalide.");
    const id = nextId("A", data.actions), payload = {
      id, site_id: siteId, workshop_id: state.workshop || null, title, owner: $("apqOwner").value.trim() || "À désigner",
      due_date: due || null, due_date_initial: due || null, priority: $("apqPrio").value || "Normale", status: "Ouverte", progress: 0,
      closed_at: null, description: "", category: $("apqFamily").value || null, origin_type: "Manuel", origin_id: null, observation_id: null,
      effectiveness: null, verified_by: null, verified_at: null, updates: [], reschedules: [], created_at: now(), updated_at: now(),
    };
    if (!commitData(() => { data.actions.unshift(payload); recordHistory(payload, "Ouverte", "Créée en saisie rapide"); })) return;
    closeModal(); state.view = "actions"; state.actionView = "todo"; state.actionFilter = "all";
    receipt(id, "Plan d’actions", siteId, payload.owner === "À désigner" ? "Désigner un pilote" : `${payload.owner} · ${payload.due_date ? shortDate(payload.due_date) : "date à fixer"}`);
    render();
  };
}

/* ---------- Import en masse depuis un fichier (CSV) ----------
 * Ne passe ni par GitHub ni par un accès serveur : la donnée collée ou choisie
 * reste dans le navigateur de la personne qui importe, et part ensuite par le
 * service de synchronisation comme toute saisie normale. */

const AP_IMPORT_COLUMNS = "titre;site;atelier;zone;ref;pilote;priorite;famille;statut;echeance;description;chiffre;cout;gain_an;difficulte;fiabilite";

function apImportParseDate(s) {
  s = String(s || "").trim();
  if (!s) return null;
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined;
}
/* Échéance d'un plan de site : une vraie date, un numéro de semaine (S48, S47-S50, S3 (janv. 2027)) ou « 1er déc. ».
 * Une semaine devient le vendredi de cette semaine ISO. Tout le reste reste en texte : jamais de date inventée. */
const AP_MONTHS = { janv: 1, janvier: 1, fevr: 2, fevrier: 2, mars: 3, avr: 4, avril: 4, mai: 5, juin: 6, juil: 7, juillet: 7, aout: 8, sept: 9, septembre: 9, oct: 10, octobre: 10, nov: 11, novembre: 11, dec: 12, decembre: 12 };
function apIsoFriday(year, week) {
  const jan4 = new Date(Date.UTC(year, 0, 4)), dow = jan4.getUTCDay() || 7;
  const monday = new Date(jan4.getTime() + ((week - 1) * 7 - (dow - 1)) * 864e5);
  return new Date(monday.getTime() + 4 * 864e5).toISOString().slice(0, 10);
}
function apImportDue(raw, ref = today()) {
  const text = String(raw || "").trim();
  if (!text) return { date: null, text: "", how: "" };
  const plain = apImportParseDate(text);
  if (plain) return { date: plain, text: "", how: "" };
  const refDate = new Date(ref + "T12:00:00Z"), refYear = refDate.getUTCFullYear();
  const fold = mdFold(text).trim();
  let m = fold.match(/^s(\d{1,2})(?:\s*[-–a]\s*s?(\d{1,2}))?(?:\s*\((.*)\))?$/);
  if (m) {
    const week = +(m[2] || m[1]);
    if (week < 1 || week > 53) return { date: null, text, how: "" };
    const yr = (m[3] || "").match(/20\d\d/);
    let year = yr ? +yr[0] : refYear;
    if (!yr) { const w0 = Math.ceil(((refDate - new Date(Date.UTC(refYear, 0, 1))) / 864e5 + 1) / 7); if (w0 - week > 26) year += 1; else if (week - w0 > 26) year -= 1; }
    return { date: apIsoFriday(year, week), text, how: "semaine" };
  }
  m = fold.match(/^(\d{1,2})(?:er)?\s+([a-z]+)\.?$/);
  if (m && AP_MONTHS[m[2]]) {
    let d = new Date(Date.UTC(refYear, AP_MONTHS[m[2]] - 1, +m[1], 12));
    if (d - refDate > 183 * 864e5) d = new Date(Date.UTC(refYear - 1, AP_MONTHS[m[2]] - 1, +m[1], 12));
    else if (refDate - d > 183 * 864e5) d = new Date(Date.UTC(refYear + 1, AP_MONTHS[m[2]] - 1, +m[1], 12));
    return { date: d.toISOString().slice(0, 10), text, how: "jour" };
  }
  return { date: null, text, how: "" };
}
/* « A + B », « A (proposé), avec la maintenance » : le premier nom est le pilote, les autres l'appuient. */
function apImportOwner(raw) {
  const clean = String(raw || "").replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ");
  const parts = clean.split(/\s*(?:\+|;|,|\/|\bet\b|\bavec\b)\s*/i).map((x) => x.replace(/^(?:avec|et)\s+/i, "").replace(/\s+en suivi$|\s+en appui$/i, "").replace(/\?+$/, "").trim()).filter(Boolean);
  const uniq = [...new Set(parts)];
  if (!uniq.length) return { owner: String(raw || "").trim(), support: "", split: false };
  return { owner: uniq[0], support: uniq.slice(1).join(", "), split: uniq.length > 1 };
}
function apImportMatch(value, list) {
  const f = mdFold(value).trim();
  if (!f) return null;
  return list.find((x) => mdFold(x) === f) || null;
}
function apImportSite(name) {
  const f = mdFold(name).trim();
  if (!f) return null;
  return OPERATIONAL_SITES.find((s) => mdFold(s.name) === f || mdFold(s.id) === f) || null;
}
function apImportWorkshop(name, siteId) {
  const f = mdFold(name).trim();
  if (!f) return null;
  return data.workshops.find((w) => w.site_id === siteId && mdFold(w.name) === f) || null;
}
function apImportTemplate() {
  const blob = new Blob([AP_IMPORT_COLUMNS + "\n"], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "plan-actions-modele.csv"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function apImportReport(summary, issues) {
  modal("Import du plan d’actions", `<p>${esc(summary)}</p>${issues.length ? `<ul class="pm-todo">${issues.slice(0, 50).map((x) => `<li><div><span>${esc(x)}</span></div></li>`).join("")}</ul>${issues.length > 50 ? `<p class="hint">${issues.length - 50} autre${issues.length - 50 > 1 ? "s" : ""} remarque${issues.length - 50 > 1 ? "s" : ""} non affichée${issues.length - 50 > 1 ? "s" : ""}.</p>` : ""}` : ""}<div class="form-actions"><button type="button" class="btn" data-close-modal>Fermer</button></div>`);
}
/* ---------- Lecture d'un tableau collé ----------
 * Accepte l'export « Copier pour Excel » des plans de site (tabulation, champs entre guillemets, retours à la ligne
 * dans une cellule) comme un CSV à point-virgule ou à virgule. */
function apImportTable(text) {
  const src = String(text || "").replace(/^\uFEFF/, "");
  const first = src.split(/\r?\n/)[0] || "";
  const best = ["\t", ";", ","].map((ch) => [ch, first.split(ch).length - 1]).sort((a, b) => b[1] - a[1])[0];
  const delim = best[1] > 0 ? best[0] : ";";
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === delim) { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  row.push(cell); rows.push(row);
  return rows.filter((r) => r.some((x) => String(x).trim()));
}
function apImportKey(h) {
  return mdFold(h).trim().replace(/[\s\-.°\/]+/g, "_").replace(/[^a-z_]/g, "").replace(/^_+|_+$/g, "");
}
function apImportNumber(s) {
  const v = String(s ?? "").trim().replace(/[\s\u00a0€]/g, "").replace(",", ".");
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
}
function apImportPriority(raw) {
  const f = mdFold(raw).trim().replace(/[^a-z0-9]/g, "");
  if (["p1", "1", "critique"].includes(f)) return { value: "Critique" };
  if (["p2", "2", "haute"].includes(f)) return { value: "Haute" };
  if (["p3", "3", "normale"].includes(f)) return { value: "Normale" };
  if (["p4", "4", "basse"].includes(f)) return { value: "Normale", note: `priorité « ${raw} » ramenée à Normale (l’application a trois niveaux, P1 à P3)` };
  return { value: "Normale", note: `priorité « ${raw} » inconnue — mise à Normale` };
}
/* Familles d'un plan de site rangées dans celles de l'application (le dernier mot reconnu l'emporte :
 * « Performance / maintenance » donne Maintenance). « Sécurité » n'est jamais déduite d'un autre mot, mais si le mot
 * figure dans le libellé la famille est Sécurité : mieux vaut classer en sécurité à tort qu'en perdre une. */
const AP_IMPORT_FAMILY_WORDS = {
  qualite: "Qualité", production: "Production", performance: "Production", trs: "Production", flux: "Flux", logistique: "Flux",
  maintenance: "Maintenance", standard: "Standard", standards: "Standard", "5s": "Standard", ergonomie: "Standard",
  management: "Autre", ac: "Autre", autre: "Autre",
};
function apImportFamily(raw) {
  const exact = apImportMatch(raw, SIGNAL_TYPES);
  if (exact) return { value: exact };
  const words = mdFold(raw).split(/[^a-z0-9]+/).filter(Boolean);
  if (words.includes("securite")) return { value: "Sécurité", note: `famille « ${raw} » contient « sécurité » : rangée en Sécurité` };
  for (const w of words.slice().reverse()) if (AP_IMPORT_FAMILY_WORDS[w]) return { value: AP_IMPORT_FAMILY_WORDS[w], note: `famille « ${raw} » rangée en « ${AP_IMPORT_FAMILY_WORDS[w]} » (à corriger au besoin)` };
  return { value: null, note: `famille « ${raw} » inconnue — laissée vide` };
}
const AP_IMPORT_ALIASES = {
  title: ["titre", "title", "action", "sujet"], site: ["site"], workshop: ["atelier", "workshop"],
  owner: ["pilote", "responsable", "owner"], priority: ["priorite", "priority"], category: ["famille", "category"],
  status: ["statut", "status", "etat"], due: ["echeance", "due_date", "date"], description: ["description", "contexte"],
  ref: ["n", "no", "numero", "num", "ref", "reference", "id", "n_"], proposal: ["action_proposee", "proposition", "solution"],
  proof: ["commentaire_preuve", "commentaire", "preuve"], chiffre: ["chiffre"], link: ["lien", "link"], zone: ["zone", "machine", "groupe", "poste"],
  cost: ["cout", "cost", "montant"], gain: ["gain_an", "gain", "gain_annuel"], diff: ["difficulte", "difficulty"],
  basis: ["fiabilite", "fiabilite_du_gain", "base_du_gain"], hours: ["heures_an", "heures_gagnees", "heures"],
};

/* Transforme le texte collé en actions à créer et en remarques. Sans effet de bord : testable seul. */
function apImportBuild(text, pickedSite) {
  const table = apImportTable(text);
  if (table.length < 2) return { error: "Les en-têtes et au moins une action." };
  const head = table[0].map(apImportKey);
  const ix = {};
  Object.entries(AP_IMPORT_ALIASES).forEach(([k, names]) => { ix[k] = head.findIndex((h) => names.includes(h)); });
  if (ix.title < 0) return { error: "Il faut une colonne « titre » (ou « sujet »)." };
  if (ix.owner < 0) return { error: "Il faut une colonne « pilote »." };
  if (ix.site < 0 && !pickedSite && state.site === "group") return { error: "Choisis le site de ces actions (le fichier n’a pas de colonne « site »)." };
  const toAdd = [], issues = [], seen = new Set();
  const note = (msg) => { if (!seen.has(msg)) { seen.add(msg); issues.push(msg); } };
  table.slice(1).forEach((c, i) => {
    const n = i + 2, g = (k) => (ix[k] >= 0 ? String(c[ix[k]] ?? "").trim() : "");
    const title = g("title"), ownerRaw = g("owner");
    if (!title || !ownerRaw) return issues.push(`Ligne ${n} : titre ou pilote manquant — ignorée.`);
    const siteName = g("site");
    let siteId;
    if (siteName) {
      const s = apImportSite(siteName);
      if (!s) return issues.push(`Ligne ${n} : site « ${siteName} » introuvable — ignorée.`);
      siteId = s.id;
    } else siteId = pickedSite || (state.site !== "group" ? state.site : null);
    if (!siteId) return issues.push(`Ligne ${n} : site manquant — ignorée.`);
    if (!allowedSite(siteId, true)) return issues.push(`Ligne ${n} : site « ${siteName || getSiteName(siteId)} » hors de ton périmètre — ignorée.`);
    let workshopId = null;
    const wsName = g("workshop");
    if (wsName) {
      const w = apImportWorkshop(wsName, siteId);
      if (!w) issues.push(`Ligne ${n} : atelier « ${wsName} » introuvable pour ce site — importée sans atelier.`);
      else workshopId = w.id;
    }
    let priority = "Normale";
    const prioRaw = g("priority");
    if (prioRaw) { const p = apImportPriority(prioRaw); priority = p.value; if (p.note) note(`Ligne ${n} : ${p.note}.`); }
    let status = "Ouverte";
    const statusRaw = g("status");
    if (statusRaw && mdFold(statusRaw).trim() !== "a arbitrer") {
      const m = apImportMatch(statusRaw, ACTION_STATES);
      if (!m) issues.push(`Ligne ${n} : statut « ${statusRaw} » inconnu — mis à Ouverte.`);
      status = m || "Ouverte";
    }
    let category = null;
    const catRaw = g("category");
    if (catRaw) { const f = apImportFamily(catRaw); category = f.value; if (f.note) note(`Famille : ${f.note.replace(/^famille /, "")}.`); }
    const dueRaw = g("due"), due = apImportDue(dueRaw);
    if (due.how === "semaine") note("Échéances en semaine (S48, S47-S50…) : converties en vendredi de la semaine ISO, l’échéance d’origine reste sur la fiche.");
    if (due.how === "jour") note("Échéances en toutes lettres (« 1er déc. ») : converties en date.");
    if (due.text && !due.date) note("Échéances en texte libre (« 6 mois », « à définir »…) : pas de date inventée, le texte reste sur la fiche.");
    const dueDate = due.date, nowAt = now();
    const who = apImportOwner(ownerRaw), owner = who.owner;
    if (who.split) note("Pilotes multiples (« A + B ») : le premier nom devient le pilote, les autres sont notés en appui sur la fiche.");
    const text = [g("description"), g("proposal") && `Action proposée : ${g("proposal")}`,
      g("proof") && `Commentaire / preuve : ${g("proof")}`, g("link") && `Lien : ${g("link")}`].filter(Boolean).join("\n");
    const payload = {
      site_id: siteId, workshop_id: workshopId, title, owner,
      due_date: dueDate, due_date_initial: dueDate, priority, status,
      progress: status === "Clôturée" ? 100 : status === "À vérifier" ? 90 : status === "En cours" ? 50 : 0,
      closed_at: status === "Clôturée" ? (dueDate || today()) : null,
      description: text, category, origin_type: "Import", origin_id: null, observation_id: null,
      effectiveness: null, verified_by: null, verified_at: null, updates: [], reschedules: [],
      hold_reason: status === "Standby" ? "Importée en Standby" : "",
      created_at: nowAt, updated_at: nowAt,
    };
    if (g("ref")) payload.ref = g("ref");
    if (g("zone")) payload.zone = g("zone");
    if (g("chiffre")) payload.figure = g("chiffre");
    if (who.support) payload.support = who.support;
    if (who.split || /\(|\?/.test(ownerRaw)) payload.owner_raw = ownerRaw;
    if (due.text) payload.due_text = due.text;
    /* Priorisation : tout est facultatif, rien n'est deviné. */
    const num = (k, label) => { const raw = g(k), v = apImportNumber(raw); if (Number.isNaN(v)) { issues.push(`Ligne ${n} : ${label} « ${raw} » invalide — ignoré.`); return null; } return v; };
    const cost = num("cost", "coût");
    if (cost !== null) payload.amount = cost;
    const gainRaw = g("gain"), gainKey = mdFold(gainRaw).replace(/[^a-z]/g, "");
    if (["nc", "nonchiffrable", "nonchiffre", "na"].includes(gainKey)) payload.prio_nochiffre = true;
    else { const gain = num("gain", "gain"); if (gain) payload.prio_gain = gain; }
    const hours = num("hours", "heures");
    if (hours) payload.prio_hours = hours;
    const diffRaw = g("diff");
    if (diffRaw) {
      const d = { facile: 1, "1": 1, moyenne: 2, "2": 2, difficile: 3, "3": 3 }[mdFold(diffRaw).trim()];
      if (d) payload.prio_diff = d; else issues.push(`Ligne ${n} : difficulté « ${diffRaw} » inconnue (facile, moyenne ou difficile) — ignorée.`);
    }
    const basisRaw = g("basis");
    if (basisRaw) {
      const b = { mesure: "Mesuré", calcule: "Calculé", hypothese: "Hypothèse" }[mdFold(basisRaw).trim()];
      if (b) payload.prio_basis = b; else issues.push(`Ligne ${n} : fiabilité « ${basisRaw} » inconnue (mesuré, calculé ou hypothèse) — ignorée.`);
    }
    toAdd.push(payload);
  });
  return { toAdd, issues };
}

function apImportForm() {
  if (role().readonly) return;
  modal("Importer des actions", `<form id="apImportForm" class="jn-form">
    <p class="hint">Colle les lignes depuis un tableur (Excel, LibreOffice…) ou l’export « Copier pour Excel » d’un plan de site, ou choisis un fichier. Reste entièrement dans ton navigateur : rien n’est envoyé ailleurs qu’à l’application. Première ligne = en-têtes (le site et l’atelier doivent déjà exister dans Paramètres) :</p>
    <p class="nc-cols"><code>${AP_IMPORT_COLUMNS}</code></p>
    <p class="hint">Seuls « titre » (ou « sujet ») et « pilote » sont obligatoires. Priorité : Critique, Haute, Normale ou P1 à P3 (P4 devient Normale). Statut : Ouverte, En cours, Standby, À vérifier ou Clôturée (« À arbitrer » ou vide = Ouverte). Date au format AAAA-MM-JJ ou JJ/MM/AAAA. Colonnes en plus acceptées : n°, action proposée, commentaire / preuve, chiffre, lien. Pour prioriser : cout, gain_an (ou « nc » si non chiffrable), heures_an, difficulte (facile, moyenne, difficile), fiabilite (mesuré, calculé, hypothèse).</p>
    <label class="field">Site des actions (si le fichier n’a pas de colonne « site »)<select id="apImportSite">${state.site === "group" ? '<option value="">— choisir —</option>' : ""}${OPERATIONAL_SITES.filter((x) => allowedSite(x.id, true)).map((x) => `<option value="${esc(x.id)}"${x.id === state.site ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
    <label class="field">Données<textarea id="apImportCsv" rows="8" placeholder="Changer le guide usé;Marzin;Débit;Yannick;Haute;Sécurité;Ouverte;2026-12-15;Guide fissuré, remplacement commandé"></textarea></label>
    <label class="field">Ou un fichier CSV<input id="apImportFile" type="file" accept=".csv,text/csv,text/plain"></label>
    <div class="form-actions"><button class="btn jn-big">Importer</button><button type="button" class="btn ghost" data-ap-import-template>Modèle vierge (.csv)</button><button type="button" class="btn ghost" data-close-modal>Annuler</button></div></form>`);
  $("apImportFile").onchange = async () => { const f = $("apImportFile").files[0]; if (f) $("apImportCsv").value = await f.text(); };
  $("modalContent").querySelector("[data-ap-import-template]").onclick = apImportTemplate;
  $("apImportForm").onsubmit = (e) => {
    e.preventDefault();
    const built = apImportBuild($("apImportCsv").value, $("apImportSite") ? $("apImportSite").value : "");
    if (built.error) return toast(built.error);
    const { toAdd, issues } = built;
    if (!toAdd.length) return apImportReport("Rien d’importé.", issues);
    if (!commitData(() => { toAdd.forEach((payload) => { const id = nextId("A", data.actions), a = { id, ...payload }; data.actions.unshift(a); recordHistory(a, a.status, "Importée"); }); })) return;
    closeModal(); state.view = "actions"; state.actionView = "todo"; state.actionFilter = "all"; render();
    const summary = `${toAdd.length} action${toAdd.length > 1 ? "s" : ""} importée${toAdd.length > 1 ? "s" : ""}${issues.length ? `, ${issues.length} remarque${issues.length > 1 ? "s" : ""} (détail ci-dessous)` : ""}.`;
    if (issues.length) apImportReport(summary, issues); else toast(summary);
  };
}

/* ---------- Revue guidée ---------- */

function apStartReview() {
  if (role().readonly) return;
  const queue = apReviewQueue();
  if (!queue.length) return toast("Rien à revoir : aucune action en retard, à vérifier, de sécurité ou à échéance cette semaine.");
  state.apReview = { queue, i: 0, step: "card", log: [], started: now() };
  apReviewRender();
}
function apReviewSave(r, partial = false) {
  if (!r || r.saved || !r.log.length) return;
  r.saved = true;
  const report = apReviewReport(r);
  commitData(() => { (data.actionReviews ||= []).unshift({ id: uid("REV"), site_id: state.site, at: now(), started: r.started, by: osActor(), partial, log: r.log.map((l) => ({ ...l })), report }); });
}
function apReviewNext(entry) {
  const r = state.apReview;
  if (!r) return;
  if (entry) r.log.push(entry);
  r.i += 1; r.step = r.i >= r.queue.length ? "end" : "card";
  if (r.step === "end") apReviewSave(r);
  render(); apReviewRender();
}
function apReviewReport(r) {
  const lines = [`Revue du plan d’actions du ${shortDate(today())} · ${site().name}`, `${r.log.length} action(s) passée(s) en revue.`, ""];
  r.log.forEach((l) => lines.push(`- ${l.id} ${l.title} (${l.owner}) : ${l.text}`));
  const rows = scoped(data.actions);
  lines.push("", `Après la revue : ${rows.filter(isLate).length} action(s) en retard, ${rows.filter((a) => apInfo(a).safety).length} action(s) de sécurité ouvertes.`);
  return lines.join("\n");
}
function apReviewRender() {
  const r = state.apReview;
  if (!r) return;
  const total = r.queue.length, pct = Math.round((Math.min(r.i, total) / total) * 100);
  let body;
  if (r.step === "end") {
    const n = (k) => r.log.filter((l) => l.kind === k).length, report = apReviewReport(r);
    body = `<div class="ap-rv-card"><h2>Revue terminée</h2>
      <div class="ap-rv-sum">${[["note", "points notés"], ["done", "faites ou closes"], ["postponed", "reportées"], ["hold", "bloquées"], ["skip", "passées"]].map(([k, l]) => `<div><b>${k === "done" ? n("done") + n("closed") : n(k)}</b><span>${l}</span></div>`).join("")}</div>
      <label class="field">Compte rendu prêt à envoyer<textarea id="apReport" rows="10" readonly>${esc(report)}</textarea></label>
      <div class="form-actions"><button type="button" class="btn" data-ap-copy>Copier le compte rendu</button><button type="button" class="btn secondary" data-ap-rv-quit>Fermer</button></div></div>`;
  } else {
    const entry = r.queue[r.i], a = data.actions.find((x) => x.id === entry.id);
    if (!a || !isOpenAction(a)) return apReviewNext(null);
    const i = apInfo(a), due = apDueBadge(a, i), u = apLastUpdate(a), warn = apWarnings(a, i), p = apPrioRank(a);
    const head = `<div class="ap-rv-tags">${pill(entry.reason, entry.tone)}<span class="ap-prio p${p}">P${p}</span><span class="hint">${esc(a.id)} · ${esc(getSiteName(a.site_id))} · ${esc(actionFamily(a))}</span></div>
      <h2 class="ap-rv-title">${esc(a.title)}</h2>
      <div class="ap-rv-facts"><span><b>Pilote :</b> ${esc(a.owner || "À désigner")}</span><span><b>Échéance :</b> <span class="ap-due ${due.cls}">${esc(due.label)}</span></span><span><b>Statut :</b> ${esc(a.status)}</span></div>
      ${(() => { const j = apJournal(a); return `<details class="ap-rv-hist" ${j.length ? "open" : ""}><summary>Historique${j.length ? ` · ${j.length} point${j.length > 1 ? "s" : ""}` : ""}${u ? ` · dernier ${apAgo(u.at)}` : ""}</summary>${apJournalHtml(j, 5)}</details>`; })()}
      ${warn.length ? `<div class="ap-warns">${warn.map((w) => `<span class="ap-warn">${esc(w)}</span>`).join("")}</div>` : ""}`;
    const t = today(), base = a.due_date && a.due_date > t ? a.due_date : t;
    if (r.step === "postpone") {
      body = `<div class="ap-rv-card">${head}<h3>Reporter</h3><p class="hint">La date promise au départ reste visible et le report est compté. Un report n’efface pas un retard.</p>
        <div class="filters">${[["+1 semaine", apShiftDay(base, 7)], ["+2 semaines", apShiftDay(base, 14)], ["Fin du mois", apEndOfMonth(t)]].map(([l, d]) => `<button type="button" class="chip" data-ap-rv-date="${d}">${l} (${shortDate(d).slice(0, 5)})</button>`).join("")}</div>
        <div class="form-grid"><label>Nouvelle date<input type="date" id="apRvDate"></label><label>Motif du report (obligatoire)<input id="apRvText" placeholder="Ex. pièce en commande, livraison semaine 47"></label></div>
        <div class="form-actions"><button type="button" class="btn dark" data-ap-rv-confirm="postpone">Reporter et suivante</button><button type="button" class="btn secondary" data-ap-rv-back>Retour</button></div></div>`;
    } else if (r.step === "hold") {
      body = `<div class="ap-rv-card">${head}<h3>Qu’est-ce qui bloque ?</h3><p class="hint">L’action passe en standby : elle ne compte plus en retard, mais elle reste visible avec son motif.</p>
        <label class="field">Motif (obligatoire)<input id="apRvText" placeholder="Ex. arbitrage budget à demander au COMEX"></label>
        <div class="form-actions"><button type="button" class="btn dark" data-ap-rv-confirm="hold">Mettre en standby et suivante</button><button type="button" class="btn secondary" data-ap-rv-back>Retour</button></div></div>`;
    } else if (r.step === "verify") {
      body = `<div class="ap-rv-card">${head}<h3>Quelle preuve que c’est efficace ?</h3><p class="hint">Une action n’est close qu’avec une preuve : mesure, photo, relevé.</p>
        <div class="form-grid"><label class="wide">Preuve (obligatoire)<textarea id="apRvText" rows="2" placeholder="Ex. statut bloqué affiché, contrôlé sur 5 palettes"></textarea></label><label>Vérifié par<input id="apRvVerifier" value="${esc(osActor())}"></label></div>
        <div class="form-actions"><button type="button" class="btn dark" data-ap-rv-confirm="verify">Clôturer et suivante</button><button type="button" class="btn secondary" data-ap-rv-back>Retour</button></div></div>`;
    } else {
      const active = a.status === "Ouverte" || a.status === "En cours";
      body = `<div class="ap-rv-card">${head}
        <label class="field">Point de la semaine<input id="apRvNote" placeholder="Une phrase : ce qui a été fait, ce qui bloque."></label>
        <div class="ap-rv-buttons">
          <button type="button" class="btn dark" data-ap-rv="note">Noter et suivante</button>
          ${active ? '<button type="button" class="btn ap-verify" data-ap-rv="done">Faite, à vérifier</button>' : ""}
          ${a.status === "À vérifier" ? '<button type="button" class="btn ap-done" data-ap-rv="verify">Vérifier et clôturer</button>' : ""}
          <button type="button" class="btn secondary" data-ap-rv="postpone">Reporter</button>
          <button type="button" class="btn secondary ap-hold" data-ap-rv="hold">Bloquée</button>
          <button type="button" class="btn ghost" data-ap-rv="skip">Passer</button>
        </div></div>`;
    }
  }
  modal("Revue du plan d’actions", `<div class="ap-rv"><div class="ap-rv-progress"><span>${r.step === "end" ? "Terminée" : `Action ${r.i + 1} sur ${total}`}</span><button type="button" class="btn ghost small" data-ap-rv-quit>Quitter la revue</button></div>
    <div class="ap-rv-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div>${body}</div>`);
  $("modal").classList.add("ap-review");
  apReviewBind();
}
function apReviewBind() {
  const r = state.apReview, root = $("modalContent");
  const q = (sel) => root.querySelectorAll(sel);
  q("[data-ap-rv-quit]").forEach((b) => (b.onclick = () => { apReviewSave(state.apReview, true); closeModal(); render(); }));
  q("[data-ap-copy]").forEach((b) => (b.onclick = () => {
    const text = $("apReport").value;
    try { navigator.clipboard.writeText(text).then(() => toast("Compte rendu copié."), () => { $("apReport").select(); toast("Sélectionnez le texte pour le copier."); }); }
    catch { $("apReport").select(); toast("Sélectionnez le texte pour le copier."); }
  }));
  if (!r || r.step === "end") return;
  const entry = r.queue[r.i], a = data.actions.find((x) => x.id === entry.id);
  if (!a) return;
  const log = (kind, text) => ({ kind, id: a.id, title: a.title, owner: a.owner || "À désigner", text });
  q("[data-ap-rv-back]").forEach((b) => (b.onclick = () => { r.step = "card"; apReviewRender(); }));
  q("[data-ap-rv-date]").forEach((b) => (b.onclick = () => { $("apRvDate").value = b.dataset.apRvDate; q("[data-ap-rv-date]").forEach((x) => x.classList.toggle("active", x === b)); }));
  q("[data-ap-rv]").forEach((b) => (b.onclick = () => {
    const kind = b.dataset.apRv;
    if (kind === "note") { const t = $("apRvNote").value.trim(); if (apAddUpdate(a.id, t)) apReviewNext(log("note", `point noté, ${t}`)); return; }
    if (kind === "done") {
      const t = $("apRvNote").value.trim();
      if (t && !apAddUpdate(a.id, t)) return;
      if (apSetStatus(a.id, "À vérifier")) apReviewNext(log("done", `faite, preuve à apporter${t ? " (" + t + ")" : ""}`));
      return;
    }
    if (kind === "skip") return apReviewNext(log("skip", "passée sans changement"));
    r.step = kind; apReviewRender();
    setTimeout(() => (kind === "postpone" ? $("apRvDate") : $("apRvText"))?.focus(), 0);
  }));
  q("[data-ap-rv-confirm]").forEach((b) => (b.onclick = () => {
    const kind = b.dataset.apRvConfirm, text = $("apRvText")?.value.trim() || "";
    if (kind === "postpone") {
      const d = $("apRvDate").value;
      if (!d || !text) return toast("Choisissez une nouvelle date et indiquez le motif du report.");
      if (d < today()) return toast("La nouvelle date doit être aujourd’hui ou plus tard.");
      if (apReschedule(a.id, d, text)) apReviewNext(log("postponed", `reportée au ${shortDate(d)} (${text})`));
    } else if (kind === "hold") {
      if (!text) return toast("Indiquez ce qui bloque.");
      if (apSetStatus(a.id, "Standby", text)) apReviewNext(log("hold", `bloquée, ${text}`));
    } else if (kind === "verify") {
      if (apClose(a.id, text, $("apRvVerifier").value)) apReviewNext(log("closed", `clôturée, preuve : ${text}`));
    }
  }));
}

/* ---------- Intégration ---------- */

const apModalBase = modal, apCloseModalBase = closeModal;
modal = function (title, content) { $("modal").classList.remove("ap-review"); return apModalBase(title, content); };
closeModal = function () { $("modal").classList.remove("ap-review"); state.apReview = null; return apCloseModalBase(); };

const apLaunchActionBase = launchAction;
launchAction = function (button) { if (!button?.dataset?.originId && !button?.dataset?.originType && !role().readonly) return apQuickForm(); return apLaunchActionBase(button); };

const apRenderActionsBase = renderActions;
renderActions = function () { return apRenderActionsBase() + apReviewsHistory() + (typeof osReviewAgenda === "function" ? osReviewAgenda() : ""); };
// Les revues passées : date, qui, ce qui a bougé, compte rendu.
function apReviewsHistory() {
  const rows = (data.actionReviews || []).filter((r) => (state.site === "group" ? allowedSite(r.site_id) || r.site_id === "group" : r.site_id === state.site)).sort((x, y) => String(y.at).localeCompare(String(x.at)));
  if (!rows.length) return "";
  const n = (r, ...k) => r.log.filter((l) => k.includes(l.kind)).length;
  return `<section class="panel section ap-reviews"><div class="section-title"><h2>Historique des points</h2><span class="hint">${rows.length} revue${rows.length > 1 ? "s" : ""}</span></div><ul class="ap-rev-list">${rows.slice(0, 12).map((r) => `<li><details><summary><b>${esc(new Date(r.at).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }))}</b> <span class="hint">· ${esc(r.by || "—")}${state.site === "group" ? ` · ${esc(getSiteName(r.site_id))}` : ""}${r.partial ? " · interrompue" : ""}</span><span class="ap-rev-counts">${r.log.length} action${r.log.length > 1 ? "s" : ""} · ${n(r, "done", "closed")} faite${n(r, "done", "closed") > 1 ? "s" : ""} · ${n(r, "postponed")} reportée${n(r, "postponed") > 1 ? "s" : ""} · ${n(r, "hold")} bloquée${n(r, "hold") > 1 ? "s" : ""}</span></summary><ul class="ap-rev-log">${r.log.map((l) => `<li><button type="button" class="md-link" data-ap-open="${esc(l.id)}">${esc(l.title)}</button> <span class="hint">· ${esc(l.owner || "")}</span> : ${esc(l.text)}</li>`).join("")}</ul></details></li>`).join("")}</ul></section>`;
}

function apBind() {
  if (state.view !== "actions") return;
  document.querySelectorAll("[data-ap-open]").forEach((b) => (b.onclick = () => apOpen(b.dataset.apOpen)));
  document.querySelectorAll("[data-ap-quick]").forEach((b) => (b.onclick = apQuickForm));
  document.querySelectorAll("[data-ap-import]").forEach((b) => (b.onclick = apImportForm));
  document.querySelectorAll("[data-ap-cancelled]").forEach((b) => (b.onclick = apCancelledModal));
  document.querySelectorAll("[data-ap-review]").forEach((b) => (b.onclick = apStartReview));
  document.querySelectorAll(".ap-more").forEach((d) => (d.ontoggle = () => { state.apMoreOpen = d.open; }));
  document.querySelectorAll("[data-action-filter]").forEach((b) => (b.onclick = () => { const k = b.dataset.actionFilter; state.actionFilter = state.actionFilter === k && k !== "all" ? "all" : k; render(); }));
  document.querySelectorAll("[data-action-group]").forEach((s) => (s.onchange = () => { state.actionGroup = s.value; render(); }));
  document.querySelectorAll("[data-ap-scope-clear]").forEach((b) => (b.onclick = () => { state.actionFamily = "all"; state.actionSite = "all"; render(); }));
  document.querySelectorAll("[data-ap-clear]").forEach((b) => (b.onclick = () => { state.actionFamily = "all"; state.actionSite = "all"; state.actionOwner = "all"; state.actionFilter = "all"; render(); }));
  document.querySelectorAll("[data-board-cols]").forEach((b) => (b.onclick = () => { state.actionBoardCols = b.dataset.boardCols; render(); }));
  document.querySelectorAll("[data-board-cell]").forEach((b) => (b.onclick = () => {
    state.actionFamily = b.dataset.family; state.actionSite = b.dataset.site || "all"; state.actionOwner = b.dataset.owner ? (b.dataset.owner === "À désigner" ? "none" : b.dataset.owner) : "all";
    state.actionView = "todo"; state.actionGroup = "due"; state.actionFilter = "all"; render();
  }));
}
const apOsBindBase = osBind;
osBind = function () { const out = apOsBindBase.apply(this, arguments); apBind(); return out; };

/* ---------- Rappels et agenda (7.7) ---------- */

const AP_ME_KEY = "biaActionMe";
function apMe() { try { return localStorage.getItem(AP_ME_KEY) || ""; } catch { return ""; } }
function apSetMe(name) { try { name ? localStorage.setItem(AP_ME_KEY, name) : localStorage.removeItem(AP_ME_KEY); } catch {} }
function apIsMine(a, me = apMe()) {
  if (!me || !a.owner) return false;
  return a.owner === me || a.owner.startsWith(me + " ·") || me.startsWith(a.owner + " ·") || (a.support || "").split(/\s*,\s*/).includes(me);
}
function apWeekKey() { return Math.floor(new Date(today() + "T12:00:00").getTime() / 6048e5); }

function apReminders(rows = scoped(data.actions)) {
  const me = apMe(), mine = rows.filter((a) => isOpenAction(a) && (!me || apIsMine(a, me)));
  return {
    me,
    late: mine.filter(isLate),
    today: mine.filter((a) => !isLate(a) && a.status !== "Standby" && a.due_date && daysUntil(a.due_date) === 0),
    tomorrow: mine.filter((a) => a.status !== "Standby" && a.due_date && daysUntil(a.due_date) === 1),
    stale: mine.filter((a) => apInfo(a).stale),
    upcoming: mine.filter((a) => a.status !== "Standby" && a.due_date && daysUntil(a.due_date) >= 0),
  };
}

function apReminderRows() {
  const scope = (row) => allowedSite(row.site_id) && (state.site === "group" || row.site_id === state.site) && (!state.workshop || !row.workshop_id || row.workshop_id === state.workshop);
  const r = apReminders(data.actions.filter((a) => !a.archived_at && scope(a))), who = r.me ? ` · ${r.me}` : "", out = [];
  r.today.forEach((a) => out.push({ key: `remind:${a.id}:today:${a.due_date}`, record_id: a.id, site_id: a.site_id, tone: "warn", title: `Échéance aujourd’hui${who}`, detail: `${getSiteName(a.site_id)} · ${a.title} · ${a.owner || "À désigner"}`, due: a.due_date }));
  r.tomorrow.forEach((a) => out.push({ key: `remind:${a.id}:tomorrow:${a.due_date}`, record_id: a.id, site_id: a.site_id, tone: "info", title: `Échéance demain${who}`, detail: `${getSiteName(a.site_id)} · ${a.title} · ${a.owner || "À désigner"}`, due: a.due_date }));
  r.stale.forEach((a) => out.push({ key: `remind:${a.id}:stale:${apWeekKey()}`, record_id: a.id, site_id: a.site_id, tone: "info", title: `Sans nouvelle depuis ${apSilence(a)} jours${who}`, detail: `${getSiteName(a.site_id)} · ${a.title} · ${a.owner || "À désigner"} · noter un point`, due: a.due_date }));
  return out;
}

const apOperationalBase = operationalNotifications;
operationalNotifications = function () {
  const base = apOperationalBase(), seen = new Set(base.map((x) => x.key)), order = { critical: 0, warn: 1, info: 2 };
  return base.concat(apReminderRows().filter((x) => !seen.has(x.key)))
    .sort((a, b) => order[a.tone] - order[b.tone] || String(a.due || "").localeCompare(String(b.due || "")) || a.title.localeCompare(b.title, "fr"));
};

function apMeSelect(attr = "data-ap-me") {
  const me = apMe(), owners = apOwners();
  if (me && !owners.includes(me)) owners.unshift(me);
  return `<label class="inline-filter">Je suis <select ${attr} aria-label="Choisir votre nom pour vos rappels"><option value="">Tout le périmètre</option>${owners.map((o) => `<option value="${esc(o)}" ${o === me ? "selected" : ""}>${esc(o)}</option>`).join("")}</select></label>`;
}
function apReminderStrip(where = "actions") {
  const r = apReminders(), me = r.me;
  if (where === "home" && (!me || !(r.late.length + r.today.length + r.tomorrow.length + r.stale.length))) return "";
  const chip = (n, label, filter, tone) => n ? `<button type="button" class="ap-remind-chip ${tone}" data-ap-remind="${filter}">${n} ${label}</button>` : "";
  const chips = chip(r.late.length, "en retard", "late", "late") + chip(r.today.length, "aujourd’hui", "week", "soon") + chip(r.tomorrow.length, "demain", "week", "") + chip(r.stale.length, "sans nouvelle", "stale", "");
  return `<section class="ap-remind" aria-label="Vos rappels">
    <div class="ap-remind-head"><b>${me ? `Vos rappels · ${esc(me)}` : "Rappels du périmètre"}</b>${apMeSelect()}</div>
    <div class="ap-remind-body">${chips || '<span class="hint">Rien d’urgent : aucune action en retard, à échéance aujourd’hui ou demain, ni sans nouvelle.</span>'}
      ${r.upcoming.length ? `<button type="button" class="btn secondary small" data-ap-ics-mine>Ajouter à l’agenda · ${r.upcoming.length} échéance${r.upcoming.length > 1 ? "s" : ""}</button>` : ""}</div>
    ${me ? "" : '<p class="hint">Choisissez votre nom pour ne voir que vos actions : le choix reste sur cet appareil.</p>'}
  </section>`;
}

/* Fichier agenda (.ics) : un événement par échéance, rappel la veille à 9 h, identifiant stable pour mettre à jour. */
function apIcsText(value) { return String(value || "").replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n"); }
function apIcsFold(line) {
  const enc = new TextEncoder(), parts = [];
  let current = "";
  for (const ch of line) {
    if (enc.encode(current + ch).length > (parts.length ? 74 : 75)) { parts.push(current); current = ch; }
    else current += ch;
  }
  parts.push(current);
  return parts.join("\r\n ");
}
function apIcs(actions) {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z"), link = location.href.split("#")[0] + "#actions";
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//AMCO BIA//Plan d'actions//FR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:BIA · Plan d’actions"];
  for (const a of actions.filter((x) => x.due_date && isOpenAction(x))) {
    const start = a.due_date.replace(/-/g, ""), end = apShiftDay(a.due_date, 1).replace(/-/g, ""), p = apPrioRank(a);
    const desc = [`Pilote : ${a.owner || "À désigner"}`, `Site : ${getSiteName(a.site_id)}`, `Priorité : P${p} · ${a.priority || "Normale"}`, `Statut : ${a.status}`, a.finding ? `Constat : ${a.finding}` : "", apPromised(a) !== a.due_date ? `Date promise au départ : ${shortDate(apPromised(a))}` : "", `Ouvrir le plan d’actions : ${link}`].filter(Boolean).join("\n");
    lines.push("BEGIN:VEVENT", `UID:${a.id}-${a.site_id}@amco-bia`, `DTSTAMP:${stamp}`, `SEQUENCE:${(a.reschedules || []).length}`,
      `DTSTART;VALUE=DATE:${start}`, `DTEND;VALUE=DATE:${end}`, `SUMMARY:${apIcsText(`[BIA] ${a.id} · ${a.title}`)}`, `DESCRIPTION:${apIcsText(desc)}`,
      `CATEGORIES:${apIcsText("Plan d’actions BIA")}`, "TRANSP:TRANSPARENT", `URL:${link}`,
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${apIcsText(`Échéance demain : ${a.title}`)}`, "TRIGGER:-PT15H", "END:VALARM", "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(apIcsFold).join("\r\n") + "\r\n";
}
function apDownloadIcs(actions, name) {
  const list = actions.filter((x) => x.due_date && isOpenAction(x));
  if (!list.length) return toast("Aucune échéance à ajouter à l’agenda.");
  const blob = new Blob([apIcs(list)], { type: "text/calendar;charset=utf-8" }), url = URL.createObjectURL(blob), link = document.createElement("a");
  link.href = url; link.download = name; document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(`${list.length} échéance(s) prête(s) pour l’agenda : ouvrez le fichier pour les ajouter à Outlook, avec un rappel la veille à 9 h.`);
}

/* Intégration : fiche, cloche (le choix « Je suis » est dans Filtres et sur l’accueil). */

const apOpenFicheBase = apOpen;
apOpen = function (id, ask = "") {
  apOpenFicheBase(id, ask);
  const a = data.actions.find((x) => x.id === id), actions = $("modalContent")?.querySelector(".ap-fiche .form-actions");
  if (a && actions && a.due_date && isOpenAction(a)) {
    actions.insertAdjacentHTML("afterbegin", '<button type="button" class="btn secondary" data-ap-ics-one>Ajouter à mon agenda</button>');
    actions.querySelector("[data-ap-ics-one]").onclick = () => apDownloadIcs([a], `${a.id}-echeance.ics`);
  }
};

const apNotificationCenterBase = openNotificationCenter;
openNotificationCenter = function () {
  apNotificationCenterBase();
  const head = $("modalContent")?.querySelector(".notification-head");
  if (head) head.insertAdjacentHTML("afterend", apReminderStrip("center"));
  apBindReminders($("modalContent"), true);
  $("modalContent")?.querySelectorAll("[data-notification-open]").forEach((b) => {
    const action = data.actions.find((x) => x.id === b.dataset.notificationOpen);
    if (action) b.onclick = () => { markNotifications([b.dataset.notificationKey]); closeModal(); state.view = "actions"; render(); apOpen(action.id); renderNotificationButton(); };
  });
};

function apBindReminders(root = document, inCenter = false) {
  if (!root) return;
  root.querySelectorAll("[data-ap-me]").forEach((s) => (s.onchange = () => { apSetMe(s.value); if (s.value) { state.actionOwner = "me"; } else if (state.actionOwner === "me") state.actionOwner = "all"; renderNotificationButton(); if (inCenter) openNotificationCenter(); else render(); }));
  root.querySelectorAll("[data-ap-remind]").forEach((b) => (b.onclick = () => { if (inCenter) closeModal(); state.view = "actions"; state.actionView = "todo"; state.actionGroup = "due"; state.actionFilter = b.dataset.apRemind; state.actionOwner = apMe() ? "me" : "all"; render(); }));
  root.querySelectorAll("[data-ap-ics-mine]").forEach((b) => (b.onclick = () => apDownloadIcs(apReminders().upcoming, `bia-echeances-${today()}.ics`)));
  root.querySelectorAll("[data-ap-ics-view]").forEach((b) => (b.onclick = () => apDownloadIcs(apScopeRows(scoped(data.actions)).filter((a) => a.due_date && daysUntil(a.due_date) >= 0 && a.status !== "Standby"), `bia-plan-actions-${today()}.ics`)));
}
const apOsBindWithReminders = osBind;
osBind = function () { const out = apOsBindWithReminders.apply(this, arguments); if (state.view === "actions" || state.view === "home") apBindReminders(document); return out; };
