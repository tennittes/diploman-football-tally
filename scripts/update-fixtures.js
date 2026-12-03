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

const FINISHED_STATUSES = new Set([
  "FINISHED",
  "AWARDED",
  "COMPLETED",
  "FT",
  "DONE",
  "FULL_TIME"
]);

const UNFINISHED_STATUSES = new Set([
  "SCHEDULED",
  "TIMED",
  "IN_PLAY",
  "PAUSED",
  "LIVE",
  "POSTPONED",
  "SUSPENDED",
  "CANCELLED",
  "CANCELED",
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

function isValidNumber(val) {
  return val !== null && val !== undefined && val !== "" && !Number.isNaN(Number(val));
}

function hasValidFinishedScores(m) {
  if (!m || typeof m !== "object") return false;
  const st = String(m.status || "").toUpperCase().trim();
  if (UNFINISHED_STATUSES.has(st)) {
    return false;
  }
  return isValidNumber(m.home_score) && isValidNumber(m.away_score);
}

function isApiMatchFinished(apiMatch) {
  if (!apiMatch || typeof apiMatch !== "object") return false;
  const st = String(apiMatch.status || "").toUpperCase().trim();
  if (FINISHED_STATUSES.has(st)) return true;
  if (UNFINISHED_STATUSES.has(st)) return false;

  const ftHome = apiMatch.score && apiMatch.score.fullTime ? apiMatch.score.fullTime.home : null;
  const ftAway = apiMatch.score && apiMatch.score.fullTime ? apiMatch.score.fullTime.away : null;
  return isValidNumber(ftHome) && isValidNumber(ftAway);
}

function hasKickoffPassed(utcDate, status, nowMs) {
  if (!utcDate) return false;
  const st = String(status || "").toUpperCase().trim();
  if (st === "POSTPONED" || st === "CANCELED" || st === "CANCELLED" || st === "SUSPENDED") {
    return false;
  }
  const ts = new Date(utcDate).getTime();
  if (Number.isNaN(ts)) return false;
  return ts <= nowMs;
}

function normalizeFinishedMatch(apiMatch) {
  const ftHome = apiMatch.score && apiMatch.score.fullTime ? apiMatch.score.fullTime.home : null;
  const ftAway = apiMatch.score && apiMatch.score.fullTime ? apiMatch.score.fullTime.away : null;
  if (!isValidNumber(ftHome) || !isValidNumber(ftAway)) return null;

  const htHome = apiMatch.score && apiMatch.score.halfTime ? apiMatch.score.halfTime.home : null;
  const htAway = apiMatch.score && apiMatch.score.halfTime ? apiMatch.score.halfTime.away : null;

  const hs = Number(ftHome);
  const as = Number(ftAway);
  const h1h = isValidNumber(htHome) ? Number(htHome) : 0;
  const h1a = isValidNumber(htAway) ? Number(htAway) : 0;
  const h2h = hs - h1h;
  const h2a = as - h1a;

  const rawStatus = String(apiMatch.status || "FINISHED").toUpperCase().trim();
  const normalizedStatus = FINISHED_STATUSES.has(rawStatus) ? rawStatus : "FINISHED";

  return {
    id: apiMatch.id,
    week: Number(apiMatch.matchday || 1),
    home: (apiMatch.homeTeam && (apiMatch.homeTeam.shortName || apiMatch.homeTeam.name)) || "Home",
    away: (apiMatch.awayTeam && (apiMatch.awayTeam.shortName || apiMatch.awayTeam.name)) || "Away",
    utcDate: apiMatch.utcDate || "",
    status: normalizedStatus,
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
    status: String(apiMatch.status || "SCHEDULED").toUpperCase().trim(),
    venue: apiMatch.venue || ""
  };
}

function getRecordKey(item) {
  if (item && item.id !== null && item.id !== undefined && item.id !== "") {
    return `id:${item.id}`;
  }
  return `${item.home || ""}|${item.away || ""}|${item.week || ""}|${item.utcDate || ""}`;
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
    byKey.set(getRecordKey(item), {
      ...item,
      week: Number(item.week || 1),
      home_score: Number(item.home_score),
      away_score: Number(item.away_score),
      h1_home: isValidNumber(item.h1_home) ? Number(item.h1_home) : 0,
      h1_away: isValidNumber(item.h1_away) ? Number(item.h1_away) : 0,
      h2_home: isValidNumber(item.h2_home)
        ? Number(item.h2_home)
        : Number(item.home_score) - (isValidNumber(item.h1_home) ? Number(item.h1_home) : 0),
      h2_away: isValidNumber(item.h2_away)
        ? Number(item.h2_away)
        : Number(item.away_score) - (isValidNumber(item.h1_away) ? Number(item.h1_away) : 0)
    });
  }

  for (const raw of apiMatches) {
    if (!isApiMatchFinished(raw)) continue;
    const norm = normalizeFinishedMatch(raw);
    if (!norm) continue;

    const key = getRecordKey(norm);
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, norm);
    } else {
      byKey.set(key, {
        ...prev,
        week: norm.week || prev.week,
        home: prev.home || norm.home,
        away: prev.away || norm.away,
        utcDate: norm.utcDate || prev.utcDate,
        status: norm.status || prev.status,
        venue: norm.venue || prev.venue,
        home_score: norm.home_score,
        away_score: norm.away_score,
        h1_home: norm.h1_home,
        h1_away: norm.h1_away,
        h2_home: norm.h2_home,
        h2_away: norm.h2_away
      });
    }
  }

  return sortByWeekAndDate(Array.from(byKey.values()));
}

function syncUpcomingFixtures(apiMatches, completedKeys, nowMs) {
  const byKey = new Map();
  for (const raw of apiMatches) {
    if (isApiMatchFinished(raw)) continue;
    const fix = normalizeUpcomingFixture(raw);
    const key = getRecordKey(fix);
    if (completedKeys.has(key) || byKey.has(key)) continue;
    if (hasKickoffPassed(fix.utcDate, fix.status, nowMs)) continue;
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

  const nowMs = Date.now();

  for (let i = 0; i < COMPETITIONS.length; i++) {
    const comp = COMPETITIONS[i];
    const matchesPath = path.join(DATA_DIR, comp.matchesFile);
    const fixturesPath = path.join(DATA_DIR, comp.fixturesFile);
    const existingMatches = readJsonArray(matchesPath);

    try {
      const apiMatches = await fetchCompetitionMatches(comp.code);
      const cleanMatches = syncCompletedMatches(existingMatches, apiMatches);
      const completedKeys = new Set(cleanMatches.map((m) => getRecordKey(m)));
      const upcomingFixtures = syncUpcomingFixtures(apiMatches, completedKeys, nowMs);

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
