/*
 * AMCO BIA · Console · Supprimer les machines restées dans le TPM.
 *
 * À COLLER dans la console du navigateur, sur l'application ouverte (profil Responsable Lean Groupe).
 * Ne contient aucune donnée : elle agit uniquement sur ce que l'appareil contient.
 *
 * Par défaut (TOUTES = false), elle ne supprime que les machines SANS zone : ce sont les restes de l'ancien
 * référentiel, détachés de leur zone quand les zones ont été supprimées. Les machines importées avec une zone restent.
 * Avec TOUTES = true, elle supprime toutes les machines de tous les sites.
 *
 * Pour chaque machine supprimée, elle retire aussi ce qui lui est rattaché dans le TPM (étiquettes, tournées CIL,
 * pannes) et détache les lignes de micro-arrêts qui la citaient. Une sauvegarde complète est téléchargée avant,
 * le contrôle de cohérence est refait après, et tout est remis comme avant au moindre doute.
 */
(() => {
  const TOUTES = false; // true : toutes les machines, y compris celles qui ont une zone

  if (typeof data === "undefined" || typeof osIsAdmin !== "function" || typeof rfSkip === "undefined")
    return alert("Cette version de l'application est trop ancienne. Installe d'abord la 8.68.2, puis recommence.");
  if (!osIsAdmin()) return alert("Connecte-toi en Responsable Lean Groupe, puis recommence.");

  const idsZone = new Set((data.zones || []).map((z) => z.id));
  const cibles = (data.machines || []).filter((m) => m && (TOUTES || !m.zone_id || !idsZone.has(m.zone_id)));
  const restantes = (data.machines || []).length - cibles.length;
  if (!cibles.length) return alert("Aucune machine à supprimer avec ce réglage.");
  const ids = new Set(cibles.map((m) => m.id));

  const parSite = {};
  cibles.forEach((m) => { parSite[m.site_id] = (parSite[m.site_id] || 0) + 1; });
  const dep = (cle) => (Array.isArray(data[cle]) ? data[cle].filter((r) => r && ids.has(r.machine_id)).length : 0);
  const nbTags = dep("tpmTags"), nbRuns = dep("cilRuns"), nbPannes = dep("breakdowns");
  console.table(cibles.map((m) => ({ site: m.site_id, machine: m.name, zone: m.zone_id || "—", criticite: m.criticality })));

  const jour = new Date().toISOString().slice(0, 10);
  const avant = JSON.stringify(data);
  try {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([avant], { type: "application/json" }));
    a.download = `bia-avant-suppression-machines-${jour}.json`;
    a.click();
  } catch (e) { console.warn("Téléchargement impossible, copie locale seulement", e); }
  try { localStorage.setItem(`${STORAGE_KEY}-avant-suppression-machines`, avant); } catch (e) { console.warn(e); }

  if (!confirm(
    `Sauvegarde téléchargée.\n\nVont être supprimées : ${cibles.length} machine(s) (${Object.entries(parSite).map(([s, n]) => `${s} : ${n}`).join(", ")}).\n` +
    `Avec elles : ${nbTags} étiquette(s), ${nbRuns} tournée(s) CIL, ${nbPannes} panne(s).\n` +
    `${restantes} machine(s) restent.\nLa liste détaillée est dans la console.\n\nContinuer ?`
  )) return;

  let detaches = 0;
  for (const cle of ["tpmTags", "cilRuns", "breakdowns"])
    if (Array.isArray(data[cle])) data[cle] = data[cle].filter((r) => !(r && ids.has(r.machine_id)));
  if (Array.isArray(data.mlLines)) data.mlLines.forEach((l) => { if (l && ids.has(l.machine_id)) { l.machine_id = null; detaches++; } });
  data.machines = data.machines.filter((m) => !ids.has(m.id));
  data.settings = data.settings || {};
  data.settings.rf_off = true; // sinon le référentiel groupe les réinjecterait à la prochaine ouverture

  if (!save()) {
    data = JSON.parse(avant);
    return alert("Annulé : l'enregistrement a échoué. Rien n'a été modifié (la sauvegarde reste téléchargée).");
  }
  alert(`Terminé : ${cibles.length} machine(s) supprimée(s), ${nbTags + nbRuns + nbPannes} enregistrement(s) TPM retiré(s), ${detaches} ligne(s) de micro-arrêts détachée(s). Rafraîchis la page (F5).`);
  render();
})();
