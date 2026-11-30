"use strict";

const fs = require("fs");
const path = require("path");

const API_BASE = "https://api.football-data.org/v4/competitions";
const API_KEY = process.env.FOOTBALL_DATA_API_KEY || "";
const DATA_DIR = path.join(__dirname, "..", "data");

const COMPETITIONS = [
  { id: "pl", code: "PL", matchesFile: "pl-matches.json", fixturesFile: "pl-fixtures.json" },
  { id: "pd", code: "PD", matchesFile: "pd-matches.json", fixturesFile: "pd-fixtures.json" },
  { id: "sa", code: "SA", matchesFile: "sa-matches.json", fixturesFile: "sa-fixtures.json" },
  { id: "bl1", code: "BL1", matchesFile: "bl1-matches.json", fixturesFile: "bl1-fixtures.json" },
  { id: "fl1", code: "FL1", matchesFile: "fl1-matches.json", fixturesFile: "fl1-fixtures.json" },
  { id: "ded", code: "DED", matchesFile: "ded-matches.json", fixturesFile: "ded-fixtures.json" },
  { id: "ppl", code: "PPL", matchesFile: "ppl-matches.json", fixturesFile: "ppl-fixtures.json" },
  { id: "bsa", code: "BSA", matchesFile: "bsa-matches.json", fixturesFile: "bsa-fixtures.json" }
];

const UNFINISHED_STATUSES = new Set([
  "SCHEDULED",
  "TIMED",
  "IN_PLAY",
  "PAUSED",
  "LIVE",
  "POSTPONED",
  "SUSPENDED",
  "CANCELLED",
  "UPCOMING",
  "NOT_STARTED",
  "NS"
]);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readJsonArray(filePath) {
  if (!fs.existsSync(filePath)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
    if (Array.isArray(raw)) return raw;
    if (raw && Array.isArray(raw.matches)) return raw.matches;
    if (raw && Array.isArray(raw.fixtures)) return raw.fixtures;
    if (raw && Array.isArray(raw.data)) return raw.data;
    return [];
  } catch (err) {
    console.warn(`Warning: could not parse ${path.basename(filePath)}: ${err.message}`);
    return [];
  }
}

function hasValidFinishedScores(m) {
  const st = String(m.status || "").toUpperCase();
  if (UNFINISHED_STATUSES.has(st)) {
    return false;
  }
  const hasHome = m.home_score !== null && m.home_score !== undefined && m.home_score !== "" && !Number.isNaN(Number(m.home_score));
  const hasAway = m.away_score !== null && m.away_score !== undefined && m.away_score !== "" && !Number.isNaN(Number(m.away_score));
  if (!hasHome || !hasAway) return false;
  return st === "FINISHED" || st === "AWARDED" || st === "COMPLETED" || st === "FT" || st === "DONE" || st === "";
}

function normalizeFinishedMatch(apiMatch) {
  const ftHome = apiMatch.score && apiMatch.score.fullTime ? apiMatch.score.fullTime.home : null;
  const ftAway = apiMatch.score && apiMatch.score.fullTime ? apiMatch.score.fullTime.away : null;
  if (ftHome === null || ftAway === null) return null;

  const htHome = apiMatch.score && apiMatch.score.halfTime ? apiMatch.score.halfTime.home : null;
  const htAway = apiMatch.score && apiMatch.score.halfTime ? apiMatch.score.halfTime.away : null;

  const hs = Number(ftHome);
  const as = Number(ftAway);
  const h1h = htHome !== null && htHome !== undefined ? Number(htHome) : 0;
  const h1a = htAway !== null && htAway !== undefined ? Number(htAway) : 0;
  const h2h = hs - h1h;
  const h2a = as - h1a;

  return {
    id: apiMatch.id,
    week: Number(apiMatch.matchday || 1),
    home: (apiMatch.homeTeam && (apiMatch.homeTeam.shortName || apiMatch.homeTeam.name)) || "Home",
    away: (apiMatch.awayTeam && (apiMatch.awayTeam.shortName || apiMatch.awayTeam.name)) || "Away",
    utcDate: apiMatch.utcDate || "",
    status: String(apiMatch.status || "FINISHED").toUpperCase(),
    venue: apiMatch.venue || "",
    home_score: hs,
    away_score: as,
    h1_home: h1h,
    h1_away: h1a,
    h2_home: h2h,
    h2_away: h2a
  };
}

function normalizeUpcomingFixture(apiMatch) {
  return {
    id: apiMatch.id,
    week: Number(apiMatch.matchday || 1),
    home: (apiMatch.homeTeam && (apiMatch.homeTeam.shortName || apiMatch.homeTeam.name)) || "Home",
    away: (apiMatch.awayTeam && (apiMatch.awayTeam.shortName || apiMatch.awayTeam.name)) || "Away",
    utcDate: apiMatch.utcDate || "",
    status: String(apiMatch.status || "SCHEDULED").toUpperCase(),
    venue: apiMatch.venue || ""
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

function sortByWeekAndDate(list) {
  return list.sort((a, b) => {
    const wa = Number(a.week || 1);
    const wb = Number(b.week || 1);
    if (wa !== wb) return wa - wb;
    return String(a.utcDate || "").localeCompare(String(b.utcDate || ""));
  });
}

function syncCompletedMatches(existingMatches, apiMatches) {
  const byKey = new Map();

  for (const item of existingMatches) {
    if (!hasValidFinishedScores(item)) continue;
    const key = item.id != null
      ? `id:${item.id}`
      : `${item.home || ""}|${item.away || ""}|${item.week || ""}|${item.utcDate || ""}`;
    byKey.set(key, { ...item });
  }

  for (const raw of apiMatches) {
    const st = String(raw.status || "").toUpperCase();
    if (st !== "FINISHED" && st !== "AWARDED") continue;
    const norm = normalizeFinishedMatch(raw);
    if (!norm) continue;

    const key = norm.id != null
      ? `id:${norm.id}`
      : `${norm.home}|${norm.away}|${norm.week}|${norm.utcDate}`;

    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, norm);
    } else {
      byKey.set(key, {
        ...prev,
        week: norm.week || prev.week,
        utcDate: norm.utcDate || prev.utcDate,
        venue: norm.venue || prev.venue,
        home_score: prev.home_score !== undefined ? prev.home_score : norm.home_score,
        away_score: prev.away_score !== undefined ? prev.away_score : norm.away_score,
        h1_home: prev.h1_home !== undefined ? prev.h1_home : norm.h1_home,
        h1_away: prev.h1_away !== undefined ? prev.h1_away : norm.h1_away,
        h2_home: prev.h2_home !== undefined ? prev.h2_home : norm.h2_home,
        h2_away: prev.h2_away !== undefined ? prev.h2_away : norm.h2_away
      });
    }
  }

  return sortByWeekAndDate(Array.from(byKey.values()));
}

function syncUpcomingFixtures(apiMatches) {
  const byKey = new Map();
  for (const raw of apiMatches) {
    const st = String(raw.status || "").toUpperCase();
    if (st === "FINISHED" || st === "AWARDED") continue;
    const fix = normalizeUpcomingFixture(raw);
    const key = fix.id != null
      ? `id:${fix.id}`
      : `${fix.home}|${fix.away}|${fix.week}|${fix.utcDate}`;
    byKey.set(key, fix);
  }
  return sortByWeekAndDate(Array.from(byKey.values()));
}

async function run() {
  if (!API_KEY) {
    throw new Error("Missing FOOTBALL_DATA_API_KEY environment variable.");
  }

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  for (let i = 0; i < COMPETITIONS.length; i++) {
    const comp = COMPETITIONS[i];
    const matchesPath = path.join(DATA_DIR, comp.matchesFile);
    const fixturesPath = path.join(DATA_DIR, comp.fixturesFile);
    const existingMatches = readJsonArray(matchesPath);

    try {
      const apiMatches = await fetchCompetitionMatches(comp.code);
      const cleanMatches = syncCompletedMatches(existingMatches, apiMatches);
      const upcomingFixtures = syncUpcomingFixtures(apiMatches);

      fs.writeFileSync(matchesPath, JSON.stringify(cleanMatches, null, 2) + "\n", "utf8");
      fs.writeFileSync(fixturesPath, JSON.stringify(upcomingFixtures, null, 2) + "\n", "utf8");
      console.log(`Synced ${comp.code}: ${cleanMatches.length} results, ${upcomingFixtures.length} fixtures`);
    } catch (err) {
      console.warn(`Skipped API update for ${comp.code}: ${err.message}`);
      const cleanMatches = syncCompletedMatches(existingMatches, []);
      if (!fs.existsSync(matchesPath)) {
        fs.writeFileSync(matchesPath, JSON.stringify(cleanMatches, null, 2) + "\n", "utf8");
      }
      if (!fs.existsSync(fixturesPath)) {
        fs.writeFileSync(fixturesPath, "[]\n", "utf8");
      }
    }

    if (i < COMPETITIONS.length - 1) {
      await sleep(7000);
    }
  }
}

run().catch((err) => {
  console.error("Fatal error in update-fixtures.js:", err);
  process.exit(1);
});
