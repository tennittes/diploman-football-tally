"use strict";

const fs = require("fs");
const path = require("path");

const API_BASE = "https://api.football-data.org/v4/competitions";
const API_KEY = process.env.FOOTBALL_DATA_API_KEY || "";
const DATA_DIR = path.join(__dirname, "..", "data");

const COMPETITIONS = [
  { code: "PL", file: "pl-matches.json", totalWeeks: 38 },
  { code: "PD", file: "pd-matches.json", totalWeeks: 38 },
  { code: "SA", file: "sa-matches.json", totalWeeks: 38 },
  { code: "BL1", file: "bl1-matches.json", totalWeeks: 34 },
  { code: "FL1", file: "fl1-matches.json", totalWeeks: 34 },
  { code: "DED", file: "ded-matches.json", totalWeeks: 34 },
  { code: "PPL", file: "ppl-matches.json", totalWeeks: 34 },
  { code: "BSA", file: "bsa-matches.json", totalWeeks: 38 }
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readExistingMatches(filePath) {
  if (!fs.existsSync(filePath)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
    if (Array.isArray(raw)) return raw;
    if (raw && Array.isArray(raw.matches)) return raw.matches;
    if (raw && Array.isArray(raw.data)) return raw.data;
    return [];
  } catch (err) {
    console.warn(`Warning: could not parse ${path.basename(filePath)}: ${err.message}`);
    return [];
  }
}

function isFinishedMatch(m) {
  const st = String(m.status || "").toUpperCase();
  if (st === "FINISHED" || st === "DONE" || st === "COMPLETED" || st === "FT" || st === "AWARDED") {
    return true;
  }
  return m.home_score !== null && m.home_score !== undefined && m.home_score !== "" &&
    m.away_score !== null && m.away_score !== undefined && m.away_score !== "";
}

function normalizeApiMatch(apiMatch, fallbackWeek) {
  const status = String(apiMatch.status || "SCHEDULED").toUpperCase();
  const isDone = status === "FINISHED" || status === "AWARDED";
  const ftHome = apiMatch.score && apiMatch.score.fullTime ? apiMatch.score.fullTime.home : null;
  const ftAway = apiMatch.score && apiMatch.score.fullTime ? apiMatch.score.fullTime.away : null;
  const htHome = apiMatch.score && apiMatch.score.halfTime ? apiMatch.score.halfTime.home : null;
  const htAway = apiMatch.score && apiMatch.score.halfTime ? apiMatch.score.halfTime.away : null;

  const hs = isDone && ftHome !== null ? Number(ftHome) : null;
  const as = isDone && ftAway !== null ? Number(ftAway) : null;
  const h1h = isDone && htHome !== null ? Number(htHome) : null;
  const h1a = isDone && htAway !== null ? Number(htAway) : null;
  const h2h = hs !== null && h1h !== null ? hs - h1h : null;
  const h2a = as !== null && h1a !== null ? as - h1a : null;

  return {
    id: apiMatch.id,
    week: Number(apiMatch.matchday || fallbackWeek || 1),
    home: apiMatch.homeTeam && (apiMatch.homeTeam.shortName || apiMatch.homeTeam.name) ? (apiMatch.homeTeam.shortName || apiMatch.homeTeam.name) : "Home",
    away: apiMatch.awayTeam && (apiMatch.awayTeam.shortName || apiMatch.awayTeam.name) ? (apiMatch.awayTeam.shortName || apiMatch.awayTeam.name) : "Away",
    utcDate: apiMatch.utcDate || "",
    status: status,
    venue: apiMatch.venue || status,
    home_score: hs,
    away_score: as,
    h1_home: h1h,
    h1_away: h1a,
    h2_home: h2h,
    h2_away: h2a
  };
}

async function fetchCompetitionMatches(code) {
  const url = `${API_BASE}/${code}/matches`;
  const headers = { Accept: "application/json" };
  if (API_KEY) {
    headers["X-Auth-Token"] = API_KEY;
  }

  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${code}`);
  }
  const payload = await res.json();
  return Array.isArray(payload.matches) ? payload.matches : [];
}

function mergeMatches(existing, apiMatches) {
  const byKey = new Map();

  for (const item of existing) {
    if (!item || typeof item !== "object") continue;
    const key = item.id != null
      ? `id:${item.id}`
      : `${item.home || ""}|${item.away || ""}|${item.week || ""}|${item.utcDate || ""}`;
    byKey.set(key, { ...item });
  }

  for (const raw of apiMatches) {
    const incoming = normalizeApiMatch(raw, 1);
    const key = incoming.id != null
      ? `id:${incoming.id}`
      : `${incoming.home}|${incoming.away}|${incoming.week}|${incoming.utcDate}`;

    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, incoming);
      continue;
    }

    if (isFinishedMatch(prev)) {
      byKey.set(key, {
        ...prev,
        week: incoming.week || prev.week,
        utcDate: incoming.utcDate || prev.utcDate,
        venue: incoming.venue || prev.venue
      });
    } else if (isFinishedMatch(incoming)) {
      byKey.set(key, incoming);
    } else {
      byKey.set(key, {
        ...prev,
        week: incoming.week || prev.week,
        home: incoming.home || prev.home,
        away: incoming.away || prev.away,
        utcDate: incoming.utcDate || prev.utcDate,
        status: incoming.status || prev.status,
        venue: incoming.venue || prev.venue,
        home_score: null,
        away_score: null
      });
    }
  }

  return Array.from(byKey.values()).sort((a, b) => {
    const wa = Number(a.week || 1);
    const wb = Number(b.week || 1);
    if (wa !== wb) return wa - wb;
    return String(a.utcDate || "").localeCompare(String(b.utcDate || ""));
  });
}

async function run() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (!API_KEY) {
    console.warn("FOOTBALL_DATA_API_KEY is not set; preserving existing match files.");
  }

  for (let i = 0; i < COMPETITIONS.length; i++) {
    const comp = COMPETITIONS[i];
    const outPath = path.join(DATA_DIR, comp.file);
    const existing = readExistingMatches(outPath);

    try {
      const apiMatches = await fetchCompetitionMatches(comp.code);
      const merged = mergeMatches(existing, apiMatches);
      fs.writeFileSync(outPath, JSON.stringify(merged, null, 2) + "\n", "utf8");
      console.log(`Updated ${comp.file}: ${merged.length} total matches (${apiMatches.length} from API)`);
    } catch (err) {
      console.warn(`Skipped API update for ${comp.code} (${comp.file}): ${err.message}`);
      if (!fs.existsSync(outPath)) {
        fs.writeFileSync(outPath, "[]\n", "utf8");
      }
    }

    // Pace requests to respect free/standard tier rate limits (10 req/min on free tier)
    if (i < COMPETITIONS.length - 1) {
      await sleep(7000);
    }
  }
}

run().catch((err) => {
  console.error("Fatal error in update-fixtures.js:", err);
  process.exit(1);
});
