// scripts/extract_football_summary.js — Builds state/footballtally/daily_metrics_summary.json From Match & Fixture Datasets
const fs = require("fs");
const path = require("path");

const LEAGUE_FILE_MAP = [
  { code: "BL1", name: "Bundesliga", file: "bl1-matches.json", fixturesFile: "bl1-fixtures.json" },
  { code: "BSA", name: "Campeonato Brasileiro Serie A", file: "bsa-matches.json", fixturesFile: "bsa-fixtures.json" },
  { code: "DED", name: "Eredivisie", file: "ded-matches.json", fixturesFile: "ded-fixtures.json" },
  { code: "FL1", name: "Ligue 1", file: "fl1-matches.json", fixturesFile: "fl1-fixtures.json" },
  { code: "PD", name: "La Liga", file: "pd-matches.json", fixturesFile: "pd-fixtures.json" },
  { code: "PL", name: "Premier League", file: "pl-matches.json", fixturesFile: "pl-fixtures.json" },
  { code: "PPL", name: "Primeira Liga", file: "ppl-matches.json", fixturesFile: "ppl-fixtures.json" },
  { code: "SA", name: "Serie A", file: "sa-matches.json", fixturesFile: "sa-fixtures.json" }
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

const DEFAULT_RECENCY_DAYS = 14;

function loadJson(filePath, fallback) {
  if (!filePath || !fs.existsSync(filePath)) return fallback;
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function saveJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + "\n", "utf8");
}

function toNum(val, fallback = 0) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function hasVal(val) {
  return val !== null && val !== undefined && val !== "" && Number.isFinite(Number(val));
}

function parseUtcDayMs(dateStr) {
  const clean = String(dateStr || "").trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return null;
  const ms = new Date(`${clean}T00:00:00Z`).getTime();
  return Number.isNaN(ms) ? null : ms;
}

function isWeekdayDate(dateStr) {
  const ms = parseUtcDayMs(dateStr);
  if (ms === null) return true;
  const dow = new Date(ms).getUTCDay();
  return dow >= 1 && dow <= 5;
}

function isCompletedMatch(m) {
  if (!m || typeof m !== "object") return false;
  const st = String(m.status || "").toUpperCase();
  if (UNFINISHED_STATUSES.has(st)) return false;
  if (!hasVal(m.home_score) || !hasVal(m.away_score)) return false;
  return true;
}

function isCompletedMatchOnOrBefore(m, cutoffDateUtc) {
  if (!isCompletedMatch(m)) return false;
  const cutoff = String(cutoffDateUtc || "").trim().slice(0, 10);
  if (!cutoff) return true;
  const matchIso = m.utcDate ? String(m.utcDate).trim().slice(0, 10) : "";
  return !matchIso || matchIso <= cutoff;
}

function resolveHalfScores(m, hs, as) {
  const htHome = hasVal(m.ht_home)
    ? toNum(m.ht_home, 0)
    : hasVal(m.halftime_home)
    ? toNum(m.halftime_home, 0)
    : null;
  const htAway = hasVal(m.ht_away)
    ? toNum(m.ht_away, 0)
    : hasVal(m.halftime_away)
    ? toNum(m.halftime_away, 0)
    : null;

  const h1h = hasVal(m.h1_home) ? toNum(m.h1_home, 0) : htHome;
  const h1a = hasVal(m.h1_away) ? toNum(m.h1_away, 0) : htAway;

  const hasFirstHalf = h1h !== null && h1a !== null;
  const hasSecondHalf = hasVal(m.h2_home) && hasVal(m.h2_away);

  if (!hasFirstHalf && !hasSecondHalf) {
    return { h1h: null, h1a: null, h2h: null, h2a: null, hasHalves: false };
  }

  const resolvedH1H = hasFirstHalf ? h1h : Math.max(0, hs - toNum(m.h2_home, 0));
  const resolvedH1A = hasFirstHalf ? h1a : Math.max(0, as - toNum(m.h2_away, 0));
  const resolvedH2H = hasSecondHalf ? toNum(m.h2_home, 0) : Math.max(0, hs - resolvedH1H);
  const resolvedH2A = hasSecondHalf ? toNum(m.h2_away, 0) : Math.max(0, as - resolvedH1A);

  return {
    h1h: resolvedH1H,
    h1a: resolvedH1A,
    h2h: resolvedH2H,
    h2a: resolvedH2A,
    hasHalves: true
  };
}

function normalizeUpcomingFixtures(rawFixtures, runDateUtc) {
  const list = Array.isArray(rawFixtures) ? rawFixtures : [];
  return list
    .filter((f) => {
      if (!f || typeof f !== "object") return false;
      const st = String(f.status || "SCHEDULED").toUpperCase();
      if (st === "FINISHED" || st === "AWARDED" || st === "CANCELLED") return false;
      const dateIso = String(f.utcDate || "").slice(0, 10);
      return !dateIso || dateIso >= runDateUtc;
    })
    .slice()
    .sort((a, b) => String(a.utcDate || "").localeCompare(String(b.utcDate || "")))
    .map((f) => ({
      id: f.id ?? null,
      week: toNum(f.week, 1),
      home: f.home || "Home",
      away: f.away || "Away",
      utcDate: f.utcDate || "",
      status: String(f.status || "SCHEDULED").toUpperCase(),
      venue: f.venue || ""
    }));
}

function evaluateLeagueActivity(league, runDateUtc, recencyDays = DEFAULT_RECENCY_DAYS) {
  const upcomingCount = toNum(league?.upcoming_fixture_count, 0);
  const runMs = parseUtcDayMs(runDateUtc);
  const lastMs = parseUtcDayMs(league?.latest_match_date);
  const daysSinceLastMatch =
    runMs !== null && lastMs !== null ? Math.floor((runMs - lastMs) / (1000 * 60 * 60 * 24)) : null;

  if (upcomingCount > 0) {
    return {
      is_active: true,
      activity_reason: "upcoming_fixtures",
      days_since_last_match: daysSinceLastMatch
    };
  }

  if (daysSinceLastMatch !== null && daysSinceLastMatch >= 0 && daysSinceLastMatch <= recencyDays) {
    return {
      is_active: true,
      activity_reason: "recent_matchday",
      days_since_last_match: daysSinceLastMatch
    };
  }

  return {
    is_active: false,
    activity_reason: "break_or_offseason",
    days_since_last_match: daysSinceLastMatch
  };
}

function computeLeagueStandingsFromMatches(matches, cutoffDateUtc = "", leagueCode = "") {
  const clubStats = new Map();
  let matchesWithHalves = 0;
  let completedMatches = 0;
  const normLeague = String(leagueCode || "").trim().toUpperCase();

  const ensureClub = (club) => {
    if (!clubStats.has(club)) {
      clubStats.set(club, {
        club,
        club_code: String(club).slice(0, 3).toUpperCase(),
        league_code: normLeague || undefined,
        dft_pts: 0,
        std_pts: 0,
        weak_points: 0
      });
    }
    return clubStats.get(club);
  };

  for (const m of matches) {
    if (!isCompletedMatchOnOrBefore(m, cutoffDateUtc)) continue;
    completedMatches += 1;

    const home = m.home || "Home";
    const away = m.away || "Away";
    const hStat = ensureClub(home);
    const aStat = ensureClub(away);

    const hs = toNum(m.home_score, 0);
    const as = toNum(m.away_score, 0);
    const { h1h, h1a, h2h, h2a, hasHalves } = resolveHalfScores(m, hs, as);

    // STD (3-1-0 full-time)
    if (hs > as) hStat.std_pts += 3;
    else if (as > hs) aStat.std_pts += 3;
    else {
      hStat.std_pts += 1;
      aStat.std_pts += 1;
    }

    // DFT (1 pt per half won + 1 bonus pt for winning both halves) only when half scores are present
    if (hasHalves) {
      matchesWithHalves += 1;
      let hWins = 0;
      let aWins = 0;
      if (h1h > h1a) {
        hStat.dft_pts += 1;
        hWins += 1;
      } else if (h1a > h1h) {
        aStat.dft_pts += 1;
        aWins += 1;
      }

      if (h2h > h2a) {
        hStat.dft_pts += 1;
        hWins += 1;
      } else if (h2a > h2h) {
        aStat.dft_pts += 1;
        aWins += 1;
      }

      if (hWins === 2) hStat.dft_pts += 1;
      if (aWins === 2) aStat.dft_pts += 1;
    }
  }

  const standings = Array.from(clubStats.values()).map((c) => ({
    ...c,
    weak_points: c.std_pts - c.dft_pts
  }));

  return {
    standings,
    hasHalfTelemetry: completedMatches > 0 && matchesWithHalves === completedMatches,
    halfTelemetryCoverage: completedMatches > 0 ? Number((matchesWithHalves / completedMatches).toFixed(3)) : 0
  };
}

function tagRowsWithLeague(rows, leagueCode) {
  const code = String(leagueCode || "").trim().toUpperCase();
  return (Array.isArray(rows) ? rows : []).map((r) => ({ ...r, league_code: code }));
}

function getDaySeedIndex(dateStr, modulo) {
  const clean = String(dateStr || "").slice(0, 10);
  const parts = clean.split("-");
  const dayNum = parts.length === 3 ? Number(parts[2]) : 1;
  let hash = Number.isFinite(dayNum) ? dayNum : 1;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  }
  return hash % modulo;
}

function selectMostActiveLeague(leagueSummaries, runDateUtc = "", hasNewMatchOutcomes = false) {
  if (!Array.isArray(leagueSummaries) || leagueSummaries.length === 0) return null;

  const activeLeagues = leagueSummaries.filter((l) => Boolean(l.is_active));
  const pool = activeLeagues.length > 0 ? activeLeagues : leagueSummaries;

  const playedToday = hasNewMatchOutcomes
    ? pool.filter((l) => l.matches_on_run_date > 0)
    : [];

  if (playedToday.length > 0) {
    const idx = getDaySeedIndex(runDateUtc, playedToday.length);
    return playedToday[idx];
  }

  const idx = getDaySeedIndex(runDateUtc, pool.length);
  return pool[idx];
}

function extractFootballSummary({ runDateUtc, dataDir, outputPath, recencyDays = DEFAULT_RECENCY_DAYS }) {
  const leagueSummaries = [];
  let latestMatchIso = null;
  let newMatchesCountOnDate = 0;

  for (const lg of LEAGUE_FILE_MAP) {
    const matchFile = path.join(dataDir, lg.file);
    const fixtureFile = path.join(dataDir, lg.fixturesFile);
    const rawMatches = loadJson(matchFile, []);
    const rawFixtures = loadJson(fixtureFile, []);
    const matches = Array.isArray(rawMatches)
      ? rawMatches.filter((m) => isCompletedMatchOnOrBefore(m, runDateUtc))
      : [];
    const upcomingFixtures = normalizeUpcomingFixtures(rawFixtures, runDateUtc);

    let leagueLatestUtc = "";
    let leagueLatestDate = "";
    let leagueMatchesOnDate = 0;
    const dateCounts = new Map();

    for (const m of matches) {
      const fullUtc = m && m.utcDate ? String(m.utcDate).trim() : "";
      const matchIso = fullUtc.slice(0, 10);
      if (fullUtc && fullUtc > leagueLatestUtc) {
        leagueLatestUtc = fullUtc;
      }
      if (matchIso) {
        dateCounts.set(matchIso, (dateCounts.get(matchIso) || 0) + 1);
        if (matchIso > leagueLatestDate) {
          leagueLatestDate = matchIso;
        }
        if (!latestMatchIso || matchIso > latestMatchIso) {
          latestMatchIso = matchIso;
        }
        if (matchIso === runDateUtc) {
          leagueMatchesOnDate += 1;
          newMatchesCountOnDate += 1;
        }
      }
    }

    const { standings: clubs, hasHalfTelemetry, halfTelemetryCoverage } = computeLeagueStandingsFromMatches(
      matches,
      runDateUtc,
      lg.code
    );
    const byDft = clubs.slice().sort((a, b) => b.dft_pts - a.dft_pts || b.std_pts - a.std_pts);
    const byStd = clubs.slice().sort((a, b) => b.std_pts - a.std_pts || b.dft_pts - a.dft_pts);
    const byWpDesc = clubs.slice().sort((a, b) => b.weak_points - a.weak_points || b.std_pts - a.std_pts);
    const byWpAsc = clubs.slice().sort((a, b) => a.weak_points - b.weak_points || b.dft_pts - a.dft_pts);

    const topDft = byDft[0] || { club: "Leader", dft_pts: 0, std_pts: 0, weak_points: 0 };
    const topStd = byStd[0] || { club: "Leader", dft_pts: 0, std_pts: 0, weak_points: 0 };
    const topWp = byWpDesc[0] || { club: "Leader", weak_points: 0 };
    const lowestWp = byWpAsc[0] || { club: "Leader", weak_points: 0 };

    const nextWeek = upcomingFixtures.length > 0 ? upcomingFixtures[0].week : null;
    const nextSlate =
      nextWeek !== null
        ? upcomingFixtures.filter((f) => f.week === nextWeek).slice(0, 10)
        : upcomingFixtures.slice(0, 5);

    const activity = evaluateLeagueActivity(
      {
        upcoming_fixture_count: upcomingFixtures.length,
        latest_match_date: leagueLatestDate
      },
      runDateUtc,
      recencyDays
    );

    const firstFixtureDate = upcomingFixtures[0]?.utcDate
      ? String(upcomingFixtures[0].utcDate).slice(0, 10)
      : null;

    leagueSummaries.push({
      code: lg.code,
      name: lg.name,
      is_active: activity.is_active,
      activity_reason: activity.activity_reason,
      days_since_last_match: activity.days_since_last_match,
      completed_match_count: matches.length,
      upcoming_fixture_count: upcomingFixtures.length,
      matches_on_run_date: leagueMatchesOnDate,
      latest_match_utc: leagueLatestUtc,
      latest_match_date: leagueLatestDate,
      latest_date_match_count: leagueLatestDate ? dateCounts.get(leagueLatestDate) || 0 : 0,
      has_half_telemetry: hasHalfTelemetry,
      half_telemetry_coverage: halfTelemetryCoverage,
      next_fixture_date: firstFixtureDate,
      next_fixture: upcomingFixtures[0] || null,
      next_fixtures: nextSlate,
      dft_leader: topDft.club,
      dft_leader_pts: topDft.dft_pts,
      std_leader: topStd.club,
      std_leader_pts: topStd.std_pts,
      top_weak_points_club: topWp.club,
      top_weak_points: topWp.weak_points,
      lowest_weak_points_club: lowestWp.club,
      lowest_weak_points: lowestWp.weak_points,
      dft_top3: tagRowsWithLeague(byDft.slice(0, 3), lg.code),
      dft_bottom3: tagRowsWithLeague(byDft.slice(-3).reverse(), lg.code),
      std_top3: tagRowsWithLeague(byStd.slice(0, 3), lg.code),
      std_bottom3: tagRowsWithLeague(byStd.slice(-3).reverse(), lg.code),
      weak_points_top3: tagRowsWithLeague(byWpDesc.slice(0, 3), lg.code),
      weak_points_bottom3: tagRowsWithLeague(byWpAsc.slice(0, 3), lg.code),
      club_count: clubs.length,
      standings: tagRowsWithLeague(byDft, lg.code)
    });
  }

  const activeLeagues = leagueSummaries.filter((l) => l.is_active);
  const activeLeagueCodes = activeLeagues.map((l) => l.code);
  const hasNewMatchOutcomes = newMatchesCountOnDate > 0;
  const active =
    selectMostActiveLeague(leagueSummaries, runDateUtc, hasNewMatchOutcomes) || {
      code: "PL",
      name: "Premier League",
      upcoming_fixture_count: 0,
      next_fixture_date: null,
      next_fixture: null,
      next_fixtures: [],
      dft_leader: "Leader",
      dft_leader_pts: 0,
      std_leader: "Leader",
      std_leader_pts: 0,
      top_weak_points_club: "Leader",
      top_weak_points: 0,
      lowest_weak_points_club: "Leader",
      lowest_weak_points: 0,
      dft_top3: [],
      dft_bottom3: [],
      std_top3: [],
      std_bottom3: [],
      weak_points_top3: [],
      weak_points_bottom3: []
    };

  const resolvedMatchdayDate = latestMatchIso || runDateUtc;
  const isQuietWeekdayRotation = isWeekdayDate(runDateUtc) && !hasNewMatchOutcomes;
  const effectiveDataDate = hasNewMatchOutcomes ? runDateUtc : resolvedMatchdayDate;

  const dftTop = active.dft_top3[0]?.dft_pts ?? 0;
  const dftSecond = active.dft_top3[1]?.dft_pts ?? 0;
  const dftThird = active.dft_top3[2]?.dft_pts ?? 0;
  const stdTop = active.std_top3[0]?.std_pts ?? 0;

  const leagueCount = leagueSummaries.length || 1;
  const cumulativeDftLeaderPts = leagueSummaries.reduce((acc, l) => acc + toNum(l.dft_leader_pts, 0), 0);
  const cumulativeStdLeaderPts = leagueSummaries.reduce((acc, l) => acc + toNum(l.std_leader_pts, 0), 0);
  const cumulativeTopWp = leagueSummaries.reduce((acc, l) => acc + toNum(l.top_weak_points, 0), 0);
  const splitLeagueCount = leagueSummaries.filter(
    (l) => String(l.dft_leader || "").trim().toLowerCase() !== String(l.std_leader || "").trim().toLowerCase()
  ).length;
  const totalCompletedMatches = leagueSummaries.reduce((acc, l) => acc + toNum(l.completed_match_count, 0), 0);
  const totalUpcomingFixtures = leagueSummaries.reduce((acc, l) => acc + toNum(l.upcoming_fixture_count, 0), 0);

  const macroAggregates = {
    tracked_league_count: leagueSummaries.length,
    active_league_count: activeLeagues.length,
    split_league_count: splitLeagueCount,
    total_completed_matches: totalCompletedMatches,
    total_upcoming_fixtures: totalUpcomingFixtures,
    cumulative_dft_leader_pts: cumulativeDftLeaderPts,
    cumulative_std_leader_pts: cumulativeStdLeaderPts,
    cumulative_top_wp: cumulativeTopWp,
    avg_dft_leader_pts: Number((cumulativeDftLeaderPts / leagueCount).toFixed(1)),
    avg_std_leader_pts: Number((cumulativeStdLeaderPts / leagueCount).toFixed(1)),
    avg_top_wp: Number((cumulativeTopWp / leagueCount).toFixed(1))
  };

  const wpSpreads = leagueSummaries.map(
    (l) => toNum(l.top_weak_points, 0) - toNum(l.lowest_weak_points, 0)
  );
  const maxPositiveDelta = wpSpreads.length ? Math.max(0, ...wpSpreads) : 0;
  const maxNegativeDelta = 0;

  const hasSplitLeader = active.dft_leader !== active.std_leader;
  const hasTierCrossover =
    hasSplitLeader ||
    (active.dft_top3.length > 0 &&
      active.std_top3.length > 0 &&
      active.dft_top3[0].club !== active.std_top3[0].club);

  const hasExecutionOrSweepMilestone =
    hasNewMatchOutcomes && dftTop >= stdTop && dftTop - dftSecond >= 2;

  const creepStreakDays = hasNewMatchOutcomes ? 1 : 0;
  const leaderStreakRuns = hasNewMatchOutcomes ? 1 : 0;
  const flatTopWatchCount = leagueSummaries.filter((l) => l.matches_on_run_date === 0).length;
  const isTopMarginTight = active.dft_top3.length >= 3 && dftTop - dftThird <= 2;

  const summary = {
    schema_version: "2.0.0",
    run_date_utc: runDateUtc,
    effective_data_date: effectiveDataDate,
    latest_match_date_utc: resolvedMatchdayDate,
    latest_matchday_date: resolvedMatchdayDate,
    hasNewMatchOutcomes,
    has_new_matches: hasNewMatchOutcomes,
    newMatchesCountOnDate,
    isQuietWeekdayRotation,
    is_quiet_weekday_rotation: isQuietWeekdayRotation,
    vertical: "footballtally",
    tracked_league_count: leagueSummaries.length,
    active_league_count: activeLeagues.length,
    active_league_codes: activeLeagueCodes,
    active_league_code: active.code,
    active_league_name: active.name,
    macro_aggregates: macroAggregates,
    next_fixture_date_utc: active.next_fixture_date,
    upcoming_fixture_count: active.upcoming_fixture_count,
    next_fixture: active.next_fixture,
    next_fixtures: active.next_fixtures,
    top_primary_entity: active.dft_leader,
    top_primary_score: active.dft_leader_pts,
    top_weak_points_club: active.top_weak_points_club,
    maxWeakPoints: active.top_weak_points,
    lowest_weak_points_club: active.lowest_weak_points_club,
    minWeakPoints: active.lowest_weak_points,
    hasWeakPointsDivergence:
      Math.abs(active.top_weak_points) >= 4 ||
      Math.abs(active.lowest_weak_points) >= 4 ||
      active.top_weak_points !== active.lowest_weak_points,
    maxPositiveDelta,
    maxNegativeDelta,
    flatTopWatchCount,
    hasPostSpikeReversion: false,
    creepStreakDays,
    hasPrimarySecondarySplit: hasSplitLeader,
    hasInverseDivergence: hasSplitLeader,
    hasThroughputGap: false,
    hasStabilityLead: false,
    hasDualTopTier: !hasSplitLeader,
    maxZoneClusterCount: isTopMarginTight ? 3 : 1,
    hasCorridorOrDerbyDriver: false,
    isTopMarginTight,
    hasBottomTierDrag: active.dft_bottom3.length > 0 && active.dft_bottom3[0].dft_pts <= 3,
    hasTierCrossover,
    hasFiscalOrFundingTrigger: false,
    hasLeadershipOrTacticalShift: false,
    hasAccountabilityOrDisciplineEvent: false,
    hasExecutionOrSweepMilestone,
    hasFrictionOrLateShock: false,
    hasFiveDayCrossover: false,
    hasMidweekShift: false,
    leaderStreakRuns,
    active_league_standings: {
      league_code: active.code,
      dft_top3: active.dft_top3,
      dft_bottom3: active.dft_bottom3,
      std_top3: active.std_top3,
      std_bottom3: active.std_bottom3,
      weak_points_top3: active.weak_points_top3,
      weak_points_bottom3: active.weak_points_bottom3
    },
    club_count_by_league: Object.fromEntries(
      leagueSummaries.map((l) => [l.code, l.club_count])
    ),
    leagues_standings: Object.fromEntries(
      leagueSummaries.map((l) => [l.code, l.standings])
    ),
    leagues: leagueSummaries.map((l) => ({
      code: l.code,
      name: l.name,
      is_active: l.is_active,
      activity_reason: l.activity_reason,
      days_since_last_match: l.days_since_last_match,
      completed_match_count: l.completed_match_count,
      latest_match_utc: l.latest_match_utc,
      latest_match_date: l.latest_match_date,
      has_half_telemetry: l.has_half_telemetry,
      half_telemetry_coverage: l.half_telemetry_coverage,
      next_fixture_date: l.next_fixture_date,
      upcoming_fixture_count: l.upcoming_fixture_count,
      next_fixture: l.next_fixture,
      dft_leader: l.dft_leader,
      dft_leader_pts: l.dft_leader_pts,
      std_leader: l.std_leader,
      std_leader_pts: l.std_leader_pts,
      top_weak_points_club: l.top_weak_points_club,
      top_weak_points: l.top_weak_points,
      lowest_weak_points_club: l.lowest_weak_points_club,
      lowest_weak_points: l.lowest_weak_points
    }))
  };

  saveJson(outputPath, summary);
  return summary;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const getArg = (flag, def) => {
    const idx = args.indexOf(flag);
    return idx >= 0 && args[idx + 1] ? args[idx + 1] : def;
  };

  try {
    const runDateUtc = getArg("--date", new Date().toISOString().slice(0, 10));
    const dataDir = getArg("--data-dir", "data");
    const outputPath = getArg("--out", path.join("state", "footballtally", "daily_metrics_summary.json"));
    const recencyDays = toNum(getArg("--recency-days", String(DEFAULT_RECENCY_DAYS)), DEFAULT_RECENCY_DAYS);

    const summary = extractFootballSummary({ runDateUtc, dataDir, outputPath, recencyDays });

    console.log(
      JSON.stringify(
        {
          status: "EXTRACTED",
          vertical: summary.vertical,
          run_date_utc: summary.run_date_utc,
          effective_data_date: summary.effective_data_date,
          latest_match_date_utc: summary.latest_match_date_utc,
          hasNewMatchOutcomes: summary.hasNewMatchOutcomes,
          isQuietWeekdayRotation: summary.isQuietWeekdayRotation,
          active_league_count: summary.active_league_count,
          active_league_codes: summary.active_league_codes,
          active_league_code: summary.active_league_code,
          macro_aggregates: summary.macro_aggregates,
          next_fixture_date_utc: summary.next_fixture_date_utc,
          upcoming_fixture_count: summary.upcoming_fixture_count,
          top_primary_entity: summary.top_primary_entity,
          top_primary_score: summary.top_primary_score,
          top_weak_points_club: summary.top_weak_points_club,
          maxWeakPoints: summary.maxWeakPoints
        },
        null,
        2
      )
    );
  } catch (err) {
    console.error(JSON.stringify({ status: "ERROR", message: err.message }, null, 2));
    process.exit(1);
  }
}

module.exports = {
  extractFootballSummary,
  computeLeagueStandingsFromMatches,
  selectMostActiveLeague,
  evaluateLeagueActivity
};
