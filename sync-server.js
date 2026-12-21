#!/usr/bin/env node
"use strict";
/*
 * AMCO BIA — Service de synchronisation (contrat bia-lean-os-sync/v2).
 *
 * CE QUE C'EST. Le petit serveur qui manquait en face de synchro.js : chaque appareil pousse ses
 * écritures ici (POST /events) et vient relire ce que les autres ont poussé (GET /events?since=...).
 * Aucune dépendance npm : uniquement les modules intégrés à Node (http, fs, crypto). Pensé pour tourner
 * tel quel sur un serveur Windows avec juste `node sync-server.js`, sans `npm install`.
 *
 * STOCKAGE. Chaque lot reçu est ajouté tel quel à la fin d'un fichier (data/lots.jsonl) : une ligne JSON
 * par lot, jamais réécrite. Au démarrage, on relit ce fichier pour reconstruire l'historique en mémoire.
 * C'est volontairement simple (pas de vraie base de données) : le volume d'une appli Lean à sept sites
 * est minuscule, et un fichier qu'on peut ouvrir et lire à l'oeil est plus simple à dépanner qu'un moteur
 * de base de données à administrer en plus.
 *
 * SÉCURITÉ. Un seul jeton partagé (pas de comptes nominatifs, comme le dit déjà synchro.js). Au premier
 * démarrage, si aucun jeton n'est fourni, le serveur en génère un et l'écrit dans data/token.txt : à lire
 * une fois et à coller dans Compte → Partage des données → Jeton partagé.
 *
 * RESEAU. Pensé pour rester sur le réseau interne, comme le reste de l'application. Pour éviter un souci
 * de Content-Security-Policy (connect-src 'self') si l'appli tourne avec les en-têtes stricts du Groupe,
 * le plus simple est de faire passer IIS en relais : https://bia.amco.fr/sync/* -> http://127.0.0.1:8787/*
 * (règle de réécriture d'URL, en retirant le préfixe /sync). Sinon, élargir connect-src à l'adresse de ce
 * service dans la configuration IIS.
 */

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const CONTRACT = "bia-lean-os-sync/v2";
const PORT = Number(process.env.PORT || 8787);
const DATA_DIR = path.resolve(process.env.SYNC_DATA_DIR || path.join(__dirname, "sync-data"));
const LOTS_FILE = path.join(DATA_DIR, "lots.jsonl");
const TOKEN_FILE = path.join(DATA_DIR, "token.txt");
const MAX_BODY_BYTES = 20 * 1024 * 1024; // 20 Mo : largement au-dessus d'un envoi complet d'un appareil
const PAGE_SIZE = 500; // lots par réponse de /events (pagination via "more")

fs.mkdirSync(DATA_DIR, { recursive: true });

/* ---------- Le jeton ---------- */

function loadOrCreateToken() {
  if (process.env.SYNC_TOKEN) return process.env.SYNC_TOKEN.trim();
  try {
    const existing = fs.readFileSync(TOKEN_FILE, "utf8").trim();
    if (existing) return existing;
  } catch { /* pas encore de fichier : on en crée un */ }
  const generated = crypto.randomBytes(24).toString("base64url");
  fs.writeFileSync(TOKEN_FILE, generated + "\n", "utf8");
  console.log(`[sync] Nouveau jeton généré et écrit dans ${TOKEN_FILE}`);
  console.log(`[sync] Jeton : ${generated}`);
  return generated;
}
const TOKEN = loadOrCreateToken();

/* ---------- L'état en mémoire, rechargé depuis le fichier au démarrage ---------- */

let lots = []; // { seq, at, device_id, device_label, site_id, app_version, records: [{collection, record}] }
let seq = 0;
const devices = new Map(); // device_id -> { device_id, device_label, site_id, app_version, last_seen, lots_sent }

function reload() {
  lots = [];
  seq = 0;
  devices.clear();
  let raw = "";
  try { raw = fs.readFileSync(LOTS_FILE, "utf8"); } catch { return; }
  for (const line of raw.split("\n")) {
    if (!line.trim()) continue;
    try {
      const lot = JSON.parse(line);
      lots.push(lot);
      seq = Math.max(seq, lot.seq || 0);
      noteDevice(lot);
    } catch (error) {
      console.error(`[sync] Ligne illisible ignorée dans ${LOTS_FILE} : ${error.message}`);
    }
  }
  console.log(`[sync] ${lots.length} lot(s) rechargé(s), curseur à ${seq}.`);
}
function noteDevice(lot) {
  if (!lot.device_id) return;
  const existing = devices.get(lot.device_id) || { device_id: lot.device_id, lots_sent: 0 };
  devices.set(lot.device_id, {
    ...existing,
    device_label: lot.device_label || existing.device_label || lot.device_id,
    site_id: lot.site_id || existing.site_id || "",
    app_version: lot.app_version || existing.app_version || "",
    last_seen: lot.at || existing.last_seen || "",
    lots_sent: existing.lots_sent + 1,
  });
}
reload();

/* Écritures sérialisées : Node est mono-thread pour le JS, mais deux requêtes qui arrivent pendant une
   écriture disque en cours (await) pourraient sinon s'entrelacer. Une file simple suffit ici. */
let writeChain = Promise.resolve();
function appendLot(lot) {
  writeChain = writeChain.then(() => fs.promises.appendFile(LOTS_FILE, JSON.stringify(lot) + "\n", "utf8"));
  return writeChain;
}

/* ---------- Le serveur HTTP ---------- */

function send(res, status, body, extraHeaders = {}) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Cache-Control": "no-store",
    ...extraHeaders,
  });
  res.end(payload);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) { reject(Object.assign(new Error("Corps de requête trop volumineux."), { status: 413 })); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}
function authorized(req) {
  const header = req.headers["authorization"] || "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return !!match && match[1] === TOKEN;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    // Un reverse proxy (IIS) peut laisser passer un préfixe (/sync) : on ne regarde que la fin du chemin.
    const route = url.pathname.replace(/^\/sync/, "") || "/";

    if (req.method === "OPTIONS") return send(res, 204, {});

    if (route === "/health" && req.method === "GET") {
      return send(res, 200, { contract: CONTRACT, seq, devices: [...devices.values()] });
    }

    if (route === "/events" && req.method === "POST") {
      if (!authorized(req)) return send(res, 401, { error: "Jeton manquant ou incorrect." });
      const bodyText = await readBody(req);
      let body;
      try { body = JSON.parse(bodyText || "{}"); } catch { return send(res, 400, { error: "Corps JSON illisible." }); }
      if (body.contract !== CONTRACT) return send(res, 409, { error: `Contrat « ${body.contract || "inconnu"} » incompatible avec ${CONTRACT}.` });
      if (!body.device_id) return send(res, 400, { error: "device_id manquant." });
      const records = Array.isArray(body.records) ? body.records.filter((r) => r && r.collection && r.record && r.record.id) : [];
      seq += 1;
      const lot = {
        seq, at: new Date().toISOString(),
        device_id: String(body.device_id), device_label: String(body.device_label || ""),
        site_id: String(body.site_id || "group"), app_version: String(body.app_version || ""),
        event_count: Array.isArray(body.events) ? body.events.length : 0,
        records,
      };
      lots.push(lot);
      noteDevice(lot);
      await appendLot(lot);
      return send(res, 200, { seq: lot.seq, records_received: records.length });
    }

    if (route === "/events" && req.method === "GET") {
      if (!authorized(req)) return send(res, 401, { error: "Jeton manquant ou incorrect." });
      const since = Number(url.searchParams.get("since") || 0) || 0;
      const excludeDevice = url.searchParams.get("exclude_device") || "";
      const matching = lots.filter((lot) => lot.seq > since && lot.device_id !== excludeDevice);
      const page = matching.slice(0, PAGE_SIZE);
      return send(res, 200, { lots: page, more: matching.length > page.length });
    }

    return send(res, 404, { error: "Route inconnue." });
  } catch (error) {
    console.error("[sync] Erreur :", error);
    return send(res, error.status || 500, { error: error.message || "Erreur interne." });
  }
});

server.listen(PORT, () => {
  console.log(`[sync] AMCO BIA — service de synchronisation en écoute sur le port ${PORT}.`);
  console.log(`[sync] Données dans ${DATA_DIR}`);
  console.log(`[sync] Contrat : ${CONTRACT}`);
});
