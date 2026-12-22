# Changelog

## 8.71.0

### Annuler une action sans la supprimer, et corriger le plan d'origine à la main

- Cause : le plan d'actions n'avait ni statut « annulée » ni bouton de suppression. Clôturer exigeait une preuve d'efficacité,
  absurde pour une action abandonnée, et le contournement (Standby) laissait la ligne dans les listes.
- Fiche action › « Annuler l'action » : un motif obligatoire, l'action sort des listes, des retards et des compteurs, mais reste
  dans la sauvegarde (archivée) avec le motif, la date et l'auteur, et une ligne dans son historique.
- Bouton « Annulées (N) » dans l'en-tête du plan : la liste avec les motifs, et « Rétablir » en un clic.
- Fiche action › « Modifier N°, machine / zone, chiffre, avec » : les champs ajoutés en 8.70.0 se corrigent à la main ; un champ vidé est retiré.
- La charge par pilote de la journée ne compte plus les actions annulées.
- Lecture seule : ni annulation ni modification. Aucune donnée de site dans les tests.

## 8.70.0

### Importer les plans de site en une fois, sans les remettre d'équerre à la main

- Cause : l'AMCO n'avait ni champ pour le N° d'une action, ni pour la machine ou la zone, ni pour le chiffre ; l'échéance ne
  lisait que des dates ; un pilote ne pouvait être qu'un nom. Après import d'un plan de site, tout cela était noyé dans la
  description, aucune échéance en semaine n'était lue et « A + B » comptait comme un pilote à part.
- Nouveaux champs de l'action : N° (`ref`), machine ou zone (`zone`), chiffre (`figure`), en appui (`support`), pilote d'origine, échéance d'origine. Ils
  s'affichent dans la ligne (N°, zone), dans un bloc « plan d'origine » de la fiche, et se cherchent comme le reste.
- Nouveau regroupement « Machine / zone » dans le plan d'actions. « Mes actions » inclut les actions où l'on est en appui.
- Échéance : une date, un numéro de semaine (S48, S47-S50, S3 (janv. 2027)) ou « 1er déc. » sont lus. Une semaine devient le
  vendredi de la semaine ISO. Le texte libre (« 6 mois », « à définir », « attente retour… ») ne devient jamais une date :
  il reste sur la fiche. L'import annonce ce qu'il a converti.
- Pilote : « A + B », « A, B », « A / B », « A (proposé), avec C » : le premier nom pilote, les autres sont en appui, le texte
  d'origine est gardé. L'import l'annonce.
- Colonnes d'import ajoutées : zone (ou machine, groupe, poste), ref/n°, chiffre. Le N° et le chiffre ne sont plus recopiés dans la description.
- Aucune donnée de site dans le dépôt : les tests utilisent des lignes inventées.

## 8.69.1

### Importer les plans de site tels qu'ils sont, et ne plus présenter une hypothèse comme un ROI

- Cause : l'import du plan d'actions ne lisait ni l'export « Copier pour Excel » des plans de site (tabulation, guillemets,
  retours à la ligne), ni leurs colonnes (« Sujet », « État », « Action proposée »…), et il aurait ramené les priorités P1
  à Normale. Les actions de sécurité des plans importés auraient perdu leur priorité.
- L'import lit maintenant la tabulation, le point-virgule et la virgule, les champs entre guillemets et les retours à la ligne dans une cellule.
- Colonnes reconnues en plus : sujet, état, n°, action proposée, commentaire / preuve, chiffre, lien (rangés dans la description, rien n'est perdu).
- Priorités P1 à P3 = Critique, Haute, Normale ; P4 devient Normale et l'import l'annonce. « À arbitrer » = Ouverte.
- Familles d'un plan de site rangées dans celles de l'application, et annoncées dans le compte rendu d'import ; un libellé qui contient
  « sécurité » reste en Sécurité.
- Le site n'est plus choisi en silence : sans colonne « site », un sélecteur permet de le choisir (obligatoire depuis la vue Groupe).
- Colonnes facultatives de priorisation : cout, gain_an (ou « nc » si non chiffrable), heures_an, difficulte, fiabilite. Une valeur invalide est
  signalée et ignorée, rien n'est inventé.
- Priorisation : fiabilité du gain (Mesuré, Calculé, Hypothèse). Tant que le gain n'est ni mesuré ni calculé, la pastille porte « indicatif »
  (contour pointillé) : un ordre de grandeur n'est pas un ROI.
- Priorisation : « gain non chiffrable » pour les actions sans gain en euros (sécurité, qualité, visibilité). Elles ne sont plus réclamées
  dans « À compléter » et se rangent dans une ligne propre de la matrice, par difficulté.
- Priorisation : gain en heures gagnées par an, valorisé au taux horaire du site. Les taux se saisissent dans Plan d'actions › Priorités ;
  aucun taux n'est écrit dans le code, et un site ne prend jamais le taux d'un autre.
- Tests : `tests/import-plans.test.cjs` (11 tests), `tests/priorisation.test.cjs` (9 tests).

## 8.69.0

### Prioriser les actions : retour sur investissement et matrice gain/difficulté

- Sur la fiche d'une action, un bloc « Priorisation » : gain annuel estimé (€ par an) et difficulté (facile, moyenne, difficile).
  Le coût est celui du bloc « Coût » déjà existant (0 si l'action ne coûte rien).
- Retour en mois = coût ÷ (gain annuel ÷ 12). Pastille avec symbole et texte, pas seulement la couleur :
  ✓ vert sous 6 mois, ~ orange de 6 à 12 mois, ! rouge au-delà. Elle s'affiche sur la fiche et dans chaque ligne du plan d'actions.
- Un gain déclaré pour l'action dans Voir › Gains passe avant l'estimation (jamais compté deux fois) ; un gain ponctuel donne un bilan, pas un retour en mois.
- Nouvelle vue Agir › Plan d'actions › « Priorités » : matrice gain élevé/faible × difficulté (seuil réglable, médiane par défaut),
  classement par retour, liste « À compléter » pour les actions sans gain ou sans difficulté.
- La sécurité est mise à part : une action de la famille « Sécurité » se traite quel que soit son retour, elle n'entre pas dans la matrice.
- Lecture seule respectée : les profils sans droit d'écriture voient le résultat sans pouvoir saisir ni régler le seuil.
- Nouveaux champs d'action `prio_gain`, `prio_diff` et réglage `prio_gain_seuil`, tous facultatifs. Aucune donnée existante n'est modifiée.
- Tests : `tests/priorisation.test.cjs` (9 tests).

## 8.68.2

### Un vidage n'emporte plus les comptes ni les profils

- Cause : « Vider l'application » ne gardait que le référentiel et l'adresse du service de synchronisation.
  Les comptes et les profils créés par l'administration étaient effacés, et l'application s'ouvrait alors à tout le monde.
- Le vidage et le chargement des exemples conservent maintenant les comptes (avec leur mot de passe) et
  les profils. Ouvrir une session reste obligatoire après un vidage.
- Même règle pour « Créer un espace de saisie vide » et « Repartir de l'exemple Marzin » (Paramètres) : comptes, profils,
  adresse du service et identité de l'appareil sont conservés. Leur copie `-before-demo` reste récupérable par « Revenir à mes données ».
- Le vidage demande de taper VIDER, et rappelle ce qui reste.
- Une copie d'avant vidage n'écrase plus la précédente : un second vidage met la première en réserve
  (bouton « Télécharger la version d'avant le vidage précédent »).
- Récupérer un vidage fait avec la 8.68.1 ou avant : Compte → « Télécharger la version avant vidage », puis
  « Restaurer une sauvegarde » avec ce fichier.

### Supprimer durablement ateliers et zones

- Le référentiel commun groupe réinjectait les ateliers, zones et machines à chaque ouverture : supprimer des zones
  à la main ne tenait pas. Un interrupteur `settings.rf_off` coupe désormais cette réinjection ; il survit au vidage
  et à « Créer un espace de saisie vide ».
- `scripts/console-supprimer-zones.js` (aucune donnée, à coller dans la console) : sauvegarde téléchargée d'abord, confirmation chiffrée,
  suppression des ateliers et zones, liens détachés (actions, observations, relevés), sites et machines conservés,
  contrôle de cohérence avec retour arrière automatique.
- `scripts/console-supprimer-machines.js` (aucune donnée, à coller dans la console) : retire les machines restées sans zone (ou toutes),
  avec leurs étiquettes, tournées CIL et pannes TPM ; sauvegarde téléchargée d'abord, confirmation chiffrée, retour arrière.

## 8.68.1

### Des profils que tu paramètres toi-même

- Dans **Compte → Profils**, le Responsable Lean crée ses propres profils en plus des cinq d'origine :
  nom, périmètre (tout le Groupe, un seul site ou un atelier), lecture seule ou modification, et pages
  visibles une par une. On peut partir d'un profil existant et ajuster.
- Un profil créé apparaît tout de suite dans la création de comptes et s'applique comme les autres :
  menus, périmètre de site, lecture seule.
- Les profils voyagent avec les autres données par la synchronisation.
- Garde-fous : nom unique ; un profil attribué à un compte actif ne peut pas être supprimé ; un profil
  personnalisé n'est jamais administrateur (Paramètres, Connecteurs, comptes et profils restent
  réservés au Responsable Lean) ; si un compte arrive sur un poste avant son profil, la connexion est
  refusée au lieu de retomber sur Responsable Lean.
- Limite : les droits portent sur les pages visibles, le périmètre de site et la lecture seule. Il n'y a
  pas de droit fin par fonction à l'intérieur d'une page.

## 8.68.0

### Un compte par personne : identifiant, mot de passe, profil et site

Jusqu'ici on changeait de profil d'un clic, avec deux codes à quatre chiffres écrits dans le code public.
Maintenant que les sites partagent leurs données, il faut savoir qui est devant l'écran.

- Nouveau fichier `comptes.js`. Dans **Compte → Comptes utilisateurs**, le Responsable Lean crée des
  comptes : nom, identifiant, mot de passe provisoire, profil, site et, pour un chef d'équipe ou un
  opérateur, atelier. Le profil donne les droits, le site fixe ce que la personne voit : « chaque site
  voit le sien, le Groupe voit tout ».
- Tant qu'aucun compte n'existe, l'application s'ouvre comme avant. Le premier compte doit être
  Responsable Lean ; dès qu'il existe, la connexion devient obligatoire, y compris sur les autres
  appareils quand les comptes leur arrivent par la synchronisation.
- Mot de passe : jamais conservé, seulement son empreinte (PBKDF2-SHA-256, sel propre à chaque compte,
  150 000 itérations), rangée de façon à ne jamais apparaître dans le journal d'activité. 8 caractères
  minimum (6 pour chef d'équipe et opérateur). Après 5 échecs, 60 secondes d'attente. Message d'erreur
  identique que l'identifiant existe ou non.
- Session de 14 jours sur l'appareil. Une réinitialisation du mot de passe, une désactivation ou une
  suppression du compte coupe toutes les sessions ouvertes.
- Chacun change son mot de passe depuis Compte. Un mot de passe provisoire impose d'en choisir un nouveau
  à la première connexion. Le DG, en lecture seule, peut changer le sien et rien d'autre.
- Garde-fous : le dernier administrateur actif ne peut être ni rétrogradé ni désactivé (y compris par le
  formulaire général des utilisateurs) ; on ne désactive pas son propre compte.
- Le sélecteur de profil de l'en-tête est masqué une fois connecté : le profil vient du compte.

**Limites à connaître** (« comptes simples »). Le mot de passe est vérifié dans le navigateur et les
données restent copiées dans chaque navigateur : quelqu'un qui maîtrise les outils de développement peut
contourner l'écran de connexion et lire les données des autres sites. C'est une barrière d'usage, pas une
protection forte. Les empreintes voyagent avec les autres données par la synchronisation. Une protection
forte demanderait que le service de synchronisation vérifie lui-même les comptes et ne distribue à chacun
que son périmètre.

## 8.67.0

### Les sites se voient enfin entre eux : le service de synchronisation

Jusqu'ici, une saisie faite à Marzin restait à Marzin : chaque poste gardait ses données dans son propre
navigateur, sans qu'aucun autre appareil ne les voie — y compris toi, sur un autre poste que celui où tu
avais saisi. C'était un manque de fond, pas un détail.

- Nouveau fichier `sync-server.js` : un petit service, sans aucune dépendance à installer (`npm install`
  non nécessaire), à faire tourner en continu sur le serveur BIA à côté du site. Il reçoit les écritures
  de chaque appareil et les restitue aux autres.
- Le protocole côté application existait déjà (`synchro.js`) mais n'avait jamais de service en face : il
  est maintenant opérationnel de bout en bout, testé avec deux appareils simulés qui créent et modifient
  la même action et se la transmettent dans les deux sens.
- Réglage dans Compte → « Partage des données entre les sites » : adresse du service, jeton partagé, nom
  de l'appareil, puis activer l'envoi/réception automatique (toutes les minutes).
- Règle de conflit : la modification la plus récente gagne, sauf si l'appareil a lui-même une
  modification non encore envoyée sur le même enregistrement — dans ce cas la version locale est gardée
  et le conflit est visible à l'écran, jamais effacé en silence.
- À déployer avec Samir : voir `DEPLOY-SYNC.md` pour la marche à suivre (lancement du service, réglage
  du jeton, relais IIS recommandé pour éviter un souci de Content-Security-Policy).

## 8.66.0

### Le panneau TOP 5 de Marzin suit le panneau imprimé (V11)

Le panneau papier a changé depuis la dernière mise à jour de l'appli (nouvelle version imprimée en 150×120 cm) : SAV détaillé par service plutôt qu'en deux pôles, trois machines phares suivies en TRS, chiffre d'affaires comparé au même mois de l'année dernière, un tableau de production prévisionnelle sur 3 semaines, une photo NC. Ce sont maintenant exactement les mêmes champs, dans le même ordre, dans Voir › TOP 5 :

- **Qualité** : SAV par service (Débit, Assemblage, Entaillage, Montage, Bureau, Expédition) au lieu de « NC par pôle » et « SAV (nombre vs €) ».
- **Coût** : TRS Top 1 / Top 2 / Top 3 (informatif — le TRS du site reste suivi dans Observer › TRS), CA réalisé (cumul du mois) et CA du même mois l'an dernier, au lieu d'un CA hebdomadaire et de trois champs de texte libre.
- **Production** : un nouveau tableau (Huisseries, Châssis, Portes, Châssis non vitrés, Paris porte) pour les trois semaines à venir, exactement comme sur le panneau.
- **Photo NC** : un vrai bouton pour joindre une photo au report, là où le champ existait dans les données mais sans moyen de l'alimenter.

Le panneau de Marzin déjà en place a été mis à jour automatiquement dès ce chargement ; les semaines déjà reportées restent telles quelles, seules les nouvelles cases (vides) apparaissent pour la suite. S'il n'existait pas encore (site réel, sans scénario de démonstration), il est maintenant créé, vide, prêt à être rempli à la main — en attendant que SEQUOIA l'alimente directement.

L'indicateur de pilotage « Non-conformités de la semaine » n'a plus de nouvelle valeur à partir du panneau (il n'a plus de ligne dédiée sur le papier, remplacé par le SAV détaillé) ; il reste visible avec son historique, mais peut être archivé depuis Paramètres › Indicateurs si vous ne vous en servez plus par ailleurs.

## 8.65.0

### Un code pour les profils Responsable Lean et Directeur de site

Le sélecteur de profil (Périmètre → Profil démo) laissait n'importe qui, avec le même lien, passer en un clic sur n'importe quel profil — y compris Responsable Lean, qui a accès à Paramètres et aux imports. Il n'y a toujours pas de vrai compte ni de mot de passe dans cette appli (pas de serveur), donc ça reste une protection raisonnable, pas un verrou de sécurité : le code est écrit dans le code source, public sur le dépôt GitHub, donc visible par quiconque irait le chercher dans les fichiers de l'appli.

Passer sur **Responsable Lean** ou **Directeur de site** demande maintenant un code à quatre chiffres. Une fois entré correctement sur un appareil, ce profil ne redemande plus le code sur cet appareil ; DG, Chef d'équipe et Opérateur restent libres, sans code.

C'est un code par profil, pas par personne : Loïs et Lionel partageraient le même code s'ils utilisaient tous les deux le profil Directeur. Un code individuel par personne demanderait de gérer une vraie identification (qui est connecté, pas seulement quel profil est actif), ce que l'appli ne fait pas aujourd'hui.

## 8.64.1

### L'import exigeait une colonne facultative, même vide

Signalé par Pierre : en important `1-ateliers-a-importer.csv` (colonnes `name;site_id;owner`), l'écran refusait avec « Colonne(s) manquante(s) : owner », alors que la colonne existait et que le responsable n'est justement pas obligatoire pour un atelier. La vérification des colonnes manquantes regardait tous les champs du schéma, y compris les facultatifs — un fichier qui n'avait tout simplement pas cette colonne (par exemple après un allègement dans un tableur) se faisait rejeter en bloc, pour un champ que l'import laisse déjà vide sans problème quand la colonne est présente mais vide.

Seuls les champs marqués obligatoires bloquent désormais l'import s'ils manquent ; une colonne facultative absente du fichier est traitée comme vide pour chaque ligne, exactement comme si elle était présente mais non remplie. Ça concerne les quatre écrans d'import (ateliers, zones, personnes, indicateurs) et le nouvel import de machines.

## 8.64.0

### Les machines s'importent aussi d'un coup, comme les ateliers et les zones

L'import en masse ajouté en 8.63.0 couvrait le plan d'actions, les ateliers, les zones, les personnes et les indicateurs — mais pas les machines. Il n'existait alors que deux façons de peupler `data.machines` : les déclarer dans le code commun du groupe (`referentiel.js`, réservé aux données déjà partagées par tous les sites), ou les ajouter une par une depuis l'écran TPM. Pour un site qui a 30 ou 40 machines à déclarer d'un coup, aucune des deux ne convient.

Un nouveau bouton « Importer des machines », à côté de « Importer des ateliers » et « Importer des zones » (Paramètres → Ateliers), ouvre le même import générique que les autres écrans : nom de la machine, site, atelier et zone reconnus par leur nom, criticité (A, B ou C). Les machines importées rejoignent directement l'écran TPM (Observer → TPM) avec leurs étiquettes, leur tournée CIL et leur suivi de pannes — pas l'écran Paramètres, qui ne montre que les ateliers et les zones ; un rappel a été ajouté à cet écran pour éviter la confusion.

Même principe que les imports précédents : tout se passe dans le navigateur, rien n'est envoyé ailleurs qu'à l'application elle-même, et aucune donnée d'exemple ou de site réel n'a été ajoutée au code.

## 8.63.0

### Importer d'un coup plutôt que saisir ligne par ligne

Trois écrans qui ne savaient créer qu'une fiche à la fois savent maintenant en recevoir beaucoup en une seule opération : le plan d'actions (bouton « Importer », à côté de « + Action »), et dans Paramètres les ateliers, les zones, les personnes et les indicateurs (bouton « Importer… » sur chaque onglet concerné). On colle les lignes copiées d'un tableur (Excel, LibreOffice…), ou on choisit directement un fichier CSV ; un bouton « Modèle vierge » télécharge les bons en-têtes à remplir. Le site et l'atelier se reconnaissent par leur nom, pas par un identifiant technique.

Cette opération reste entièrement dans le navigateur de la personne qui importe : rien de ce qui est collé ou choisi ne part vers GitHub ni vers un serveur, et aucune donnée d'exemple n'a été ajoutée au code. Les lignes importées rejoignent ensuite les autres appareils de la même façon que toute saisie normale, par le service de synchronisation déjà en place. Une ligne incomplète ou qui désigne un site, un atelier ou un code déjà pris n'est pas importée ; un rapport détaille chaque ligne écartée et pourquoi, sans jamais bloquer les lignes correctes du même fichier.

## 8.62.2

### La vérification finale ne bloque plus l'installation

Sur le serveur de Pierre, toutes les étapes de l'installateur 8.62.1 réussissent (droits, fichiers, IIS, copie, certificat auto-signé, site, pare-feu), mais la toute dernière étape — vérifier que le site répond — échouait avec « le nom distant n'a pas pu être résolu » parce que le serveur ne sait pas encore résoudre son propre nom (`amco-bia.bia.local` pas encore déclaré au DNS interne : un sujet réseau, pas un défaut d'installation). Le script traitait cet échec comme fatal et affichait « installation interrompue », ce qui est faux : l'installation a bien eu lieu.

Cette dernière étape est maintenant informative : elle n'arrête plus rien. Si elle échoue, le script l'indique clairement (nom non résolu ou autre message), explique que le site IIS est malgré tout en place, et propose une ligne à ajouter au fichier `hosts` du serveur pour tester en attendant que le DNS soit déclaré. Rien d'autre ne change.

## 8.62.1

### Correction de l'installateur

L'installateur 8.62.0 cherchait le dossier `1-a-publier` un niveau au-dessus de lui-même au lieu d'à côté — une erreur de chemin introduite au moment d'écrire le script, qui faisait échouer l'installation dès la deuxième étape avec « Dossier '1-a-publier' introuvable », même paquet correctement décompressé. Corrigé, ainsi que la même erreur sur `2-configuration-serveur\web.config`. Rien d'autre ne change.

## 8.62.0

### L'installation serveur en 2 clics

Le paquet serveur demandait jusqu'ici de lancer un script PowerShell avec plusieurs paramètres (nom du serveur, dossier, empreinte du certificat) — une étape de plus à chaque fois que l'informatique n'avait pas à faire. Le paquet livré à Pierre est maintenant un dossier avec un seul fichier à double-cliquer, `Installer.cmd` : il élève lui-même ses droits (clic 2 : accepter la demande de Windows), puis installe les fonctionnalités IIS, copie l'application, pose un certificat HTTPS, crée le site et la règle de pare-feu, et vérifie que l'adresse répond — sans rien à taper.

Les valeurs (nom de serveur, dossier) sont lues dans un fichier `parametres.txt` à côté du script, modifiable au Bloc-notes si elles changent ; le script garde ses valeurs par défaut sinon. Si aucun certificat valide n'est trouvé pour le nom de serveur, un certificat auto-signé est créé automatiquement pour que l'installation ne soit jamais bloquée en attendant Xefi — avec un avertissement clair à l'écran et dans `LISEZ-MOI.txt` sur le fait que les navigateurs afficheront « non sécurisé » jusqu'au remplacement. Un script séparé, `Changer-certificat.ps1`, pose ensuite le vrai certificat dès qu'il arrive, sans toucher au reste de l'installation. Relancer `Installer.cmd` sur une installation déjà en place la met à jour sans perdre la configuration IIS ni le certificat.

Aucune donnée de l'application n'est concernée : elle reste dans le navigateur de chaque appareil, comme avant. Ce paquet n'installe que l'application elle-même ; le service de synchronisation entre sites reste une étape séparée, documentée à part.

## 8.61.0

### La planche TOP 5, et l'application livrée vide

**Le plan d'actions d'un site sur une feuille A3.** Le plan se lit assis, à l'écran. Devant le panneau on est debout, à un mètre, cinq minutes, souvent à plusieurs : ce n'est pas le même objet. La planche extrait le plan d'un site sur une A3 en paysage, avec un bandeau de chiffres, les actions regroupées en « en retard », « cette semaine » et « en cours », et une dernière colonne volontairement blanche — c'est là qu'on écrit au stylo pendant le point. Dix-huit actions au plus : au-delà le panneau devient un mur de texte que personne ne lit, et ce qui ne tient pas est compté en pied de page pour que personne ne croie voir tout le plan. Une avancée figée depuis trois semaines est signalée en rouge, parce que c'est le genre de chose qu'on ne voit qu'en la mettant sous les yeux de tout le monde. Le format A3 n'est posé que pendant que la planche est ouverte : les autres impressions restent en A4.

**L'application est livrée vide.** Jusqu'ici elle démarrait sur un scénario fictif, utile pour montrer et pour apprendre. À partir du moment où elle est sur le serveur de BIA avec les vraies informations, ce scénario devient un piège : un chiffre inventé et un chiffre vrai se ressemblent trop. Un appareil neuf démarre donc vide. Un appareil qui porte déjà la démonstration se vide par un bouton, dans Compte, qui garde une copie de ce qu'il remplace. Et les exemples se rechargent pour une formation.

Ce qui part : actions, signaux, problèmes, Gemba, gains, relevés, idées, audits, projets et personnel fictifs. Ce qui reste : le référentiel — sites, ateliers, zones, machines, indicateurs — qui est la structure et non du contenu, et l'adresse du service de synchronisation, parce que vider ne doit pas obliger à retaper l'adresse du serveur sur douze tablettes. Le vidage refuse de s'exécuter si l'appareil porte des saisies réelles.

## 8.60.0

### La bascule, et la synchronisation étendue à tout

Deux corrections pour que le changement d'adresse ne perde rien.

**Toutes les collections voyagent, plus seulement douze.** La 8.59.0 résolvait les instantanés par `recordMeta`, qui ne connaît que douze collections. Les gains, les machines, les zones, les relevés TRS, les micro-arrêts, les idées et la polyvalence étaient donc annoncés au service sans que leur contenu suive. La liste est maintenant dérivée des données elles-mêmes : toute liste d'enregistrements identifiés voyage, sauf les files et journaux de la synchronisation. Un module ajouté plus tard est couvert sans rien changer.

**L'envoi complet, pour le jour de la bascule.** Un appareil qui a travaillé des mois a tout son contenu en local, mais sa file d'attente ne décrit que ce qui a bougé depuis qu'elle existe : les enregistrements jamais retouchés n'y sont pas. Un bouton envoie donc tout le contenu de l'appareil, une fois, découpé en lots de 250 enregistrements. Il annonce le nombre avant le clic, et rien n'est détruit : le service ne fait qu'ajouter des lots, la règle de conflit s'applique comme d'habitude. S'il est interrompu, on relance.

**Un enregistrement reçu dans une collection vide sur cet appareil n'est plus jeté** : la liste est créée au besoin. C'est le cas d'un site qui reçoit des micro-arrêts avant d'en avoir saisi lui-même.

## 8.59.0

### Les données partagées entre les sites

C'était la demande, répétée trois fois : « je veux que si une modification se fait sur un site, je puisse la voir d'où je suis. » C'est ce que fait cette version.

Jusqu'ici le serveur ne servait que la page. Chaque appareil téléchargeait les mêmes fichiers et gardait ses propres saisies. Il manquait un destinataire aux écritures : c'est le service de synchronisation, livré à côté de l'application — un fichier unique, aucune dépendance, aucun moteur de base de données à installer. Il reçoit des lots de changements, les numérote dans l'ordre d'arrivée, et les rend à qui demande ce qui est arrivé depuis tel numéro. Rien d'autre : l'application sait fusionner, le service ne fait que tenir le journal, en ajout en fin de fichier, donc une coupure de courant ne peut pas abîmer ce qui était déjà écrit.

L'application envoie la file d'attente qu'elle tenait déjà depuis la 8.30, avec l'instantané de chaque enregistrement touché, et redemande ce que les autres appareils ont envoyé. Un instantané plutôt qu'une opération à rejouer : rejouer suppose que les deux appareils soient partis du même état, ce qu'on ne peut pas garantir avec des postes qui travaillent hors ligne.

La règle de conflit est dite une fois et tenue partout. Entre deux versions d'un même enregistrement, la plus récemment modifiée gagne. Sauf si l'appareil a lui-même une modification non encore envoyée sur cet enregistrement : alors le local est conservé, et le conflit s'inscrit dans « Changements venus des autres appareils », à l'écran, avec le nom de l'appareil d'en face. Perdre une saisie faite au poste sans le dire serait pire que tout.

Un réseau coupé ne perd rien. La file attend, le bandeau dit combien de changements attendent, et tout repart à la connexion suivante.

Ce que le partage n'apporte pas encore : des comptes nominatifs. Le jeton est le même pour tous les appareils et vit dans le navigateur. Il empêche un inconnu d'écrire dans le journal ; il n'identifie pas les personnes. Tant que c'est ainsi, une action confidentielle reste discrète et non protégée, et l'écran de réglage le dit.

## 8.58.0

### Référentiel commun groupe

La question était simple : est-ce que l'AMCO tourne avec les mêmes informations sur les sept sites ? La réponse était en trois morceaux, et un seul était bon.

Le vocabulaire, oui : rubriques, étapes de déploiement, marches de maturité, codes d'arrêt, familles de gains, critères TPM, rôles, liste des sites. Tout cela est déclaré dans l'application et part avec la version, donc c'est identique partout par construction.

L'organisation, non. Ateliers, zones et machines vivaient dans les données locales, et ne contenaient qu'un libellé de démonstration — « Atelier pilote » à Marzin, « Atelier principal » ailleurs. Chaque appareil pouvait donc partir dans sa direction, et surtout personne n'avait la structure réelle.

Cette version règle le deuxième morceau. L'organisation réelle est déclarée dans l'application : quatre ateliers et sept zones à Marzin avec ses 32 machines et leur criticité, un atelier et six zones à Sodeplax avec ses 7 machines. Les identifiants sont calculés à partir des noms, donc le même atelier porte le même identifiant sur les sept sites, sans serveur et sans synchronisation.

Le socle ne défait pas le travail d'un site. Il garantit l'existence et le rattachement — site, atelier, zone, nom ; la criticité et le responsable restent locaux dès qu'ils sont renseignés. Ce qu'un site a ajouté de lui-même n'est jamais supprimé : c'est signalé comme écart dans Administration › Ateliers, et c'est utile. Un atelier que le groupe ne connaît pas est une information, pas une erreur.

Le même écran dit ce qui manque — les cinq sites dont la structure réelle n'est pas encore déclarée n'ont qu'un atelier de démonstration, donc leurs relevés ne se comparent à rien — et ce que cette version ne peut pas régler : les enregistrements. Actions, signaux, relevés et points hebdomadaires sont saisis sur un appareil et y restent. Aucune version ne changera cela ; il faut une base de données partagée.

## 8.57.0

### « Faire le point » en plein écran

La revue est un moment à part : on y passe quinze actions à la suite, souvent debout près de la ligne. L'écran entier lui est maintenant donné. Le contenu défile et le bloc de décision — le champ « Point de la semaine » et les boutons — reste collé en bas, toujours à portée du pouce quelle que soit la longueur de la carte. Les boutons ne bougent plus d'une action à l'autre : la main retrouve le même endroit quinze fois de suite.

Sur PC, le contenu reste centré sur 1 100 px pour rester lisible sur un grand écran, et l'historique s'ouvre de nouveau par défaut puisque la place est là. Sur téléphone il reste replié, et les cinq boutons passent à deux par ligne, la décision principale en tête : ils ne masquent plus le champ de saisie.

Les alertes d'une action (« reportée 2 fois », « sans pilote ») remontent près des faits : elles disent où on en est, pas ce qui s'est passé.

## 8.56.0

### La charge par personne, un curseur pour l'avancée, une revue qui tient dans l'écran

**Charge par personne.** Au bas du plan d'actions, un tableau qui répond à une seule question : à qui faut-il enlever quelque chose ? Par pilote, les actions en retard d'abord, puis ce qui tombe cette semaine, les avancées figées, les actions sans date, celles de sécurité, le total, la part du plan et l'argent engagé. Les actions sans pilote forment leur propre ligne, en dernier. Trois constats s'écrivent au-dessus quand ils se vérifient : les actions que personne ne porte, la personne qui porte plus d'un tiers du plan, celles qui cumulent trois retards ou plus. « Voir » filtre la liste sur cette personne.

Ce tableau compte des actions, pas des heures : une action peut valoir dix minutes ou trois jours, et aucun champ ne le dit aujourd'hui. Il sert à repérer une surcharge, pas à bâtir un plan de charge — c'est écrit sous le tableau.

**Un curseur pour l'avancée.** Les onze pastilles de 0 à 100 prenaient deux lignes sur un téléphone. Elles laissent la place à un curseur, prenable au doigt, qui n'écrit qu'une ligne de journal par geste : l'étiquette suit le doigt, l'enregistrement a lieu au relâcher.

**« Faire le point » tient de nouveau dans un écran.** L'historique s'ouvrait déplié et pesait 400 px sur un téléphone : les boutons de décision tombaient hors de l'écran et la revue se faisait à l'aveugle. Il est maintenant replié, sa ligne de résumé dit l'essentiel (combien de points, le dernier quand), et il s'ouvre d'un geste — qui tient jusqu'à la fin de la revue. L'avancée et l'argent se partagent une seule boîte. La carte passe de 1 210 à 843 px sur téléphone, de 835 à 638 px sur PC : « Noter et suivante » est visible sans défiler.

## 8.55.0

### L'avancée et l'argent dans « Faire le point »

La revue hebdomadaire est le moment où le pilote dit où il en est : l'avancée s'y pose directement, sans ouvrir la fiche au milieu du tour de table. La barre et les paliers de 10 % sont dans la carte de revue, avec le coût, le gain attendu, le retour et le résultat de la première année sur une ligne au-dessous. Le point de la semaine déjà tapé n'est pas perdu quand on déplace l'avancée.

L'avancée et l'argent passent **avant** l'historique : où on en est se dit avant le détail de ce qui s'est passé, et sur un téléphone l'historique déplié repoussait tout hors de l'écran.

Le compte rendu de fin de revue, celui qu'on copie dans un mail, porte maintenant l'avancée de chaque action revue, le total engagé sur les actions chiffrées avec le retour attendu, et le nombre d'actions dont l'avancée n'a pas bougé depuis plus de trois semaines.

## 8.54.0

### L'avancée d'une action, et son retour sur investissement

**Avancée.** Jusqu'ici l'avancement était déduit du seul statut (0 à l'ouverture, 50 en cours, 90 à vérifier) et n'était affiché nulle part : une action « En cours » depuis six semaines et une commencée hier se ressemblaient. Le pilote la pose maintenant à la main, par pas de 10 %, et elle s'affiche en barre sur chaque ligne du plan d'actions.

Une avancée saisie n'est plus rabaissée par un changement de statut ; seule la clôture l'emporte, en la portant à 100 %.

Garde-fou contre le syndrome des 90 % : la date du dernier mouvement est enregistrée, et une action ouverte dont l'avancée n'a pas bougé depuis trois semaines le dit dans ses alertes, à côté de « Sans pilote » et « Reportée 2 fois ». La barre se raye alors en jaune. Une avancée qui ne bouge plus est une information, pas un détail d'affichage.

**Retour sur investissement.** Le coût est arrivé en 8.52 ; il lui manquait l'autre moitié. L'action porte maintenant une estimation de gain annuel, et la fiche affiche les quatre chiffres côte à côte : coût, gain par an, retour en mois, résultat de la première année. Le retour sous douze mois s'affiche en vert, une première année négative en rouge.

Dès qu'un gain est déclaré dans Voir › Gains pour cette action, c'est lui qui s'affiche — chiffre mesuré et validé — et l'estimation portée par l'action n'est plus utilisée : une seule vérité par action.

Le tableau « Investissements par site » gagne deux colonnes, gain attendu et retour, par site et pour le groupe ; l'export CSV gagne l'avancement, le gain annuel et le retour en mois.

## 8.53.0

### Actions confidentielles

Une action peut être rendue confidentielle, pour un sujet qui n'a pas à s'afficher devant l'atelier. Elle disparaît alors de tous les écrans partagés : liste du plan d'actions, TOP 5, panneau d'atelier, compteurs de pilotage, tableau par famille, exports, choix de pilote, et jusqu'aux dossiers qui la citaient — le signal dont elle est issue dit qu'une action est en cours sans la nommer, le chantier ne la liste plus, l'historique des points la retire de son journal.

Trois profils continuent de la voir : le responsable Lean, le directeur du site concerné, et la personne nommée pilote de l'action (reconnue par le sélecteur « Je suis »). Seuls les deux premiers peuvent poser ou retirer le drapeau.

**Ce que ce n'est pas.** Tant que l'application n'a ni comptes ni authentification, le rôle se choisit librement dans le menu. Une action confidentielle est invisible, pas protégée : elle reste dans les données de l'appareil et dans les sauvegardes. L'encart de la fiche le dit noir sur blanc. Le vrai verrou viendra avec l'étape 2 (données partagées et comptes utilisateurs).

## 8.52.0

### Ce que coûtent les actions, suivi par site

Une action peut maintenant porter son montant. Jusqu'ici le seul montant de l'application était le « coût de mise en œuvre » d'un gain : une action de sécurité, qui coûte sans rien rapporter, n'avait nulle part pour l'écrire, et personne ne pouvait dire ce que l'amélioration continue engageait sur un site.

- Sur la fiche d'une action, un bloc « Coût » : le montant en euros, sa nature (Dépense pour les pièces, la prestation, le consommable ; Investissement pour une machine ou un équipement) et son engagement, dans l'ordre réel : **Estimé** tant que rien n'est commandé, **Engagé** au devis signé ou à la commande passée, **Payé** à la facture réglée. Chaque changement est inscrit au journal de l'action.
- Dans la liste du plan d'actions, une action chiffrée porte son montant en pastille, orange tant qu'il est estimé, verte quand il est payé.
- Dans Voir › Gains, un tableau « Investissements par site » : estimé, engagé, payé et total par usine, face au budget annuel du site, avec le reste à engager. Le reste se compte sur l'engagé et le payé, jamais sur l'estimé. Le groupe est totalisé en bas.
- Le budget annuel se fixe site par site, ou pour le groupe, par les profils de direction ; il sert de repère et ne bloque aucune action.
- Le tableau indique la part des montants portée par un gain déclaré. Une action chiffrée sans gain n'est pas une anomalie : la sécurité ne se rentabilise pas.
- Export CSV des actions chiffrées, pour le contrôle de gestion.

Rien n'est obligatoire : une action sans montant se comporte exactement comme avant, et aucune donnée existante n'est touchée.

## 8.51.2 — Habillage AMCO BIA

- Polices embarquées : l'application demandait Inter et Space Grotesk sans les fournir. Aucun PC Windows ne les ayant, tout s'affichait en Arial — l'habillage validé n'aurait jamais été celui vu en atelier. Inter est maintenant livrée avec l'application (sous-ensemble latin + français, 246 glyphes par graisse, six graisses, 123 Ko au total, OFL-1.1) ; Space Grotesk, utilisée à un seul endroit, est remplacée par Inter. Aucun appel réseau externe : la règle `default-src 'self'` du web.config reste valable.

- Bandeau de marque : « LEAN OPERATING SYSTEM » sous le logo du groupe remplacé par « AMCO · AMÉLIORATION CONTINUE », et « AMCO BIA » dans l'en-tête téléphone. Le mantra reste en dessous.
- Palette alignée sur le logo : chêne #3B2A20, orange #E8890C, crème #F6F2EC, y compris les titres qui restaient vert-bleu sur un écran devenu chaud.
- Les couleurs écrites en dur dans les trois feuilles (#ff8c00, #202020, #f4f4f1, #183a3b, #14776e) passent en variables ; `ux.css`, chargée en dernier, ne reprend plus la main sur `--paper` et `--line`.
- Nouvelle variable `--orange-ink` #A35200 pour les libellés cliquables : l'orange de marque ne donne que 2,6:1 sur blanc, celui-ci 5,6:1. L'orange de marque reste pour les traits, fonds, icônes et graphiques. Contraste vérifié sur les onze paires réellement utilisées, la plus basse à 5,5:1.
- Version et nom du cache du service worker remis en phase : sans cela, un navigateur ayant déjà ouvert la 8.51.0 aurait continué à servir l'ancienne feuille de style et n'aurait jamais vu le nouvel habillage.

## 8.51.0 — AMCO BIA

L'application prend son nom : **AMCO BIA**, pour AMélioration COntinue, avec le mantra du groupe « D'artisan industriel à industriel artisan ».

- Nom affiché partout où l'utilisateur le voit : titre de l'onglet, nom sur l'écran d'accueil du téléphone, pied de page, bandeau d'état, écran de mise à jour, partage de l'accès terrain, fiches de raccordement, invitations de réunion, export du plan d'actions, livret de formation.
- Icône refaite : le carré chêne portant BIA, posé sur le trait orange de l'établi, aux quatre tailles (SVG, 180, 192, 512).
- Couleur de thème alignée sur le chêne du logo.
- Les clés de stockage et le schéma de données ne changent pas : aucune donnée n'est touchée, aucune ressaisie.

## 8.50.4 — 12 novembre 2026

- L’appli s’ouvre aussi depuis un partage réseau (double-clic sur index.html) : les photos de l’exemple s’affichent grâce à `demo/photos.js`, généré à la construction. Hors ligne et installation sur téléphone restent réservés au HTTPS.

## 8.50.3 — 11 novembre 2026

- Rubriques par site : trois étapes calées sur « Déploiement AC 2027 », choisies site par site — 1 · Démarrage (TOP 5 et plan d’actions), 2 · Socle commun (+ signaux, Gemba, A3 · 8D · QRQC, 5S, réunions), 3 · Atelier modèle (+ TRS, standards, OPL, kaizen, formation), puis tout. Une installation neuve démarre à l’étape 1.
- Le masquage vaut pour les profils du site ; le Responsable Lean et la direction générale voient toutes les rubriques.

## 8.50.2 — 11 novembre 2026

- Exemple Marzin : l’escalade de la machine MIC est redite au TOP 5 du mardi ; la cascade de Réunions compte cette boucle fermée et son délai.

## 8.50.1 — 11 novembre 2026

- Exemple : chaque site a un directeur (noms fictifs) et ses personnes déclarées (chef d’équipe, maintenance ; à Marzin toute l’équipe du panneau). Les ateliers ont un responsable. L’état du paramétrage est complet (9/9).

## 8.50.0 — 11 novembre 2026

- Pilotage : les indicateurs du panneau TOP 5 remplacent les cinq indicateurs précédents (jours sans accident, NC, SAV, erreurs internes, CA, commandes livrées à temps, commandes en retard, absentéisme). Le TRS reste suivi dans Observer › TRS.
- Un site : cinq cartes S Q C D P, avec la valeur de la semaine, la tendance, la courbe, la cible, le record, le détail des NC par pôle et les Top 1 à 3 des pertes.
- Groupe : une ligne par site dans Analyser, et les sept panneaux côte à côte dans Décider (7 × 8).
- Paramètres › Cibles par usine : chaque usine peut avoir sa propre cible, sinon celle du Groupe s’applique. Le CA se compare à l’objectif du site (vert dès l’objectif, orange dès 90 %), vide au départ.
- Paramètres › Rubriques par site : une case cochée rend la rubrique visible pour ce site. Une installation neuve démarre avec TOP 5, plan d’actions, signaux, Gemba et TRS. L’exemple garde tout coché.
- Réunions : le TOP 5 apparaît chaque semaine au jour et à l’heure du panneau de chaque site, avec son état de report. Le TOP 15 rappelle le dernier panneau du site.

## 8.49.0 — 11 novembre 2026

- Plan d’actions › Faire le point : chaque action montre son historique (points, reports d’échéance, changements de statut), et non plus le seul dernier point.
- La fiche d’une action réunit tout son journal, changements de statut compris.
- Chaque revue est conservée, même interrompue : date, qui l’a faite, ce qui a bougé et le compte rendu. Elles sont listées sous « Historique des points » dans le plan d’actions, par site ou pour tout le Groupe.
- Exemple : chaque action a son historique ; Marzin a cinq revues après ses TOP 5, les autres sites deux.

## 8.48.2 — 11 novembre 2026

- Téléphone : le bouton « Plus » qui regroupait les onglets au-delà du quatrième disparaît. Tous les onglets d’une étape restent visibles dans une barre qui défile au doigt ; l’onglet ouvert reste à l’écran, et un dégradé sur le bord indique qu’il y a d’autres onglets.

## 8.48.1 — 11 novembre 2026

- Pilotage › Décider : les sept sites sont comparés sur une même semaine. Les indicateurs reportés du panneau sont datés du lundi de la semaine, quel que soit le jour de réunion du site.
- Pilotage › Décider s’ouvre sur la semaine la plus récente parmi les plus complètes : un site qui n’a pas encore reporté son panneau ne vide plus la revue Groupe. Les flèches ‹ › permettent toujours de revenir à la dernière date.
- Exemple : le TOP 5 de Le Moine passe au lundi 14 h.

## 8.48.0 — 11 novembre 2026

- Exemple de démonstration complet : les sept sites et toutes les rubriques, tout fictif. Chaque site a son panneau TOP 5 reporté six semaines, ses indicateurs (TRS, rebut, service, couverture, sécurité), ses feuilles de poste et micro-arrêts, ses non-conformités, signaux, idées, gains, son Gemba et son rapport d’étonnement, son OPL, son standard, son chantier, son audit terrain, sa matrice de polyvalence, son étude SMED, sa roadmap, son objectif et ses escalades.
- Rubriques transverses remplies : 5S (zones, audits, étiquettes rouges), TPM (machines critiques, standard CIL, tournées, étiquettes, pannes), équilibrage (Marzin, Oraison, Le Moine), échantillothèque, environnement sur douze mois, relève, lettres du jour, bonnes pratiques et déploiement entre sites, Hoshin (matrice de priorité des sites), 8D, QRQC, Ishikawa, PDCA et A3 sur plusieurs sites, avant / après.
- Photos d’illustration (dessinées, fictives) dans les signaux, idées, OPL, Gemba, standards, échantillothèque, 5S, TPM, avant / après et le panneau de Marzin (photo du panneau après la réunion). Elles sont livrées avec l’application (`demo/`) et fonctionnent hors ligne.
- Correction : la valorisation d’un gain exprimé en minutes.

## 8.47.0 — 11 novembre 2026

- Exemple de démonstration réécrit, repartant de zéro : l’atelier de Marzin sur six semaines, tout fictif, autour du plan d’action du panneau TOP 5 repris tel quel (Quick win à qualifier, Aspiration déligneuse en cours, Masterwood résolu, Machine MIC bloqué).
- Un fil rouge par sujet, visible d’un écran à l’autre : signal d’un opérateur → sujet au TOP 5 → A3 ou actions → résultat → OPL → gain. Aspiration : arrêts divisés par 4 après réparation, lisibles sur les feuilles de poste, au panneau (Top 1) et au pilotage (TRS). Masterwood : non-conformités de cote puis plus aucune, gain validé. MIC : escalade au TOP 15, décision redescendue en information. Quick win : idées des opérateurs.
- Les cinq verbes renseignés : pilotage SQCDP et gains (Voir), signaux, Gemba, rapport d’étonnement, TRS et micro-arrêts (Observer), non-conformités, A3, idées (Résoudre), TOP 5, TOP 15, plan d’actions de 18 actions aux états variés (Agir), OPL, formation, bonne pratique (Pérenniser).
- Prénoms et initiales inventés ; les autres sites restent vides. Une démonstration déjà ouverte est remplacée, l’ancienne gardée en sauvegarde.

## 8.46.0 — 11 novembre 2026

- Panneau TOP 5 reporté (`panneau.js`) : le panneau d’atelier reste au feutre ; après la réunion, le chef d’équipe le recopie dans l’application, case par case, dans le même ordre (SQCDP, trois messages, sujets remontés, A3). La valeur de la semaine d’avant s’affiche en gris.
- L’application calcule les tendances (flèche et courbe sur huit semaines), met à jour le pilotage (livrées à temps → service client, absentéisme → couverture effectif), envoie les nouveaux sujets au plan d’actions et clôture les sujets résolus.
- Le panneau se lit tel quel dans Voir › TOP 5 (copie fidèle, semaine par semaine), en vue Groupe (panneaux reportés ou non, indicateurs en recul, sujets bloqués) et au TOP 15 (bloc « Panneau TOP 5 de la semaine », le TOP 15 reste à 15 minutes). Les trois messages arrivent sur l’accueil des équipes ; le chef d’équipe a son panneau à reporter sur son accueil.
- Exemple de démonstration repartant de zéro : le panneau TOP 5 de Marzin (mardi 10 h) reporté six semaines de suite, ses quatre sujets, l’A3 de l’aspiration de la déligneuse, dix actions du plan d’actions qui en découlent (en retard, à vérifier, en cours, clôturées) et les indicateurs du pilotage ; rien d’autre. Une démonstration déjà ouverte est remplacée, l’ancienne gardée en sauvegarde. Les tests gardent le scénario de formation à six sites.
- Paramétrage : une seule équipe suffit pour un site en journée.

## 8.45.1 — 7 novembre 2026

- Voir › TOP 5, vue Groupe : la liste des ateliers où une information reste à dire donne le nom du site (« Europlacage, Marzin, Profiline »), et plus seulement « Atelier principal ».

## 8.45.0 — 7 novembre 2026

**Le TOP 5 plus simple : un seul départ, moins de gestes, un écran qui guide.**

Revue d’ergonomie du circuit TOP 5 et informations, profil par profil, sur téléphone et sur télévision.

- **Accueil, à un geste :**
  - Chef d’équipe : la carte « TOP 5 · son atelier » dit « À tenir aujourd’hui » ou « Tenu à 8 h 07 », avec les compteurs (urgentes, informations à dire, réponses à redire) et le bouton « Lancer le TOP 5 ».
  - Directeur et Lean : « 2/5 tenus », les questions des équipes sans réponse (« Répondre ») et « + Information ».
  - Opérateur : les informations en cours, lisibles même s’il était absent au TOP 5.
- **Un seul départ** : dans SQCDP, « Écran atelier » et « Démarrer le TOP 5 » sont remplacés par « Lancer le TOP 5 ». Les lettres restent saisissables sur la page pour le téléphone.
- **Écran TOP 5 :**
  - Les onglets portent leurs compteurs (réponses à redire, informations à dire, rouge s’il y a une urgente, ✓ quand le point est tenu).
  - « Bonne journée » passe tout seul à la lettre suivante.
  - Touches V (bonne journée) et E (écart).
  - Le chronomètre se remet à zéro d’un geste, et repart tout seul si l’écran a été ouvert plus de 30 min avant.
  - Libellés courts sur téléphone.
- **Clôture guidée :**
  - Les lettres à renseigner se rejoignent d’un geste.
  - « Mêmes présents que la dernière fois ».
  - Une fois tenu : « Point tenu à 8 h 07 · gardé pour le TOP 15 », « Mettre à jour le compte rendu », « Fermer l’écran ».
- **Information, formulaire simplifié :**
  - « Pour » et « À dire » se choisissent en un geste : Aujourd’hui, 3 jours, 1 semaine, 2 semaines, ou des dates.
  - Un vrai bouton photo et l’urgence expliquée.
  - Un aperçu de ce que l’équipe verra à l’écran, avec un rappel si « ce que ça change » manque.
  - Le chef d’équipe écrit pour son atelier. Le site et le Groupe sont réservés aux directeurs et au Lean, qui seuls répondent aux questions de leur périmètre.
- Accueil : les nouveautés se limitent aux quatre dernières ; les autres sont repliées.

## 8.44.0 — 7 novembre 2026

**Une information envoyée au TOP 5 obtient maintenant une réponse des équipes.**

- **Question de l’équipe** : sur l’écran TOP 5, sous chaque information, « Une question de l’équipe ? ». La question apparaît dans Voir › TOP 5 (« Questions des équipes ») et dans le point « Ce qui s’est dit aux TOP 5 » du TOP 15. L’auteur de l’information ou un responsable du périmètre y répond. La réponse redescend dans « Réponses » de l’atelier qui a posé la question. « Dite à l’équipe » ferme la boucle.
- **Information urgente** : elle s’affiche en bandeau rouge en haut de chaque page de l’écran TOP 5, jusqu’à ce que l’atelier la marque « Dite à l’équipe ».
- **Photo** : une information peut porter une photo, affichée en grand sur l’écran (plan, pièce, consigne).
- « Ce qui s’est dit » garde les questions posées pendant le point.

## 8.43.0 — 7 novembre 2026

**Le TOP 5 à l’écran de l’atelier : ce qui s’y dit remonte, ce qui descend arrive avec son contexte.**

- **Écran TOP 5**, pour la télévision de l’atelier : plein écran, lisible à 3 m, préparé à partir des faits.
  - Une page par lettre S, Q, C, D, P, avec le fait du jour : signaux sécurité, non-conformités et réclamations, TRS des feuilles de poste et micro-arrêts, actions en retard, idées sans réponse. La lettre du mois est affichée à côté.
  - Les lettres se cochent sur l’écran. Un écart monte au TOP 15.
  - Sous chaque lettre, « Ce qui s’est dit » garde la phrase importante.
  - Puis les pages « Réponses à vos remontées » (« Dite à l’équipe » ferme la boucle), « Informations » et « Clôture » (présents, point tenu).
  - On passe d’une page à l’autre avec les flèches, une télécommande ou en glissant le doigt. Le chronomètre compte 5 minutes.
  - Adresse directe : `…/#top5`.
- **Informations descendantes** : la direction, le site ou le TOP 15 écrit une information pour le Groupe, un site ou un atelier, avec « Ce que ça change pour vous » et une date de fin. Chaque atelier la marque « Dite à l’équipe ». L’auteur voit « Dite dans 3/5 » et les ateliers où elle reste à dire.
- **Voir › TOP 5** : les TOP 5 tenus aujourd’hui (durée, présents, écarts), les informations et leur diffusion, « Ce qui s’est dit » sur 7 jours.
- **TOP 15** : nouveau point « Ce qui s’est dit aux TOP 5 » dans l’ordre du jour. Le total reste 15 minutes.
- Accueil : la nouveauté « TOP 5 à l’écran ».

## 8.42.0 — 7 novembre 2026

**Contrôle complet de l’application et ergonomie de navigation.**

Contrôle automatique de chaque écran, pour cinq profils (opérateur, chef d’équipe, directeur de site, Lean, direction), sur téléphone et sur ordinateur, soit environ 150 écrans :
- aucune erreur ;
- aucun débordement de page ;
- tous les boutons branchés ;
- les tableaux larges défilent dans leur cadre.

Améliorations :
- **Onglets sur téléphone** : au-delà de cinq, les quatre premiers et l’onglet ouvert restent visibles. Les autres passent dans « Plus · n », une liste en grand boutons. Voir passe ainsi de dix onglets à glisser à cinq boutons lisibles.
- **Pages longues** : un sommaire « Sur cette page » en haut, qui saute à chaque section (Maturité, Formation, Écarts…), et un bouton « Haut de page » qui apparaît quand on a fait défiler.
- **Accueil** : la carte « Nouveau dans l’application » présente les écrans arrivés depuis la dernière visite : tour de contrôle, échantillothèque, non-conformités, gains, environnement, TRS. Chacun s’ouvre d’un geste, selon le profil. « J’ai vu » range la carte jusqu’à la prochaine nouveauté.
- **Page `maj.html`** : elle force le chargement de la dernière version sur un appareil resté sur une ancienne, sans toucher aux données.

## 8.41.0 — 7 novembre 2026

**Tour de contrôle : tous les indicateurs, tous les sites, sur un écran, pour la salle de pilotage.**

- Nouvel onglet Voir › Tour de contrôle, juste après Pilotage. Adresse directe pour l’écran de la salle : `…/#tour`.
- **Le bandeau du groupe** donne :
  - les signaux sécurité ouverts ;
  - les indicateurs en écart, sur le total ;
  - les actions en retard ;
  - les réclamations client sur 30 jours et les réponses en retard ;
  - le TRS des feuilles de poste ;
  - les indicateurs environnement hors objectif ;
  - les boucles de la cascade ouvertes depuis plus de 7 jours ;
  - les gains validés face à l’objectif.
- **Chaque site a sa ligne** : S, Q, C, D, P (valeur, couleur selon la cible, tendance), TRS des lignes, non-conformités sur 30 jours, actions en retard, environnement, gains et maturité. Un clic sur un site l’ouvre en grand.
- **« Ce qui demande une décision »** classe les alertes par gravité :
  - sécurité ;
  - réponse client en retard ;
  - indicateur hors cible plusieurs relevés de suite ;
  - obligation environnement en retard ;
  - actions en retard ;
  - ligne au-dessus de son objectif de micro-arrêts ;
  - mois environnement non saisi.

  Un clic sur une alerte ouvre son écran.
- **Mode télévision** : plein écran sans menus, horloge, données rafraîchies chaque minute et défilement toutes les 20 secondes (le groupe, puis chaque site).
- Le directeur de site voit sa tour, limitée à son site.

## 8.40.1 — 7 novembre 2026

**La nouvelle version se signale.**

- Quand une nouvelle version est installée en arrière-plan, un bandeau « Une nouvelle version de l’application est disponible » apparaît, avec un bouton « Mettre à jour » qui recharge la page. Avant, l’appareil gardait l’ancienne version jusqu’à un deuxième rechargement, sans rien dire.
- L’appli vérifie aussi s’il existe une mise à jour chaque fois qu’on revient sur son onglet.

## 8.40.0 — 7 novembre 2026

**Échantillothèque : ce qui passe et ce qui ne passe pas, selon la règle du groupe, du site ou du client.**

- Nouvel onglet Pérenniser › Échantillothèque.
- **Chaque référence** comprend :
  - un défaut, celui de la liste des non-conformités ;
  - une zone de la pièce : A face vue, B chant ou face peu visible, C face cachée ;
  - un périmètre d’articles (motifs avec *, vide = tous) ;
  - trois photos : accepté, limite, refusé ;
  - la tolérance chiffrée en mm, mm², nombre, % ou ΔE (vide = aucun défaut admis) et ce qu’on fait au-delà : refusé, à retoucher, déclassé ;
  - le critère en clair ;
  - les conditions de contrôle : distance, éclairage en lux, durée d’observation ;
  - l’emplacement de l’échantillon physique.
- **Trois niveaux de règle** : groupe, site et client. La plus précise s’applique : client du site, puis client du groupe, puis site, puis groupe. L’écran dit laquelle s’applique et laquelle elle remplace.
- **Contrôler une pièce** : on choisit le défaut, la zone, le client et l’article, puis on saisit la valeur mesurée. L’appli répond conforme, à la limite ou hors tolérance. Hors tolérance, le bouton « Déclarer une non-conformité » ouvre une déclaration préremplie.
- **Lien avec les non-conformités** : la déclaration affiche aussi la règle de l’échantillothèque pour le défaut, l’article et le client.
- **Écarts entre sites** : un même défaut et une même zone avec des tolérances différentes selon les sites, à harmoniser ou à justifier.
- **Validation et revalidation** : une référence est validée par un responsable et revalidée tous les 12 mois, ou selon la périodicité choisie. « À surveiller » signale les références à revalider.

Données : `samples[]` (non indexée). Les photos sont rangées dans le magasin photos de l’appareil.

## 8.39.0 — 7 novembre 2026

**Réclamation client : le retour client suivi de la réception à la clôture du 8D.**

- Une non-conformité d’origine client ouvre le bloc « Réclamation client ». On y renseigne :
  - le n° de réclamation du client et sa date de réception ;
  - les pièces retournées et leur date de réception ;
  - le coût estimé (retouche, transport, avoir, remplacement) ;
  - la décision sur les pièces : retouche, rebut, remplacement, accepté en l’état, avoir.
- La réponse au client suit trois jalons, chacun avec sa date « fait le » :
  - accusé de réception et confinement, sous 1 jour ouvré ;
  - causes et actions correctives, sous 10 jours ouvrés ;
  - 8D clos et envoyé, sous 2 mois.
- Chaque jalon apparaît à temps, en retard, fait ou fait en retard. Ces délais sont les délais usuels, à ajuster avec chaque client.
- La liste des non-conformités affiche le prochain jalon. Le résumé compte les réponses client en retard et le coût des réclamations. « À surveiller » remonte les réponses en retard.
- Le bouton « Rapport 8D pour le client » imprime le 8D ou le met en PDF, prêt à envoyer.

Données : `ncs[]` porte `claim_ref`, `claim_date`, `returned_qty`, `returned_at`, `cost`, `claim_decision`, `ack_at`, `cause_at` et `close8d_at`.

## 8.38.0 — 7 novembre 2026

**Non-conformités : on scanne la commande, l’analyse se fait seule et le 8D arrive prérempli.**

- Nouvel onglet Résoudre › Non-conformités, aussi dans le menu de création.
- **Déclarer** :
  - on scanne le numéro de commande avec une douchette (elle tape le numéro, puis Entrée) ou avec la caméra du téléphone quand le navigateur sait lire les codes-barres, ou on le saisit ;
  - la commande est retrouvée dans la base : client, article, désignation, lot, ligne, date de fabrication et quantité ;
  - on indique l’origine (client, interne, fournisseur), le défaut, la quantité, la gravité et la mesure immédiate.
- **L’analyse automatique se fait pendant la saisie** :
  - récurrence sur 90 jours : même article, même client, même défaut sur la même ligne, dossiers déjà ouverts ;
  - production du jour de fabrication : TRS, qualité, rebuts, arrêts, micro-arrêts, pannes TPM, signaux ;
  - autres commandes du même article, pas encore livrées, à vérifier.
- **Le traitement proposé est expliqué** :
  - un 8D si le client est touché, si la gravité est critique ou si le défaut se répète ;
  - un QRQC pour une non-conformité interne majeure ;
  - une action simple pour une mineure isolée.
- **Le 8D ou le QRQC est créé prérempli** :
  - D0 : urgence et action réflexe ;
  - D1 : équipe proposée ;
  - D2 : 5W2H complet, avec la part de la commande touchée ;
  - D3 : lot à bloquer et commandes à vérifier ;
  - D4 : pistes tirées des données et récurrence, plus les questions de non-détection ;
  - Pareto des défauts de l’article sur 12 mois.
- **Pareto automatique des non-conformités** : par défaut, article, client, ligne ou origine, sur 90 jours ou 12 mois, en nombre ou en pièces. L’écran indique combien de catégories font 80 % du total.
- **Import des commandes** : collez ou chargez l’extraction de l’ERP en CSV (séparateur ; ou ,, dates jj/mm/aaaa acceptées). Des commandes d’exemple sont fournies pour la démonstration.

Données : `orders[]` et `ncs[]` (non indexées). `problems[]` porte `nc_id` et `nc_article`.

## 8.37.0 — 7 novembre 2026

**Les gains et l’environnement deviennent des écrans à part entière : Voir › Gains et Voir › Environnement, à côté de Pilotage.**

### Gains
- Chaque gain a un avant (la référence), un objectif et un après (la mesure), affichés sur une barre orientée vers le progrès.
- Il existe sept types de gains :
  - financier, en trois natures : économie réelle, coût évité, capacité libérée ;
  - productivité ;
  - qualité ;
  - délai et service ;
  - sécurité et santé ;
  - environnement ;
  - humain et social.
- Un gain se calcule ainsi :
  - il est annualisé : écart × volume par an pour un gain qui se répète, une seule fois pour un gain ponctuel ;
  - un gain non financier peut être valorisé en euros (coût horaire, prix du kWh) ;
  - le coût de mise en œuvre donne le retour sur investissement en mois.
- Un gain passe par quatre étapes :
  - estimé, calculé sur l’objectif ;
  - à valider, une fois l’après mesuré ;
  - validé par un responsable, avec la preuve ;
  - revérifié à 3, 6 et 12 mois (tenu ou non tenu).
- Un seul gain est admis par source, type et unité : il n’y a pas de double comptage.
- L’écran affiche :
  - les euros par an validés et en prévision, et leur répartition par nature ;
  - l’objectif annuel du site ou du groupe ;
  - le cumul des validations sur l’année, avec la diagonale du rythme à tenir ;
  - les totaux par type et par site ;
  - un export CSV.
- « Résultats sans gain déclaré » liste les chantiers chiffrés et les actions suivies, et préremplit leur gain en un geste.
- La revue mensuelle et le COPIL affichent les gains en euros par an, avec les plus importants.

### Environnement
- Chaque site saisit chaque mois sa production (m³, m², pièces ou tonnes), son électricité, son gaz et sa chaleur, son eau, ses déchets non dangereux dont valorisés et ses déchets dangereux.
- Huit indicateurs sont suivis :
  - électricité, gaz et chaleur, eau et déchets par unité produite ;
  - taux de valorisation des déchets ;
  - déchets dangereux ;
  - CO₂ de l’énergie, avec les facteurs d’émission du site ;
  - incidents.
- Pour chaque indicateur, l’écran donne :
  - la référence, saisie ou calculée sur la moyenne de l’an dernier ;
  - l’objectif, saisi ou déduit d’une baisse visée en % ;
  - le dernier mois et l’écart à la référence ;
  - la courbe sur 12 mois ;
  - un détail sur 24 mois avec le tableau des relevés.
- Les incidents environnementaux et les presque-incidents se déclarent avec une action corrective (catégorie Environnement).
- Les obligations du site (contrôles, déclarations, registres) se suivent avec leur périodicité et leur échéance, à partir d’exemples à adapter.
- La vue groupe montre chaque site face à ses objectifs.
- « À surveiller » signale un mois non saisi ou une obligation en retard.
- La revue mensuelle et le COPIL ont un bloc Environnement.

Données :
- `gains[]` étendus : `family`, `nature`, `target`, `per_year`, `recurring`, `euro_rate`, `cost`, `start_date`, `validated_at`, `checks[]` ;
- nouvelles collections `gainTargets[]`, `envMonths[]`, `envEvents[]`, `envDuties[]` et `envSites[]`.

## 8.36.0 — 7 novembre 2026

**Le TRS du poste : la feuille de poste saisie, le TRS calculé selon la NF E60-182 et envoyé au pilotage.**

- L’onglet Observer › Micro-arrêts devient Observer › TRS (« TRS et arrêts de ligne »). Une ligne porte en plus sa cadence théorique (pièces par heure) et la durée d’un poste.
- La feuille de poste est saisie par ligne, par jour et par équipe (matin, après-midi, nuit, journée). Elle comprend :
  - la durée du poste et les arrêts planifiés ;
  - les arrêts au-delà du seuil (nature, minutes, détail) ;
  - les micro-arrêts, en nombre de bâtons ou en minutes ;
  - les pièces bonnes, les rebuts et la cadence théorique.
- La saisie reprend ce qui est déjà connu :
  - « Reprendre les pannes TPM du jour » ajoute les pannes terminées de la machine reliée ;
  - « Reprendre » ajoute les micro-arrêts comptés au poste ce jour-là.
- Le résultat se calcule pendant la saisie : disponibilité × performance × qualité = TRS, avec le temps requis, les arrêts, les micro-arrêts, l’écart de cadence et la non-qualité. Des alertes signalent une cadence manquante, des pièces au-delà de la cadence ou des arrêts plus longs que le temps requis. Une seule feuille par ligne, jour et équipe.
- Le calcul suit la NF E60-182 :
  - temps requis = durée du poste − arrêts planifiés ;
  - temps de fonctionnement = temps requis − arrêts ;
  - temps net = pièces produites × temps de cycle théorique ;
  - temps utile = pièces bonnes × temps de cycle théorique ;
  - TRS = temps utile / temps requis.
- Le TRS du site, jour par jour (somme des temps utiles ÷ somme des temps requis de ses lignes), devient le relevé TRS du pilotage, source « Feuilles de poste ». Il est recalculé à chaque enregistrement ou suppression. Un relevé du même jour venu d’une autre source (SEQUOIA, import) est conservé.
- La page de la ligne affiche :
  - le TRS et sa décomposition sur 7 ou 30 jours ;
  - « Où part le temps requis » : temps utile, arrêts, micro-arrêts, écart de cadence, non-qualité ;
  - les feuilles de poste.
- Le C du TOP 5 affiche le TRS du dernier jour saisi (D, P, Q).
- La feuille de poste à imprimer (A4) reprend les mêmes cases : temps, arrêts, bâtonnage des micro-arrêts par heure, pièces, visa.
- « Feuille de poste » est ajoutée au menu de création.

Données : `trsShifts[]` (non indexée). `mlLines[]` porte `rate_ph` et `shift_min`.

## 8.35.0 — 7 novembre 2026

**Micro-arrêts de ligne, et l’application reprise pour le terrain : doigts gantés, téléphone, tablette du tableau.**

Micro-arrêts (Observer › Micro-arrêts) :
- Une ligne ou un poste a :
  - son seuil, au-delà duquel l’arrêt est une panne (5 min par défaut) ;
  - la durée type d’un arrêt compté (1 min) ;
  - son temps d’ouverture du jour ;
  - son objectif de minutes perdues ;
  - ses causes (huit par défaut, modifiables).
- Au poste, un geste suffit :
  - toucher la cause compte un arrêt avec la durée type ;
  - « La ligne s’arrête » lance le chronomètre, et la cause touchée quand la ligne repart enregistre la durée réelle.
  - « Annuler le dernier » corrige une erreur de doigt.
- Un arrêt chronométré au-delà du seuil se déclare comme panne en TPM : machine, heures et cause sont repris. On peut aussi le compter quand même en micro-arrêt.
- La lecture du jour et sur 7 ou 30 jours donne :
  - les arrêts et les minutes perdues par jour suivi ;
  - les points de TRS perdus (minutes perdues divisées par le temps d’ouverture) ;
  - le Pareto des causes avec la part cumulée ;
  - les arrêts par heure ;
  - les 14 derniers jours contre l’objectif.
- La cause n°1 peut aller au TOP 15 (lettre C) ou devenir une action.
- Une ligne au-dessus de son objectif apparaît dans « À surveiller ».
- Le C du TOP 5 affiche les micro-arrêts du jour.
- Une feuille de bâtonnage (causes par heure, A4 paysage) sert aux lignes sans téléphone.
- « Micro-arrêt » est ajouté au menu de création.

Ergonomie terrain :
- Sur téléphone et tablette :
  - boutons, puces, onglets, listes et champs font au moins 44 px de haut ;
  - cases à cocher de 22 px ;
  - liens agrandis au toucher sans changer la mise en page.
- Le texte d’aide, les pastilles, les étiquettes et les tableaux passent à 13 px au moins (12 px pour les surtitres).
- Les matrices de maturité et d’indicateurs gardent des cases de 40 px au toucher. Elles défilent sur le côté, avec la colonne des sites fixe.
- L’écran atelier agrandit le TOP 5 pour une lecture à distance : lettres, boutons « Bonne journée » / « Écart », escalades et réponses à dire.

Données : `mlLines[]` et `microStops[]` (non indexées, 120 jours de comptages conservés).

## 8.34.0 — 7 novembre 2026

**La cascade : TOP 5 → TOP 15 → revue hebdomadaire → revue mensuelle → COPIL, COMEX, et la réponse qui redescend.**

- Les niveaux gardent leurs noms de terrain : N1 · TOP 5 (atelier), N2 · TOP 15 (site), N3 · revue hebdomadaire du site, N4 · Groupe. Cela vaut dans Aujourd’hui, les escalades et les routines.
- TOP 5 : le point SQCDP du jour, lettre par lettre (« TOP 5 · Le point du jour », « Démarrer le TOP 5 »).
  - Un écart devient un sujet remonté au TOP 15.
  - « Réponses à dire à l’équipe » affiche les réponses venues du dessus. « Dit à l’équipe » ferme la boucle.
- TOP 15, un par site, chaque jour ouvré, 15 min. Son dossier comprend :
  - la sécurité des dernières 24 h ;
  - les lettres SQCDP de chaque atelier et les TOP 5 tenus ;
  - ce que les TOP 5 ont remonté : répondre, ou cocher « Monter à la revue hebdomadaire du site » ;
  - les réponses à redescendre ;
  - les actions.
- Revue hebdomadaire et revue mensuelle : « Remonté du niveau du dessous » et « Réponses à redescendre ».
  - La revue mensuelle peut porter un sujet au COPIL ou au COMEX, où il rejoint les décisions à prendre.
- La réponse redescend jusqu’au niveau qui a remonté, même quand elle vient du COPIL ou du COMEX. La boucle n’est fermée qu’une fois la réponse redite à ce niveau.
- « La cascade » en tête des réunions montre, pour chaque niveau :
  - ce qui y attend une réponse ;
  - ce qui doit y être redit ;
  - les TOP 5 et TOP 15 tenus aujourd’hui.
  - Elle donne aussi les boucles fermées sur 30 jours, le délai moyen et les boucles ouvertes depuis plus de 7 jours.
- La page des réunions suit l’ordre de la cascade, du TOP 15 au COMEX. « Compléter la cascade » ajoute les TOP 15 aux instances déjà en place.

Données :
- `topics[]` porte en plus `answered_at`, `answered_by`, `returned_at`, `returned_by` et `carried_by`.
- `escalations[]` porte en plus `origin_level`, `forum`, `path[]`, `answered_at`, `answered_by`, `returned_at` et `returned_by`.
- La cadence « Chaque jour ouvré » est ajoutée.

## 8.33.0 — 7 novembre 2026

**Réunions de pilotage : COMEX, COPIL, revue mensuelle des sites, revue hebdomadaire de chaque site.**

- Nouvel onglet Voir › Réunions. « Mettre en place les quatre instances » crée le COMEX (trimestriel), le COPIL amélioration continue (mensuel), la revue mensuelle des sites (avec le directeur opérationnel Groupe) et une revue hebdomadaire par site.
  - Les revues hebdomadaires sont réparties du lundi au jeudi.
  - Cadence, date, heure, durée, animateur et participants se modifient.
- Le dossier de séance se prépare seul à partir des données. Chaque point a sa durée :
  - sécurité ;
  - actions de la dernière réunion ;
  - indicateurs hors cible, avec leur lecture et leur réponse ;
  - performance par site ;
  - chantiers (météo, étape, sans point depuis 7 jours) ;
  - actions en retard ;
  - ce que le site attend du Groupe ;
  - bonnes pratiques à partager ;
  - gains validés ;
  - programme amélioration continue (jalons et priorités) ;
  - risques et points bloquants ;
  - décisions à prendre.
- Pendant la réunion :
  - présents, une note par point, décisions prises ;
  - réponse aux décisions attendues, qui les ferme ;
  - actions qui, quoi, pour quand.
  - Le brouillon est gardé sur l’appareil.
- « Clore la réunion » :
  - enregistre le relevé de décisions, à imprimer ;
  - crée les actions et fixe la prochaine date.
  - Les actions reviennent au point « Actions de la dernière réunion ».
- « Imprimer le dossier » prépare la lecture avant la réunion. « Agenda (.ics) » ajoute la série à Outlook avec sa récurrence.
- L’accueil rappelle la réunion du jour et du lendemain, avec le dossier prêt.
- Accès :
  - Le directeur de site voit et tient la revue hebdomadaire de son site, et voit la revue mensuelle et le COPIL.
  - La DG consulte.

Données : nouvelles collections `instances[]` et `instanceSessions[]` (non indexées) ; les actions nées en réunion portent `meeting_id` et `meeting_series`.

## 8.32.0 — 7 novembre 2026

**Connecteurs : d’où viennent les chiffres, et comment les faire arriver sans ressaisie.**

- « D’où viennent les relevés » : pour chaque site et chaque indicateur, le dernier relevé, son origine et son âge.
  - Origines : saisi, importé, calculé, à vérifier, exemple.
  - En orange, ce qui est plus ancien que la fréquence de l’indicateur ou manquant.
- « Importer un fichier » en trois temps :
  - un modèle pré-rempli : une ligne par site et indicateur, séparateur « ; », lisible dans Excel ;
  - le fichier ;
  - la vérification ligne à ligne, avec l’aperçu et l’état de chaque relevé, puis la confirmation.
- Pendant l’import :
  - Les lignes sans valeur sont ignorées.
  - Pour le reste, c’est tout ou rien.
  - Les lignes en erreur se téléchargent avec leur motif et leur numéro de ligne d’origine.
- « Systèmes sources » suit le chemin Cadrer → Contrat → Essai sur fichier → Import régulier → Automatique, avec le contact technique et la fréquence.
  - « + SEQUOIA » prépare la fiche en un geste.
- « Fiche de raccordement » à imprimer et remettre à l’informatique. Elle contient :
  - les colonnes du fichier, les indicateurs attendus avec leur définition, et les codes des sites et ateliers ;
  - les contrôles à l’import, les règles de sécurité et les étapes.
- En bas de page :
  - le journal des imports, qui indique aussi le nombre de lignes ignorées ;
  - la file de synchronisation (préparation serveur).

Données : `connectors[].status` accepte en plus « Import régulier » et « Automatique » ; `syncLog[]` porte `ignored`.

## 8.31.0 — 7 novembre 2026

**Paramètres : ce que l’appli doit connaître, et ce qui manque encore.**

- En tête, « État du paramétrage » : neuf points, un score et une barre.
  - Chaque site a un responsable, un atelier et au moins une personne déclarée.
  - Chaque indicateur a un propriétaire, sa définition, sa formule et sa source.
  - Les seuils vert et orange sont cohérents avec la cible et le sens.
  - Les relevés sont à jour selon la fréquence de chaque indicateur.
  - Les décideurs d’escalade et les équipes de relève sont définis.
- Chaque point manquant nomme les sites ou indicateurs concernés et mène à l’onglet qui le corrige. Sur un onglet, seuls ses points restent affichés.
- Les onglets deviennent lisibles :
  - Sites : responsable, ateliers, zones, personnes, dernier relevé. « Site inconnu » disparaît.
  - Ateliers et zones, regroupés par site. « + Atelier » et « + Zone » arrivent pré-remplis avec le site et l’atelier.
  - Personnes, regroupées par site, avec leur profil.
  - Indicateurs : axe, fréquence, cible et sens, seuils en barre colorée, définition, formule, source, propriétaire, sites mesurés.
  - Questionnaires et Règles.
- Les formulaires d’ajout et de modification restent ceux du référentiel. « Données et sauvegardes » est inchangé.

Données : aucune nouvelle.

## 8.30.0 — 7 novembre 2026

**Journal d’activité : qui a fait quoi, quand, en phrases lisibles.**

- Chaque événement devient une phrase :
  - « a créé l’action A-021 · … » ;
  - « a reporté l’échéance de l’action … : 12/11 → 19/11 » ;
  - « a clôturé … », « a validé … », « a changé le statut du signal … » ;
  - « a modifié les règles de management ».
- Les noms de champs sont traduits (Statut, Responsable, Échéance…). Les dates et les textes longs sont mis en forme dans « Valeurs modifiées ».
- Les événements sont regroupés par jour (Aujourd’hui, Hier, date), avec l’heure, l’auteur et, au niveau Groupe, le site.
- Filtres :
  - période (7 jours, 30 jours, tout) ;
  - type (statuts, créations, échéances, archivages, règles) ;
  - auteur, site et recherche.
- « Voir plus » charge les événements par 60.
- « Exporter (CSV) » télécharge les événements filtrés, séparés par « ; » et lisibles dans Excel.
- Auteur : chaque nouvel événement porte le nom déclaré sur l’appareil (« Je suis »), en plus du profil.
  - Avant cette version, seul le profil était enregistré.
  - Ce nom reste une déclaration locale : ce n’est pas une authentification.

Données : `activity[]` inchangé ; les nouveaux événements portent en plus `person` et `role`.

## 8.29.0 — 7 novembre 2026

**Écarts : chaque indicateur hors cible a une réponse, et l’écran dit quand réagir.**

- Une carte par indicateur hors cible : la valeur, la cible, la courbe avec la cible en pointillé et, dès 6 relevés, la zone des limites habituelles.
- L’écran lit la courbe en une phrase, pour ne réagir qu’aux vrais signaux :
  - Événement : cible zéro dépassée, chaque cas se traite.
  - Rupture : un relevé sort des limites habituelles (moyenne ± 2,66 × écart moyen entre deux relevés, carte XmR).
  - Changement de niveau : 8 relevés de suite du mauvais côté de la moyenne.
  - Dérive : 5 relevés de suite, chacun moins bon que le précédent.
  - Toujours hors cible : pas de signal, mais la moyenne n’atteint pas la cible ; il faut changer le système, pas réagir à chaque relevé.
  - En progrès, Variation normale, Trop peu de relevés.
- La réponse est visible : un problème, un chantier ou une action déjà ouverts sur l’indicateur et le site. Sinon, « Sans réponse », avec la réponse conseillée en premier :
  - QRQC pour un signal, chantier pour un écart sans signal ;
  - action rapide (quoi, qui, pour quand) ;
  - surveillance décidée, avec un motif et une date pour revoir. Échue ou rattrapée par un signal, l’écart repasse « Sans réponse ».
- Le chantier lancé depuis un écart reprend l’indicateur, la valeur actuelle, la cible et l’unité.
- Filtres Sans réponse, Pris en charge et Tous ; puces par site au niveau Groupe.
- Pilotage › « À creuser » montre la même lecture et l’état de la réponse. L’accueil signale les écarts sans réponse.
- Les liens à corriger restent réservés au Responsable Lean.

Données : nouvelle collection `gapReviews[]` (non indexée) pour les décisions de surveillance ; les réponses restent des problèmes, chantiers et actions reliés par `kpi_id`.

## 8.28.0 — 7 novembre 2026

**Fiche avant / après : deux photos côte à côte, trois lignes, une fiche à afficher, et la suite.**

- La saisie se fait au téléphone : les deux photos côte à côte, prises avec l’appareil, puis le titre, le problème, l’amélioration et le gain constaté.
  - Le bouton de fichier brut et les grands aperçus empilés disparaissent.
- Créée depuis une idée ou un Kaizen, la fiche reprend le titre, les deux photos, le problème, l’idée et le résultat.
- Une fois enregistrée, la fiche s’affiche sur une page à imprimer, sans code interne visible.
- Depuis la fiche, « Partager aux sites » ouvre une bonne pratique pré-remplie avec les deux photos.
- Les deux photos restent obligatoires. Elles sont rangées comme les autres photos de l’appli.

Données : `documents[]` de type `BEFORE_AFTER`, inchangé.

## 8.27.0 — 7 novembre 2026

**Roadmap : la revue mensuelle devient un rituel tenu et tracé.**

- « Faire la revue » passe en revue chaque jalon du plan non atteint et chaque priorité hors plan : atteint, dans les temps, à risque ou en retard.
  - Un jalon dont la date est passée arrive en retard.
  - Ce qui est à risque ou en retard demande pourquoi, en une phrase.
- La décision prise peut devenir une action datée, avec son pilote.
- « Atteint » coche le jalon du plan (Responsable Lean) ou termine la priorité. Les autres statuts ne modifient pas le plan importé.
- La revue se termine sur ce qu’on retient du mois et la date de la prochaine revue.
- Sur la page Roadmap :
  - la dernière revue, avec les points en retard ou à risque et leur décision ;
  - ce qu’on retient ;
  - la prochaine revue et l’historique des revues.
  - Le panneau fixe « Revue mensuelle attendue » est remplacé.
- L’accueil rappelle la revue quand elle est due.
- Au téléphone, les priorités hors plan se lisent en liste.

Données : nouvelle collection `roadmapReviews[]`. Le plan importé et `roadmap[]` sont inchangés, sauf les jalons et priorités marqués atteints. Rien n’est retiré.

## 8.26.0 — 7 novembre 2026

**Formation et habilitations : les échéances d’abord, la session en une fois, le dossier complet.**

- Un nouvel onglet « Échéances » liste :
  - les qualifications expirées ;
  - celles à renouveler sous 30 jours, puis sous 90 jours ;
  - les formations suivies mais pas encore validées.
- Chaque ligne propose « Enregistrer le recyclage », ou « Planifier » pour créer une action datée à l’échéance.
- L’accueil des responsables signale les qualifications à renouveler.
- « Session de formation » enregistre une session en une fois : la formation, la date, le formateur et les présents cochés dans la liste.
  - Les présents sont « Formés » (à valider au poste) ou « Validés » (preuve, niveau et validateur requis).
  - Chaque présent reçoit sa fiche avec l’échéance calculée.
- Le dossier individuel montre aussi les compétences au poste : postes tenus (polyvalence I-L-U-O), standards et leçons ponctuelles (OPL) sur lesquels la personne est formée, avec « à reformer » quand la version a changé.
- Les cases à cocher des formulaires courts (session, relève, reprise de bonne pratique) gardent leur taille normale au téléphone.

Données : `trainingRecords[]` existant. Champ ajouté : `session_id`. Aucune nouvelle collection.

## 8.25.0 — 7 novembre 2026

**Chantiers : une charte d’une page, des étapes, un point par semaine, un gain mesuré et tenu.**

- Créer un chantier : une phrase, la méthode, l’indicateur à faire bouger (aujourd’hui, cible, unité), le pilote et la date.
- La charte :
  - le problème chiffré et le périmètre ;
  - l’indicateur, avec sa référence et sa cible ;
  - le pilote, le sponsor, l’équipe et la date cible.
- L’avancement suit six étapes adaptées à la méthode (SMED, VSM, TPM, DMAIC, ou étapes génériques) qui se cochent au fil de l’eau.
  - L’étape en cours, le statut et l’avancement se calculent tout seuls. Les chantiers existants gardent leur étape.
- Le point de la semaine se fait en un geste : dans les temps, risque ou bloqué, avec une phrase obligatoire si ça coince. L’historique des points est gardé.
- Les outils du chantier sont reliés : étude SMED, équilibrage, VSM, dossier de résolution, actions.
- Le résultat :
  - les mesures dans le temps face à la référence et à la cible (barres, cible en pointillé) ;
  - le gain validé par un responsable ;
  - la tenue à 30, 60 et 90 jours.
- La clôture n’est possible qu’une fois le gain validé, l’étape de standardisation faite et les actions closes.
- Le portefeuille montre pour chaque chantier sa météo, son étape, son indicateur et sa date cible. Il signale aussi les chantiers sans point depuis 7 jours, qui remontent sur l’accueil des responsables.
- Le formulaire complet reste accessible.

Données : `projects[]` existant. Champs ajoutés : `charter`, `kpi`, `steps_done`, `weather`, `measures`, `verified`, `closed_at`. `status`, `progress`, `baseline`, `target` et `result` restent tenus à jour. Rien n’est retiré.

## 8.24.0 — 7 novembre 2026

**Relève d’équipe : préparée au poste en une minute, reprise confirmée par l’équipe entrante.**

- Préparer la relève :
  - Les deux équipes sont devinées à l’heure.
  - Six points se renseignent en un geste : sécurité, qualité, machines, production, matière et flux, effectif. Pour chacun : RAS, à surveiller ou problème, avec un mot si ce n’est pas RAS.
  - Une machine en panne déclarée en TPM est proposée d’elle-même en problème.
- Ce qui est en cours est proposé tout seul : signaux ouverts, actions en retard ou du jour. Les plus urgents sont déjà cochés.
- L’équipe sortante donne trois priorités au plus à l’équipe entrante. La relève peut être gardée en brouillon.
- La carte de relève se lit d’un coup d’œil :
  - les problèmes d’abord, puis ce qui est à surveiller, puis les points RAS ;
  - l’âge de la relève.
- « Lire et reprendre » : l’équipe entrante pose sa question si besoin, puis confirme « J’ai repris ». L’équipe sortante voit qui l’a reprise et la question posée.
- Le formulaire complet reste accessible. Les anciennes relèves s’y ouvrent telles quelles.

Données : `handovers[]` existant. Champs ajoutés : `checks`, `priority_list`, `extra`, `ack_note`. Les champs `situation`, `safety`, `quality`, `production`, `staffing` et `priorities` sont remplis à partir des six points. Rien n’est retiré.

## 8.23.0 — 7 novembre 2026

**Signal terrain : signaler en 20 secondes, prise en charge à l’heure près, réponse visible par l’auteur.**

- Signaler se fait en un écran.
  - Photo d’abord, puis une phrase.
  - « C’est… » : un danger, ça bloque, ou à traiter.
  - Ensuite le thème, l’endroit (proposé parmi les zones, machines et ateliers du site) et son nom.
- En cas de danger, l’écran rappelle les consignes de mise en sécurité et demande ce qui a été fait tout de suite : machine arrêtée, zone balisée, chef prévenu.
- La prise en charge est attendue à l’heure près : 15 minutes pour un danger, 1 heure si ça bloque, 4 heures sinon.
  - Le délai s’affiche sur chaque signal.
  - Un signal en retard remonte sur l’accueil des responsables.
- Côté responsable :
  - « À prendre en charge » en tête de la page des signaux, les dangers d’abord ;
  - « Je m’en occupe » en un geste ;
  - « Réglé » avec ce qui a été fait.
- « Ça revient » : trois signaux du même thème au même endroit en 30 jours proposent d’ouvrir un QRQC avec l’historique.
- Côté auteur : « Mes signaux » sur l’accueil et sur la page montre où en est chaque signal et ce qui a été fait.
- Le formulaire complet et le circuit vérifié (résolu, vérifié, clos) ne changent pas.

Données : `signals[]` existant. Champs ajoutés : `ack_due_at`, `taken_by`, `stopped`. Le champ `author` reçoit le nom saisi. Rien n’est retiré.

## 8.22.0 — 7 novembre 2026

**Bibliothèque : chaque fiche guide mène à son outil.**

- Chaque fiche se lit au téléphone : à quoi elle sert, quand l’utiliser, la séquence, les pièges à éviter et ce qu’on obtient.
- Un bloc « Dans l’appli » ouvre les outils refaits qui vont avec la fiche, selon le profil.
  - Exemples : 5S, SMED, TPM, VSM pas à pas, Yamazumi, A3 / 8D / QRQC, Ishikawa, 5 pourquoi, audit 50 critères, Gemba, rapport d’étonnement, SQCDP, idées, OPL, polyvalence, bonnes pratiques, déploiement, Hoshin, Roadmap.
  - Une fiche sans écran dédié le dit clairement.
- « J’ai un problème » propose maintenant les 18 situations. Chacune donne son premier geste, sa fiche et son outil.
  - Trois situations pointaient vers des fiches inexistantes ; elles sont corrigées.
  - Quatre situations sont nouvelles : idées qui ne remontent pas, erreur qui revient, poste tenu par une seule personne, un autre site a trouvé mieux.
- Trois nouvelles fiches (33 au total) : Leçon ponctuelle (OPL), Polyvalence I-L-U-O, Idées et Kaizen des équipes.
- Les étiquettes sont en clair et en français.
  - Livrables : « Carte de l’état actuel » au lieu de « Current State », « Retour d’expérience » au lieu de « REX ».
  - Checklists : « Temps de cycle mesurés au poste » au lieu de « CT ».
  - « Standard Work » devient « Standard de poste ».
- Le titre de la fiche, sombre sur fond sombre, n’était presque pas lisible. Il est maintenant lisible.
- La checklist « Suivre la démarche » reste disponible sous la fiche, avec son avancement par site.

Données : aucune nouvelle collection. Les démarches restent dans `toolRuns[]`.

## 8.21.0 — 7 novembre 2026

**Bonnes pratiques partagées entre sites (Yokoten) et leçons ponctuelles (OPL).**

- Bonnes pratiques : chaque site voit le catalogue des pratiques publiées par les autres.
  - Photo avant et après, résultat chiffré (avant → après), effort pour la refaire, et où en est chaque site.
  - Les pratiques que le site n'a pas encore regardées sont signalées « Nouveau pour vous ».
- La fiche d'une page : le problème, ce qu'on a fait, le résultat et sa preuve, l'effort et le coût, les conditions pour la refaire ailleurs, où la voir, le contact.
  - Brouillon, demande de validation, puis publication par le responsable Lean.
  - La fiche s'imprime en A4.
- Chaque site choisit au lieu de se voir imposer la pratique.
  - « Ça nous intéresse », puis « On l'essaie chez nous » (pilote, date, adaptation, action dans le plan du pilote) ou « Pas pour nous » avec la raison.
  - Ensuite le résultat prouvé chez soi (photo, avant → après, preuve, validateur), qui clôt l'action d'essai, puis « Déployée » avec le standard du site.
  - Ce que le site a amélioré au passage revient sur la fiche du site d'origine.
- Déploiement : tableau pratiques × sites, avec les reprises prouvées par site et le délai entre publication et déploiement.
- Leçons ponctuelles (Pérenniser › OPL), pour tous les profils.
  - Un point par leçon. Deux photos selon le type : bon / pas bon, à faire / danger, avant / après, défaut / parade.
  - Trois points clés au plus, le pourquoi, la durée au poste.
  - Validée par le chef d'équipe ou le responsable.
  - Former l'équipe : montrer, expliquer, faire faire, vérifier, puis noter qui est formé, quand, par qui et sur quelle version.
  - L'OPL A4 porte la grille de signatures. Une nouvelle version repasse en validation et se présente de nouveau à l'équipe.
- Liens :
  - « Partager aux sites » depuis une idée dont le gain est validé ;
  - « Faire l'OPL » depuis une bonne pratique ou une reprise ;
  - OPL dans le bouton « + » ;
  - sur l'accueil : pratiques d'autres sites à regarder, essais à conclure, OPL à présenter.

Données : `practices[]` et `deployments[]` existants, avec des champs ajoutés. Nouvelle collection `opls[]`. Rien n'est retiré.

## 8.20.0 — 7 novembre 2026

**VSM pas à pas, avec les symboles normalisés et l’échelle de temps.**

- Une VSM s’ouvre désormais sur un éditeur pas à pas, pensé pour le téléphone.
  - Demande et temps net ; fournisseur, livraisons, client et pilotage.
  - Pour chaque processus, le stock devant lui (en pièces, converti en jours) et sa boîte de données : temps de cycle, valeur ajoutée, changement de série, disponibilité, opérateurs, rebut.
  - Puis le stock de produits finis. Les étapes se réordonnent et se retirent.
- La carte se dessine toute seule avec les symboles d’usage : usines fournisseur et client, contrôle de production et flux d’information, boîtes processus et boîtes de données, triangles de stock, flèches poussées, éclairs Kaizen.
  - L’échelle de temps montre les jours de stock en haut et les secondes de valeur ajoutée en bas, avec le délai total, la valeur ajoutée et leur rapport.
  - Le goulot est en contour épais, une étape au-dessus du takt en rouge. Carte à afficher en A4 paysage.
- État actuel et état futur (copie de l’actuel), comparés sur le délai, les stocks, la valeur ajoutée et le nombre d’étapes. Chaque éclair Kaizen devient une action datée.
- L’éditeur graphique libre et le tableau restent accessibles depuis la VSM ; les VSM existantes s’ouvrent telles quelles.
- La valeur ajoutée d’une étape ne peut pas dépasser son temps de cycle.

Données : documents VSM existants ; champs ajoutés `supplier`, `customer`, `delivery`, `info`, `fg_wip` et, par processus, `order`, `scrap`, `burst`, `burst_action_id` ; rien n’est retiré.

## 8.19.0 — 7 novembre 2026

**SQCDP au quotidien : le point du jour, les lettres du mois, la tenue du rituel et les escalades.**

- « Le point du jour » en tête de Voir › SQCDP (et du point de pilotage) : pour chaque lettre S, Q, C, D, P, « Bonne journée » ou « Écart » en un geste. Un écart demande ce qui s’est passé, en une phrase, et devient un sujet du TOP 15 (axe de la lettre, priorité haute pour la sécurité).
- Les lettres du mois, comme au tableau de l’atelier : un calendrier par lettre, jours verts, rouges, week-ends et jours à venir ; un jour passé se corrige d’un geste. Mois précédents consultables. Lettres à afficher en A4 paysage.
- Le point se démarre et se clôt : durée, présents (repris du dernier point et des équipes de polyvalence) et sujets ouverts sont enregistrés. Tenue du mois : points tenus, durée moyenne, présence moyenne.
- Escalades en attente de réponse, avec leur niveau et leur âge (en rouge au-delà de 24 heures). « Répondu » les clôt avec la réponse ; délai moyen de réaction du mois.
- Un seul chronomètre de point sur la page.

Données : nouvelles collections `sqcdpDays` et `meetings` ; les sujets créés depuis une lettre portent `source: "SQCDP"` ; les escalades reçoivent `answered_at` ; rien n’est retiré.

## 8.18.0 — 7 novembre 2026

**Équilibrage et goulot : le Yamazumi, du chronomètre au rééquilibrage.**

- Nouvel onglet Résoudre › Équilibrage. Une étude par ligne : demande par jour et temps d’ouverture net (le takt se calcule), postes et nombre d’opérateurs, chantier lié.
- Temps relevés au téléphone, poste par poste : « Fin d’élément », puis « Fin du cycle » ; le chrono reprend si l’appli se ferme. Saisie à la main en secondes ou en minutes:secondes. Chaque élément est valeur ajoutée, nécessaire ou gaspillage, en un geste.
- Yamazumi : une colonne empilée par poste face à la ligne du takt, le goulot entouré, le temps de chaque poste. Capacité par jour face à la demande, efficacité d’équilibrage, opérateurs nécessaires.
- Rééquilibrer : « Figer l’état actuel » garde l’avant. On réduit, supprime ou déplace les éléments du goulot vers un autre poste, et le graphique suit. Le bilan compare avant et après (goulot, capacité, équilibrage, gaspillage).
- Les gaspillages deviennent des actions datées du plan. Yamazumi à afficher en A4 paysage. La fiche guide « Identifier et exploiter un goulot » mène à l’outil.

Données : nouvelle collection `balances` ; les actions portent `balance_id` (origine « Équilibrage ») ; rien n’est retiré.

## 8.17.0 — 7 novembre 2026

**Idées et Kaizen : une idée en 30 secondes, une réponse sous 48 heures, les réalisations à la vue de tous.**

- « Proposer une idée » (accueil, bouton « + », Résoudre › Kaizen) ouvre un formulaire court pour tous les profils, opérateurs compris : photo d’abord, ce qui ne va pas, mon idée, « je peux le faire moi-même » ou « il faut de l’aide », zone, nom (retenu pour la fois suivante).
- Résoudre › Kaizen devient la page des idées.
  - « À répondre », avec le temps d’attente ; au-delà de 48 heures, l’idée passe en rouge et remonte dans « À surveiller ».
  - Deux réponses : « On le fait » (qui, pour quand) ou « Pas maintenant » (avec la raison, obligatoire).
  - « C’est fait » : photo après et ce que ça a changé ; le responsable valide le gain.
- Mur des idées réalisées avec photos avant / après et « Bravo » (un par personne). Fiche Kaizen d’une page à imprimer. Chiffres du mois : idées, en attente, réponses sous 48 h, réalisations.
- L’auteur voit la réponse à ses idées sur l’accueil, sous « Un problème au poste ? ».
- Le registre en neuf étapes et le registre des gains restent dans l’onglet « Registre et gains ». Une idée créée depuis un autre dossier garde le formulaire complet.

Données : `kaizens[]` reçoit `proposer`, `self`, `before_photo`, `after_photo`, `decision`, `done_at`, `kudos` ; rien n’est retiré.

## 8.16.0 — 6 novembre 2026

**Polyvalence : la matrice I-L-U-O par équipe et par poste.**

- Nouvel onglet Pérenniser › Polyvalence. Une matrice par équipe : les postes (repris des standards de poste en un geste, avec une cible d’autonomes par poste) et les personnes.
- Chaque case : pas formé, I (en formation), L (accompagné), U (autonome, qualité et cadence) ou O (formateur), en un geste, avec la date et l’évaluateur. L’historique est gardé.
- À partir de L, la formation peut être enregistrée sur la version en vigueur du standard du poste. La matrice le signale d’un point bleu.
- Lecture immédiate : postes fragiles (une seule personne autonome ou aucune), postes sous la cible, postes tenus par personne, et « À former en priorité » (les personnes les plus proches de U sur les postes en manque).
- Matrice à afficher en A4 paysage. Les postes fragiles remontent dans « À surveiller » pour le chef d’équipe, le directeur de site et le responsable Lean.
- Correction : à l’arrivée sur Audits ou Chantiers, l’onglet du haut est bien surligné (il ne l’était qu’après un passage par 5S ou SMED).

Données : nouvelle collection `skillsMatrix` ; les standards reçoivent les personnes formées dans `structured_data.st.trained` ; rien n’est retiré.

## 8.15.0 — 6 novembre 2026

**TPM et maintenance autonome : les machines tenues par leurs équipes.**

- Nouvel onglet Observer › TPM. Machines par site et zone, avec leur criticité (A, B, C). Les responsables d’équipe, de site et Lean les ajoutent.
- Étiquettes d’anomalie au téléphone, photo d’abord : fuite, saleté, usure, desserrage, bruit, source de saleté, accès difficile, sécurité. Bleue si l’équipe la traite, rouge s’il faut la maintenance ; une anomalie de sécurité est rouge et à traiter le lendemain. On la traite en disant ce qui a été fait, avec la photo après.
- Standard CIL par machine : nettoyer, inspecter, lubrifier, resserrer ; le point, comment, la fréquence, les minutes. Fiche à afficher au pied de la machine.
- Tournée CIL au téléphone : OK ou anomalie point par point, reprise si l’appli se ferme. Chaque anomalie devient une étiquette à la fin. La prochaine tournée se calcule sur la fréquence la plus courte.
- Pannes : arrêt et remise en route (un geste), cause, ce qui a été fait. Par machine sur 90 jours : heures perdues, MTTR et MTBF calendaire ; Pareto des heures perdues.
- « À surveiller » montre les machines à l’arrêt, les étiquettes en retard et les tournées en retard des machines critiques ; « + » propose « Étiquette machine » et « Panne machine ».

Données : nouvelles collections `machines`, `tpmTags`, `cilRuns` et `breakdowns` ; rien n’est retiré.

## 8.14.0 — 6 novembre 2026

**Ishikawa et 5 pourquoi : des post-it, des causes vérifiées par un fait, un arbre des pourquoi.**

- Ishikawa en trois temps.
  - **Causes** : un post-it par idée dans chacune des six familles (méthodes, machines, main-d’œuvre, matières, mesures, milieu), avec une question pour lancer l’équipe. Entrée pour noter la suivante ; on touche un post-it pour le corriger.
  - **Vérifier** : pour chaque cause, comment la vérifier, le résultat, une photo de la preuve, et le statut à vérifier, confirmée ou écartée. Les causes écartées restent tracées.
  - **Bilan** : l’arête de poisson en couleurs ; chaque cause confirmée part en 5 pourquoi ou en action datée.
- 5 pourquoi en arbre.
  - Plusieurs causes par niveau (« Autre cause »), et chaque réponse vérifiée, fausse ou à vérifier, avec sa preuve.
  - La cause racine se choisit sur une feuille, avec sa contre-mesure.
  - Le bilan relit la chaîne à l’envers avec « donc » pour tester la logique, et crée l’action.
- Depuis l’A3, le 8D ou le QRQC, « Faire l’Ishikawa » et « Faire les 5 pourquoi » ouvrent l’analyse liée au dossier. Les cases d’analyse et de cause racine en affichent le résultat.
- Une analyse se valide quand elle est complète ; la modifier ensuite la repasse en révision. Les anciens Ishikawa et 5 pourquoi en texte deviennent des post-it et un arbre à l’ouverture. Fiche imprimable.
- Correction (5S, audit 50 critères, standard de poste, SMED) : la sauvegarde automatique ne fait plus perdre le curseur, et le clavier, au milieu d’une saisie.

Données : `structured_data.ik` (Ishikawa) et `structured_data.why` (5 pourquoi). Les rubriques texte précédentes restent tenues à jour. Les actions portent `origin_id` = le document et `problem_id` = le dossier.

## 8.13.0 — 6 novembre 2026

**SMED : chronométrer un changement au téléphone, séparer interne et externe, transformer et prouver le gain.**

- Nouvel onglet Résoudre › SMED. Une étude par changement (machine, pilote, cible en minutes, changements par semaine, chantier lié).
- Chrono au téléphone : « Démarrer au dernier bon produit », un gros bouton « Fin d’étape » par opération, « Premier bon produit · fin ». Les opérations se nomment pendant ou après, sans que le clavier gêne le chrono. Le chrono continue si l’appli se ferme et réapparaît dans « À surveiller ». Saisie à la main possible (min:s).
- Chaque opération est interne (machine arrêtée) ou externe (machine en marche), en un geste. Puis, pour chaque opération interne : passer en externe, réduire (avec la nouvelle durée), supprimer ou garder, et comment.
- Diagramme avant / après / machine en marche, arrêt observé et visé, gain par changement et en heures par semaine.
- Les transformations deviennent des actions datées du plan (origine SMED). Les changements suivants se mesurent contre la cible, en barres avec la cible en pointillé.
- « Créer le standard de changement » écrit le standard de poste : d’abord ce qui se prépare machine en marche, puis les opérations machine arrêtée. Les chantiers SMED proposent « Chronométrer en SMED ».

Données : nouvelle collection `smed[]` ; les actions portent `smed_id` (pas d’`origin_id`, la collection n’étant pas indexée) ; rien n’est retiré.

## 8.12.0 — 6 novembre 2026

**Standard de poste : des étapes en photo, des points clés et leurs raisons, comme la méthode TWI.**

- Chaque étape importante a sa photo (prise au poste, annotable au doigt), son intitulé, ses points clés typés sécurité ⚠, qualité ✓ ou geste ✋ (un geste pour changer le type), la raison et le temps. « Photo d’abord » crée l’étape à partir de la photo ; les étapes se déplacent et se suppriment au doigt.
- Protections (EPI) en un geste, zone 5S du poste, réaction en cas d’écart (« Arrêter, sécuriser, prévenir le chef d’équipe » par défaut), temps de cycle calculé.
- Validation : qui valide et la date d’entrée en vigueur ; pas de validation sans étapes nommées ni point clé. Modifier un standard validé le remet en révision ; la validation suivante crée une nouvelle version.
- Formation : les personnes formées, par version, avec le rappel des quatre temps de la formation TWI (préparer, montrer, faire faire, suivre).
- Fiche au poste en A4 paysage : EPI, une carte par étape avec photo, points clés et raison, réaction en cas d’écart, version et validation.
- La zone 5S montre ses standards et en crée un ; « + » propose « Standard de poste ». Les anciens standards en texte restent lisibles, et leur séquence peut devenir les étapes en un geste.

Données : `documents[]` de type STANDARD, `structured_data.st` (étapes, points clés, EPI, zone, validation, formés) ; rien n’est retiré.

## 8.11.0 — 6 novembre 2026

**Audit terrain 50 critères : la même ergonomie que le 5S.**

- Un domaine par étape, cinq critères, six gros boutons de 0 à 5 avec le niveau en clair (absent, ponctuel, partiel, appliqué, maîtrisé, durable) ; l’échelle complète est à un geste.
- Une preuve par critère : un fait observé, un document ou une photo. La note se colore sur place, l’écran ne saute pas, le brouillon est gardé à chaque geste ; « Plus tard » ou la croix ne perdent rien.
- Bilan : score /100, radar des 10 domaines et barres par domaine, comparés à l’audit précédent du même périmètre ; les domaines incomplets mènent à leur étape.
- Les critères notés sous 3 deviennent des actions datées du plan, une par critère (0 et 1 cochés d’office ; un 0 ou un 1 en sécurité est prioritaire, sous 7 jours). Fini les actions par domaine sans date.
- Rapport imprimable : score et évolution, radar, synthèse, actions, critères avec leur preuve et leur photo ; « Refaire un audit de ce périmètre ».
- Les audits personnalisés gagnent les mêmes boutons de note à la place de la liste déroulante.

Données inchangées (`audit_data.criteria`, `domain_scores`, score sur 250) ; chaque critère peut porter une photo et les éléments de son action.

## 8.10.0 — 6 novembre 2026

**5S : un vrai outil, zone par zone, pensé pour le téléphone.**

Inspiré de ce que proposent les logiciels 5S du marché (zones, photo de l’état de référence, audit court sur mobile, radar, étiquettes rouges), avec l’ergonomie du terrain.

- Nouvel onglet Observer › 5S (Responsable Lean, directeurs, chefs d’équipe), juste après Gemba ; aussi dans « + » (Audit 5S, Étiquette rouge).
- Des zones : un périmètre tenu par une équipe, avec un pilote, une cible (80 % par défaut), un rythme d’audit (semaine, quinzaine, mois) et jusqu’à trois photos de l’état de référence. Chaque zone a sa carte : score, tendance, les 5 S en barres colorées, prochain audit, étiquettes rouges. Au niveau Groupe, les zones sont rangées par site avec leur moyenne.
- L’audit au téléphone : une étape par S, trois questions concrètes chacune (dont la règle des 30 secondes et les accès sécurité dégagés), trois gros boutons Non / Partiel / Oui ou « Sans objet », la photo de référence sous les yeux. Une note et une photo ne sont demandées qu’en cas d’écart. Le brouillon est gardé à chaque geste ; « Plus tard » ou la croix ne perdent rien. Pour le 5e S, l’appli rappelle la date du dernier audit et l’avancement de ses actions.
- Le bilan : score et radar des 5 S contre la cible et l’audit précédent ; chaque écart peut devenir une action du plan (un « Non » est coché d’office, un écart sécurité est prioritaire et à traiter sous 48 h).
- Étiquettes rouges numérotées (ER-001…) : photo, objet, raison, décision (jeter, déplacer, réparer, garder), responsable et échéance ; étiquette imprimable à poser sur l’objet ; traitement tracé.
- Fiche de zone à afficher au poste : photo de référence, radar, tendance, prochain audit, actions et étiquettes en cours, sur une page A4.
- L’accueil signale les audits 5S en retard et les étiquettes rouges dépassées. Audits renvoie vers le 5S ; les audits 5S n’entrent plus dans les chiffres de l’audit terrain 50 critères. La fiche « 5S utile et maintenu » de la bibliothèque mène au 5S.

Données : `zones[].five_s` (rythme, cible, photos de référence), audits de type « 5S » avec `zone_id` et `five_s` (réponses, scores par S), nouvelle collection `redTags`. Rien n’est retiré : l’ancien modèle de document « Audit 5S » et les audits existants restent lisibles.

## 8.9.0 — 6 novembre 2026

**Rapport d’étonnement : la synthèse des Gemba pour le COMEX, prête à imprimer.**

- Nouvel onglet Observer › Rapport d’étonnement (Responsable Lean, directeurs de site), pour le Groupe ou pour un site, sur une période choisie (par défaut depuis le premier Gemba).
- En tête : visites, sites, notes et photos de la période, et votre « message clé ».
- « Où regarder » : notes par site et par famille, risques immédiats en rouge, points forts et actions ouvertes ; les familles vues sur plusieurs sites sont reprises en « points communs ».
- Un bloc par thème (sécurité d’abord) : le constat site par site, les risques à vérifier, les questions ouvertes, les pistes et jusqu’à trois photos ; à côté, vos mots en quatre cases (analyse, enjeu, recommandation, action 2027), enregistrés au fil de la saisie.
- Points forts à garder et à partager, actions déjà engagées depuis ces visites (retards en rouge), note de méthode : observations à confirmer, pas un plan d’action définitif.
- Impression en A4 sur deux colonnes, sans cases vides ; « Copier le texte » pour un mail, Word ou PowerPoint.

Nouvelle donnée : `data.etonnement`, par périmètre (Groupe ou site), conservée par la sauvegarde exportée.

Pour le service informatique : `deploy/` (configurations IIS, nginx et Apache avec en-têtes de sécurité vérifiés sur tous les écrans, procédure de mise en ligne, de reprise des données et de retour arrière) et `docs/API.md` (contrat proposé pour l’étape 2 : connexion par le compte de l’entreprise, fiches, photos, droits, stockage, reprise). `scripts/serve.cjs` sert les PNG et, avec `BIA_CSP=1`, applique les mêmes en-têtes.

## 8.8.0 — 6 novembre 2026

**Calepin Gemba : noter sur le terrain au téléphone, avec photos, hors ligne.**

- Une note en dix secondes : « Photo d’abord » ouvre l’appareil photo, puis une phrase ; ou « + Note ». Chaque note a sa nature (constat, risque à vérifier, question, piste, point fort), sa famille, son heure, et peut être marquée « Risque immédiat ».
- Jusqu’à trois photos par note, prises à l’appareil ou choisies dans la galerie, annotées au doigt (entourer en rouge, jaune ou blanc).
- Les photos sont rangées dans la base photos du navigateur : des centaines de photos sans saturer la sauvegarde locale. La sauvegarde exportée (Compte) embarque les photos et les restaure à l’import. Le stockage persistant est demandé au navigateur.
- La visite affiche le décompte (constats, risques, questions, pistes, points forts, photos) et les risques immédiats à traiter ; « Avec qui ? » garde les personnes rencontrées.
- Au tri, les risques immédiats passent en premier ; une action qui en sort est prioritaire (Haute), un signal est de gravité Haute. Un point fort est gardé sans tri.
- Compte rendu de visite : risques immédiats, points forts, constats par famille, questions ouvertes, pistes, actions décidées, photos ; imprimable sur une page, copiable pour un mail, partageable depuis le téléphone. Il rappelle que ce sont des observations à confirmer, pas un plan d’action définitif.
- Hors ligne : bandeau « Hors ligne · tout reste enregistré sur cet appareil ». Installation sur l’écran d’accueil (Android : bouton « Installer » ; iPhone : Partager → Sur l’écran d’accueil), icônes du téléphone ajoutées.
- L’accueil signale le Gemba en cours, à reprendre d’un geste.
- Remarques sur l’appli : depuis « + », noter ce qui gêne ou manque sur l’écran concerné ; la liste se copie pour préparer la version suivante.

Champs ajoutés aux constats, sans rien retirer : `kind`, `urgent`, `photos`, `noted_at` ; à la visite : `people`. `photo` reste la première photo.

## 8.7.0 — 6 novembre 2026

**On écrit directement dans les cases du modèle, et chaque outil dit quand et pourquoi l’utiliser.**

- Dès la création d’un problème, on arrive sur la fiche de sa méthode (A3, PDCA, 8D, DMAIC, QRQC), le curseur dans la première case vide : on écrit dedans. Chaque case porte sa consigne en filigrane ; tout s’enregistre au fil de la saisie, sur l’appareil.
- Le sujet et le pilote se corrigent dans l’en-tête de la fiche ; la grille 5W2H (8D D2, QRQC caractérisation) est le formulaire, une case par question ; « + Ajouter une action » est dans la case du plan d’actions.
- Étape du dossier (Cadrage → Clos) et état de la fiche (Brouillon, En révision, Validé) d’un geste, avec les mêmes garde-fous qu’avant : pas de fiche validée ni de problème clos sans toutes les cases remplies et les actions closes ; valider crée une version ; modifier une fiche validée la remet en révision, modifier un dossier clos le rouvre (tracé).
- « Prochaine case » et « Écrire dans cette case ↓ » mènent à la case suivante ; ouvrir le dossier depuis Documents, une recherche ou un lien mène aussi à la fiche.
- Le formulaire question par question reste disponible : « Mode guidé ».
- Quel outil choisir, et pourquoi : en tête de Résoudre, du signal à l’outil (défaut au poste → QRQC, idée à tester → PDCA, problème qui revient → A3, client touché → 8D, complexe et chiffré → DMAIC), puis pour chaque outil quand l’utiliser, pourquoi, la durée, qui l’anime et la suite ; et les outils d’analyse (5W2H, Pareto, Ishikawa, 5 pourquoi). Les cartes du choix de la méthode et l’en-tête de chaque fiche reprennent le « quand » et le « pourquoi ».

Aucun champ nouveau : les cases écrivent dans les mêmes rubriques qu’avant.

## 8.6.1 — 6 novembre 2026

**Les fiches deviennent un résumé graphique de ce qui est écrit et mesuré.**

- Courbe de l’indicateur du dossier, points colorés selon les seuils et cible en pointillé : jusqu’à l’ouverture dans la case de départ (A3 situation actuelle, 8D D2, QRQC caractérisation, PDCA Planifier, DMAIC Mesurer), toute la courbe avec l’ouverture du dossier repérée dans la case des résultats (A3 résultats, 8D D6, QRQC vérification, PDCA Vérifier, DMAIC Contrôler).
- Objectif : départ → cible → aujourd’hui, en couleur (A3 objectif, PDCA Planifier, DMAIC Définir).
- Pareto compact, trié, avec le cumul ; lisible même dans une colonne étroite.
- Causes : la chaîne des 5 pourquoi jusqu’à la cause retenue et les branches renseignées de l’Ishikawa liés au dossier (A3 : Ishikawa et Pareto dans l’analyse, pourquoi dans la cause racine ; 8D D4, QRQC apparition, DMAIC Analyser).
- Sans indicateur ni analyse liée, rien n’est ajouté : pas de graphique vide.
- Impression : l’A3 tient sur une page A4 paysage, graphiques compris.

## 8.6.0 — 6 novembre 2026

**Résoudre : A3, PDCA, 8D, DMAIC et QRQC sur leurs modèles de référence.**

- Chaque dossier s’affiche sur la feuille de sa méthode, remplie, en pleine largeur dans Résoudre :
  - A3 : la feuille en deux moitiés, à gauche comprendre (PLAN : problème, contexte, situation actuelle avec le Pareto s’il existe, objectif, analyse, cause racine), à droite agir, vérifier, pérenniser (DO · CHECK · ACT : contre-mesures, plan d’actions, résultats, efficacité, standard, enseignements) ;
  - 8D : D0 à D8, la description en grille 5W2H, le confinement mis en avant, les causes d’apparition et de non-détection côte à côte, la clôture avec visa ;
  - QRQC : la bande Détecter → Sécuriser → Analyser → Agir → Vérifier (étapes renseignées en couleur), le fait, la sécurisation dans l’heure, la grille 5W2H, apparition et non-détection, l’action, la vérification et l’escalade ;
  - PDCA : la roue de Deming (Planifier, Faire, Vérifier, Agir dans le sens des aiguilles d’une montre) tenue par la cale du standard ;
  - DMAIC : les cinq phases en chevrons (Définir, Mesurer, Analyser, Améliorer, Contrôler), chacune avec ses outils de référence.
- Toucher une case ouvre la rubrique correspondante. Dans le formulaire, « Voir la fiche … complète » montre le modèle avec la case en cours repérée, et chaque case y est aussi accessible.
- Les actions liées au dossier apparaissent dans la case du modèle (plan d’actions, D6, action corrective, Faire, Améliorer) : quoi, qui, quand, état, retard signalé ; la liste en double sous le dossier est retirée.
- 5W2H : une ligne par question (« Quoi : … », « Où : … ») remplit la grille ; un bouton insère la trame.
- Impression / PDF : la fiche seule, à la taille de la page (A3, PDCA et DMAIC en paysage, 8D et QRQC en portrait), couleurs conservées, cases agrandies pour écrire à la main ; le papier, A3 ou A4, reste au choix.
- Nouveau problème : le choix de la méthode se fait sur cinq cartes avec la vignette du modèle et quand l’utiliser, au lieu d’un menu déroulant.

Aucune donnée n’est modifiée : mêmes rubriques, mêmes champs, seule la mise en page change.

## 8.5.0 — 6 novembre 2026

**La Roadmap reprend l’onglet « phases et actions » ; l’accueil ne montre que ce qui sert.**

- Roadmap : la frise des phases dans le temps, en mois calendaires depuis le démarrage (nov. – déc. 2026, janv. – avr. 2027…), avec les bandes BU pilotes, vague 1 et vague 2 et les sites désignés, les jalons de décision et la ligne d’aujourd’hui. Puis le tableau de l’onglet, tel quel : Phase, Période, Actions clés, Livrable(s), Planning détaillé, phase en cours repérée ; les jalons avec leurs critères de passage et leur état, les indicateurs suivis, la gouvernance, les risques et leurs parades. Le Gantt semaine par semaine du planning n’est plus dans la Roadmap.
- Hoshin : chaque étape de site affiche ses semaines du planning (S45–S52) ; les phases et les jalons sont désormais dans la Roadmap.
- Import du fichier : deux cases, cochées par défaut, retirent les exemples fictifs (objectifs et priorités de démonstration archivés, pas supprimés) et créent les objectifs du plan. Le Hoshin et la Roadmap ne montrent plus les données de démonstration après import.
- Lecture du fichier : le début du programme est la première semaine du Gantt, et non la case « Date » (qui vaut AUJOURDHUI()). Les couleurs et la légende du planning sont gardées par semaine ; le calendrier d’intégration est lu (semaines, jours, cases fusionnées sur plusieurs jours, jours grisés). Les tableaux s’arrêtent à un titre de section même sans ligne vide. Numéro de semaine ISO corrigé.
- Accueil « Ma journée » : plus de carte Gemba (il se démarre depuis + ou Observer). Une carte n’apparaît que si elle a du contenu : Cette semaine (calendrier d’intégration, Responsable Lean), Plan de déploiement (phase en cours, prochain jalon et dans combien de jours, étapes en cours des sites, regroupées quand elles sont identiques), Actions, Indicateurs en écart (les quatre plus marqués, chacun ouvre sa courbe), À surveiller (dont les constats à trier et les retours terrain). Sinon : « Rien d’urgent aujourd’hui ».

Le contenu du fichier de déploiement reste hors du code publié : il n’existe que dans les données de l’appareil qui l’a importé.

## 8.4.0 — 6 novembre 2026

**Un seul plan : la Roadmap et les objectifs Hoshin lisent le plan de déploiement.**

- Roadmap : même cap que le Hoshin, puis le calendrier du déploiement (Gantt) : phases, jalons, tâches de pilotage et étapes de chaque site, dans l’ordre des priorités, avec la ligne d’aujourd’hui. Fenêtre 6 mois, 12 mois ou tout le plan, sans menu déroulant. Toucher une étape la fait avancer, ici comme dans le Hoshin (mêmes données, mêmes droits).
- Les dates des étapes viennent du Gantt du fichier : semaines colorées du planning (S45, S1…), année lue au-dessus ; une case rouge signale une tâche en retard.
- Hoshin : « Créer les objectifs à partir du plan » construit la cascade : le cap en axe stratégique, un objectif Groupe par jalon de décision, un objectif par site rattaché au jalon qui suit la fin de son parcours (ou à sa vague). Un nouvel appel met à jour sans doublon ; les objectifs saisis à la main ne sont pas modifiés.
- Les priorités de la roadmap (résultat, propriétaire, indicateur, échéance) restent sous le calendrier.

## 8.3.0 — 6 novembre 2026

**Voir › Hoshin Kanri : le cap, les priorités des sites et le plan, sur le modèle du fichier qui a fixé les priorités.**

- Cap en tête : « D’artisan industriel à industriel artisan », le programme, la phase en cours (mois n sur N) et la fin visée.
- Priorités des sites : matrice pondérée (critères notés de 1 à 5, poids de 1 à 3, total recalculé), sites classés, TOP retenu et vagues (pilote, vague 1, vague 2). Les écarts entre le total du fichier et le total recalculé sont signalés. Le directeur de site voit le rang de son site ; la DG voit tout le classement, sans modifier.
- Plan de déploiement : frise des phases datée à partir du début du programme, phase en cours, fiches de phase (actions clés, livrables, notes), jalons de décision avec critères de passage, indicateurs suivis.
- Avancement par site, dans l’ordre des priorités : étapes du planning de chaque site (à faire → en cours → fait, d’un geste, pour le Responsable Lean ou le directeur du site) et pastilles des macro-étapes de suivi de production.
- Gouvernance, risques et parades, aspects à aborder ; la déclinaison des objectifs et la X-Matrix restent en dessous.
- Import du fichier de déploiement (.xlsx), réservé au Responsable Lean Groupe : lu dans le navigateur, résumé avant enregistrement (ce qui a été reconnu, ce qui est à vérifier), conservé sur l’appareil avec les autres données. Une nouvelle importation garde les étapes suivies, les vagues et les jalons franchis. Sans fichier, la matrice peut être créée et modifiée dans l’appli.

Le contenu du fichier n’est pas intégré au code publié : il n’existe que dans les données de l’appareil qui l’a importé.

## 8.2.0 — 6 novembre 2026

**La trajectoire BIA : d’artisan industriel à industriel artisan.**

- Le mantra d’origine revient : « D’artisan industriel à industriel artisan. » sous le logo et en tête de « Ma journée » sur téléphone.
- Le Moine devient la septième entité, partout (Analyser, Décider, Maturité, saisies, profils). Elle est ajoutée une seule fois aux données déjà enregistrées, sans rien effacer, et n’est pas réimposée si elle est archivée ensuite. Aucun relevé fictif ne lui est attribué : ses cases restent « sans mesure » jusqu’à la première saisie.
- Voir › Maturité devient la trajectoire BIA, en cinq marches : Artisan industriel, Industriel standardisé, Industriel maîtrisé, Industriel connecté (4.0), Industriel artisan (5.0). La 4.0 et la 5.0 sont des niveaux de maturité, pas un audit à part. Chaque site est placé par ses évaluations, selon une règle affichée : pas de 4.0 sans fondations Lean.
- « Prochain pas » par site : les conditions manquantes pour la marche suivante et les piliers ou critères les plus faibles, ouvrables d’un geste. Fiche d’un site : moyennes Lean, connecté et humain, radars et plans d’amélioration.
- Nouveau référentiel « Entreprise connectée et humaine » : dix critères notés de 1 à 5 sur la même échelle que les piliers Lean (données terrain, machines connectées, pilotage en temps réel, systèmes reliés, automatisation, maintenance prédictive, cybersécurité industrielle ; opérateur au centre, durabilité, résilience), chacun avec sa question.
- Comparer les sites : une seule légende (couleurs des niveaux 1 à 5 et numéros des piliers), une matrice sites × piliers colorée du rouge au vert avec la moyenne, les plus grands écarts entre sites (« une pratique à partager ? ») et des radars à zones colorées, points à la couleur du niveau, sans liste répétée sous chaque site. Date de campagne par ‹ › et comparaison à la campagne précédente d’un geste ; plus aucun menu déroulant.
- Propositions pour avancer, classées par marche, avec leur état (dans l’appli, à lancer, avec l’informatique) : une seule saisie, mêmes définitions, standards au poste ; TRS automatique sur le goulot, SEQUOIA source unique, alertes Teams, maintenance sur l’état, cybersécurité des machines ; savoir-faire transmis, pénibilité mesurée, énergie et CO₂, résilience.
- La liste de 180 fiches d’évaluation laisse place aux campagnes datées ; chaque évaluation reste ouvrable depuis sa case.

Aucune donnée existante n’est modifiée ; les droits restent ceux des profils (la DG consulte, sans saisir).

## 8.1.1 — 6 novembre 2026

**Décider et Analyser : mêmes couleurs, mêmes seuils.**

- SQCDP Groupe (Pilotage › Décider) : l’état de chaque case suit désormais la même règle que Voir › Analyser, c’est-à-dire les seuils vert et orange de chaque indicateur fixés dans Paramètres, décalés sur la cible locale. Une valeur sous la cible mais au-dessus du seuil orange passe en « Vigilance » (orange) au lieu de « Écart » (rouge). Exemple de démonstration : Ag Déco TRS 82 % pour une cible de 85 % (orange dès 75 %).
- Gris pour « sans mesure » et « à qualifier » (bordure pointillée) ; l’orange est réservé à la vigilance.
- Flèches d’évolution ↗ ↘ jugées selon le sens du progrès, vertes si favorables, comme dans Analyser.
- Bandeau : écarts, vigilances, cibles atteintes (et, s’il y en a, sans mesure / à qualifier), puis alertes et décisions.
- Les seuils appliqués sont écrits dans le détail d’une case (Décider), dans le détail d’un indicateur (Analyser) et sur chaque courbe. Les courbes portent le même statut que la case.
- Correction : l’unité « nombre » ne s’affiche plus à côté des signaux sécurité dans le SQCDP Groupe.

Aucune donnée ni aucun droit ne change. Les seuils restent modifiables dans Paramètres › Indicateurs.

## 8.1.0 — 6 novembre 2026

**Voir › Analyser : tous les indicateurs d’un coup d’œil, sans menu déroulant.**

- Groupe : une matrice sites × indicateurs (S, Q, C, D, P), plus la maturité et les actions en retard de chaque site. Les six sites et tous les indicateurs sont visibles ensemble, sur téléphone comme sur ordinateur. Chaque case est colorée selon l’état (écart, vigilance, cible atteinte, sans mesure), avec une flèche d’évolution verte si favorable et la tendance sur ordinateur. Toucher une case ouvre la courbe, la cible et les dossiers liés ; toucher un site ouvre ses courbes.
- Un site : une tuile par indicateur (valeur, cible, date, flèche, tendance) et la maturité.
- Le menu « Indicateur » disparaît. La date de la situation se parcourt avec ‹ › (relevé précédent / suivant) ; « + Relevé » reste en haut de la matrice pour les profils autorisés.
- Sous la matrice : actions en retard, problèmes ouverts et alertes critiques (un geste ouvre l’écran concerné), « À creuser » (indicateurs hors cible plusieurs relevés de suite, avec la pratique validée ailleurs), gains vérifiés. Le tableau « Écarts à analyser », redondant avec la matrice, est retiré. Énergie, déchets et CO₂ ne sont plus repliés.
- Courbes d’un site : sites et historique (Tout, 8, 4 relevés) choisis par puces. Le benchmark à un indicateur, remplacé par la matrice, est retiré de cet écran.
- Décider : la période commune du SQCDP Groupe se parcourt aussi avec ‹ ›.

Aucune donnée ni aucun droit ne change : mêmes relevés, mêmes calculs d’état, mêmes profils.

## 8.0.0 — 6 novembre 2026

**Le quotidien : une seule navigation, et ce qui sert chaque jour (Gemba, plan d’actions) en premier.**

- Une seule navigation : le menu de gauche sur ordinateur, la barre du bas sur téléphone (Accueil et les étapes du chemin). La barre d’étapes en haut des pages, le bouton maison et le menu ☰ du téléphone disparaissent ; « Plus » (outils, compte, paramètres) passe dans le bouton de contexte.
- Plus aucune pastille numérotée : ni numéro d’étape, ni compteur dans les menus. Une icône et un mot par étape. La cloche affiche un point, pas un nombre.
- Une seule ligne d’onglets en haut de page, et seulement si l’étape a plusieurs écrans. Écrans et sous-onglets fusionnés : Observer = Gemba · Signaux · Audits · Statistiques. Toucher l’étape en cours ramène à son premier onglet. Titre masqué quand il répète l’onglet actif.
- Accueil « Ma journée », par profil : carte Gemba (démarrer, reprendre la visite en cours, constats à trier, retours terrain prévus), Mes actions (en retard, cette semaine, à vérifier ; un geste ouvre la fiche rapide ; point de la semaine), À surveiller (trois sujets au plus). DG : À décider et actions en retard, sans saisie. Opérateur : Signaler et ses actions. Bandeau, compteurs, tuiles et « Reprendre mon travail » retirés.
- Gemba express : démarrer avec le site et la zone (suggestions des zones déjà visitées), question et retour prévu facultatifs ; un constat = une phrase, une photo, une famille ; « Enregistrer et suivant ». Tri des constats un par un : Action (pilote et échéance en puces, l’action part dans le plan avec sa date promise), Signal, Analyse (A3, 8D, QRQC), Rien à faire, Plus tard. Terminer la visite demande que chaque constat ait une suite. Le « + » propose « Constat de Gemba » en premier. Le formulaire complet reste accessible.
- Liste des Gemba épurée : En cours, À revoir sur le terrain, Terminés (repliés).
- Plan d’actions : la liste commence dès le premier écran du téléphone. Une ligne de filtres (pilote, Toutes, En retard, Cette semaine, À vérifier, Sécurité, Sans nouvelle, Standby ; les filtres vides sont masqués). Regroupement, « Je suis », agenda et recherche rangés derrière « Filtres ». « Faire le point » en bouton secondaire, « + Action » seul bouton principal.

Aucune donnée ni aucun droit ne change : visites, constats et actions gardent le même modèle ; chaque profil garde ses écrans.

## 7.9.0 — 6 novembre 2026

- La barre du bas (téléphone) suit le chemin du profil : Voir, Observer, Résoudre, Agir, Pérenniser (avec l’accueil quand le profil a moins de cinq étapes). Un bouton Accueil rejoint l’en-tête du téléphone. Les retards s’affichent en pastille rouge.
- Une seule hiérarchie sur tous les écrans : chemin → écran → section. Les onglets propres à chaque écran (Analyser/Décider, N1–N4, Signaux/Gemba/Statistiques, Catalogue/Personnes…, Référentiels, vues du plan d’actions) remontent sous la barre du chemin, au même endroit et avec le même style.
- Doublons retirés : lien « Audit Terrain · 50 critères » dans Terrain quand l’onglet Audits existe ; liens vers un écran hors profil supprimés (ils renvoyaient ailleurs).
- En-têtes de page homogènes : sur-titres retirés (le chemin indique l’étape), titres plus courts (« Plan d’actions »), actions regroupées à droite, une seule action principale.
- Longues listes repliées au-delà de 12 éléments (« Voir les N autres ») : la page Maturité passe d’environ 25 000 à quelques milliers de pixels.
- Cartes chiffrées plus compactes, deux par ligne sur téléphone ; champ de recherche allégé ; rappels sous le titre et plus compacts.

Aucun changement de données ni de droits : chaque profil ne voit que ses écrans, et les écrans gardent leurs fonctions.

## 7.8.0 — 6 novembre 2026

- Le chemin d’usage Lean est visible partout : **Voir → Observer → Résoudre → Agir → Pérenniser**. Le menu ne montre plus que l’accueil, ces cinq étapes (avec ce qui attend à chaque étape) et « Plus » pour les ressources et l’administration.
- Barre du chemin en haut de chaque page, avec l’étape en cours, puis les onglets de cette étape (par exemple Pilotage, Aujourd’hui, Écarts, Maturité, Roadmap, Hoshin pour « Voir »).
- Accueil : le chemin en cinq tuiles cliquables (indicateurs en écart, signaux ouverts, problèmes en cours, actions en retard, actions à vérifier), en-tête allégé.
- En-tête épuré : périmètre, atelier, profil et mode d’interface regroupés dans un seul bouton ; le bandeau de version quitte les pages (version visible dans ce panneau et en bas du menu).
- Allègement visuel : fond plus clair, ombres retirées, bordures plus fines, onglets et boutons homogènes.
- Téléphone : en-tête sur une ligne, barre du chemin défilante centrée sur l’étape en cours ; l’écran SQCDP ne déborde plus horizontalement.

Aucun changement de données ni de droits par profil. Tous les écrans restent accessibles.

## 7.7.0 — 6 novembre 2026

- Rappels : choix « Je suis » (nom du pilote, gardé sur l’appareil). Bandeau « Vos rappels » sur le Plan d’actions et sur l’accueil : en retard, échéance aujourd’hui, demain, sans nouvelle ; un clic ouvre la liste filtrée sur vos actions.
- La cloche d’alertes ajoute les échéances du jour et du lendemain et les actions sans nouvelle (rappel hebdomadaire). « Ouvrir » sur une action mène à la fiche rapide.
- Filtre « Mes actions » dans la liste.
- Agenda Outlook : « Ajouter à mon agenda » dans la fiche, « Ajouter à l’agenda » pour vos échéances à venir et « Agenda (.ics) » pour la vue affichée. Un événement par échéance, rappel la veille à 9 h, identifiant stable : réimporter met l’événement à jour.
- Les rappels ne s’envoient pas application fermée : l’agenda Outlook prend le relais sur téléphone et ordinateur.

Aucun changement de données : le nom choisi reste dans le navigateur (`biaActionMe`).

## 7.6.0 — 6 novembre 2026

- Plan d’actions trouvable en un clic : épinglé en tête du menu avec une pastille rouge des retards, et présent dans la barre du bas sur téléphone pour tous les profils.
- Écran « À traiter » : actions classées par échéance (en retard, cette semaine, ce mois-ci, plus tard, sans date, à vérifier, standby, clôturées récemment), ou regroupées par pilote, famille ou site. Les vues « Liste » et « Par famille » sont remplacées par ce regroupement ; « Par statut » et « Panneau » restent.
- Les compteurs servent de filtres : en retard, cette semaine, à vérifier, sécurité ouvertes, sans nouvelle, standby, toutes ouvertes. Un second clic retire le filtre.
- Fiche rapide en un clic sur une action : statut, pilote, échéance (raccourcis +1 semaine, +2 semaines, fin du mois), priorité, famille, point de la semaine et journal. Standby demande un motif ; la clôture demande une preuve et un vérificateur, avec les mêmes contrôles que la fiche complète (standard et compétences, suivi J30/J60/J90).
- Point de la semaine : une phrase datée par action, affichée sur la ligne ; signal « sans nouvelle » au-delà de 14 jours.
- Reports tracés : la date promise au départ est conservée et chaque report est compté avec son motif, y compris depuis la fiche complète.
- Revue guidée plein écran : sécurité, retards, échéances de la semaine, actions à vérifier et sans nouvelle, une par une. Noter, faite à vérifier, vérifier et clôturer (preuve obligatoire), reporter (motif obligatoire), bloquée, passer. Compte rendu prêt à copier à la fin.
- Saisie rapide d’une action par boutons : quoi, qui, quand, famille, priorité, site. Formulaire complet toujours disponible.
- Panneau corrigé : tenue des délais par rapport à la date promise au départ, glissement, actions sans nouvelle, matrice famille × site ou × pilote (le mot explique la couleur), charge par pilote en points sans barres proportionnelles.
- Famille déduite aussi du type du signal d’origine.

Migration additive : nouveaux champs `updates`, `due_date_initial`, `reschedules`, `category` sur les actions ; aucune donnée supprimée, schéma inchangé.

## 7.5.0 — 5 novembre 2026

- Plan d’actions : indicateurs (actives, en cours, à lancer, Standby, sous 30 jours, en retard, à vérifier, sécurité), quatre vues — Par statut (inchangée, par défaut), Liste, Par famille et Panneau — et filtres par site, responsable et famille.
- Panneau visuel : tuile « Sécurité d’abord », répartition par statut, matrice famille × site (en retard, P1 en cours, en traitement, Standby, clos ; clic vers le détail) et charge par responsable.
- Modification rapide dans la liste limitée au responsable, à l’échéance et à la priorité, avec les garde-fous de la fiche : lecture seule, site hors périmètre, action clôturée, historique. Le statut se change toujours par la fiche, preuve comprise.
- Nouveau statut Standby : motif obligatoire, jamais en retard, exclu des escalades, reprise par « Reprendre ».
- Les actions issues d’un constat de Gemba conservent la famille (catégorie), le constat et l’hypothèse.
- Responsable : liste des personnes et des responsables déjà utilisés, saisie libre conservée.
- Priorités affichées P1 · Critique, P2 · Haute, P3 · Normale ; valeurs stockées inchangées.
- Audits paramétrables : score par pilier et évolution depuis l’audit précédent du même site, questionnaire et périmètre. Ils ne s’affichent plus comme « Ancien format » une fois terminés. Un « | » dans une question ne casse plus l’éditeur de questionnaire.

Migration additive, aucune donnée supprimée, schéma inchangé. Voir [le modèle de données](docs/DATA_MODEL.md).

## 7.4.0 — 28 septembre 2026

- Suivi durable des actions à J30/J60/J90 : calendrier, preuve, vérificateur, contrôles successifs et réouverture après inefficacité ; alertes et agenda intégrés.
- Parcours action → standard versionné → formation du catalogue → compétence nominative. Grilles existantes conservées ; contrôle de la version, de la validité et de l’autonomie avant clôture d’une action ayant un parcours configuré.
- VSM : avant figé, observations CSV prévisualisées et importées atomiquement, historique, comparaison avec l’actuel et le futur distinct.
- Synthèse visuelle des six sites sous BIA Holding dans Pilotage, avec KPI daté, tendance, maturité/couverture et contrôles à faire.
- Réplication d’une pratique validée vers plusieurs sites, en dossiers candidats séparés et sans doublon ; standard local rattachable.
- Escalades des signaux non repris par une action et option de contrôle automatique à l’ouverture/toutes les minutes, application ouverte seulement, pour les managers autorisés.
- Relevés énergie/déchets/CO₂ sourcés, liés aux gaspillages et actions ; ratios par pièce bonne et publication contrôlée dans le registre KPI.
- Assistant d’analyse local et raccordement IA facultatif avec aperçu exact, consentement par envoi, endpoint HTTPS sans secret et résultat inerte non décisionnaire. Aucun modèle externe configuré ou appelé par défaut.

Migration additive, aucune donnée locale supprimée. VSM par saisie/CSV ; aucun flux ERP/MES automatique. Déploiement partagé et authentification restent hors du périmètre statique. Voir [les parcours et limites](docs/LEAN_74.md).

## 7.3.0 — 28 septembre 2026

- Accueil distinct pour les cinq profils : décisions Groupe, transformation multisite, pilotage site, journée d’équipe ou contribution opérateur.
- Interface Essentielle par défaut hors Responsable Lean, avec bascule persistante vers l’interface Complète sans suppression de droits ni de dossiers.
- Navigation mobile limitée à quatre entrées par rôle et pictogrammes SVG homogènes.
- Control Tower et SQCDP réunis dans Pilotage avec deux modes explicites : **Analyser** et **Décider** ; l’ancienne route SQCDP reste compatible.
- Écran **Aujourd’hui** limité à cinq priorités, dernières relèves visibles et sections escalades/routines/actions repliables ; niveaux N1–N4 limités selon le rôle.
- Deux raccourcis flottants remplacés par une commande « + » unique ouvrant Signal Terrain, Idée Kaizen, Action ou Relève selon les droits.
- Formulaires Signal Terrain et Idée Kaizen préremplis et progressifs ; informations avancées disponibles sans alourdir la première saisie.
- Vue analytique transformée en cartes sur téléphone et listes de Control Tower réduites en interface Essentielle.

La simplification ne change ni le modèle de données ni les limites de mise en service : stockage et profils restent locaux, sans authentification serveur, synchronisation entre appareils ou connexion SEQUOIA/ERP/MES active.

## 7.2.0 — 28 septembre 2026

- Centre d’alertes opérationnelles calculé à partir des signaux critiques, actions en retard, escalades, décisions attendues et relèves non reprises.
- Relève d’équipe structurée dans le management quotidien, avec situation, sécurité, qualité, effectif, priorités, dossiers liés et confirmation de reprise.
- Équipes de relève configurables dans Administration et exemple industriel cohérent intégré au scénario de démonstration.
- Lien profond partageable vers Signal Terrain, prépositionné sur le site et l’atelier actifs.
- File locale et paquet JSON d’échanges pour préparer une future synchronisation serveur sans prétendre qu’elle est déjà active.

La persistance, les lectures d’alertes et la file d’échanges restent locales. Aucune notification poussée, authentification serveur, synchronisation entre appareils ou connexion ERP réelle n’est activée.

## 7.1.1 — 27 septembre 2026

- Raccourcis Signal Terrain et Idée Kaizen réduits à deux commandes compactes, avec libellé accessible et infobulle.
- Profils simplifiés et séparés en cinq rôles : DG, Responsable Lean, Directeur de site, Chef d’équipe et Opérateur.
- Anciens profils locaux automatiquement rapprochés du nouveau rôle équivalent sans supprimer les données.
- Comptes fictifs de démonstration alignés sur ces cinq profils.

## 7.1.0 — 27 septembre 2026

- Scénario industriel fictif cohérent sur six sites, avec tendances, signaux, actions, A3, Kaizen, décisions et transferts reliés.
- Accueil renforcé et signature « D’artisan industriel à industriel artisan. ».
- Control Tower recentrée sur l’analyse ; SQCDP Groupe vertical dédié à la réaction et aux arbitrages.
- Signal Terrain et idée Kaizen accessibles en permanence sur les profils contributeurs.
- Formation complète à BIA Lean OS, matrice par profil, preuves de qualification et livret imprimable.
- Historique de maturité conservé, sélection de date et comparaison de deux campagnes sur le radar.
- Sauvegarde automatique de l’ancien scénario de démonstration avant son actualisation.

La persistance reste locale ; les profils ne constituent pas une authentification et aucun flux SEQUOIA, ERP ou MES n’est actif.

## 7.0.0 — 27 septembre 2026

Transformation progressive de BIA Production System 6.8.0 en BIA Lean Operating System.

- Migration schéma 7, sauvegarde antérieure, référentiels persistants, relations et intégrité.
- Actions et mesures centrales ; liens KPI/objectifs/projets, archivage, recherche et journal.
- Control Tower six sites, sources datées, tendances, écart normalisé et rapprochements de pratiques.
- Routines N1–N4 et escalades paramétrées, explicites et sans doublon.
- Hoshin, X-Matrix, contributions et lecture distincte avancement/résultat.
- VSM graphique actuel/futur : objets, flux, tactile, clavier, zoom, calculs et suites opérationnelles.
- Audits génériques, preuves, photos et actions ; maintien de l’audit historique.
- A3 à douze rubriques, PDCA, DMAIC et Pareto dans le module de résolution.
- Kaizen, avant/après simple, gains, standards et déploiements vérifiés.
- Maturité datée à dix piliers/cinq niveaux, heatmap et radar.
- Huit profils fonctionnels ; administration et dictionnaire KPI/seuils.
- CSV atomique, contrat d’entrée, mock et prérequis ERP documentés.
- Build statique, cache versionné, responsive et tests navigateur.
- Conservation des guides, formations, documents, Gemba et sauvegardes compatibles.

La persistance reste locale. Authentification serveur, synchronisation entre appareils et connexions ERP réelles ne sont pas activées dans cette livraison.
