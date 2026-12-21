# Déploiement du service de synchronisation AMCO BIA

Ce document est pour Samir (ou toute personne qui administre le serveur BIA).
Il explique comment lancer le service qui fait que les sites se voient entre eux.

## Ce que c'est

`sync-server.js` est un petit service qui tourne en continu, séparément du site web
lui-même (qui reste de simples fichiers servis par IIS). Il n'a besoin que de Node.js
— aucune installation supplémentaire (`npm install`), aucune base de données externe à
administrer : tout est stocké dans un dossier de fichiers à côté du script.

## Prérequis

- **Node.js installé sur le serveur** (n'importe quelle version récente, 18 ou plus).
  Vérifier avec : `node --version`
- Un port libre pour ce service (8787 par défaut, changeable).

## Lancement

Depuis le dossier qui contient `sync-server.js` :

```bat
set SYNC_TOKEN=choisir-un-secret-ici
node sync-server.js
```

Au premier lancement sans `SYNC_TOKEN` défini, le service génère lui-même un jeton
et l'écrit dans `sync-data/token.txt` — à lire une fois et à transmettre à Pierre pour
qu'il le colle dans Compte → « Partage des données entre les sites » → Jeton partagé.

**Ce service doit rester en marche en permanence**, comme le site lui-même. Sur un
serveur Windows, le plus simple est de le déclarer comme tâche planifiée qui se relance
à chaque démarrage du serveur (ou, si le groupe utilise déjà un outil comme NSSM pour
exposer un script Node en service Windows, l'enregistrer de la même façon que les autres
services internes).

## Exposer le service via l'adresse du site (recommandé)

Le site applique parfois des en-têtes de sécurité stricts (Content-Security-Policy)
qui limitent les appels réseau à la seule adresse du site (`connect-src 'self'`). Pour
éviter d'avoir à toucher à cette configuration, le plus simple est de faire passer ce
service par la même adresse que le site, sous un chemin dédié, via une règle de
réécriture d'URL IIS (ARR + URL Rewrite, déjà courant sur un serveur Windows) :

```
https://bia.amco.fr/sync/*  →  http://127.0.0.1:8787/*
```

Le service accepte déjà un préfixe `/sync` devant ses routes (`/sync/health`,
`/sync/events` fonctionnent aussi bien que `/health`, `/events`). Dans ce cas, l'adresse
à renseigner côté application est simplement `https://bia.amco.fr/sync`.

Si ce relais n'est pas mis en place tout de suite, le service peut aussi être appelé
directement sur son port (`https://bia.amco.fr:8787` ou l'adresse interne du serveur) —
il faudra alors vérifier qu'aucune Content-Security-Policy stricte ne bloque cet appel
réseau depuis la page.

## Vérifier que ça marche

Une fois lancé, `GET http://<serveur>:8787/health` (ou `https://bia.amco.fr/sync/health`
si le relais est en place) doit répondre quelque chose comme :

```json
{"contract":"bia-lean-os-sync/v2","seq":0,"devices":[]}
```

Dans l'application, bouton « Tester le service » (Compte → Partage des données) doit
afficher « Service joignable » une fois l'adresse et le jeton renseignés.

## Sauvegarde

Toutes les données synchronisées vivent dans `sync-data/lots.jsonl` (un fichier texte,
une ligne par lot reçu). Le sauvegarder comme n'importe quel autre fichier de données du
serveur suffit — pas de base de données à sauvegarder séparément.
