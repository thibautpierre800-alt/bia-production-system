"use strict";
/*
 * AMCO BIA 8.58 · Référentiel commun groupe.
 *
 *  LA QUESTION. « Est-ce que l'AMCO tourne avec des informations communes sur tous les sites ? »
 *  La réponse, avant cette version, était en trois parties :
 *    — le vocabulaire : OUI. Rubriques, étapes de déploiement, marches de maturité, codes d'arrêt,
 *      familles de gains, critères TPM, rôles, liste des sept sites : tout cela est déclaré dans le code
 *      et part avec la version. C'est identique sur tous les appareils par construction.
 *    — l'organisation : NON. Ateliers, zones et machines vivaient dans les données locales, et n'étaient
 *      remplis que d'un libellé de démonstration (« Atelier pilote », « Atelier principal »). Chaque
 *      appareil pouvait donc partir dans sa direction, et surtout personne n'avait la structure réelle.
 *    — les enregistrements : NON, et aucune version ne peut le changer. Actions, signaux, relevés sont
 *      saisis sur un appareil et y restent. Il faut un serveur (voir la demande d'infrastructure).
 *
 *  CE QUE FAIT CE FICHIER. Il règle la deuxième partie. L'organisation réelle des sites est déclarée ici,
 *  dans le code, avec des identifiants calculés à partir des noms : le même atelier porte donc le même
 *  identifiant sur les sept sites, sans serveur et sans synchronisation. Appliqué au chargement.
 *
 *  CE QU'IL NE FAIT PAS. Il n'écrase pas le travail d'un site. Il garantit l'existence et le rattachement
 *  (site, atelier, zone, nom) ; la criticité et le responsable restent locaux dès qu'ils sont renseignés.
 *  Ce qu'un site a ajouté de lui-même n'est jamais supprimé : c'est signalé comme local, et c'est utile —
 *  un atelier que le groupe ne connaît pas est une information, pas une erreur.
 *
 *  POURQUOI AUCUN ÉVÉNEMENT DE SYNCHRO. Le socle arrive avec la version sur chaque appareil, donc il
 *  n'a pas à passer par la file d'attente : il serait compté sept fois le jour où un serveur existera.
 *  L'écriture se fait au point de migration (upgradeData), pas par commitData.
 */

const RF_VERSION = 1;

/* Le socle, par site : [atelier, [[zone, [[machine, criticité], …]], …]].
   Source : « Machines par atelier · Marzin et Sodeplax », relevé des carnets de maintenance et des Gemba
   des 3 et 23 novembre 2026. Un site absent d'ici n'a pas encore déclaré sa structure réelle. */
const RF_ORG = {
  marzin: {
    retire: ["marzin-pilot"],
    ateliers: [
      ["Débit", [
        ["Débit", [
          ["4 faces n° 1", "A"], ["4 faces n° 2", "A"],
          ["Déligneuse multi-lame", "A"], ["Déligneuse multi-lame Flexirip", "A"],
          ["Moulurière n° 1", "A"], ["Moulurière n° 2", "A"],
          ["Dégauchisseuse", "B"], ["Scie à ruban n° 1", "B"], ["Scie à ruban n° 2", "B"],
          ["Scie à poutre Weining", "A"], ["Tronçonneuse", "B"], ["Raboteuse Casadei", "B"],
        ]],
      ]],
      ["Usinage", [
        ["Tenonnage", [
          ["Tenonneuse double", "A"], ["Tenonneuse simple n° 1", "B"], ["Tenonneuse simple n° 2", "B"],
          ["Mortaiseuse", "B"], ["Cadreuse ACMA", "B"],
        ]],
        ["Entaillage", [
          ["Entailleuse", "A"], ["Entailleuse Parveau", "A"], ["Visseuse automatique", "B"],
        ]],
        ["Usinage CN", [
          ["Usinage Masterwood", "A"], ["Toupie Chambon n° 1", "B"], ["Toupie Chambon n° 2", "B"],
          ["Toupie Utis", "B"], ["Scie circulaire à format", "B"], ["Scie radiale", "C"], ["Perceuse", "C"],
        ]],
      ]],
      ["Montage", [
        ["Cadrage montage", [["Cadrage montage", "B"]]],
        ["Montage", [["Presse", "B"], ["Poste de montage huisserie", "C"]]],
      ]],
      ["Finition", [
        ["Finition", [["Ponceuse", "C"], ["Poste de rebouchage", "C"]]],
      ]],
    ],
  },
  sodeplax: {
    adopt: { "Atelier principal": "sodeplax-main" },
    ateliers: [
      ["Atelier principal", [
        ["Enrobage", [["Enrobeuse 1", "A"], ["Enrobeuse 2", "A"]]],
        ["Primaire", [["Poste primaire", "B"]]],
        ["Décor", [["Cellule de fin de décor", "A"]]],
        ["Contrôle", [["Poste de contrôle colle et primaire", "C"]]],
        ["Profilés", [["Zone de tri des profilés", "C"]]],
        ["Utilités", [["Chaudière", "B"]]],
      ]],
    ],
  },
};

const RF_KEYS = [["workshops", "Ateliers"], ["zones", "Zones"], ["machines", "Machines"]];
/* Ce que le socle garantit à chaque chargement : l'existence et le rattachement. Le reste reste local. */
const RF_OWNED = ["site_id", "workshop_id", "zone_id", "name"];

/* Un identifiant calculé à partir du nom : le même sur tous les appareils, sans serveur. */
function rfSlug(value) {
  return String(value || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[°ºª]/g, "")
    .toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
function rfAtlId(site, name) { return `ATL-${rfSlug(site)}-${rfSlug(name)}`; }
function rfZonId(site, name) { return `ZONE-${rfSlug(site)}-${rfSlug(name)}`; }
function rfMacId(site, name) { return `MAC-${rfSlug(site)}-${rfSlug(name)}`; }

function rfSocle() {
  const workshops = [], zones = [], machines = [];
  for (const [siteId, org] of Object.entries(RF_ORG))
    for (const [atelier, zoneList] of org.ateliers) {
      const wid = (org.adopt || {})[atelier] || rfAtlId(siteId, atelier);
      workshops.push({ id: wid, site_id: siteId, name: atelier });
      for (const [zone, macs] of zoneList) {
        const zid = rfZonId(siteId, zone);
        zones.push({ id: zid, site_id: siteId, workshop_id: wid, name: zone });
        for (const [machine, crit] of macs)
          machines.push({ id: rfMacId(siteId, machine), site_id: siteId, zone_id: zid, name: machine, criticality: crit });
      }
    }
  return { workshops, zones, machines };
}

let rfDirty = false;
/* Interrupteur : quand l'organisation réelle est gérée à la main (ou supprimée), le socle n'est plus réinjecté.
   `settings.rf_off` le porte dans les données ; `rfSkip` le porte le temps d'un vidage ou d'une reconstruction. */
let rfSkip = false;

function rfApply(target) {
  if (!target || typeof target !== "object") return target;
  if (rfSkip || (target.settings && target.settings.rf_off)) return target;
  const socle = rfSocle(), stamp = typeof now === "function" ? now() : new Date().toISOString();
  let changed = false;
  for (const [key] of RF_KEYS) {
    if (!Array.isArray(target[key])) target[key] = [];
    for (const row of socle[key]) {
      const old = target[key].find((x) => x && x.id === row.id);
      if (!old) {
        target[key].push({ ...row, ...(key === "machines" ? { cil: [] } : {}), rf: RF_VERSION, created_at: stamp });
        changed = true;
        continue;
      }
      for (const field of RF_OWNED)
        if (field in row && old[field] !== row[field]) { old[field] = row[field]; changed = true; }
      if (old.rf !== RF_VERSION) { old.rf = RF_VERSION; changed = true; }
      if (old.archived_at) { delete old.archived_at; changed = true; }
      if (key === "machines" && !Array.isArray(old.cil)) { old.cil = []; changed = true; }
    }
  }
  /* L'atelier de démonstration d'un site qui a déclaré sa structure réelle sort des écrans.
     Il est archivé, pas supprimé : ce qui le citait continue de se résoudre. */
  for (const org of Object.values(RF_ORG))
    for (const id of org.retire || []) {
      const w = target.workshops.find((x) => x && x.id === id);
      if (w && !w.archived_at) { w.archived_at = stamp; w.rf_retired = RF_VERSION; changed = true; }
    }
  if (!target.meta || typeof target.meta !== "object") target.meta = {};
  if (changed || target.meta.referentiel !== RF_VERSION) { target.meta.referentiel = RF_VERSION; rfDirty = true; }
  return target;
}

/* ---------- Ce qui est commun, ce qui est local ---------- */

function rfDrift() {
  const socle = rfSocle();
  return RF_KEYS.map(([key, label]) => {
    const ids = new Set(socle[key].map((r) => r.id));
    const rows = (data[key] || []).filter((r) => r && !r.archived_at && (typeof allowedSite !== "function" || allowedSite(r.site_id)));
    return { key, label, expected: socle[key].filter((r) => typeof allowedSite !== "function" || allowedSite(r.site_id)).length,
      common: rows.filter((r) => ids.has(r.id)).length, local: rows.filter((r) => !ids.has(r.id)) };
  });
}
function rfUndeclared() {
  return (typeof OPERATIONAL_SITES !== "undefined" ? OPERATIONAL_SITES : []).filter((s) => !RF_ORG[s.id] && (typeof allowedSite !== "function" || allowedSite(s.id)));
}

function rfBlock() {
  const rows = rfDrift(), missing = rfUndeclared(), localTotal = rows.reduce((n, r) => n + r.local.length, 0);
  const lines = rows.map((r) => `<tr><td>${esc(r.label)}</td><td class="num">${r.common} / ${r.expected}</td>
    <td class="num${r.local.length ? " rf-local" : ""}">${r.local.length}</td>
    <td>${r.local.length ? esc(r.local.slice(0, 4).map((x) => x.name || x.id).join(", ")) + (r.local.length > 4 ? ` et ${r.local.length - 4} autre(s)` : "") : "—"}</td></tr>`).join("");
  return `<section class="panel section rf-block"><div class="section-title"><h2>Référentiel commun groupe</h2><span class="badge">v${RF_VERSION}</span></div>
    <p class="hint">L’organisation réelle des sites est déclarée dans l’application et part avec la version ${esc(typeof APP_VERSION === "string" ? APP_VERSION : "")}. Le même atelier porte le même identifiant sur les sept sites, sans serveur.</p>
    <div class="table-wrap"><table class="data-table"><thead><tr><th>Élément</th><th class="num">Du groupe</th><th class="num">Ajouté ici</th><th>Lesquels</th></tr></thead><tbody>${lines}</tbody></table></div>
    <p class="hint">${localTotal ? `${localTotal} élément(s) existent sur cet appareil sans être au référentiel groupe. Ce n’est pas une erreur : c’est ce qu’il reste à faire remonter pour que les sept sites parlent la même langue.` : "Aucun écart : cet appareil ne connaît que le référentiel groupe."}</p>
    ${missing.length ? `<p class="hint rf-warn"><b>Structure réelle encore à déclarer :</b> ${esc(missing.map((s) => s.name).join(", "))}. Ces sites n'ont qu’un atelier de démonstration. Tant qu’ils ne sont pas déclarés, leurs relevés ne se comparent à rien.</p>` : ""}
    <p class="hint rf-warn"><b>Ce qui n’est pas commun :</b> les enregistrements. Actions, signaux, relevés, points hebdomadaires sont saisis sur un appareil et restent sur cet appareil. Aucune version de l’application ne peut changer cela : il faut une base de données partagée.</p></section>`;
}

/* ---------- Greffes ---------- */

{
  const baseUpgrade = upgradeData;
  upgradeData = function () { return rfApply(baseUpgrade.apply(this, arguments)); };

  /* Le scénario de démonstration reconstruit le jeu de données après la migration : le socle
     doit l'accompagner, sinon il est effacé au premier chargement qui actualise la démo. */
  const baseFresh = osFreshData;
  osFreshData = function () { return rfApply(baseFresh.apply(this, arguments)); };

  /* Au point de migration, `data` n'est pas encore affecté : on enregistre juste après, dans osInit. */
  const baseInit = osInit;
  osInit = function () {
    const out = baseInit.apply(this, arguments);
    if (rfDirty) { rfDirty = false; try { save(); } catch (error) { console.warn("Référentiel non enregistré", error); } }
    return out;
  };

  if (typeof pmPage === "function") {
    const basePage = pmPage;
    pmPage = function () {
      const html = basePage.apply(this, arguments);
      if (typeof pmTab !== "function" || pmTab() !== "workshops" || typeof html !== "string") return html;
      return html.replace('<div class="pm-body">', `<div class="pm-body">${rfBlock()}`);
    };
  }
}
