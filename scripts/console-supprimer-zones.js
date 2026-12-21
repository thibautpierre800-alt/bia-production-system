/*
 * AMCO BIA · Console · Supprimer les ateliers et les zones, garder les noms d'usine.
 *
 * À COLLER dans la console du navigateur, sur l'application ouverte (profil Responsable Lean Groupe).
 * Ne contient aucune donnée : elle agit uniquement sur ce que l'appareil contient.
 *
 * Ce que fait le script :
 *  1. refuse de partir si l'application n'est pas en version 8.68.2 ou plus (sinon le référentiel
 *     groupe réinjecterait les zones à la prochaine ouverture) ;
 *  2. télécharge une sauvegarde complète AVANT de toucher à quoi que ce soit, et en garde une copie dans l'appareil ;
 *  3. annonce ce qui va disparaître et demande confirmation ;
 *  4. supprime les ateliers et les zones, détache ce qui les citait (actions, observations, relevés…),
 *     conserve les sites et, par défaut, les machines ;
 *  5. coupe le référentiel automatique, vérifie la cohérence et, au moindre doute, remet tout comme avant.
 */
(() => {
  const SUPPRIMER_MACHINES = false; // true : supprime aussi les machines (et perd ce qui y est rattaché : TPM, arrêts…)

  if (typeof data === "undefined" || typeof osIsAdmin !== "function" || typeof rfSkip === "undefined")
    return alert("Cette version de l'application ne permet pas la suppression durable des zones. Installe d'abord la 8.68.2, puis recommence.");
  if (!osIsAdmin()) return alert("Connecte-toi en Responsable Lean Groupe, puis recommence.");

  const jour = new Date().toISOString().slice(0, 10);
  const avant = JSON.stringify(data);
  try {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([avant], { type: "application/json" }));
    a.download = `bia-avant-suppression-zones-${jour}.json`;
    a.click();
  } catch (e) { console.warn("Téléchargement impossible, copie locale seulement", e); }
  try { localStorage.setItem(`${STORAGE_KEY}-avant-suppression-zones`, avant); } catch (e) { console.warn(e); }

  const ateliers = (data.workshops || []).length, zones = (data.zones || []).length, machines = (data.machines || []).length;
  const sites = (data.sites || []).filter((s) => s && s.kind !== "group").length;
  if (!confirm(
    `Sauvegarde téléchargée.\n\nVont être supprimés : ${ateliers} atelier(s) et ${zones} zone(s).\n` +
    (SUPPRIMER_MACHINES ? `${machines} machine(s) seront aussi supprimée(s).\n` : `${machines} machine(s) sont conservées (détachées de leur zone).\n`) +
    `Les ${sites} site(s) restent. Les actions, observations et relevés restent aussi, sans atelier ni zone.\n\nContinuer ?`
  )) return;

  const idsAtelier = new Set((data.workshops || []).map((x) => x.id)), idsZone = new Set((data.zones || []).map((x) => x.id));
  const problemesAvant = typeof osIntegrity === "function" ? osIntegrity(data).length : 0;
  let liens = 0;
  for (const [cle, lignes] of Object.entries(data)) {
    if (!Array.isArray(lignes) || cle === "workshops" || cle === "zones") continue;
    for (const r of lignes) {
      if (!r || typeof r !== "object") continue;
      if (r.zone_id && idsZone.has(r.zone_id)) { r.zone_id = null; liens++; }
      if (r.workshop_id && idsAtelier.has(r.workshop_id)) { r.workshop_id = null; liens++; }
    }
  }
  data.workshops = [];
  data.zones = [];
  if (SUPPRIMER_MACHINES) data.machines = [];
  data.settings = data.settings || {};
  data.settings.rf_off = true;
  try { if (state) { state.workshop = null; state.zone = null; } } catch (e) { /* sans importance */ }

  const problemesApres = typeof osIntegrity === "function" ? osIntegrity(data).length : 0;
  if (problemesApres > problemesAvant || !save()) {
    data = JSON.parse(avant);
    return alert("Annulé : la cohérence des données n'aurait pas été garantie. Rien n'a été modifié (la sauvegarde reste téléchargée).");
  }
  alert(`Terminé : ${ateliers} atelier(s) et ${zones} zone(s) supprimés, ${liens} lien(s) détaché(s). Rafraîchis la page (F5) pour repartir propre.`);
  render();
})();
