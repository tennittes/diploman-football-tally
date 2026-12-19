// scripts/queue_scored_brief.js — Generates Dynamic, Boilerplate-Free Football Tally Briefs Into news-queue.json & subdomain-queue.json
const fs = require("fs");
const path = require("path");

const DIPLOMAN_TIMES_URL = "https://www.diplomantimes.com";
const FOOTBALL_SUBDOMAIN_URL = "https://footballtally.diplomantimes.com";
const FOOTBALL_TABLES_URL = "https://footballtally.diplomantimes.com/p/multi-league-standings-and-analytics.html";
const FOOTBALL_FIXTURES_URL = "https://footballtally.diplomantimes.com/p/results-and-fixtures-diploman-football.html";

const VERTICAL_SCHEDULE_CONFIG = {
  footballtally: {
    prefix: "scored-ftb",
    subdomainPrefix: "sub-ftb",
    publishAfterTimeUtc: "08:00:00.000Z",
    subdomainPublishAfterTimeUtc: "05:00:00.000Z",
    windowUtc: "08:00-08:59 UTC",
    windowWat: "09:00-09:59 WAT",
    subdomainWindowUtc: "05:00-05:59 UTC",
    subdomainWindowWat: "06:00-06:59 WAT"
  },
  policingintel: {
    prefix: "scored-pol",
    subdomainPrefix: "sub-pol",
    publishAfterTimeUtc: "09:00:00.000Z",
    subdomainPublishAfterTimeUtc: "06:00:00.000Z",
    windowUtc: "09:00-09:59 UTC",
    windowWat: "10:00-10:59 WAT",
    subdomainWindowUtc: "06:00-06:59 UTC",
    subdomainWindowWat: "07:00-07:59 WAT"
  },
  governancescore: {
    prefix: "scored-gov",
    subdomainPrefix: "sub-gov",
    publishAfterTimeUtc: "10:00:00.000Z",
    subdomainPublishAfterTimeUtc: "07:00:00.000Z",
    windowUtc: "10:00-10:59 UTC",
    windowWat: "11:00-11:59 WAT",
    subdomainWindowUtc: "07:00-07:59 UTC",
    subdomainWindowWat: "08:00-08:59 WAT"
  }
};

const VERTICAL_PRIORITY_ORDER = {
  footballtally: 1,
  policingintel: 2,
  governancescore: 3
};

// UTC day-of-week rotation (0=Sun .. 6=Sat)
const WEEKLY_LEAGUE_ROTATION = {
  2: ["PL"],          // Tuesday: Premier League
  3: ["PD", "FL1"],   // Wednesday: La Liga / Ligue 1
  4: ["SA", "DED"],   // Thursday: Serie A / Eredivisie
  5: ["BL1"],         // Friday: Bundesliga
  6: ["PPL", "BSA"]   // Saturday: Primeira Liga / Brasileirao
  // 0 (Sunday): dynamically all leagues with matches played on Saturday
  // 1 (Monday): dynamically all leagues with matches played on Sunday
};

const UTC_WEEKDAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday"
];

const UTC_MONTH_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
];

const LEAGUE_CONFEDERATION = {
  PL: "UEFA",
  PD: "UEFA",
  SA: "UEFA",
  BL1: "UEFA",
  FL1: "UEFA",
  DED: "UEFA",
  PPL: "UEFA",
  BSA: "CONMEBOL"
};

const SOCIAL_EXCERPT_CTA = {
  governancescore: "Read the full 37-jurisdiction brief:",
  policingintel: "Read the full 37-jurisdiction brief:",
  footballtally: "Read the full 8-league telemetry brief:"
};

function buildSocialExcerpt({ vertical, title, summary, url }) {
  const cleanTitle = String(title || "").trim();
  const cleanSummary = String(summary || "").trim();
  const targetUrl = String(url || DIPLOMAN_TIMES_URL).trim();
  const cta = SOCIAL_EXCERPT_CTA[vertical] || "Read the full 8-league telemetry brief:";
  return [cleanTitle, cleanSummary, `${cta} ${targetUrl}`].filter(Boolean).join("\n\n");
}

function loadJson(filePath, fallback) {
  if (!filePath || !fs.existsSync(filePath)) return fallback;
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function saveJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + "\n", "utf8");
}

function slugifyEntity(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "default";
}

function normalizeUtcDate(dateStr, fallbackDate) {
  const raw = String(dateStr || "").trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  return fallbackDate;
}

function shiftUtcDate(dateStr, deltaDays) {
  const clean = normalizeUtcDate(dateStr, "");
  if (!clean) return "";
  const d = new Date(`${clean}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return clean;
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function getUtcDow(dateStr) {
  const clean = String(dateStr || "").slice(0, 10);
  const d = new Date(`${clean}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? 1 : d.getUTCDay();
}

function getUtcWeekdayName(dateStr) {
  return UTC_WEEKDAY_NAMES[getUtcDow(dateStr)] || "Wednesday";
}

function formatHumanDateWithWeekday(dateStr) {
  const clean = String(dateStr || "").slice(0, 10);
  const d = new Date(`${clean}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return clean;
  return `${UTC_WEEKDAY_NAMES[d.getUTCDay()]} ${UTC_MONTH_SHORT[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

function formatInt(val) {
  const n = Number(val ?? 0);
  return Number.isFinite(n) ? String(Math.round(n)) : "0";
}

function formatNum(val, decimals = 1) {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) return (0).toFixed(decimals);
  return n.toFixed(decimals);
}

function escapeXml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
function getVerticalSchedule(vertical) {
  const key = String(vertical || "footballtally").toLowerCase();
  return VERTICAL_SCHEDULE_CONFIG[key] || {
    prefix: `scored-${key || "ftb"}`,
    subdomainPrefix: `sub-${key || "ftb"}`,
    publishAfterTimeUtc: "08:00:00.000Z",
    subdomainPublishAfterTimeUtc: "05:00:00.000Z",
    windowUtc: "08:00-08:59 UTC",
    windowWat: "09:00-09:59 WAT",
    subdomainWindowUtc: "05:00-05:59 UTC",
    subdomainWindowWat: "06:00-06:59 WAT"
  };
}

function resolveScheduleFields(runDateUtc, vertical, nowIso = new Date().toISOString(), isSubdomain = false) {
  const todayUtc = nowIso.slice(0, 10);
  const targetDate = normalizeUtcDate(runDateUtc, todayUtc);
  const isDue = targetDate <= todayUtc;
  const sched = getVerticalSchedule(vertical);
  return {
    run_date_utc: targetDate,
    status: isDue ? "queued" : "scheduled_future",
    queued_at_utc: isDue ? nowIso : null,
    publish_after_utc: `${targetDate}T${isSubdomain ? sched.subdomainPublishAfterTimeUtc : sched.publishAfterTimeUtc}`,
    publish_window_utc: isSubdomain ? sched.subdomainWindowUtc : sched.windowUtc,
    publish_window_wat: isSubdomain ? sched.subdomainWindowWat : sched.windowWat,
    prepared_at_utc: nowIso
  };
}

function promoteDueScheduledItems(items, nowIso = new Date().toISOString(), isSubdomain = false) {
  const todayUtc = nowIso.slice(0, 10);
  return items.map((item) => {
    if (!item || item.published === true) return item;
    const itemRunDate = normalizeUtcDate(item.run_date_utc, todayUtc);
    const isDue = itemRunDate <= todayUtc;
    const sched = getVerticalSchedule(item.vertical);
    if (isDue && (item.status === "scheduled_future" || !item.queued_at_utc)) {
      return {
        ...item,
        status: "queued",
        queued_at_utc: nowIso,
        publish_after_utc: item.publish_after_utc || `${itemRunDate}T${isSubdomain ? sched.subdomainPublishAfterTimeUtc : sched.publishAfterTimeUtc}`,
        publish_window_utc: item.publish_window_utc || (isSubdomain ? sched.subdomainWindowUtc : sched.windowUtc),
        publish_window_wat: item.publish_window_wat || (isSubdomain ? sched.subdomainWindowWat : sched.windowWat)
      };
    }
    return item;
  });
}

function sortAndDedupeQueueChronologically(items) {
  const list = Array.isArray(items) ? items : [];
  const deduped = new Map();

  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const v = String(item.vertical || "unknown").toLowerCase();
    const t = String(item.type || "brief").toLowerCase();
    const d = normalizeUtcDate(item.run_date_utc, "");
    const key = d ? `${v}|${t}|${d}` : String(item.id || Math.random());

    const existing = deduped.get(key);
    if (!existing) {
      deduped.set(key, item);
      continue;
    }

    if (item.published === true && existing.published !== true) {
      deduped.set(key, item);
    } else if (existing.published === true && item.published !== true) {
      // keep existing published item
    } else {
      const itemTs = String(item.prepared_at_utc || item.queued_at_utc || "");
      const existTs = String(existing.prepared_at_utc || existing.queued_at_utc || "");
      if (itemTs >= existTs) deduped.set(key, item);
    }
  }

  return Array.from(deduped.values()).sort((a, b) => {
    const da = normalizeUtcDate(a.run_date_utc, "9999-12-31");
    const db = normalizeUtcDate(b.run_date_utc, "9999-12-31");
    if (da !== db) return da.localeCompare(db);
    const pa = VERTICAL_PRIORITY_ORDER[String(a.vertical || "").toLowerCase()] ?? 99;
    const pb = VERTICAL_PRIORITY_ORDER[String(b.vertical || "").toLowerCase()] ?? 99;
    if (pa !== pb) return pa - pb;
    return String(a.id || "").localeCompare(String(b.id || ""));
  });
}

function computeConfederationStats(leagues) {
  const buckets = {
    UEFA: { dft: [], std: [], wp: [], splitCount: 0, count: 0 },
    CONMEBOL: { dft: [], std: [], wp: [], splitCount: 0, count: 0 }
  };

  for (const lg of leagues || []) {
    const code = String(lg.code || "").toUpperCase();
    const conf = LEAGUE_CONFEDERATION[code] || "UEFA";
    if (!buckets[conf]) buckets[conf] = { dft: [], std: [], wp: [], splitCount: 0, count: 0 };
    buckets[conf].count += 1;
    buckets[conf].dft.push(Number(lg.dft_leader_pts ?? 0));
    buckets[conf].std.push(Number(lg.std_leader_pts ?? 0));
    buckets[conf].wp.push(Number(lg.top_weak_points ?? 0));
    if (
      String(lg.dft_leader || "").trim().toLowerCase() !==
      String(lg.std_leader || "").trim().toLowerCase()
    ) {
      buckets[conf].splitCount += 1;
    }
  }

  return Object.entries(buckets)
    .filter(([, b]) => b.count > 0)
    .map(([conf, b]) => {
      const mean = (arr) => (arr.length ? arr.reduce((x, y) => x + y, 0) / arr.length : 0);
      return {
        confederation: conf,
        leagueCount: b.count,
        splitCount: b.splitCount,
        meanDftLeaderPts: Number(mean(b.dft).toFixed(1)),
        meanStdLeaderPts: Number(mean(b.std).toFixed(1)),
        meanTopWp: Number(mean(b.wp).toFixed(1))
      };
    });
}

function isCompletedMatch(m, maxDateUtc = "") {
  if (!m || typeof m !== "object") return false;
  const hasHome = m.home_score !== null && m.home_score !== undefined && m.home_score !== "";
  const hasAway = m.away_score !== null && m.away_score !== undefined && m.away_score !== "";
  if (!hasHome || !hasAway) return false;
  if (!Number.isFinite(Number(m.home_score)) || !Number.isFinite(Number(m.away_score))) return false;
  if (maxDateUtc && m.date_utc && m.date_utc > maxDateUtc) return false;
  return true;
}

function normalizeRecentResults(metrics, leagues) {
  const rawList = [];
  const pushMatches = (arr, fallbackCode = "") => {
    if (!Array.isArray(arr)) return;
    for (const m of arr) {
      if (!m || typeof m !== "object") continue;
      const code = String(m.league_code || m.competition || fallbackCode || "").toUpperCase();
      const dateUtc = normalizeUtcDate(m.date_utc || m.utcDate || m.match_date, "");
      if (!code || !dateUtc) continue;
      rawList.push({
        league_code: code,
        date_utc: dateUtc,
        home: String(m.home || m.home_team || "").trim(),
        away: String(m.away || m.away_team || "").trim(),
        home_score: m.home_score ?? m.ft_home ?? null,
        away_score: m.away_score ?? m.ft_away ?? null,
        deciding_for_top: Boolean(m.deciding_for_top ?? m.moved_leader ?? false),
        week: m.week || m.matchday || ""
      });
    }
  };

  pushMatches(metrics.recent_results);
  pushMatches(metrics.recent_matches);
  for (const lg of leagues || []) {
    const code = String(lg.code || "").toUpperCase();
    pushMatches(lg.recent_results, code);
    pushMatches(lg.recent_matches, code);
    if (lg.last_match && typeof lg.last_match === "object") {
      pushMatches([lg.last_match], code);
    }
  }

  const seen = new Set();
  return rawList.filter((m) => {
    const key = `${m.league_code}|${m.date_utc}|${m.home.toLowerCase()}|${m.away.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function formatMatchOutcome(m, fallbackLeagueName = "") {
  if (!isCompletedMatch(m)) {
    return fallbackLeagueName
      ? `most recent concluded ${fallbackLeagueName} fixture on file`
      : "most recent concluded fixture on file";
  }
  const score = `${formatInt(m.home_score)}-${formatInt(m.away_score)}`;
  const mw = m.week ? ` (MW${m.week})` : "";
  return `${m.home} ${score} ${m.away}${mw} on ${m.date_utc}`;
}

function hasTopOfTableSignal(league, leagueMatches, runDate) {
  if (
    league.leader_changed === true ||
    league.top_changed === true ||
    league.dft_leader_changed === true ||
    league.std_leader_changed === true ||
    league.off_cycle_top_change === true
  ) {
    return true;
  }
  const dftLeader = String(league.dft_leader || "").trim().toLowerCase();
  const stdLeader = String(league.std_leader || "").trim().toLowerCase();
  return leagueMatches.some((m) => {
    if (!isCompletedMatch(m, runDate)) return false;
    if (m.deciding_for_top) return true;
    const h = m.home.toLowerCase();
    const a = m.away.toLowerCase();
    return (
      m.date_utc <= runDate &&
      ((dftLeader && (h === dftLeader || a === dftLeader)) ||
        (stdLeader && (h === stdLeader || a === stdLeader)))
    );
  });
}

function resolveScheduledLeaguesForDay(runDate, leagues, recentResults) {
  const dow = getUtcDow(runDate);
  const byCode = new Map(
    (leagues || []).map((l) => [String(l.code || "").toUpperCase(), l])
  );

  // Sunday (0) -> all leagues with Saturday matches; Monday (1) -> all leagues with Sunday matches
  if (dow === 0 || dow === 1) {
    const targetMatchDate = shiftUtcDate(runDate, -1);
    const matchedCodes = Array.from(
      new Set(
        recentResults
          .filter((m) => m.date_utc === targetMatchDate && isCompletedMatch(m, runDate))
          .map((m) => m.league_code)
      )
    );
    const coveredLeagues = matchedCodes
      .map((code) => byCode.get(code))
      .filter(Boolean);

    return {
      mode: dow === 0 ? "sunday_saturday_toppers" : "monday_sunday_toppers",
      targetMatchDate,
      scheduledCodes: matchedCodes,
      coveredLeagues,
      offCycleLeagues: []
    };
  }

  const scheduledCodes = WEEKLY_LEAGUE_ROTATION[dow] || ["PL"];
  const scheduledSet = new Set(scheduledCodes);
  const scheduledLeagues = scheduledCodes
    .map((code) => byCode.get(code))
    .filter(Boolean);

  // Off-cycle (Tue-Sat): ONLY include if it affects the top of the table
  const offCycleLeagues = (leagues || []).filter((lg) => {
    const code = String(lg.code || "").toUpperCase();
    if (!code || scheduledSet.has(code)) return false;
    const lgMatches = recentResults.filter((m) => m.league_code === code);
    return hasTopOfTableSignal(lg, lgMatches, runDate);
  });

  return {
    mode: "weekday_rotation",
    targetMatchDate: runDate,
    scheduledCodes,
    coveredLeagues: [...scheduledLeagues, ...offCycleLeagues],
    offCycleLeagues
  };
}

function resolveFootballFeaturedImage({
  selection = {},
  metrics = {},
  leagueCode,
  leagueName,
  club,
  angleId,
  dateStr,
  targetUrl,
  slotType = "main",
  chartMode = "cross_league",
  chartBars = []
}) {
  const cleanCode = String(leagueCode || "8-LEAGUE").trim().toUpperCase();
  const codeLower = cleanCode.toLowerCase();
  const cleanClub = String(club || "").trim();
  const clubSlug = slugifyEntity(cleanClub);
  const cleanAngle = String(angleId || "01").padStart(2, "0");
  const cleanDate = String(dateStr || "").trim().slice(0, 10);

  const clubImageMap = {
    ...(metrics.club_images || {}),
    ...(selection.club_images || {})
  };
  const leagueImageMap = {
    ...(metrics.league_images || {}),
    ...(selection.league_images || {})
  };

  const mappedClubSrc =
    clubImageMap[cleanClub] || clubImageMap[clubSlug] || clubImageMap[`${codeLower}:${clubSlug}`] || "";
  const mappedLeagueSrc = leagueImageMap[cleanCode] || leagueImageMap[codeLower] || "";
  const rawSelectionSrc = String(selection.featured_image_src || "").trim();
  const templateSrc = String(selection.featured_image_template || metrics.featured_image_template || "").trim();

  let resolvedSrc = "";
  if (mappedClubSrc) {
    resolvedSrc = String(mappedClubSrc).trim();
  } else if (templateSrc) {
    resolvedSrc = templateSrc
      .replace(/\{league_code\}/gi, codeLower)
      .replace(/\{club_slug\}/gi, clubSlug)
      .replace(/\{angle\}/gi, cleanAngle)
      .replace(/\{date\}/gi, cleanDate)
      .replace(/\{slot\}/gi, slotType);
  } else if (rawSelectionSrc) {
    const [basePart, queryPart = ""] = rawSelectionSrc.split("?");
    const params = new URLSearchParams(queryPart);
    params.set("league", codeLower);
    params.set("club", clubSlug);
    params.set("angle", cleanAngle);
    params.set("slot", slotType);
    if (cleanDate) params.set("d", cleanDate);
    resolvedSrc = `${basePart}?${params.toString()}`;
  } else if (mappedLeagueSrc) {
    resolvedSrc = String(mappedLeagueSrc).trim();
  }

  return {
    src: resolvedSrc,
    league_code: cleanCode,
    league_name: leagueName,
    club: cleanClub,
    club_slug: clubSlug,
    angle_id: cleanAngle,
    slot_type: slotType,
    chart_mode: chartMode,
    chart_bars: chartBars,
    alt: `${leagueName} — ${cleanClub} Football Tally Telemetry`,
    aria_label: `${leagueName} ${cleanClub} Diploman Football Tally`,
    target_url: targetUrl || FOOTBALL_SUBDOMAIN_URL
  };
}

function extractFootballContext(selection, metrics, runDate) {
  const dow = getUtcDow(runDate);
  const dayName = getUtcWeekdayName(runDate);
  const humanDateWithDay = formatHumanDateWithWeekday(runDate);
  const angleId = String(selection.selected_angle_id || "01").padStart(2, "0");
  const leagues = Array.isArray(metrics.leagues) ? metrics.leagues : [];
  const recentResults = normalizeRecentResults(metrics, leagues);
  const rotation = resolveScheduledLeaguesForDay(runDate, leagues, recentResults);
  const isConcludedWeekRecap = dow >= 2 && dow <= 6;

  const coveredLeagues = rotation.coveredLeagues.length
    ? rotation.coveredLeagues
    : leagues.slice(0, 1);

  const leagueBlocks = coveredLeagues.map((lg) => {
    const code = String(lg.code || "").toUpperCase();
    const name = lg.name || code;
    const dftLeader = lg.dft_leader || "Leader";
    const stdLeader = lg.std_leader || dftLeader;
    const lgMatches = recentResults
      .filter((m) => m.league_code === code && isCompletedMatch(m, runDate))
      .sort((a, b) => String(b.date_utc || "").localeCompare(String(a.date_utc || "")));

    const dayMatches =
      dow === 0 || dow === 1
        ? lgMatches.filter((m) => m.date_utc === rotation.targetMatchDate)
        : lgMatches;

    const topMatch =
      dayMatches.find((m) => m.deciding_for_top) ||
      dayMatches.find(
        (m) =>
          m.home.toLowerCase() === dftLeader.toLowerCase() ||
          m.away.toLowerCase() === dftLeader.toLowerCase()
      ) ||
      dayMatches[0] ||
      null;

    const tableRows = Array.isArray(lg.standings)
      ? lg.standings
      : Array.isArray(lg.table)
      ? lg.table
      : [];

    const topWp = Number(lg.top_weak_points ?? 0);
    const lowWp = Number(lg.lowest_weak_points ?? 0);

    return {
      code,
      name,
      confederation: LEAGUE_CONFEDERATION[code] || "UEFA",
      isOffCycle: rotation.offCycleLeagues.some((o) => String(o.code || "").toUpperCase() === code),
      dftLeader,
      dftLeaderPts: Number(lg.dft_leader_pts ?? 0),
      stdLeader,
      stdLeaderPts: Number(lg.std_leader_pts ?? 0),
      topWpClub: lg.top_weak_points_club || stdLeader,
      topWp,
      lowWpClub: lg.lowest_weak_points_club || dftLeader,
      lowWp,
      wpSpread: topWp - lowWp,
      topMatch,
      dayMatches,
      tableRows
    };
  });

  const leaguesSortedByDft = [...leagues].sort(
    (a, b) => Number(b.dft_leader_pts ?? 0) - Number(a.dft_leader_pts ?? 0)
  );
  const crossLeagueBars = leaguesSortedByDft.slice(0, 6).map((lg) => ({
    label: `${lg.dft_leader || lg.code} (${formatInt(lg.dft_leader_pts)} pts)`,
    club: String(lg.dft_leader || lg.code || "Leader").trim(),
    league_code: String(lg.code || "").toUpperCase(),
    dft_pts: Math.round(Number(lg.dft_leader_pts ?? 0)),
    std_pts: Math.round(Number(lg.std_leader_pts ?? lg.dft_leader_pts ?? 0)),
    weak_points: Math.round(Number(lg.top_weak_points ?? 0))
  }));

  const confStats = computeConfederationStats(leagues);
  const primaryBlock = leagueBlocks[0] || {
    code: "PL",
    name: "Premier League",
    confederation: "UEFA",
    dftLeader: "Leader",
    dftLeaderPts: 0,
    stdLeader: "Leader",
    stdLeaderPts: 0,
    topWpClub: "Leader",
    topWp: 0,
    lowWpClub: "Leader",
    lowWp: 0,
    wpSpread: 0,
    topMatch: null,
    dayMatches: [],
    tableRows: []
  };

  return {
    dow,
    dayName,
    humanDateWithDay,
    isConcludedWeekRecap,
    angleId,
    leagues,
    rotation,
    leagueBlocks,
    primaryBlock,
    confStats,
    crossLeagueBars,
    effectiveDataDate: normalizeUtcDate(
      selection.effective_data_date || metrics.effective_data_date || runDate,
      runDate
    )
  };
}

function describeMetricTension(block) {
  const hasSplit =
    String(block.dftLeader || "").trim().toLowerCase() !==
    String(block.stdLeader || "").trim().toLowerCase();

  const leaderClause = hasSplit
    ? `a half-by-half vs. full-time divergence—${block.dftLeader} holds DFT on ${formatInt(block.dftLeaderPts)} while ${block.stdLeader} commands STD on ${formatInt(block.stdLeaderPts)}`
    : `summit alignment, with ${block.dftLeader} pacing ${formatInt(block.dftLeaderPts)} DFT against ${formatInt(block.stdLeaderPts)} STD`;

  const wpClause =
    block.topWp > 0 || block.wpSpread >= 6
      ? `Weak Points (WP) reveal wide structural variance (peaking at ${formatInt(block.topWp)} for ${block.topWpClub}, a ${formatInt(block.wpSpread)}-point spread over ${block.lowWpClub} at ${formatInt(block.lowWp)}), pointing to uneven half-control beneath the headline table`
      : `WP spreads stay compressed (${formatInt(block.lowWp)}–${formatInt(block.topWp)}), indicating steadier bilateral control`;

  return `${leaderClause}; ${wpClause}`;
}

function buildAnalystNote(block) {
  const hasSplit =
    String(block.dftLeader || "").trim().toLowerCase() !==
    String(block.stdLeader || "").trim().toLowerCase();
  if (hasSplit && block.wpSpread >= 10) return "Split summit + high WP drag";
  if (hasSplit) return "DFT/STD leadership divergence";
  if (block.wpSpread >= 10) return "Aligned top, high WP variance";
  return "Balanced half-control telemetry";
}

function summarizeConcludedSlate(block, isConcludedWeekRecap) {
  const completed = (block.dayMatches || []).filter((m) => isCompletedMatch(m));
  const anchor = formatMatchOutcome(block.topMatch, block.name);
  if (!completed.length) {
    return isConcludedWeekRecap
      ? `anchored by the ${anchor} from the concluded cycle`
      : `anchored by ${anchor}`;
  }
  const decisiveCount = completed.filter((m) => m.deciding_for_top).length;
  const latestDate = completed[0].date_utc;
  return decisiveCount > 0
    ? `across ${completed.length} completed fixtures through ${latestDate} (${decisiveCount} directly shaping top-tier positioning), led by ${anchor}`
    : `across ${completed.length} completed fixtures through ${latestDate}, punctuated by ${anchor}`;
}

function buildFootballSubdomainTableHtml(ctx, dateStr) {
  const rowsHtml = ctx.leagueBlocks
    .map((b, idx) => {
      const bg = idx % 2 === 0 ? "#ffffff" : "#f8fafc";
      const tag = b.isOffCycle ? " (Off-Cycle Top Change)" : "";
      return `
        <tr style="background: ${bg}; border-bottom: 1px solid #e2e8f0;">
          <td style="padding: 8px 10px; font-size: 12.5px; color: #0369a1; font-weight: 700;">${escapeXml(b.code)}${escapeXml(tag)}</td>
          <td style="padding: 8px 10px; font-size: 13px; color: #0f172a; font-weight: 700;">${escapeXml(b.name)}</td>
          <td style="padding: 8px 10px; font-size: 12.5px; color: #047857; font-weight: 700;">${escapeXml(b.dftLeader)} (${formatInt(b.dftLeaderPts)} DFT)</td>
          <td style="padding: 8px 10px; font-size: 12.5px; color: #1e293b;">${escapeXml(b.stdLeader)} (${formatInt(b.stdLeaderPts)} STD)</td>
          <td style="padding: 8px 10px; font-size: 12px; color: #475569;">${escapeXml(buildAnalystNote(b))} · WP ${formatInt(b.lowWp)}–${formatInt(b.topWp)}</td>
          <td style="padding: 8px 10px; font-size: 12px; color: #334155;">${escapeXml(formatMatchOutcome(b.topMatch, b.name))}</td>
        </tr>`;
    })
    .join("");

  const headerLabel = ctx.isConcludedWeekRecap
    ? `CONCLUDED MATCH-WEEK TELEMETRY & TOPPERS (${escapeXml(ctx.dayName)} Report | ${escapeXml(dateStr)} UTC)`
    : `FOOTBALL TALLY TOPPERS & DECIDING OUTCOMES (${escapeXml(ctx.dayName)} | ${escapeXml(dateStr)} UTC)`;

  return `
    <div style="margin: 20px 0 24px; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; background: #ffffff;">
      <div style="background: #091326; color: #ffffff; padding: 11px 14px; font-size: 13px; font-weight: 700;">
        ${headerLabel}
      </div>
      <div style="width: 100%; overflow-x: auto;">
        <table style="width: 100%; border-collapse: collapse; text-align: left; font-size: 12.5px;">
          <thead>
            <tr style="background: #f1f5f9; border-bottom: 2px solid #cbd5e1; color: #1e293b;">
              <th style="padding: 9px 10px;">Code</th>
              <th style="padding: 9px 10px;">League</th>
              <th style="padding: 9px 10px;">DFT Topper</th>
              <th style="padding: 9px 10px;">STD Topper</th>
              <th style="padding: 9px 10px;">Telemetry Note</th>
              <th style="padding: 9px 10px;">Key Concluded Result</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      <div style="padding: 10px 14px; background: #f8fafc; border-top: 1px solid #e2e8f0; font-size: 12px;">
        Full tables: <a href="${FOOTBALL_TABLES_URL}">League Tables Telemetry Hub</a> · Results archive: <a href="${FOOTBALL_FIXTURES_URL}">Matchday Fixtures Hub</a>
      </div>
    </div>
  `.trim();
}

/* SUBDOMAIN: Analytical DFT/STD/WP telemetry around table toppers + key concluded result */
function buildFootballSubdomainDispatch(selection, metrics, dateStr) {
  const ctx = extractFootballContext(selection, metrics, dateStr);
  const blocks = ctx.leagueBlocks;
  const primary = ctx.primaryBlock;

  const headlineItems = blocks.map(
    (b) => `${b.name}: ${b.dftLeader} (${formatInt(b.dftLeaderPts)} DFT)`
  );
  const title =
    ctx.dow === 0
      ? `Sunday Toppers (Saturday Matches): ${headlineItems.join(" · ")}`
      : ctx.dow === 1
      ? `Monday Toppers (Sunday Matches): ${headlineItems.join(" · ")}`
      : `${ctx.dayName} Concluded Match-Week Telemetry: ${headlineItems.join(" · ")}`;

  const analyticalNotes = blocks.map((b) => {
    const tag = b.isOffCycle ? " [Off-Cycle Top Change]" : "";
    return `${b.name}${tag} exhibits ${describeMetricTension(b)}, ${summarizeConcludedSlate(b, ctx.isConcludedWeekRecap)}.`;
  });

  const summary = ctx.isConcludedWeekRecap
    ? `Concluded match-week telemetry (${dateStr} UTC): ${analyticalNotes.join(" ")}`
    : analyticalNotes.join(" ");

  const leadNarrative = ctx.isConcludedWeekRecap
    ? `Published on ${ctx.humanDateWithDay} (${dateStr} UTC) as a retrospective recap of the concluded match week, <a href="${FOOTBALL_SUBDOMAIN_URL}/">Diploman Football Tally</a> reads standings leaders through half-by-half control (DFT), full-time points (STD), and Weak Points (WP) variance: ` +
      blocks
        .map(
          (b) =>
            `<strong>${escapeXml(b.name)}</strong> (${escapeXml(b.dftLeader)} ${formatInt(b.dftLeaderPts)} DFT vs. ${escapeXml(b.stdLeader)} ${formatInt(b.stdLeaderPts)} STD; WP ${formatInt(b.lowWp)}–${formatInt(b.topWp)})`
        )
        .join("; ") +
      `.`
    : `On ${ctx.humanDateWithDay} (${dateStr} UTC), <a href="${FOOTBALL_SUBDOMAIN_URL}/">Diploman Football Tally</a> pairs table toppers with DFT, STD, and WP telemetry: ` +
      blocks
        .map(
          (b) =>
            `<strong>${escapeXml(b.name)}</strong> (${escapeXml(b.dftLeader)} ${formatInt(b.dftLeaderPts)} DFT; ${escapeXml(formatMatchOutcome(b.topMatch, b.name))})`
        )
        .join("; ") +
      `.`;

  const p1 = `Analytical telemetry: ${analyticalNotes.join(" ")}`;
  const p2 = ctx.isConcludedWeekRecap
    ? `Inspect complete multi-league standings on the <a href="${FOOTBALL_TABLES_URL}">League Tables Telemetry Hub</a> or review concluded match-week records on the <a href="${FOOTBALL_FIXTURES_URL}">Matchday Fixtures Hub</a>.`
    : `Inspect complete multi-league standings on the <a href="${FOOTBALL_TABLES_URL}">League Tables Telemetry Hub</a> or matchday outcomes on the <a href="${FOOTBALL_FIXTURES_URL}">Matchday Fixtures Hub</a>.`;

  return {
    leagueCode: blocks.length === 1 ? primary.code : blocks.map((b) => b.code).join("+"),
    leagueName: blocks.map((b) => b.name).join(" / "),
    club: primary.dftLeader,
    effectiveDataDate: ctx.effectiveDataDate,
    title,
    summary,
    leadNarrative,
    storyBody: [p1, p2],
    tableHtml: buildFootballSubdomainTableHtml(ctx, dateStr),
    labels: ["Football Tally", "Table Toppers", ...blocks.map((b) => b.name)],
    featuredImage: resolveFootballFeaturedImage({
      selection,
      metrics,
      leagueCode: primary.code,
      leagueName: primary.name,
      club: primary.dftLeader,
      angleId: ctx.angleId,
      dateStr,
      targetUrl: FOOTBALL_SUBDOMAIN_URL,
      slotType: "subdomain",
      chartMode: "active_league",
      chartBars: ctx.crossLeagueBars
    })
  };
}

/* MAIN DOMAIN: Editorial intelligence brief weaving DFT, STD, WP & confederation context */
function buildFootballDraft(selection, metrics, dateStr) {
  const ctx = extractFootballContext(selection, metrics, dateStr);
  const blocks = ctx.leagueBlocks;
  const primary = ctx.primaryBlock;

  const leagueNames = blocks.map((b) => b.name).join(" & ");
  const totalOutcomes = blocks.reduce((sum, b) => sum + b.dayMatches.length, 0);
  const splitLeaguesCount = blocks.filter(
    (b) => String(b.dftLeader || "").toLowerCase() !== String(b.stdLeader || "").toLowerCase()
  ).length;
  const maxWpBlock = blocks.reduce(
    (best, b) => (!best || b.topWp > best.topWp ? b : best),
    null
  );

  const title =
    ctx.dow === 0
      ? `Sunday Full-Table & Results Brief (${leagueNames}): Saturday Match Outcomes`
      : ctx.dow === 1
      ? `Monday Full-Table & Results Brief (${leagueNames}): Sunday Match Outcomes`
      : `${ctx.dayName} Concluded Match-Week Brief (${leagueNames}): DFT, STD & WP Readout`;

  const summary = ctx.isConcludedWeekRecap
    ? `Editorial recap of the concluded match week across ${leagueNames} (${totalOutcomes} completed fixtures on file; ${splitLeaguesCount} DFT/STD summit splits; peak WP ${formatInt(maxWpBlock ? maxWpBlock.topWp : 0)} at ${maxWpBlock ? maxWpBlock.topWpClub : "Leader"}, reported ${dateStr} UTC).`
    : `Full standings analysis and ${totalOutcomes} recorded match outcomes across ${leagueNames} on ${dateStr}.`;

  const leadNarrative = ctx.isConcludedWeekRecap
    ? `Reported on ${ctx.humanDateWithDay} (${dateStr} UTC), this brief evaluates ${leagueNames} strictly on concluded match-week results—weighing half-by-half DFT control against full-time STD points and Weak Points (WP) drag, with no reporting-day match expectations.`
    : `Covering ${leagueNames} on ${ctx.humanDateWithDay} (${dateStr} UTC), this brief synthesizes full-table standings, DFT/STD/WP dynamics, and recent outcomes.`;

  const confNote = ctx.confStats.length
    ? `Across tracked confederations, ${ctx.confStats
        .map(
          (c) =>
            `${c.confederation} averages ${formatNum(c.meanDftLeaderPts)} DFT vs. ${formatNum(c.meanStdLeaderPts)} STD (${c.splitCount}/${c.leagueCount} splits, mean top WP ${formatNum(c.meanTopWp)})`
        )
        .join("; ")}.`
    : "";

  const editorialBlocks = blocks.map((b) => {
    const tag = b.isOffCycle ? " [Off-Cycle Top Change]" : "";
    const depthNote = b.tableRows.length
      ? `${b.tableRows.length} clubs indexed`
      : `WP range ${formatInt(b.lowWp)}–${formatInt(b.topWp)}`;
    return `${b.name}${tag} (${depthNote}) reflects ${describeMetricTension(b)}, ${summarizeConcludedSlate(b, ctx.isConcludedWeekRecap)}.`;
  });

  const p1 = `${editorialBlocks.join(" ")} ${confNote}`.trim();
  const p2 = `Complete club-by-club tables and concluded match telemetry remain available on <a href="${FOOTBALL_SUBDOMAIN_URL}/">Diploman Football Tally</a>.`;

  return {
    leagueCode: blocks.length === 1 ? primary.code : blocks.map((b) => b.code).join("+"),
    leagueName: leagueNames,
    club: primary.dftLeader,
    effectiveDataDate: ctx.effectiveDataDate,
    title,
    summary,
    leadNarrative,
    storyBody: [p1, p2],
    labels: ["News Report", "Diploman Times", "Football Tally", ...blocks.map((b) => b.code)],
    featuredImage: resolveFootballFeaturedImage({
      selection,
      metrics,
      leagueCode: primary.code,
      leagueName: leagueNames,
      club: primary.dftLeader,
      angleId: ctx.angleId,
      dateStr,
      targetUrl: DIPLOMAN_TIMES_URL,
      slotType: "main",
      chartMode: "cross_league",
      chartBars: ctx.crossLeagueBars
    })
  };
}

function queueScoredBrief({ vertical = "footballtally", selectionPath, metricsPath, queuePath, subdomainQueuePath }) {
  const activeVertical = vertical || "footballtally";
  const selection = loadJson(selectionPath, null);
  if (!selection) throw new Error(`Missing angle selection file at: ${selectionPath}`);
  const metrics = loadJson(metricsPath, {});
  const existingQueue = loadJson(queuePath, { newsReports: [] });
  const resolvedQueueDir = path.dirname(path.resolve(queuePath));
  const resolvedSubdomainQueuePath =
    subdomainQueuePath || path.join(resolvedQueueDir, "subdomain-queue.json");
  const existingSubdomainQueue = loadJson(resolvedSubdomainQueuePath, { newsReports: [] });

  const nowIso = new Date().toISOString();
  const todayUtc = nowIso.slice(0, 10);
  const sched = getVerticalSchedule(activeVertical);
  const runDate = normalizeUtcDate(selection.run_date_utc || metrics.run_date_utc, todayUtc);
  const angleId = String(selection.selected_angle_id || "01").padStart(2, "0");
  const dailySlotId = `${sched.prefix}-${runDate}`;
  const subDailySlotId = `${sched.subdomainPrefix}-${runDate}`;

  const rawList = Array.isArray(existingQueue)
    ? existingQueue
    : existingQueue.newsReports || existingQueue.items || [];
  const existingList = promoteDueScheduledItems(rawList, nowIso, false);

  const rawSubList = Array.isArray(existingSubdomainQueue)
    ? existingSubdomainQueue
    : existingSubdomainQueue.newsReports || existingSubdomainQueue.items || [];
  const existingSubList = promoteDueScheduledItems(rawSubList, nowIso, true);

  const writeQueue = (filePath, baseObj, reports) => {
    const sorted = sortAndDedupeQueueChronologically(reports);
    saveJson(filePath, {
      ...(baseObj && typeof baseObj === "object" && !Array.isArray(baseObj) ? baseObj : {}),
      updated_at_utc: nowIso,
      newsReports: sorted
    });
  };

  const subAlreadyPublished = existingSubList.find(
    (item) =>
      item &&
      String(item.vertical || "").toLowerCase() === activeVertical &&
      String(item.type || "subdomain_dispatch") === "subdomain_dispatch" &&
      item.published === true &&
      (item.id === subDailySlotId || item.run_date_utc === runDate || item.published_utc_date === runDate)
  );

  let subdomainEntry = null;
  if (subAlreadyPublished) {
    writeQueue(resolvedSubdomainQueuePath, existingSubdomainQueue, existingSubList);
  } else {
    const subDraft = buildFootballSubdomainDispatch({ ...selection, run_date_utc: runDate }, metrics, runDate);
    const subScheduleMeta = resolveScheduleFields(runDate, activeVertical, nowIso, true);
    subdomainEntry = {
      type: "subdomain_dispatch",
      id: subDailySlotId,
      run_date_utc: subScheduleMeta.run_date_utc,
      effective_data_date: subDraft.effectiveDataDate,
      cadence_mode: selection.cadence_mode || metrics.cadence_mode || "scheduled_league_rotation",
      status: subScheduleMeta.status,
      published: false,
      publish_after_utc: subScheduleMeta.publish_after_utc,
      publish_window_utc: subScheduleMeta.publish_window_utc,
      publish_window_wat: subScheduleMeta.publish_window_wat,
      prepared_at_utc: subScheduleMeta.prepared_at_utc,
      queued_at_utc: subScheduleMeta.queued_at_utc,
      target_url: FOOTBALL_SUBDOMAIN_URL,
      target_portal: "subdomain",
      vertical: activeVertical,
      league_code: subDraft.leagueCode,
      league_name: subDraft.leagueName,
      club: subDraft.club,
      source_domain: FOOTBALL_SUBDOMAIN_URL,
      angle_id: angleId,
      title: subDraft.title,
      summary: subDraft.summary,
      social_excerpt: buildSocialExcerpt({
        vertical: activeVertical,
        title: subDraft.title,
        summary: subDraft.summary,
        url: FOOTBALL_SUBDOMAIN_URL
      }),
      labels: subDraft.labels,
      featured_image: subDraft.featuredImage,
      lead_narrative: subDraft.leadNarrative,
      story_body: subDraft.storyBody,
      table_html: subDraft.tableHtml
    };
    const filteredSub = existingSubList.filter(
      (item) =>
        !(
          item &&
          String(item.vertical || "").toLowerCase() === activeVertical &&
          String(item.type || "subdomain_dispatch") === "subdomain_dispatch" &&
          (item.id === subDailySlotId || item.run_date_utc === runDate) &&
          !item.published
        )
    );
    writeQueue(resolvedSubdomainQueuePath, existingSubdomainQueue, [subdomainEntry, ...filteredSub]);
  }

  const alreadyPublishedForDate = existingList.find(
    (item) =>
      item &&
      String(item.vertical || "").toLowerCase() === activeVertical &&
      String(item.type || "scored_brief") === "scored_brief" &&
      item.published === true &&
      (item.id === dailySlotId || item.run_date_utc === runDate || item.published_utc_date === runDate)
  );

  if (alreadyPublishedForDate) {
    writeQueue(queuePath, existingQueue, existingList);
    return {
      status: "SKIPPED_ALREADY_PUBLISHED_FOR_DATE",
      run_date_utc: runDate,
      vertical: activeVertical,
      existing_id: alreadyPublishedForDate.id,
      subdomain_status: subAlreadyPublished ? "SKIPPED_ALREADY_PUBLISHED" : "QUEUED"
    };
  }

  const draft = buildFootballDraft({ ...selection, run_date_utc: runDate }, metrics, runDate);
  const scheduleMeta = resolveScheduleFields(runDate, activeVertical, nowIso, false);
  const entry = {
    type: "scored_brief",
    id: dailySlotId,
    run_date_utc: scheduleMeta.run_date_utc,
    effective_data_date: draft.effectiveDataDate,
    cadence_mode: selection.cadence_mode || metrics.cadence_mode || "scheduled_league_rotation",
    status: scheduleMeta.status,
    published: false,
    publish_after_utc: scheduleMeta.publish_after_utc,
    publish_window_utc: scheduleMeta.publish_window_utc,
    publish_window_wat: scheduleMeta.publish_window_wat,
    prepared_at_utc: scheduleMeta.prepared_at_utc,
    queued_at_utc: scheduleMeta.queued_at_utc,
    target_url: DIPLOMAN_TIMES_URL,
    target_portal: "main",
    vertical: activeVertical,
    league_code: draft.leagueCode,
    league_name: draft.leagueName,
    club: draft.club,
    source_domain: selection.domain || DIPLOMAN_TIMES_URL,
    angle_id: angleId,
    title: draft.title,
    summary: draft.summary,
    social_excerpt: buildSocialExcerpt({
      vertical: activeVertical,
      title: draft.title,
      summary: draft.summary,
      url: DIPLOMAN_TIMES_URL
    }),
    labels: draft.labels,
    featured_image: draft.featuredImage,
    lead_narrative: draft.leadNarrative,
    story_body: draft.storyBody
  };

  const filteredMain = existingList.filter(
    (item) =>
      !(
        item &&
        String(item.vertical || "").toLowerCase() === activeVertical &&
        String(item.type || "scored_brief") === "scored_brief" &&
        (item.id === dailySlotId || item.run_date_utc === runDate) &&
        !item.published
      )
  );
  writeQueue(queuePath, existingQueue, [entry, ...filteredMain]);

  return {
    status: scheduleMeta.status === "queued" ? "QUEUED" : "SCHEDULED_FOR_RUN_DATE",
    target_url: DIPLOMAN_TIMES_URL,
    entry,
    subdomain_entry: subdomainEntry
  };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const getArg = (flag, def = "") => {
    const idx = args.indexOf(flag);
    return idx >= 0 && args[idx + 1] ? args[idx + 1] : def;
  };
  try {
    const vertical = getArg("--vertical", "footballtally");
    const selectionPath = getArg("--selection", path.join("state", vertical, "latest_selection.json"));
    const metricsPath = getArg("--metrics", path.join("state", vertical, "daily_metrics_summary.json"));
    const queuePath = getArg("--queue", "news-queue.json");
    const subdomainQueuePath = getArg("--subdomain-queue", "");
    const result = queueScoredBrief({ vertical, selectionPath, metricsPath, queuePath, subdomainQueuePath });
    console.log(JSON.stringify(result, null, 2));
  } catch (err) {
    console.error(JSON.stringify({ status: "ERROR", message: err.message }, null, 2));
    process.exit(1);
  }
}

module.exports = {
  queueScoredBrief,
  buildSocialExcerpt,
  resolveScheduleFields,
  promoteDueScheduledItems,
  sortAndDedupeQueueChronologically,
  computeConfederationStats,
  extractFootballContext,
  resolveFootballFeaturedImage
};
