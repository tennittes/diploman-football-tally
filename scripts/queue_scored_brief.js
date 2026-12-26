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

function normalizeFingerprintText(value) {
  return String(value || "")
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function filterStandingsForLeague(rows, activeCode) {
  const list = Array.isArray(rows) ? rows : [];
  const target = String(activeCode || "").trim().toUpperCase();
  const scoped = list.filter((r) => {
    const code = String(r?.league_code || r?.leagueCode || "").trim().toUpperCase();
    return !code || code === target;
  });
  return scoped.length ? scoped : list;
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
    ...(metrics.club_images && typeof metrics.club_images === "object" ? metrics.club_images : {}),
    ...(selection.club_images && typeof selection.club_images === "object" ? selection.club_images : {})
  };
  const leagueImageMap = {
    ...(metrics.league_images && typeof metrics.league_images === "object" ? metrics.league_images : {}),
    ...(selection.league_images && typeof selection.league_images === "object" ? selection.league_images : {})
  };

  const mappedClubSrc =
    clubImageMap[cleanClub] ||
    clubImageMap[clubSlug] ||
    clubImageMap[`${codeLower}:${clubSlug}`] ||
    "";
  const mappedLeagueSrc =
    leagueImageMap[cleanCode] ||
    leagueImageMap[codeLower] ||
    "";

  const rawSelectionSrc = String(selection.featured_image_src || "").trim();
  const templateSrc = String(
    selection.featured_image_template || metrics.featured_image_template || ""
  ).trim();

  let resolvedSrc = "";

  if (mappedClubSrc) {
    resolvedSrc = String(mappedClubSrc).trim();
  } else if (templateSrc) {
    resolvedSrc = templateSrc
      .replace(/\{league_code\}/gi, codeLower)
      .replace(/\{league\}/gi, codeLower)
      .replace(/\{club_slug\}/gi, clubSlug)
      .replace(/\{club\}/gi, clubSlug)
      .replace(/\{angle\}/gi, cleanAngle)
      .replace(/\{date\}/gi, cleanDate)
      .replace(/\{slot\}/gi, slotType);
  } else if (rawSelectionSrc) {
    if (/\{(league|league_code|club|club_slug|angle|date|slot)\}/i.test(rawSelectionSrc)) {
      resolvedSrc = rawSelectionSrc
        .replace(/\{league_code\}/gi, codeLower)
        .replace(/\{league\}/gi, codeLower)
        .replace(/\{club_slug\}/gi, clubSlug)
        .replace(/\{club\}/gi, clubSlug)
        .replace(/\{angle\}/gi, cleanAngle)
        .replace(/\{date\}/gi, cleanDate)
        .replace(/\{slot\}/gi, slotType);
    } else {
      const [basePart, queryPart = ""] = rawSelectionSrc.split("?");
      const rewrittenBase = basePart.replace(
        /\/(featured|daily|latest|\d{4}-\d{2}-\d{2})(\.[a-z0-9]+)$/i,
        `/${cleanDate}-${codeLower}-${clubSlug}-${slotType}$2`
      );
      const params = new URLSearchParams(queryPart);
      params.set("league", codeLower);
      params.set("club", clubSlug);
      params.set("angle", cleanAngle);
      params.set("slot", slotType);
      if (cleanDate) params.set("d", cleanDate);
      resolvedSrc = `${rewrittenBase}?${params.toString()}`;
    }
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
    alt: `${leagueName} — ${cleanClub || "League"} Football Tally Telemetry`,
    aria_label: `${leagueName} ${cleanClub || "League"} Diploman Football Tally`,
    target_url: targetUrl || FOOTBALL_SUBDOMAIN_URL
  };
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

function normalizeUtcDate(dateStr, fallbackDate) {
  const raw = String(dateStr || "").trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  return fallbackDate;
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

function formatKickoffUtc(utcIso) {
  const raw = String(utcIso || "").trim();
  if (!raw) return "TBD";
  const m = raw.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
  return m ? `${m[1]} ${m[2]} UTC` : raw;
}

function escapeXml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
function getVerticalSchedule(vertical) {
  const key = String(vertical || "footballtally").toLowerCase();
  return (
    VERTICAL_SCHEDULE_CONFIG[key] || {
      prefix: `scored-${key || "ftb"}`,
      subdomainPrefix: `sub-${key || "ftb"}`,
      publishAfterTimeUtc: "08:00:00.000Z",
      subdomainPublishAfterTimeUtc: "05:00:00.000Z",
      windowUtc: "08:00-08:59 UTC",
      windowWat: "09:00-09:59 WAT",
      subdomainWindowUtc: "05:00-05:59 UTC",
      subdomainWindowWat: "06:00-06:59 WAT"
    }
  );
}

function resolveScheduleFields(runDateUtc, vertical, nowIso = new Date().toISOString(), isSubdomain = false) {
  const todayUtc = nowIso.slice(0, 10);
  const targetDate = normalizeUtcDate(runDateUtc, todayUtc);
  const isDue = targetDate <= todayUtc;
  const sched = getVerticalSchedule(vertical);
  const afterTime = isSubdomain ? sched.subdomainPublishAfterTimeUtc : sched.publishAfterTimeUtc;
  const winUtc = isSubdomain ? sched.subdomainWindowUtc : sched.windowUtc;
  const winWat = isSubdomain ? sched.subdomainWindowWat : sched.windowWat;

  return {
    run_date_utc: targetDate,
    status: isDue ? "queued" : "scheduled_future",
    queued_at_utc: isDue ? nowIso : null,
    publish_after_utc: `${targetDate}T${afterTime}`,
    publish_window_utc: winUtc,
    publish_window_wat: winWat,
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
    const afterTime = isSubdomain ? sched.subdomainPublishAfterTimeUtc : sched.publishAfterTimeUtc;
    const winUtc = isSubdomain ? sched.subdomainWindowUtc : sched.windowUtc;
    const winWat = isSubdomain ? sched.subdomainWindowWat : sched.windowWat;

    if (isDue && (item.status === "scheduled_future" || !item.queued_at_utc)) {
      return {
        ...item,
        status: "queued",
        queued_at_utc: nowIso,
        publish_after_utc: item.publish_after_utc || `${itemRunDate}T${afterTime}`,
        publish_window_utc: item.publish_window_utc || winUtc,
        publish_window_wat: item.publish_window_wat || winWat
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
    const d = normalizeUtcDate(item.run_date_utc, "");
    const key = d ? `${v}|${d}` : String(item.id || Math.random());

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
      if (itemTs >= existTs) {
        deduped.set(key, item);
      }
    }
  }

  return Array.from(deduped.values()).sort((a, b) => {
    const da = normalizeUtcDate(a.run_date_utc, "9999-12-31");
    const db = normalizeUtcDate(b.run_date_utc, "9999-12-31");
    if (da !== db) return da.localeCompare(db);

    const va = String(a.vertical || "").toLowerCase();
    const vb = String(b.vertical || "").toLowerCase();
    const pa = VERTICAL_PRIORITY_ORDER[va] ?? 99;
    const pb = VERTICAL_PRIORITY_ORDER[vb] ?? 99;
    if (pa !== pb) return pa - pb;
    if (va !== vb) return va.localeCompare(vb);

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

    const isSplit =
      String(lg.dft_leader || "").trim().toLowerCase() !==
      String(lg.std_leader || "").trim().toLowerCase();
    if (isSplit) buckets[conf].splitCount += 1;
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
function computeLeagueScopeStats(ctx) {
  const lg = ctx.activeLeagueObj || {};
  const rows = Array.isArray(ctx.activeLeagueBars) ? ctx.activeLeagueBars : [];

  // Prefer full per-league standings if attached by extract_football_summary.js
  const fullRows =
    Array.isArray(ctx.activeLeagueStandingsRows) && ctx.activeLeagueStandingsRows.length
      ? ctx.activeLeagueStandingsRows
      : rows;

  if (fullRows.length > 0) {
    const count = fullRows.length;
    const cumDft = fullRows.reduce((s, r) => s + Number(r.dft_pts ?? 0), 0);
    const cumStd = fullRows.reduce((s, r) => s + Number(r.std_pts ?? 0), 0);
    const cumWp = fullRows.reduce((s, r) => s + Number(r.weak_points ?? 0), 0);
    return {
      scope: "league_clubs",
      clubCount: count,
      cumDft,
      cumStd,
      cumWp,
      avgDft: Number((cumDft / count).toFixed(1)),
      avgStd: Number((cumStd / count).toFixed(1)),
      avgWp: Number((cumWp / count).toFixed(1))
    };
  }

  // Fallback when only the active league's leader metrics are present
  const dft = Number(lg.dft_leader_pts ?? 0);
  const std = Number(lg.std_leader_pts ?? 0);
  const wp = Number(lg.top_weak_points ?? 0);
  return {
    scope: "league_leaders_fallback",
    clubCount: 1,
    cumDft: dft,
    cumStd: std,
    cumWp: wp,
    avgDft: dft,
    avgStd: std,
    avgWp: wp
  };
}
function extractFootballContext(selection, metrics, runDate) {
  const dow = getUtcDow(runDate);
  const dayName = getUtcWeekdayName(runDate);
  const humanDateWithDay = formatHumanDateWithWeekday(runDate);
  const isWeekend = dow === 0 || dow === 6;
  const isWeekendRollup = Boolean(selection.is_weekend_rollup ?? (dow === 0 || dow === 1));
  const angleId = String(selection.selected_angle_id || "01").padStart(2, "0");

  const activeCode = String(
    selection.league_code || selection.active_league_code || metrics.active_league_code || "PL"
  ).toUpperCase();
  const leagues = Array.isArray(metrics.leagues) ? metrics.leagues : [];
  const activeLeagueObj =
    leagues.find((l) => String(l.code || "").toUpperCase() === activeCode) ||
    leagues[0] || {
      code: activeCode,
      name: metrics.active_league_name || "Premier League",
      dft_leader: metrics.top_primary_entity || "SL Benfica",
      dft_leader_pts: metrics.top_primary_score ?? 0,
      std_leader: metrics.top_primary_entity || "Porto",
      std_leader_pts: metrics.top_primary_score ?? 0,
      top_weak_points_club: metrics.top_weak_points_club || "Porto",
      top_weak_points: metrics.maxWeakPoints ?? 0,
      lowest_weak_points_club: metrics.lowest_weak_points_club || "Estoril Praia",
      lowest_weak_points: metrics.minWeakPoints ?? 0,
      latest_match_date: metrics.latest_match_date_utc || runDate,
      next_fixture_date: metrics.next_fixture_date_utc || runDate,
      upcoming_fixture_count: metrics.upcoming_fixture_count ?? 0,
      next_fixture: metrics.next_fixture || null
    };

  const activeName =
    selection.league_name ||
    selection.active_league_name ||
    activeLeagueObj.name ||
    activeCode;

  const standings = metrics.active_league_standings || {};
  const activeLeagueStandingsRows = Array.isArray(metrics.leagues_standings?.[activeCode])
    ? metrics.leagues_standings[activeCode]
    : Array.isArray(standings.standings)
    ? filterStandingsForLeague(standings.standings, activeCode)
    : [];
  const standingsLeagueCode = String(
    standings.league_code || metrics.active_league_code || ""
  ).toUpperCase();
  const standingsMatchActive = !standingsLeagueCode || standingsLeagueCode === activeCode;

  const dftTop3 = standingsMatchActive
    ? filterStandingsForLeague(standings.dft_top3, activeCode)
    : [];
  const dftBottom3 = standingsMatchActive
    ? filterStandingsForLeague(standings.dft_bottom3, activeCode)
    : [];
  const stdTop3 = standingsMatchActive
    ? filterStandingsForLeague(standings.std_top3, activeCode)
    : [];
  const wpTop3 = standingsMatchActive
    ? filterStandingsForLeague(standings.weak_points_top3, activeCode)
    : [];
  const wpBottom3 = standingsMatchActive
    ? filterStandingsForLeague(standings.weak_points_bottom3, activeCode)
    : [];

  const dft1 = dftTop3[0] || {
    club: activeLeagueObj.dft_leader || "Leader",
    dft_pts: activeLeagueObj.dft_leader_pts ?? 0,
    std_pts: activeLeagueObj.std_leader_pts ?? 0,
    weak_points: 0
  };
  const dft2 = dftTop3[1] || dft1;
  const dft3 = dftTop3[2] || dft2;

  const std1 = stdTop3[0] || {
    club: activeLeagueObj.std_leader || dft1.club,
    dft_pts: dft1.dft_pts,
    std_pts: activeLeagueObj.std_leader_pts ?? dft1.std_pts,
    weak_points: activeLeagueObj.top_weak_points ?? 0
  };

  const wp1 = wpTop3[0] || {
    club: activeLeagueObj.top_weak_points_club || std1.club,
    dft_pts: std1.dft_pts,
    std_pts: std1.std_pts,
    weak_points: activeLeagueObj.top_weak_points ?? 0
  };

  const wpLow1 = wpBottom3[0] || {
    club: activeLeagueObj.lowest_weak_points_club || dft1.club,
    dft_pts: 0,
    std_pts: 0,
    weak_points: activeLeagueObj.lowest_weak_points ?? 0
  };

  const dftBot1 = dftBottom3[0] || wpLow1;
  const nextFixtures = Array.isArray(metrics.next_fixtures)
    ? metrics.next_fixtures
    : metrics.next_fixture
    ? [metrics.next_fixture]
    : [];

  const hasNewOutcomes = Boolean(metrics.hasNewMatchOutcomes ?? metrics.has_new_matches);
  const leaguesSortedByDft = [...leagues].sort(
    (a, b) => Number(b.dft_leader_pts ?? 0) - Number(a.dft_leader_pts ?? 0)
  );
  const leaguesSortedByWp = [...leagues].sort(
    (a, b) => Number(b.top_weak_points ?? 0) - Number(a.top_weak_points ?? 0)
  );
  const topGlobalDftLeague = leaguesSortedByDft[0] || activeLeagueObj;
  const lowGlobalDftLeague = leaguesSortedByDft[leaguesSortedByDft.length - 1] || activeLeagueObj;
  const topGlobalWpLeague = leaguesSortedByWp[0] || activeLeagueObj;
  const lowGlobalWpLeague = leaguesSortedByWp[leaguesSortedByWp.length - 1] || activeLeagueObj;
  const splitLeagues = leagues.filter(
    (l) =>
      String(l.dft_leader || "").trim().toLowerCase() !==
      String(l.std_leader || "").trim().toLowerCase()
  );

  const leagueCount = leagues.length || 1;
  const macro = metrics.macro_aggregates || {};
  const cumulativeDftLeaderPts = Number(
    macro.cumulative_dft_leader_pts ??
      leagues.reduce((acc, l) => acc + Number(l.dft_leader_pts ?? 0), 0)
  );
  const cumulativeStdLeaderPts = Number(
    macro.cumulative_std_leader_pts ??
      leagues.reduce((acc, l) => acc + Number(l.std_leader_pts ?? 0), 0)
  );
  const cumulativeTopWp = Number(
    macro.cumulative_top_wp ??
      leagues.reduce((acc, l) => acc + Number(l.top_weak_points ?? 0), 0)
  );
  const meanGlobalDftLeaderPts = Number(
    macro.avg_dft_leader_pts ?? (cumulativeDftLeaderPts / leagueCount).toFixed(1)
  );
  const meanGlobalStdLeaderPts = Number(
    macro.avg_std_leader_pts ?? (cumulativeStdLeaderPts / leagueCount).toFixed(1)
  );
  const meanGlobalTopWp = Number(
    macro.avg_top_wp ?? (cumulativeTopWp / leagueCount).toFixed(1)
  );
  const totalUpcomingFixtures = leagues.reduce(
    (acc, l) => acc + Number(l.upcoming_fixture_count ?? 0),
    0
  );
  const confStats = computeConfederationStats(leagues);

  const activeClubNames = new Set(
    [
      ...dftTop3,
      ...stdTop3,
      ...wpTop3,
      ...dftBottom3,
      { club: activeLeagueObj.dft_leader },
      { club: activeLeagueObj.std_leader },
      { club: activeLeagueObj.top_weak_points_club }
    ]
      .map((r) => String(r?.club || "").trim().toLowerCase())
      .filter(Boolean)
  );
  const rawFeatured = String(selection.featured_club || "").trim();
  const validatedFeaturedClub =
    rawFeatured && activeClubNames.has(rawFeatured.toLowerCase()) ? rawFeatured : null;

  const seenSpotlightClubs = new Set();
  const activeLeagueBars = [];
  for (const row of [...dftTop3, ...stdTop3, ...wpTop3, ...dftBottom3]) {
    const clubName = String(row?.club || "").trim();
    if (!clubName || seenSpotlightClubs.has(clubName.toLowerCase())) continue;
    seenSpotlightClubs.add(clubName.toLowerCase());
    const dftPts = Math.round(Number(row.dft_pts ?? 0));
    const stdPts = Math.round(Number(row.std_pts ?? 0));
    activeLeagueBars.push({
      label: clubName,
      club: clubName,
      league_code: activeCode,
      dft_pts: dftPts,
      std_pts: stdPts,
      weak_points: Math.round(Number(row.weak_points ?? 0))
    });
    if (activeLeagueBars.length >= 6) break;
  }

  const crossLeagueBars = leaguesSortedByDft.slice(0, 6).map((lg) => {
    const clubName = String(lg.dft_leader || lg.code || "Leader").trim();
    const dftPts = Math.round(Number(lg.dft_leader_pts ?? 0));
    const stdPts = Math.round(Number(lg.std_leader_pts ?? dftPts));
    return {
      label: `${clubName} (${String(lg.code || "").toUpperCase()})`,
      club: clubName,
      league_code: String(lg.code || "").toUpperCase(),
      dft_pts: dftPts,
      std_pts: stdPts,
      weak_points: Math.round(Number(lg.top_weak_points ?? 0))
    };
  });

  return {
    dow,
    dayName,
    humanDateWithDay,
    isWeekend,
    isWeekendRollup,
    isSaturday: dow === 6,
    isSunday: dow === 0,
    isMonday: dow === 1,
    angleId,
    activeCode,
    activeName,
    featuredClubFromSelection: validatedFeaturedClub,
    activeLeagueObj,
    leagues,
    leaguesSortedByDft,
    leaguesSortedByWp,
    topGlobalDftLeague,
    lowGlobalDftLeague,
    topGlobalWpLeague,
    lowGlobalWpLeague,
    splitLeagues,
    cumulativeDftLeaderPts,
    cumulativeStdLeaderPts,
    cumulativeTopWp,
    meanGlobalDftLeaderPts,
    meanGlobalStdLeaderPts,
    meanGlobalTopWp,
    totalUpcomingFixtures,
    confStats,
    activeLeagueBars,
    crossLeagueBars,
    dftTop3,
    dftBottom3,
    stdTop3,
    wpTop3,
    wpBottom3,
    dft1,
    dft2,
    dft3,
    std1,
    wp1,
    wpLow1,
    dftBot1,
    nextFixtures,
    hasNewOutcomes,
    effectiveDataDate: normalizeUtcDate(
      selection.effective_data_date || metrics.effective_data_date || metrics.latest_match_date_utc || runDate,
      runDate
    ),
    latestMatchDate: normalizeUtcDate(
      metrics.latest_match_date_utc || activeLeagueObj.latest_match_date || runDate,
      runDate
    ),
    upcomingCount: Number(metrics.upcoming_fixture_count ?? activeLeagueObj.upcoming_fixture_count ?? 0),
    activeLeagueStandingsRows,
        activeLeagueBars,
        crossLeagueBars
  };
}

function buildFootballSubdomainTableHtml(ctx, dateStr) {
  const leagueRowsHtml = ctx.leagues
    .map((lg, idx) => {
      const code = escapeXml(lg.code || "—");
      const name = escapeXml(lg.name || code);
      const isActive = String(lg.code || "").toUpperCase() === ctx.activeCode;
      const bg = isActive ? "#eff6ff" : idx % 2 === 0 ? "#ffffff" : "#f8fafc";
      const dftStr = `${escapeXml(lg.dft_leader || "—")} (${formatInt(lg.dft_leader_pts)} pts)`;
      const stdStr = `${escapeXml(lg.std_leader || "—")} (${formatInt(lg.std_leader_pts)} pts)`;
      const wpHighStr = `${escapeXml(lg.top_weak_points_club || "—")} (${formatInt(lg.top_weak_points)})`;
      const wpLowStr = `${escapeXml(lg.lowest_weak_points_club || "—")} (${formatInt(lg.lowest_weak_points)})`;
      const nextFixStr = lg.next_fixture
        ? `MW${lg.next_fixture.week || "?"}: ${escapeXml(lg.next_fixture.home)} vs ${escapeXml(lg.next_fixture.away)} (${escapeXml(formatKickoffUtc(lg.next_fixture.utcDate))})`
        : "Break / No Scheduled Fixture";

      return `
        <tr style="background: ${bg}; border-bottom: 1px solid #e2e8f0;">
          <td style="padding: 8px 10px; font-size: 12.5px; color: #0369a1; font-weight: 700; white-space: nowrap;">${code}${isActive ? " ★" : ""}</td>
          <td style="padding: 8px 10px; font-size: 13px; color: #0f172a; font-weight: 700; white-space: nowrap; position: sticky; left: 0; z-index: 2; background: ${bg};">${name}</td>
          <td style="padding: 8px 10px; font-size: 12.5px; color: #047857; font-weight: 700; white-space: nowrap;">${dftStr}</td>
          <td style="padding: 8px 10px; font-size: 12.5px; color: #1e293b; white-space: nowrap;">${stdStr}</td>
          <td style="padding: 8px 10px; font-size: 12.5px; color: #b45309; font-weight: 600; white-space: nowrap;">${wpHighStr}</td>
          <td style="padding: 8px 10px; font-size: 12px; color: #475569; white-space: nowrap;">${wpLowStr}</td>
          <td style="padding: 8px 10px; font-size: 12px; color: #334155; white-space: nowrap;">${nextFixStr}</td>
        </tr>`;
    })
    .join("");

  return `
    <div style="margin: 20px 0 24px; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; background: #ffffff;">
      <div style="background: #091326; color: #ffffff; padding: 11px 14px; font-size: 13px; font-weight: 700;">
        DIPLOMAN FOOTBALL TALLY: ${escapeXml(ctx.activeName)} (${escapeXml(ctx.activeCode)}) | ${escapeXml(dateStr)} UTC
      </div>
      <div style="width: 100%; overflow-x: auto;">
        <table style="width: 100%; border-collapse: collapse; text-align: left; font-size: 12px;">
          <thead>
            <tr style="background: #f1f5f9; border-bottom: 2px solid #cbd5e1; color: #1e293b; text-transform: uppercase;">
              <th style="padding: 9px 10px;">Code</th>
              <th style="padding: 9px 10px; position: sticky; left: 0; background: #f1f5f9;">Competition</th>
              <th style="padding: 9px 10px;">DFT Leader</th>
              <th style="padding: 9px 10px;">STD Leader</th>
              <th style="padding: 9px 10px;">Highest Weak Pts</th>
              <th style="padding: 9px 10px;">Lowest Weak Pts</th>
              <th style="padding: 9px 10px;">Next Fixture</th>
            </tr>
          </thead>
          <tbody>${leagueRowsHtml}</tbody>
        </table>
      </div>
      <div style="padding: 10px 14px; background: #f8fafc; border-top: 1px solid #e2e8f0; font-size: 12px; color: #475569;">
        <a href="${FOOTBALL_TABLES_URL}" style="color: #1d4ed8; font-weight: 600;">League Tables Hub</a> ·
        <a href="${FOOTBALL_FIXTURES_URL}" style="color: #1d4ed8; font-weight: 600;">Fixtures Hub</a>
      </div>
    </div>
  `.trim();
}

/* ===========================
   SUBDOMAIN DISPATCH (MICRO: DOMINANT INDIVIDUAL CLUB DFT / STD / WP)
   =========================== */
function buildFootballSubdomainDispatch(selection, metrics, dateStr, previousSubEntry = null) {
  const ctx = extractFootballContext(selection, metrics, dateStr);
  const dft1Name = ctx.dft1.club || ctx.activeLeagueObj.dft_leader || "Club Spotlight";
  const dft1Pts = formatInt(ctx.activeLeagueObj.dft_leader_pts ?? ctx.dft1.dft_pts);
  const std1Name = ctx.std1.club || ctx.activeLeagueObj.std_leader || dft1Name;
  const std1Pts = formatInt(ctx.activeLeagueObj.std_leader_pts ?? ctx.std1.std_pts);
  const wp1Name = ctx.wp1.club || ctx.activeLeagueObj.top_weak_points_club || std1Name;
  const wp1Pts = formatInt(ctx.activeLeagueObj.top_weak_points ?? ctx.wp1.weak_points);
  const club = ctx.featuredClubFromSelection || dft1Name;

  const sameLeader = dft1Name.trim().toLowerCase() === std1Name.trim().toLowerCase();
  const rivalName =
    !sameLeader
      ? std1Name
      : wp1Name.trim().toLowerCase() !== dft1Name.trim().toLowerCase()
      ? wp1Name
      : ctx.dft2.club && ctx.dft2.club.trim().toLowerCase() !== dft1Name.trim().toLowerCase()
      ? ctx.dft2.club
      : "";

  let title;
  let summary;
  let leadNarrative;

  if (ctx.isWeekendRollup) {
    const movers = ctx.leaguesSortedByDft
      .slice(0, 4)
      .map((l) => `${l.dft_leader} (${l.code}, ${formatInt(l.dft_leader_pts)} DFT)`)
      .join(", ");
    title = `${ctx.dayName} Club Outcomes & Movers: ${movers || club}`;
    summary = `${ctx.dayName} weekend club-performance ledger across ${ctx.leagues.length} leagues, spotlighting ${club} in ${ctx.activeName}.`;
    leadNarrative = `Tracking weekend club outcomes on ${dateStr}, <a href="${FOOTBALL_SUBDOMAIN_URL}/">Diploman Football Tally</a> highlights individual movers led by ${movers} alongside ${club} in ${ctx.activeName}.`;
  } else if (!sameLeader) {
    title = `${ctx.activeName} Club Spotlight: ${dft1Name} (${dft1Pts} DFT) vs. ${std1Name} (${std1Pts} STD)`;
    summary = `Individual club telemetry for ${club} in ${ctx.activeName} (${ctx.activeCode}): ${dft1Name} leads DFT (${dft1Pts}), ${std1Name} leads STD (${std1Pts}), and ${wp1Name} carries ${wp1Pts} WP.`;
    leadNarrative = `On ${dateStr}, <a href="${FOOTBALL_SUBDOMAIN_URL}/">Diploman Football Tally</a> zooms in on <strong>${club}</strong> inside ${ctx.activeName} (${ctx.activeCode}), contrasting ${dft1Name} (${dft1Pts} DFT) against ${std1Name} (${std1Pts} STD) and weak-points leader ${wp1Name} (${wp1Pts} WP).`;
  } else if (rivalName) {
    title = `${ctx.activeName} Club Spotlight: ${dft1Name} Sweeps DFT (${dft1Pts}) & STD (${std1Pts}) vs. ${rivalName} (${wp1Pts} WP)`;
    summary = `Dominant club run by ${dft1Name} in ${ctx.activeName} (${ctx.activeCode}) across DFT (${dft1Pts}) and STD (${std1Pts}), benchmarked against ${rivalName} (${wp1Pts} WP).`;
    leadNarrative = `On ${dateStr}, <a href="${FOOTBALL_SUBDOMAIN_URL}/">Diploman Football Tally</a> spotlights <strong>${dft1Name}</strong> sweeping both DFT (${dft1Pts}) and STD (${std1Pts}) in ${ctx.activeName} (${ctx.activeCode}), with ${rivalName} anchoring weak-points pressure at ${wp1Pts} WP.`;
  } else {
    title = `${ctx.activeName} Club Spotlight: ${dft1Name} Leads Both DFT (${dft1Pts}) & STD (${std1Pts})`;
    summary = `Single-club dominance in ${ctx.activeName} (${ctx.activeCode}): ${dft1Name} leads DFT (${dft1Pts}), STD (${std1Pts}), and ${wp1Pts} WP.`;
    leadNarrative = `On ${dateStr}, <a href="${FOOTBALL_SUBDOMAIN_URL}/">Diploman Football Tally</a> highlights <strong>${dft1Name}</strong> leading ${ctx.activeName} (${ctx.activeCode}) on ${dft1Pts} DFT, ${std1Pts} STD, and ${wp1Pts} WP.`;
  }

  const prevTitleNorm = normalizeFingerprintText(previousSubEntry?.title);
  if (prevTitleNorm && normalizeFingerprintText(title) === prevTitleNorm) {
    title = `${title} — ${ctx.dayName} Edition`;
  }

  const subP1 = `In ${ctx.activeName} (${ctx.activeCode}), spotlight club <strong>${club}</strong> is tracked against DFT leader ${dft1Name} (${dft1Pts} pts), STD leader ${std1Name} (${std1Pts} pts), and weak-points watch leader ${wp1Name} (${wp1Pts} WP).`;
  const subP2 = `Full standings and matchday schedules remain live on the <a href="${FOOTBALL_TABLES_URL}">League Tables Hub</a> and <a href="${FOOTBALL_FIXTURES_URL}">Fixtures Hub</a>.`;

  const useCrossLeagueFallback = !ctx.activeLeagueBars.length;

  return {
    leagueCode: ctx.activeCode,
    leagueName: ctx.activeName,
    club,
    effectiveDataDate: ctx.effectiveDataDate,
    title,
    summary,
    leadNarrative,
    storyBody: [subP1, subP2],
    tableHtml: buildFootballSubdomainTableHtml(ctx, dateStr),
    labels: ["Football Tally", ctx.activeName, club, "Club Telemetry"],
    featuredImage: resolveFootballFeaturedImage({
      selection,
      metrics,
      leagueCode: ctx.activeCode,
      leagueName: ctx.activeName,
      club,
      angleId: ctx.angleId,
      dateStr,
      targetUrl: FOOTBALL_SUBDOMAIN_URL,
      slotType: "subdomain",
      chartMode: useCrossLeagueFallback ? "cross_league" : "active_league",
      chartBars: useCrossLeagueFallback ? ctx.crossLeagueBars : ctx.activeLeagueBars
    })
  };
}

/* ===========================
   MAIN DOMAIN BRIEF (MACRO: LEAGUE CUMULATIVE / AVERAGE DFT, STD & WP)
   =========================== */
function buildFootballDraft(selection, metrics, dateStr, previousMainEntry = null) {
  const ctx = extractFootballContext(selection, metrics, dateStr);
  const leagueCount = ctx.leagues.length || 8;
  const splitCount = ctx.splitLeagues.length;

  const confSummary = computeConfederationStats(ctx.leagues)
    .map((c) => `${c.confederation} (${c.meanDftLeaderPts} avg DFT, ${c.splitCount}/${c.leagueCount} split)`)
    .join("; ");

  let title;
  let summary;
  let leadNarrative;
  let leagueCodeOut;
  let leagueNameOut;
  let mainChartMode;
  let mainChartBars;
  let mainClub;

  if (ctx.isWeekendRollup) {
    const cumDft = formatInt(ctx.cumulativeDftLeaderPts);
    const avgDft = formatNum(ctx.meanGlobalDftLeaderPts, 1);
    const avgStd = formatNum(ctx.meanGlobalStdLeaderPts, 1);
    const avgWp = formatNum(ctx.meanGlobalTopWp, 1);

    leagueCodeOut = "8-LEAGUE";
    leagueNameOut = `${leagueCount}-League Weekend Rollup`;
    title = `${ctx.dayName} League Outcomes Rollup: ${splitCount}/${leagueCount} Split (${avgDft} Avg DFT, ${cumDft} Cum DFT)`;
    summary = `${ctx.dayName} weekend league-outcome digest across ${leagueCount} competitions: ${cumDft} cumulative DFT leader pts (${avgDft} avg), ${avgStd} avg STD, and ${avgWp} avg peak WP.`;
    leadNarrative = `Summarizing weekend league outcomes on ${ctx.humanDateWithDay}, ${splitCount} of ${leagueCount} competitions show split DFT vs. Standard leaders (${cumDft} cumulative DFT pts, ${avgDft} avg; ${avgWp} avg peak WP).`;
    mainChartMode = "cross_league";
    mainChartBars = ctx.crossLeagueBars;
    mainClub = "";
  } else {
    const lg = ctx.activeLeagueObj || {};
    const stats = computeLeagueScopeStats(ctx);
    const cumDft = formatInt(stats.cumDft);
    const avgDft = formatNum(stats.avgDft, 1);
    const avgStd = formatNum(stats.avgStd, 1);
    const avgWp = formatNum(stats.avgWp, 1);
    const lgDftLeader = String(lg.dft_leader || ctx.dft1?.club || "Leader").trim();
    const lgStdLeader = String(lg.std_leader || ctx.std1?.club || lgDftLeader).trim();
    const splitFlag = lgDftLeader.toLowerCase() !== lgStdLeader.toLowerCase() ? "Split" : "Aligned";

    leagueCodeOut = ctx.activeCode;
    leagueNameOut = ctx.activeName;
    title = `${ctx.activeName} (${ctx.activeCode}) League Index: ${avgDft} Avg DFT (${cumDft} Cum) · ${avgStd} Avg STD · ${avgWp} Avg WP`;
    summary = `${ctx.dayName} league-index brief for ${ctx.activeName} (${ctx.activeCode}) [${splitFlag}]: ${avgDft} avg DFT (${cumDft} cum), ${avgStd} avg STD, and ${avgWp} avg WP across ${stats.clubCount} tracked clubs.`;
    leadNarrative = `On ${ctx.humanDateWithDay}, <strong>${ctx.activeName}</strong> (${ctx.activeCode}) records ${avgDft} avg DFT (${cumDft} cumulative), ${avgStd} avg STD, and ${avgWp} avg WP across its tracked table (${splitFlag.toLowerCase()} leader board).`;

    const hasLeagueBars = Array.isArray(ctx.activeLeagueBars) && ctx.activeLeagueBars.length > 0;
    mainChartMode = hasLeagueBars ? "active_league" : "cross_league";
    mainChartBars = hasLeagueBars ? ctx.activeLeagueBars : ctx.crossLeagueBars;
    mainClub = ""; // Keep main brief on league-level index, reserving club spotlights for subdomain
  }
  const prevTitleNorm = normalizeFingerprintText(previousMainEntry?.title);
  if (prevTitleNorm && normalizeFingerprintText(title) === prevTitleNorm) {
    title = `${title} — ${ctx.dayName} Update`;
  }

  const p1 =
    leagueCodeOut === "8-LEAGUE"
      ? `League-wide telemetry across ${leagueCount} competitions reflects ${confSummary || "macro DFT/STD/WP dispersion"}, with ${ctx.totalUpcomingFixtures} upcoming fixtures queued.`
      : `${ctx.activeName} (${ctx.activeCode}) tracks ${ctx.activeLeagueObj?.completed_match_count ?? 0} completed matches and ${ctx.activeLeagueObj?.upcoming_fixture_count ?? 0} upcoming fixtures alongside the 8-league board.`;
  const p2 = `For individual club spotlights and matchday scorecards, visit <a href="${FOOTBALL_SUBDOMAIN_URL}/">footballtally.diplomantimes.com</a>.`;

  return {
    leagueCode: leagueCodeOut,
    leagueName: leagueNameOut,
    club: mainClub,
    effectiveDataDate: ctx.effectiveDataDate,
    title,
    summary,
    leadNarrative,
    storyBody: [p1, p2],
    labels: ["News Report", "Diploman Times", "Football Tally", leagueCodeOut, `Angle ${ctx.angleId}`],
    featuredImage: resolveFootballFeaturedImage({
      selection,
      metrics,
      leagueCode: leagueCodeOut,
      leagueName: leagueNameOut,
      club: mainClub,
      angleId: ctx.angleId,
      dateStr,
      targetUrl: FOOTBALL_SUBDOMAIN_URL,
      slotType: "main",
      chartMode: mainChartMode,
      chartBars: mainChartBars
    })
  };
}
function validateQueueEntry(entry, mode) {
  if (!entry || typeof entry !== "object") {
    throw new Error(`Invalid ${mode} queue entry`);
  }
  const title = String(entry.title || "");
  const selfVsMatch = title.match(/\b([A-Za-z0-9 .'-]+?)\s+\([^)]+\)\s+vs\.?\s+\1\s+\(/i);
  if (selfVsMatch) {
    throw new Error(`Self-comparison detected in ${mode} title: "${title}"`);
  }
  if (mode === "subdomain" && !String(entry.club || "").trim()) {
    throw new Error("Subdomain dispatch missing required club spotlight");
  }
  const img = entry.featured_image || {};
  if (img.chart_mode === "active_league" && Array.isArray(img.chart_bars)) {
    const mismatch = img.chart_bars.find(
      (b) => b && b.league_code && String(b.league_code).toUpperCase() !== String(img.league_code || "").toUpperCase()
    );
    if (mismatch) {
      throw new Error(
        `Cross-league chart_bars mismatch in ${mode}: expected ${img.league_code}, got ${mismatch.league_code}`
      );
    }
  }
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

  const writeQueue = (reports) => {
    const sorted = sortAndDedupeQueueChronologically(reports);
    saveJson(queuePath, { ...(typeof existingQueue === "object" && !Array.isArray(existingQueue) ? existingQueue : {}), updated_at_utc: nowIso, newsReports: sorted });
    return sorted;
  };

  const rawSubList = Array.isArray(existingSubdomainQueue)
    ? existingSubdomainQueue
    : existingSubdomainQueue.newsReports || existingSubdomainQueue.items || [];
  const existingSubList = promoteDueScheduledItems(rawSubList, nowIso, true);

  const subAlreadyPublished = existingSubList.find(
    (item) =>
      item &&
      String(item.vertical || "").toLowerCase() === activeVertical &&
      item.published === true &&
      (item.id === subDailySlotId || item.run_date_utc === runDate)
  );

  const writeSubdomainQueue = (reports) => {
    const sorted = sortAndDedupeQueueChronologically(reports);
    saveJson(resolvedSubdomainQueuePath, { ...(typeof existingSubdomainQueue === "object" && !Array.isArray(existingSubdomainQueue) ? existingSubdomainQueue : {}), updated_at_utc: nowIso, newsReports: sorted });
    return sorted;
  };

  let subdomainEntry = null;
  if (subAlreadyPublished) {
    writeSubdomainQueue(existingSubList);
  } else {
    const previousSubEntry =
      existingSubList
        .filter((item) => item && String(item.vertical || "").toLowerCase() === activeVertical && normalizeUtcDate(item.run_date_utc, "") < runDate)
        .sort((a, b) => String(b.run_date_utc || "").localeCompare(String(a.run_date_utc || "")))[0] || null;

    const subDraft = buildFootballSubdomainDispatch({ ...selection, run_date_utc: runDate }, metrics, runDate, previousSubEntry);
    const subScheduleMeta = resolveScheduleFields(runDate, activeVertical, nowIso, true);

    subdomainEntry = {
      type: "subdomain_dispatch",
      id: subDailySlotId,
      run_date_utc: subScheduleMeta.run_date_utc,
      effective_data_date: subDraft.effectiveDataDate,
      cadence_mode: selection.cadence_mode || "active_matchday_telemetry",
      status: subScheduleMeta.status,
      published: false,
      publish_after_utc: subScheduleMeta.publish_after_utc,
      publish_window_utc: subScheduleMeta.publish_window_utc,
      publish_window_wat: subScheduleMeta.publish_window_wat,
      prepared_at_utc: subScheduleMeta.prepared_at_utc,
      queued_at_utc: subScheduleMeta.queued_at_utc,
      target_url: FOOTBALL_SUBDOMAIN_URL,
      vertical: activeVertical,
      league_code: subDraft.leagueCode,
      league_name: subDraft.leagueName,
      club: subDraft.club,
      source_domain: FOOTBALL_SUBDOMAIN_URL,
      angle_id: angleId,
      angle_name: selection.angle_name || "",
      title: subDraft.title,
      summary: subDraft.summary,
      social_excerpt: buildSocialExcerpt({ vertical: activeVertical, title: subDraft.title, summary: subDraft.summary, url: FOOTBALL_SUBDOMAIN_URL }),
      labels: subDraft.labels,
      featured_image: subDraft.featuredImage,
      lead_narrative: subDraft.leadNarrative,
      story_body: subDraft.storyBody,
      table_html: subDraft.tableHtml
    };
    validateQueueEntry(subdomainEntry, "subdomain");

    const filteredSub = existingSubList.filter((item) => !(item && String(item.vertical || "").toLowerCase() === activeVertical && (item.id === subDailySlotId || item.run_date_utc === runDate) && !item.published));
    writeSubdomainQueue([subdomainEntry, ...filteredSub]);
  }

  const alreadyPublishedForDate = existingList.find(
    (item) =>
      item &&
      String(item.vertical || "").toLowerCase() === activeVertical &&
      item.published === true &&
      (item.id === dailySlotId || item.run_date_utc === runDate)
  );

  if (alreadyPublishedForDate) {
    writeQueue(existingList);
    return {
      status: "SKIPPED_ALREADY_PUBLISHED_FOR_DATE",
      run_date_utc: runDate,
      vertical: activeVertical,
      existing_id: alreadyPublishedForDate.id,
      subdomain_status: subAlreadyPublished ? "SKIPPED_ALREADY_PUBLISHED" : "QUEUED"
    };
  }

  const previousMainEntry =
    existingList
      .filter((item) => item && String(item.vertical || "").toLowerCase() === activeVertical && normalizeUtcDate(item.run_date_utc, "") < runDate)
      .sort((a, b) => String(b.run_date_utc || "").localeCompare(String(a.run_date_utc || "")))[0] || null;

  const draft = buildFootballDraft({ ...selection, run_date_utc: runDate }, metrics, runDate, previousMainEntry);
  const scheduleMeta = resolveScheduleFields(runDate, activeVertical, nowIso, false);

  const entry = {
    type: "scored_brief",
    id: dailySlotId,
    run_date_utc: scheduleMeta.run_date_utc,
    effective_data_date: draft.effectiveDataDate,
    cadence_mode: selection.cadence_mode || "active_matchday_telemetry",
    status: scheduleMeta.status,
    published: false,
    publish_after_utc: scheduleMeta.publish_after_utc,
    publish_window_utc: scheduleMeta.publish_window_utc,
    publish_window_wat: scheduleMeta.publish_window_wat,
    prepared_at_utc: scheduleMeta.prepared_at_utc,
    queued_at_utc: scheduleMeta.queued_at_utc,
    target_url: DIPLOMAN_TIMES_URL,
    vertical: activeVertical,
    league_code: draft.leagueCode,
    league_name: draft.leagueName,
    club: draft.club,
    source_domain: DIPLOMAN_TIMES_URL,
    source_vertical_url: FOOTBALL_SUBDOMAIN_URL,
    angle_id: angleId,
    angle_name: selection.angle_name || "",
    angle_family: selection.family || "general",
    opening_class: selection.opening_class || "entity_first",
    headline_skeleton: selection.headline_skeleton || "",
    lede_rule: selection.lede_rule || "",
    title: draft.title,
    summary: draft.summary,
    social_excerpt: buildSocialExcerpt({ vertical: activeVertical, title: draft.title, summary: draft.summary, url: DIPLOMAN_TIMES_URL }),
    labels: draft.labels,
    featured_image: draft.featuredImage,
    lead_narrative: draft.leadNarrative,
    story_body: draft.storyBody
  };
  validateQueueEntry(entry, "main");

  const filteredList = existingList.filter((item) => !(item && String(item.vertical || "").toLowerCase() === activeVertical && (item.id === dailySlotId || item.run_date_utc === runDate) && !item.published));
  writeQueue([entry, ...filteredList]);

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
    const result = queueScoredBrief({
      vertical,
      selectionPath: getArg("--selection", path.join("state", vertical, "latest_selection.json")),
      metricsPath: getArg("--metrics", path.join("state", vertical, "daily_metrics_summary.json")),
      queuePath: getArg("--queue", "news-queue.json"),
      subdomainQueuePath: getArg("--subdomain-queue", "")
    });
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
  resolveFootballFeaturedImage,
  validateQueueEntry
};
