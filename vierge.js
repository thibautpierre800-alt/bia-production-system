"use strict";
/*
 * AMCO BIA 8.61 · Application vide à la livraison.
 *
 *  POURQUOI. Jusqu'ici l'application démarrait sur un scénario fictif : six sites, des actions
 *  inventées, des signaux inventés. C'était juste pour montrer et pour apprendre. À partir du moment
 *  où elle est sur le serveur de BIA et qu'on y met les vraies informations, ce scénario devient un
 *  piège : on ne sait plus, en regardant un chiffre, s'il est vrai ou s'il est de démonstration.
 *
 *  CE QUI PART, CE QUI RESTE. Partent : les actions, signaux, problèmes, Gemba, gains, relevés, idées,
 *  audits, projets et le personnel fictifs. Restent : le référentiel — sites, ateliers, zones,
 *  machines, indicateurs, questionnaires — qui est la structure et non du contenu, et les réglages de
 *  l'appareil, dont l'adresse du service de synchronisation : vider ne doit pas obliger à retaper
 *  l'adresse du serveur sur douze tablettes.
 *
 *  TROIS CHEMINS. Un appareil neuf démarre vide. Un appareil qui porte déjà la démonstration se vide
 *  par un bouton, et une sauvegarde est gardée avant. Et les exemples se rechargent, pour une
 *  formation ou une démonstration — à ne pas faire sur un appareil qui porte de vraies saisies.
 */

/* Lu au chargement du fichier, avant que quoi que ce soit n'écrive : l'appareil avait-il déjà des
   données ? `__biaTests` est le drapeau que la suite de tests pose pour garder le scénario de
   formation à six sites, sans quoi une centaine de tests travailleraient sur une application vide. */
const VG_FRESH = (() => {
  try { return !localStorage.getItem(STORAGE_KEY) && !window.__biaTests; } catch { return false; }
})();

function VG_KEEP() { return { sync: (data.settings || {}).sync, device_id: (data.meta || {}).device_id }; }

function vgEmpty(keep) {
  const fresh = osFreshData(false);
  fresh.meta.vide_at = now();
  if (keep && keep.sync) { fresh.settings = fresh.settings || {}; fresh.settings.sync = keep.sync; }
  if (keep && keep.device_id) fresh.meta.device_id = keep.device_id;
  return fresh;
}

function vgWipe() {
  if (!osIsAdmin()) return toast("Seul un administrateur peut vider l’application.");
  const rows = (data.actions || []).length + (data.signals || []).length + (data.gembas || []).length;
  if (!data.meta.demo && rows)
    return toast(`Refusé : cet appareil porte ${rows} saisie(s) réelle(s). Exportez-les d’abord, puis videz.`);
  try { localStorage.setItem(`${STORAGE_KEY}-avant-vidage`, localStorage.getItem(STORAGE_KEY) || ""); } catch { /* place insuffisante : on continue */ }
  const keep = VG_KEEP();
  data = vgEmpty(keep);
  if (!save()) return toast("Vidage impossible : l’enregistrement a échoué.");
  toast("Application vidée. Le référentiel et l’adresse du serveur sont conservés.");
  render();
}

function vgLoadExamples() {
  if (!osIsAdmin()) return toast("Seul un administrateur peut charger les exemples.");
  const rows = (data.actions || []).length + (data.signals || []).length;
  if (!data.meta.demo && rows)
    return toast(`Refusé : cet appareil porte ${rows} saisie(s) réelle(s). Les exemples les écraseraient.`);
  try { localStorage.setItem(`${STORAGE_KEY}-avant-exemples`, localStorage.getItem(STORAGE_KEY) || ""); } catch { /* idem */ }
  const keep = VG_KEEP();
  const demo = osFreshData(true);
  if (keep.sync) { demo.settings = demo.settings || {}; demo.settings.sync = keep.sync; }
  if (keep.device_id) demo.meta.device_id = keep.device_id;
  data = demo;
  if (!save()) return toast("Chargement impossible : l’enregistrement a échoué.");
  toast("Scénario d’exemples chargé. À ne pas synchroniser vers le serveur.");
  render();
}

function vgBlock() {
  if (!osIsAdmin()) return "";
  const demo = !!data.meta.demo;
  const kept = (() => { try { return !!localStorage.getItem(`${STORAGE_KEY}-avant-vidage`); } catch { return false; } })();
  return `<section class="panel section vg-block"><div class="section-title"><h2>Contenu de l’application</h2>
      <span class="badge">${demo ? "Exemples fictifs" : "Saisies réelles"}</span></div>
    <p class="hint">${demo
      ? "Cet appareil porte le scénario de démonstration. Videz-le avant d’y mettre les vraies informations : un chiffre fictif et un chiffre vrai se ressemblent trop."
      : "Cet appareil ne porte que des saisies réelles. Le référentiel — sites, ateliers, zones, machines — n’est pas du contenu : il arrive avec la version et reste en place."}</p>
    <div class="row-actions">
      <button type="button" class="btn secondary" data-vg-wipe>Vider l’application</button>
      <button type="button" class="btn ghost" data-vg-examples>Charger les exemples</button>
      ${kept ? `<button type="button" class="btn ghost" data-vg-before>Télécharger la version avant vidage</button>` : ""}</div>
    <p class="hint">Le vidage garde le référentiel et l’adresse du service de synchronisation, et met de côté une copie de ce qu’il remplace. Il refuse de s’exécuter si l’appareil porte des saisies réelles.</p></section>`;
}

/* ---------- Greffes ---------- */

{
  /* Un appareil neuf démarre vide. Cette greffe est posée avant celle du référentiel, pour que le
     socle soit appliqué après le vidage et non effacé par lui. */
  const baseUpgrade = upgradeData;
  upgradeData = function () {
    const out = baseUpgrade.apply(this, arguments);
    if (!VG_FRESH || !out || !out.meta || !out.meta.demo || typeof osFreshData !== "function") return out;
    try { return vgEmpty(null); } catch (error) { console.warn("Démarrage à vide impossible", error); return out; }
  };

  if (typeof renderAccount === "function") {
    const basePage = renderAccount;
    renderAccount = function () {
      const html = basePage.apply(this, arguments);
      return typeof html === "string" ? `${html}${vgBlock()}` : html;
    };
  }

  const baseBind = bindExperience;
  bindExperience = function () {
    baseBind.apply(this, arguments);
    document.querySelectorAll("[data-vg-wipe]").forEach((b) => (b.onclick = vgWipe));
    document.querySelectorAll("[data-vg-examples]").forEach((b) => (b.onclick = vgLoadExamples));
    document.querySelectorAll("[data-vg-before]").forEach((b) => (b.onclick = () =>
      downloadJsonText(localStorage.getItem(`${STORAGE_KEY}-avant-vidage`) || "", "bia-avant-vidage.json")));
  };
}
