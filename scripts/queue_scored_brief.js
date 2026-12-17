// scripts/queue_scored_brief.js — Generates Dynamic, Boilerplate-Free Football Tally Briefs Into news-queue.json & subdomain-queue.json
const fs = require("fs");
const path = require("path");

const DIPLOMAN_TIMES_URL = "https://www.diplomantimes.com";
const FOOTBALL_SUBDOMAIN_URL = "https://footballtally.diplomantimes.com";
const FOOTBALL_TABLES_URL = "https://footballtally.diplomantimes.com/p/multi-league-standings-and-analytics.html";
const FOOTBALL_FIXTURES_URL = "https://footballtally.diplomantimes.com/p/results-and-fixtures-diploman-football.html";

// Strict publication priority order (WAT = UTC+1):
// Subdomains (Slots 1–3):
//   1. footballtally:   06:00 WAT => 05:00 UTC (window 05:00-05:59 UTC)
//   2. policingintel:   07:00 WAT => 06:00 UTC (window 06:00-06:59 UTC)
//   3. governancescore: 08:00 WAT => 07:00 UTC (window 07:00-07:59 UTC)
// Main Domain — www.diplomantimes.com (Slots 4–6):
//   4. footballtally:   09:00 WAT => 08:00 UTC (window 08:00-08:59 UTC)
//   5. policingintel:   10:00 WAT => 09:00 UTC (window 09:00-09:59 UTC)
//   6. governancescore: 11:00 WAT => 10:00 UTC (window 10:00-10:59 UTC)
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
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec"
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
  chartMode = "active_league",
  chartBars = []
}) {
  const cleanCode = String(leagueCode || "PL").trim().toUpperCase();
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

  // 1. Prefer explicit club-level or league-level image mappings if present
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
    // Support placeholder tokens inside selection.featured_image_src directly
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
      // Rewrite generic daily filenames (e.g., .../2026-12-13.png or .../featured.png) into context-scoped filenames
      // AND attach deterministic context query params so each league/club/angle renders its own image variant.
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
    alt: `${leagueName} — ${cleanClub} Football Tally Telemetry`,
    aria_label: `${leagueName} ${cleanClub} Diploman Football Tally`,
    target_url: targetUrl || FOOTBALL_SUBDOMAIN_URL
  };
}

function formatDelta(val) {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) return "0";
  if (n > 0) return `+${Number(n.toFixed(2))}`;
  return `${Number(n.toFixed(2))}`;
}

function formatInt(val) {
  const n = Number(val ?? 0);
  return Number.isFinite(n) ? String(Math.round(n)) : "0";
}

function formatList(items, formatter, conjunction = "and") {
  const list = Array.isArray(items) ? items.filter(Boolean) : [];
  if (list.length === 0) return "";
  const formatted = list.map((item, idx) => formatter(item, idx));
  if (formatted.length === 1) return formatted[0];
  if (formatted.length === 2) return `${formatted[0]} ${conjunction} ${formatted[1]}`;
  return `${formatted.slice(0, -1).join(", ")}, ${conjunction} ${formatted[formatted.length - 1]}`;
}

function normalizeUtcDate(dateStr, fallbackDate) {
  const raw = String(dateStr || "").trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  return fallbackDate;
}

function getUtcDow(dateStr) {
  const clean = String(dateStr || "").slice(0, 10);
  const d = new Date(`${clean}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? 1 : d.getUTCDay(); // 0=Sun, ..., 6=Sat
}

function getUtcWeekdayName(dateStr) {
  return UTC_WEEKDAY_NAMES[getUtcDow(dateStr)] || "Wednesday";
}

function formatHumanDateWithWeekday(dateStr) {
  const clean = String(dateStr || "").slice(0, 10);
  const d = new Date(`${clean}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return clean;
  const dayName = UTC_WEEKDAY_NAMES[d.getUTCDay()];
  const monthName = UTC_MONTH_SHORT[d.getUTCMonth()];
  const dayNum = d.getUTCDate();
  const year = d.getUTCFullYear();
  return `${dayName} ${monthName} ${dayNum}, ${year}`;
}

function formatKickoffUtc(utcIso) {
  const raw = String(utcIso || "").trim();
  if (!raw) return "TBD";
  const m = raw.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
  if (m) return `${m[1]} ${m[2]} UTC`;
  return raw;
}

function escapeXml(str) {
  const amp = String.fromCharCode(38);
  const lt = String.fromCharCode(60);
  const gt = String.fromCharCode(62);
  const quot = String.fromCharCode(34);
  const apos = String.fromCharCode(39);
  return String(str ?? "")
    .split(amp).join(amp + "amp;")
    .split(lt).join(amp + "lt;")
    .split(gt).join(amp + "gt;")
    .split(quot).join(amp + "quot;")
    .split(apos).join(amp + "apos;");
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

function extractFootballContext(selection, metrics, runDate) {
  const dow = getUtcDow(runDate);
  const dayName = getUtcWeekdayName(runDate);
  const humanDateWithDay = formatHumanDateWithWeekday(runDate);
  const isWeekend = dow === 0 || dow === 6;
  const angleId = String(selection.selected_angle_id || "01").padStart(2, "0");

  const activeCode = String(
    selection.active_league_code || metrics.active_league_code || "PL"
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
    selection.active_league_name ||
    metrics.active_league_name ||
    activeLeagueObj.name ||
    activeCode;

  const standings = metrics.active_league_standings || {};
  const dftTop3 = Array.isArray(standings.dft_top3) ? standings.dft_top3 : [];
  const dftBottom3 = Array.isArray(standings.dft_bottom3) ? standings.dft_bottom3 : [];
  const stdTop3 = Array.isArray(standings.std_top3) ? standings.std_top3 : [];
  const stdBottom3 = Array.isArray(standings.std_bottom3) ? standings.std_bottom3 : [];
  const wpTop3 = Array.isArray(standings.weak_points_top3) ? standings.weak_points_top3 : [];
  const wpBottom3 = Array.isArray(standings.weak_points_bottom3) ? standings.weak_points_bottom3 : [];

  const dft1 = dftTop3[0] || {
    club: metrics.top_primary_entity || activeLeagueObj.dft_leader || "Leader",
    dft_pts: metrics.top_primary_score ?? activeLeagueObj.dft_leader_pts ?? 0,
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
  const std2 = stdTop3[1] || std1;

  const wp1 = wpTop3[0] || {
    club: metrics.top_weak_points_club || activeLeagueObj.top_weak_points_club || std1.club,
    dft_pts: std1.dft_pts,
    std_pts: std1.std_pts,
    weak_points: metrics.maxWeakPoints ?? activeLeagueObj.top_weak_points ?? 0
  };
  const wp2 = wpTop3[1] || wp1;

  const wpLow1 = wpBottom3[0] || {
    club: metrics.lowest_weak_points_club || activeLeagueObj.lowest_weak_points_club || dft1.club,
    dft_pts: 0,
    std_pts: 0,
    weak_points: metrics.minWeakPoints ?? activeLeagueObj.lowest_weak_points ?? 0
  };

  const dftBot1 = dftBottom3[0] || wpLow1;
  const dftBot2 = dftBottom3[1] || dftBot1;
  const dftBot3 = dftBottom3[2] || dftBot2;

  const nextFixtures = Array.isArray(metrics.next_fixtures)
    ? metrics.next_fixtures
    : metrics.next_fixture
    ? [metrics.next_fixture]
    : [];

  const hasNewOutcomes = Boolean(metrics.hasNewMatchOutcomes ?? metrics.has_new_matches);
  const newMatchesCount = Number(metrics.newMatchesCountOnDate ?? 0);
  const isLeaderSplit =
    String(dft1.club || "").trim().toLowerCase() !== String(std1.club || "").trim().toLowerCase();

  // Cross-league comparisons across all 8 tracked competitions
  const leaguesSortedByDft = [...leagues].sort(
    (a, b) => Number(b.dft_leader_pts ?? 0) - Number(a.dft_leader_pts ?? 0)
  );
  const leaguesSortedByWp = [...leagues].sort(
    (a, b) => Number(b.top_weak_points ?? 0) - Number(a.top_weak_points ?? 0)
  );
  const topGlobalDftLeague = leaguesSortedByDft[0] || activeLeagueObj;
  const topGlobalWpLeague = leaguesSortedByWp[0] || activeLeagueObj;
  const splitLeagues = leagues.filter(
    (l) =>
      String(l.dft_leader || "").trim().toLowerCase() !==
      String(l.std_leader || "").trim().toLowerCase()
  );

  // Build spotlight-league 6-bar array (unique clubs from active league's DFT top, STD top, and WP top)
  const seenSpotlightClubs = new Set();
  const activeLeagueBars = [];
  for (const row of [...dftTop3, ...stdTop3, ...wpTop3, ...dftBottom3]) {
    const clubName = String(row?.club || "").trim();
    if (!clubName || seenSpotlightClubs.has(clubName.toLowerCase())) continue;
    seenSpotlightClubs.add(clubName.toLowerCase());
    activeLeagueBars.push({
      label: `${clubName} (${formatInt(row.dft_pts)} pts)`,
      club: clubName,
      league_code: activeCode,
      dft_pts: Math.round(Number(row.dft_pts ?? 0)),
      std_pts: Math.round(Number(row.std_pts ?? 0)),
      weak_points: Math.round(Number(row.weak_points ?? 0))
    });
    if (activeLeagueBars.length >= 6) break;
  }

  // Build 8-league leader 6-bar array (always displaying club name + points, never league name fallback)
  const crossLeagueBars = leaguesSortedByDft.slice(0, 6).map((lg) => {
    const clubName = String(lg.dft_leader || lg.code || "Leader").trim();
    const dftPts = Math.round(Number(lg.dft_leader_pts ?? 0));
    const stdPts = Math.round(Number(lg.std_leader_pts ?? dftPts));
    return {
      label: `${clubName} (${dftPts} pts)`,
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
    isSaturday: dow === 6,
    isSunday: dow === 0,
    angleId,
    activeCode,
    activeName,
    activeLeagueObj,
    leagues,
    leaguesSortedByDft,
    leaguesSortedByWp,
    topGlobalDftLeague,
    topGlobalWpLeague,
    splitLeagues,
    activeLeagueBars,
    crossLeagueBars,
    dftTop3,
    dftBottom3,
    stdTop3,
    stdBottom3,
    wpTop3,
    wpBottom3,
    dft1,
    dft2,
    dft3,
    std1,
    std2,
    wp1,
    wp2,
    wpLow1,
    dftBot1,
    dftBot2,
    dftBot3,
    nextFixtures,
    hasNewOutcomes,
    newMatchesCount,
    isLeaderSplit,
    effectiveDataDate: normalizeUtcDate(
      selection.effective_data_date || metrics.effective_data_date || metrics.latest_match_date_utc || runDate,
      runDate
    ),
    latestMatchDate: normalizeUtcDate(
      metrics.latest_match_date_utc || activeLeagueObj.latest_match_date || runDate,
      runDate
    ),
    nextFixtureDate: metrics.next_fixture_date_utc || activeLeagueObj.next_fixture_date || runDate,
    upcomingCount: Number(metrics.upcoming_fixture_count ?? activeLeagueObj.upcoming_fixture_count ?? 0)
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
        : "Season Complete / No Scheduled Fixture";

      return `
        <tr style="background: ${bg}; border-bottom: 1px solid #e2e8f0;">
          <td style="padding: 8px 10px; font-size: 12.5px; color: #0369a1; font-weight: 700; white-space: nowrap;">${code}${isActive ? " ★" : ""}</td>
          <td style="padding: 8px 10px; font-size: 13px; color: #0f172a; font-weight: 700; white-space: nowrap; position: sticky; left: 0; z-index: 2; background: ${bg}; box-shadow: 2px 0 4px rgba(15,23,42,0.06);">${name}</td>
          <td style="padding: 8px 10px; font-size: 12.5px; color: #047857; font-weight: 700; white-space: nowrap;">${dftStr}</td>
          <td style="padding: 8px 10px; font-size: 12.5px; color: #1e293b; white-space: nowrap;">${stdStr}</td>
          <td style="padding: 8px 10px; font-size: 12.5px; color: #b45309; font-weight: 600; white-space: nowrap;">${wpHighStr}</td>
          <td style="padding: 8px 10px; font-size: 12px; color: #475569; white-space: nowrap;">${wpLowStr}</td>
          <td style="padding: 8px 10px; font-size: 12px; color: #334155; white-space: nowrap;">${nextFixStr}</td>
        </tr>`;
    })
    .join("");

  const activeRows = [
    ...ctx.dftTop3.map((r, i) => ({ tier: `DFT Top #${i + 1}`, ...r })),
    ...ctx.stdTop3
      .filter((r) => !ctx.dftTop3.some((d) => d.club === r.club))
      .map((r, i) => ({ tier: `STD Contender #${i + 1}`, ...r })),
    ...ctx.dftBottom3.map((r, i) => ({ tier: `DFT Bottom #${i + 1}`, ...r }))
  ];

  const activeStandingsHtml = activeRows
    .map((row, idx) => {
      const bg = idx % 2 === 0 ? "#ffffff" : "#f8fafc";
      const wpVal = Number(row.weak_points ?? 0);
      const wpColor = wpVal >= 12 ? "#b45309" : wpVal <= 3 ? "#047857" : "#334155";
      return `
        <tr style="background: ${bg}; border-bottom: 1px solid #e2e8f0;">
          <td style="padding: 8px 10px; font-size: 12px; color: #475569; font-weight: 700; white-space: nowrap;">${escapeXml(row.tier)}</td>
          <td style="padding: 8px 10px; font-size: 13px; color: #0f172a; font-weight: 700; white-space: nowrap; position: sticky; left: 0; z-index: 2; background: ${bg}; box-shadow: 2px 0 4px rgba(15,23,42,0.06);">${escapeXml(row.club || "—")} (${escapeXml(String(row.code || "").trim())})</td>
          <td style="padding: 8px 10px; font-size: 13px; color: #047857; font-weight: 700; white-space: nowrap;">${formatInt(row.dft_pts)} pts</td>
          <td style="padding: 8px 10px; font-size: 13px; color: #1e293b; font-weight: 600; white-space: nowrap;">${formatInt(row.std_pts)} pts</td>
          <td style="padding: 8px 10px; font-size: 12.5px; color: ${wpColor}; font-weight: 700; white-space: nowrap;">${formatInt(row.weak_points)} WP</td>
        </tr>`;
    })
    .join("");

  const fixturesHtml = ctx.nextFixtures
    .slice(0, 8)
    .map((fx, idx) => {
      const bg = idx % 2 === 0 ? "#ffffff" : "#f8fafc";
      return `
        <tr style="background: ${bg}; border-bottom: 1px solid #e2e8f0;">
          <td style="padding: 8px 10px; font-size: 12px; color: #0369a1; font-weight: 700; white-space: nowrap;">MW ${escapeXml(fx.week || "—")}</td>
          <td style="padding: 8px 10px; font-size: 13px; color: #0f172a; font-weight: 700; white-space: nowrap; position: sticky; left: 0; z-index: 2; background: ${bg}; box-shadow: 2px 0 4px rgba(15,23,42,0.06);">${escapeXml(fx.home || "—")} vs. ${escapeXml(fx.away || "—")}</td>
          <td style="padding: 8px 10px; font-size: 12.5px; color: #334155; white-space: nowrap;">${escapeXml(formatKickoffUtc(fx.utcDate))}</td>
          <td style="padding: 8px 10px; font-size: 12px; color: #475569; white-space: nowrap;">${escapeXml(fx.status || "TIMED")}</td>
        </tr>`;
    })
    .join("");

  return `
    <div style="margin: 20px 0 24px; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; background: #ffffff;">
      <div style="background: #091326; color: #ffffff; padding: 11px 14px; font-size: 13px; font-weight: 700; letter-spacing: 0.4px; line-height: 1.35;">
        DIPLOMAN FOOTBALL TALLY: 8-LEAGUE TELEMETRY & ACTIVE SPOTLIGHT (${escapeXml(ctx.activeName)} [${escapeXml(ctx.activeCode)}] | ${escapeXml(dateStr)} UTC)
      </div>
      <div style="width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch;">
        <table style="width: 100%; border-collapse: collapse; text-align: left; line-height: 1.35; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
          <thead>
            <tr style="background: #f1f5f9; border-bottom: 2px solid #cbd5e1; color: #1e293b; font-size: 11.5px; text-transform: uppercase;">
              <th style="padding: 9px 10px; white-space: nowrap;">Code</th>
              <th style="padding: 9px 10px; white-space: nowrap; position: sticky; left: 0; z-index: 3; background: #f1f5f9; box-shadow: 2px 0 4px rgba(15,23,42,0.06);">Competition</th>
              <th style="padding: 9px 10px; white-space: nowrap;">DFT Leader</th>
              <th style="padding: 9px 10px; white-space: nowrap;">STD Leader</th>
              <th style="padding: 9px 10px; white-space: nowrap;">Highest Weak Pts</th>
              <th style="padding: 9px 10px; white-space: nowrap;">Lowest Weak Pts</th>
              <th style="padding: 9px 10px; white-space: nowrap;">Next Scheduled Fixture</th>
            </tr>
          </thead>
          <tbody>
            ${leagueRowsHtml}
          </tbody>
        </table>
      </div>
      ${
        activeStandingsHtml
          ? `<div style="background: #1e293b; color: #f8fafc; padding: 9px 14px; font-size: 12px; font-weight: 700; letter-spacing: 0.3px; line-height: 1.35; border-top: 1px solid #cbd5e1;">
              ACTIVE LEAGUE SPOTLIGHT: ${escapeXml(ctx.activeName.toUpperCase())} (${escapeXml(ctx.activeCode)}) — DFT PTS vs. STD PTS & WEAK POINTS
            </div>
            <div style="width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch;">
              <table style="width: 100%; border-collapse: collapse; text-align: left; line-height: 1.35; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
                <thead>
                  <tr style="background: #f8fafc; border-bottom: 1px solid #cbd5e1; color: #334155; font-size: 11px; text-transform: uppercase;">
                    <th style="padding: 8px 10px; white-space: nowrap;">Tier</th>
                    <th style="padding: 8px 10px; white-space: nowrap; position: sticky; left: 0; z-index: 3; background: #f8fafc; box-shadow: 2px 0 4px rgba(15,23,42,0.06);">Club</th>
                    <th style="padding: 8px 10px; white-space: nowrap;">DFT Pts</th>
                    <th style="padding: 8px 10px; white-space: nowrap;">STD Pts</th>
                    <th style="padding: 8px 10px; white-space: nowrap;">Weak Points</th>
                  </tr>
                </thead>
                <tbody>
                  ${activeStandingsHtml}
                </tbody>
              </table>
            </div>`
          : ""
      }
      ${
        fixturesHtml
          ? `<div style="background: #0f172a; color: #f8fafc; padding: 9px 14px; font-size: 12px; font-weight: 700; letter-spacing: 0.3px; line-height: 1.35; border-top: 1px solid #cbd5e1;">
              UPCOMING ${escapeXml(ctx.activeName.toUpperCase())} FIXTURE SCHEDULE (${ctx.upcomingCount} REMAINING SEASON MATCHES)
            </div>
            <div style="width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch;">
              <table style="width: 100%; border-collapse: collapse; text-align: left; line-height: 1.35; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
                <thead>
                  <tr style="background: #f8fafc; border-bottom: 1px solid #cbd5e1; color: #334155; font-size: 11px; text-transform: uppercase;">
                    <th style="padding: 8px 10px; white-space: nowrap;">Round</th>
                    <th style="padding: 8px 10px; white-space: nowrap; position: sticky; left: 0; z-index: 3; background: #f8fafc; box-shadow: 2px 0 4px rgba(15,23,42,0.06);">Matchup</th>
                    <th style="padding: 8px 10px; white-space: nowrap;">Kickoff (UTC)</th>
                    <th style="padding: 8px 10px; white-space: nowrap;">Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${fixturesHtml}
                </tbody>
              </table>
            </div>`
          : ""
      }
      <div style="padding: 10px 14px; background: #f8fafc; border-top: 1px solid #e2e8f0; font-size: 12px; line-height: 1.4; color: #475569;">
        Compare full DFT vs. Standard tables on the <a href="${FOOTBALL_TABLES_URL}" style="color: #1d4ed8; font-weight: 600;">League Tables Telemetry Hub</a> or monitor live kickoffs on the <a href="${FOOTBALL_FIXTURES_URL}" style="color: #1d4ed8; font-weight: 600;">Matchday Fixtures Hub</a>.
      </div>
    </div>
  `.trim();
}

function buildFootballSubdomainDispatch(selection, metrics, dateStr, previousSubEntry = null) {
  const ctx = extractFootballContext(selection, metrics, dateStr);
  const daySeed = String(dateStr || "")
    .split("")
    .reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, Number(ctx.angleId) || 7);

  let modeSelector = daySeed % 3;

  // Prevent back-to-back 8-LEAGUE cross-league index runs on consecutive days
  const prevLeagueCode = String(previousSubEntry?.league_code || "").toUpperCase();
  const prevTitle = String(previousSubEntry?.title || "");
  if (
    modeSelector === 2 &&
    (prevLeagueCode === "8-LEAGUE" || prevTitle.includes("8-League"))
  ) {
    modeSelector = daySeed % 2; // rotates cleanly to 0 (active league ledger) or 1 (weak points watch)
  }

  const dft1Name = ctx.dft1.club || "SL Benfica";
  const dft1Pts = formatInt(ctx.dft1.dft_pts);
  const dft1Std = formatInt(ctx.dft1.std_pts);
  const std1Name = ctx.std1.club || "Porto";
  const std1Pts = formatInt(ctx.std1.std_pts);
  const std1Dft = formatInt(ctx.std1.dft_pts);
  const wp1Name = ctx.wp1.club || std1Name;
  const wp1Pts = formatInt(ctx.wp1.weak_points);
  const wpLowName = ctx.wpLow1.club || "Estoril Praia";
  const wpLowPts = formatInt(ctx.wpLow1.weak_points);

  const firstFx = ctx.nextFixtures[0];
  const firstFxText = firstFx
    ? `MW${firstFx.week} ${firstFx.home} vs. ${firstFx.away} (${formatKickoffUtc(firstFx.utcDate)})`
    : `${ctx.activeName} next round`;

  let title;
  let summary;
  let leadNarrative;
  let featuredClub;
  let featuredLeagueCode = ctx.activeCode;
  let featuredLeagueName = ctx.activeName;
  let chartMode = "active_league";
  let chartBars = ctx.activeLeagueBars;

  if (ctx.isWeekend && !ctx.hasNewOutcomes) {
    featuredClub = dft1Name;
    const dayTag = ctx.dayName;
    title = `${dayTag} Football Tally Matrix (${ctx.activeName}): ${dft1Name} (${dft1Pts} DFT Pts) vs. ${std1Name} (${std1Pts} STD Pts)`;
    summary = `${dayTag} pre-kickoff telemetry across 8 competitions spotlights ${ctx.activeName}, where ${dft1Name} leads DFT (${dft1Pts} pts) while ${std1Name} tops STD (${std1Pts} pts, ${wp1Pts} WP) ahead of ${firstFxText}.`;
    leadNarrative = `Entering ${dayTag}'s matchday window on ${dateStr} (data baseline ${ctx.effectiveDataDate}), <a href="${FOOTBALL_SUBDOMAIN_URL}/">Diploman Football Tally</a> spotlights ${ctx.activeName} (${ctx.activeCode}), where ${dft1Name} commands the Diploman Football Tally table at ${dft1Pts} DFT points (${dft1Std} STD) while ${std1Name} holds the conventional summit on ${std1Pts} STD points (${std1Dft} DFT) ahead of ${firstFxText}.`;
  } else if (modeSelector === 0) {
    featuredClub = dft1Name;
    title = `Football Tally Ledger (${ctx.activeName}): ${dft1Name} (${dft1Pts} DFT Pts) & 8-League Telemetry`;
    summary = `Full 8-league Football Tally telemetry led in ${ctx.activeName} by ${dft1Name} (${dft1Pts} DFT pts) against ${std1Name} (${std1Pts} STD pts) on ${dateStr}.`;
    leadNarrative = `Updated for ${dateStr} (match baseline ${ctx.latestMatchDate}), the <a href="${FOOTBALL_SUBDOMAIN_URL}/">Diploman Football Tally</a> multi-league ledger ranks ${dft1Name} first in ${ctx.activeName} with ${dft1Pts} DFT points (${dft1Std} STD, ${formatInt(ctx.dft1.weak_points)} Weak Points), tracked live across the <a href="${FOOTBALL_TABLES_URL}">League Tables Telemetry Hub</a>.`;
  } else if (modeSelector === 1) {
    featuredClub = wp1Name;
    title = `Weak Points Divergence Watch (${ctx.activeName}): ${wp1Name} (${wp1Pts} WP) vs. ${wpLowName} (${wpLowPts} WP)`;
    summary = `Weak Points audit in ${ctx.activeName} contrasts ${wp1Name} (${wp1Pts} WP) with ${wpLowName} (${wpLowPts} WP) across 8 tracked leagues.`;
    leadNarrative = `Auditing table inflation across all ${ctx.leagues.length} competitions on ${dateStr}, <a href="${FOOTBALL_TABLES_URL}">League Tables Telemetry</a> flags ${wp1Name} at ${wp1Pts} Weak Points (${std1Pts} STD vs. ${std1Dft} DFT) in ${ctx.activeName}, contrasting with low-drift ${wpLowName} (${wpLowPts} WP) while ${ctx.splitLeagues.length} of ${ctx.leagues.length} leagues display split DFT and STD leaders.`;
  } else {
    // Open with dynamic active league/club + explicit "DFT Pts" units to prevent Blogger slug collisions
    const topGlobalClub = ctx.topGlobalDftLeague.dft_leader || dft1Name;
    const topGlobalPts = formatInt(ctx.topGlobalDftLeague.dft_leader_pts);
    const topGlobalLeague = ctx.topGlobalDftLeague.name || ctx.activeName;
    featuredClub = topGlobalClub;
    featuredLeagueCode = "8-LEAGUE";
    featuredLeagueName = "8-League Telemetry";
    chartMode = "cross_league";
    chartBars = ctx.crossLeagueBars;
    title = `${ctx.activeName} Leader ${dft1Name} (${dft1Pts} DFT Pts) & ${topGlobalClub} (${topGlobalPts} DFT Pts) — 8-League Index`;
    summary = `${ctx.activeName} leader ${dft1Name} (${dft1Pts} DFT pts) joins global pace-setter ${topGlobalClub} (${topGlobalLeague}, ${topGlobalPts} DFT pts) across 8 tracked competitions.`;
    leadNarrative = `Synthesizing standings across ${ctx.leagues.length} domestic leagues on ${dateStr}, <a href="${FOOTBALL_SUBDOMAIN_URL}/">Diploman Football Tally</a> spotlights active leader ${dft1Name} (${ctx.activeName}, ${dft1Pts} DFT pts) alongside global DFT pace-setter ${topGlobalClub} (${topGlobalLeague}, ${topGlobalPts} DFT pts) ahead of ${ctx.upcomingCount} scheduled fixtures on the <a href="${FOOTBALL_FIXTURES_URL}">Matchday Fixtures Hub</a>.`;
  }

  const splitSummary = ctx.splitLeagues.length
    ? formatList(
        ctx.splitLeagues,
        (l) => `${l.name} (${l.dft_leader} ${formatInt(l.dft_leader_pts)} DFT vs. ${l.std_leader} ${formatInt(l.std_leader_pts)} STD)`
      )
    : `all ${ctx.leagues.length} tracked competitions`;

  const subP1 =
    `Across the <a href="${FOOTBALL_TABLES_URL}">League Tables Telemetry Hub</a> on ${dateStr}, ` +
    `${ctx.splitLeagues.length} of ${ctx.leagues.length} tracked leagues show a split between the Diploman Football Tally leader and the conventional Standard table leader: ${splitSummary}. ` +
    `In ${ctx.activeName}, ${dft1Name} (${dft1Pts} DFT), ${ctx.dft2.club} (${formatInt(ctx.dft2.dft_pts)} DFT), and ${ctx.dft3.club} (${formatInt(ctx.dft3.dft_pts)} DFT) set the DFT podium.`;

  const upcomingSlateText = ctx.nextFixtures.length
    ? formatList(
        ctx.nextFixtures.slice(0, 4),
        (fx) => `${fx.home} vs. ${fx.away} (${formatKickoffUtc(fx.utcDate)})`
      )
    : `${ctx.activeName} round fixtures`;

  const subP2 =
    `On the <a href="${FOOTBALL_FIXTURES_URL}">Matchday Fixtures Hub</a>, the immediate ${ctx.activeName} schedule opens with ${upcomingSlateText} among ${ctx.upcomingCount} remaining season fixtures. ` +
    `Every result is recalculated automatically into DFT Points, Standard Points, and Weak Points in the 8-league matrix below.`;

  return {
    leagueCode: featuredLeagueCode,
    leagueName: featuredLeagueName,
    club: featuredClub,
    effectiveDataDate: ctx.effectiveDataDate,
    title,
    summary,
    leadNarrative,
    storyBody: [subP1, subP2],
    tableHtml: buildFootballSubdomainTableHtml(ctx, dateStr),
    labels: [
      "Football Tally",
      "Diploman Football Tally",
      ctx.activeName,
      featuredClub,
      "8-League Telemetry"
    ],
    featuredImage: resolveFootballFeaturedImage({
      selection,
      metrics,
      leagueCode: featuredLeagueCode,
      leagueName: featuredLeagueName,
      club: featuredClub,
      angleId: ctx.angleId,
      dateStr,
      targetUrl: FOOTBALL_SUBDOMAIN_URL,
      slotType: "subdomain",
      chartMode,
      chartBars
    })
  };
}

function buildFootballDraft(selection, metrics, dateStr) {
  const ctx = extractFootballContext(selection, metrics, dateStr);
  const verticalTag = "Football Tally";
  const dayLabel = ctx.dayName;
  const humanDateLabel = ctx.humanDateWithDay;
  const windowLabel = ctx.isWeekend ? "weekend" : "midweek";

  const dft1 = ctx.dft1;
  const dft1Name = dft1.club || "SL Benfica";
  const dft1Pts = formatInt(dft1.dft_pts);
  const dft1Std = formatInt(dft1.std_pts);
  const dft1Wp = formatInt(dft1.weak_points);

  const dft2Name = ctx.dft2.club || "Porto";
  const dft2Pts = formatInt(ctx.dft2.dft_pts);
  const dft3Name = ctx.dft3.club || "Sporting CP";
  const dft3Pts = formatInt(ctx.dft3.dft_pts);

  const std1Name = ctx.std1.club || "Porto";
  const std1Pts = formatInt(ctx.std1.std_pts);
  const std1Dft = formatInt(ctx.std1.dft_pts);

  const wp1Name = ctx.wp1.club || std1Name;
  const wp1Pts = formatInt(ctx.wp1.weak_points);
  const wp2Name = ctx.wp2.club || dft3Name;
  const wp2Pts = formatInt(ctx.wp2.weak_points);
  const wpLowName = ctx.wpLow1.club || "Estoril Praia";
  const wpLowPts = formatInt(ctx.wpLow1.weak_points);

  const dftBot1 = ctx.dftBot1 || ctx.wpLow1;
  const dftBot2 = ctx.dftBot2 || dftBot1;
  const dftBot3 = ctx.dftBot3 || dftBot2;

  const dftMargin12 = Math.max(0, Number(dft1.dft_pts ?? 0) - Number(ctx.dft2.dft_pts ?? 0));
  const dftMargin13 = Math.max(0, Number(dft1.dft_pts ?? 0) - Number(ctx.dft3.dft_pts ?? 0));
  const maxPos = formatDelta(metrics.maxPositiveDelta ?? 3);

  const firstFx = ctx.nextFixtures[0];
  const secondFx = ctx.nextFixtures[1] || firstFx;
  const firstFxLabel = firstFx
    ? `${firstFx.home} vs. ${firstFx.away} (${formatKickoffUtc(firstFx.utcDate)})`
    : `${ctx.activeName} next round`;

  const isGlobalTopAngle = ctx.angleId === "11" || ctx.angleId === "28";
  const featuredLeagueCode = isGlobalTopAngle ? "8-LEAGUE" : ctx.activeCode;
  const featuredLeagueName = isGlobalTopAngle ? "8-League Telemetry" : ctx.activeName;
  const chartMode = isGlobalTopAngle ? "cross_league" : "active_league";
  const chartBars = isGlobalTopAngle ? ctx.crossLeagueBars : ctx.activeLeagueBars;

  const featuredClub =
    ["03", "06", "08", "14", "18", "20", "30"].includes(ctx.angleId)
      ? wp1Name
      : ["07", "09", "26"].includes(ctx.angleId)
      ? wpLowName
      : ["04", "15"].includes(ctx.angleId)
      ? dft2Name
      : ["05"].includes(ctx.angleId)
      ? dft3Name
      : ["27"].includes(ctx.angleId)
      ? dftBot1.club || wpLowName
      : isGlobalTopAngle
      ? ctx.topGlobalDftLeague.dft_leader || dft1Name
      : dft1Name;

  let title;
  let summary;
  let leadNarrative;

  switch (ctx.angleId) {
    case "01": {
      title = `${dft1Name} Extends ${ctx.activeName} DFT Lead to ${dft1Pts} Pts (${maxPos} Swing) Ahead of ${dft2Name}`;
      summary = `${dft1Name} holds first place in ${ctx.activeName} at ${dft1Pts} DFT points (${dftMargin12} pts clear of ${dft2Name}).`;
      leadNarrative = `${dft1Name} commands the ${ctx.activeName} (${ctx.activeCode}) Diploman Football Tally standings at ${dft1Pts} DFT points (${dft1Std} STD) on ${dateStr}, holding a ${dftMargin12}-point cushion over ${dft2Name} (${dft2Pts} DFT) as recent matchday swings reached ${maxPos}.`;
      break;
    }
    case "02": {
      title = `${dftBot1.club} Trails ${ctx.activeName} Floor at ${formatInt(dftBot1.dft_pts)} DFT Pts as ${dft1Name} Sets Pace`;
      summary = `${dftBot1.club} sits bottom of ${ctx.activeName} on ${formatInt(dftBot1.dft_pts)} DFT points behind leader ${dft1Name} (${dft1Pts}).`;
      leadNarrative = `${dftBot1.club} anchors the foot of the ${ctx.activeName} DFT table on ${formatInt(dftBot1.dft_pts)} points (${formatInt(dftBot1.std_pts)} STD) as of ${dateStr}, contrasting sharply with frontrunner ${dft1Name} (${dft1Pts} DFT points).`;
      break;
    }
    case "03": {
      title = `Weak Points Pressure Holds at ${wp1Pts} WP for ${wp1Name} and ${wp2Pts} WP for ${wp2Name} in ${ctx.activeName}`;
      summary = `${wp1Name} (${wp1Pts} WP) and ${wp2Name} (${wp2Pts} WP) top Weak Points drift in ${ctx.activeName}.`;
      leadNarrative = `Elevated Weak Points exposure persists in ${ctx.activeName} on ${dateStr}, with ${wp1Name} carrying ${wp1Pts} Weak Points (${std1Pts} STD vs. ${std1Dft} DFT) ahead of ${wp2Name} (${wp2Pts} WP), while ${dft1Name} leads the DFT table at ${dft1Pts} points.`;
      break;
    }
    case "04": {
      title = `${dft2Name} Holds Second on ${dft2Pts} DFT Pts Behind ${ctx.activeName} Frontrunner ${dft1Name} (${dft1Pts} Pts)`;
      summary = `${dft2Name} sits second in ${ctx.activeName} at ${dft2Pts} DFT points despite leading STD on ${std1Pts} points.`;
      leadNarrative = `${dft2Name} occupies second place in the ${ctx.activeName} DFT standings on ${dft2Pts} points as of ${dateStr}, trailing ${dft1Name} (${dft1Pts} DFT) by ${dftMargin12} points even while ${std1Name} tops the conventional Standard table on ${std1Pts} points.`;
      break;
    }
    case "05": {
      title = `${dft3Name} Anchors ${ctx.activeName} DFT Podium at ${dft3Pts} Pts Behind ${dft1Name} and ${dft2Name}`;
      summary = `${dft3Name} holds third place in ${ctx.activeName} at ${dft3Pts} DFT points (${formatInt(ctx.dft3.std_pts)} STD).`;
      leadNarrative = `Consistent underlying output keeps ${dft3Name} inside the ${ctx.activeName} DFT top three at ${dft3Pts} points (${formatInt(ctx.dft3.std_pts)} STD, ${formatInt(ctx.dft3.weak_points)} WP) on ${dateStr}, behind ${dft1Name} (${dft1Pts} DFT) and ${dft2Name} (${dft2Pts} DFT).`;
      break;
    }
    case "06": {
      title = `DFT vs. STD Split in ${ctx.activeName}: ${dft1Name} Leads DFT (${dft1Pts}) While ${std1Name} Tops STD (${std1Pts})`;
      summary = `${dft1Name} leads ${ctx.activeName} DFT (${dft1Pts} pts) while ${std1Name} leads STD (${std1Pts} pts) with ${wp1Pts} Weak Points.`;
      leadNarrative = `A ${wp1Pts}-point Weak Points divergence defines ${ctx.activeName} on ${dateStr}: ${dft1Name} leads the Diploman Football Tally standings at ${dft1Pts} DFT points (${dft1Wp} WP), whereas ${std1Name} tops the conventional Standard table at ${std1Pts} points (${std1Dft} DFT).`;
      break;
    }
    case "07": {
      title = `Minimal Weak Points Drift (${wpLowPts} WP) in ${wpLowName} Contrasts With ${ctx.activeName} Top Tier`;
      summary = `${wpLowName} posts a league-low ${wpLowPts} Weak Points (${formatInt(ctx.wpLow1.dft_pts)} DFT vs. ${formatInt(ctx.wpLow1.std_pts)} STD).`;
      leadNarrative = `Near-zero variance between Standard and DFT output leaves ${wpLowName} with just ${wpLowPts} Weak Point (${formatInt(ctx.wpLow1.dft_pts)} DFT vs. ${formatInt(ctx.wpLow1.std_pts)} STD) in ${ctx.activeName} on ${dateStr}, contrasting with ${wp1Name}'s ${wp1Pts}-point Weak Points gap.`;
      break;
    }
    case "08": {
      title = `${dft1Name} (${dft1Pts} DFT) Sets Efficiency Benchmark as ${wp1Name} Accumulates ${wp1Pts} Weak Points`;
      summary = `${dft1Name} leads ${ctx.activeName} at ${dft1Pts} DFT points while ${wp1Name} carries ${wp1Pts} Weak Points.`;
      leadNarrative = `Superior conversion efficiency keeps ${dft1Name} atop ${ctx.activeName} at ${dft1Pts} DFT points (${dft1Wp} WP) on ${dateStr}, while ${wp1Name} accumulates ${wp1Pts} Weak Points across ${std1Pts} Standard points.`;
      break;
    }
    case "09": {
      title = `Low-Variance Discipline Keeps ${wpLowName} at ${wpLowPts} WP in ${ctx.activeName} Telemetry`;
      summary = `${wpLowName} holds ${ctx.activeName}'s lowest Weak Points reading (${wpLowPts} WP) behind leader ${dft1Name} (${dft1Pts} DFT).`;
      leadNarrative = `Tight alignment between match dominance and table return keeps ${wpLowName} at a competition-low ${wpLowPts} Weak Point in ${ctx.activeName} on ${dateStr}, while ${dft1Name} paces the DFT standings at ${dft1Pts} points.`;
      break;
    }
    case "10": {
      title = `${dft1Name} Commands ${ctx.activeName} Summit at ${dft1Pts} DFT Pts Ahead of ${dft2Name} and ${dft3Name}`;
      summary = `${dft1Name} leads ${ctx.activeName} at ${dft1Pts} DFT points ahead of ${dft2Name} (${dft2Pts}) and ${dft3Name} (${dft3Pts}).`;
      leadNarrative = `${dft1Name} commands the ${ctx.activeName} Diploman Football Tally table at ${dft1Pts} points (${dft1Std} STD) on ${dateStr}, maintaining a ${dftMargin12}-point edge over ${dft2Name} (${dft2Pts} DFT) and ${dftMargin13} points over ${dft3Name} (${dft3Pts} DFT).`;
      break;
    }
    case "11": {
      title = `8-League Telemetry: ${ctx.topGlobalDftLeague.dft_leader} (${formatInt(ctx.topGlobalDftLeague.dft_leader_pts)} DFT) & ${dft1Name} Pace Cross-Competition Board`;
      summary = `${ctx.splitLeagues.length} of ${ctx.leagues.length} tracked leagues show split DFT/STD leaders alongside ${ctx.activeName} leader ${dft1Name} (${dft1Pts} DFT).`;
      leadNarrative = `Cross-competition telemetry across all ${ctx.leagues.length} tracked leagues on ${dateStr} highlights ${ctx.topGlobalDftLeague.dft_leader} (${ctx.topGlobalDftLeague.name}, ${formatInt(ctx.topGlobalDftLeague.dft_leader_pts)} DFT pts) as overall DFT high-scorer, while ${dft1Name} leads ${ctx.activeName} on ${dft1Pts} DFT points.`;
      break;
    }
    case "12": {
      title = `Podium Pressure: ${dft1Name} (${dft1Pts} DFT) and ${dft2Name} (${dft2Pts} DFT) Pull Clear in ${ctx.activeName}`;
      summary = `${dft1Name} (${dft1Pts} DFT) and ${dft2Name} (${dft2Pts} DFT) separate from the ${ctx.activeName} chasing pack.`;
      leadNarrative = `Sustained point accumulation by ${dft1Name} (${dft1Pts} DFT) and ${dft2Name} (${dft2Pts} DFT) creates clear separation atop ${ctx.activeName} on ${dateStr}, leaving ${dft3Name} third on ${dft3Pts} DFT points.`;
      break;
    }
    case "13": {
      title = `${dftMargin13}-Point DFT Spread Frames ${ctx.activeName} Top Three Ahead of ${firstFxLabel}`;
      summary = `${dft1Name} (${dft1Pts}), ${dft2Name} (${dft2Pts}), and ${dft3Name} (${dft3Pts}) span ${dftMargin13} DFT points in ${ctx.activeName}.`;
      leadNarrative = `A ${dftMargin13}-point spread separates the top three clubs in ${ctx.activeName} as of ${dateStr}, with ${dft1Name} (${dft1Pts} DFT), ${dft2Name} (${dft2Pts} DFT), and ${dft3Name} (${dft3Pts} DFT) preparing for ${firstFxLabel}.`;
      break;
    }
    case "14": {
      title = `High Weak Points Alert: ${wp1Name} (${wp1Pts} WP) Leads ${ctx.activeName} Table-Inflation Watch`;
      summary = `${wp1Name} (${wp1Pts} WP) and ${wp2Name} (${wp2Pts} WP) register the widest STD-to-DFT gaps in ${ctx.activeName}.`;
      leadNarrative = `Table-inflation telemetry in ${ctx.activeName} on ${dateStr} keeps ${wp1Name} (${wp1Pts} WP) and ${wp2Name} (${wp2Pts} WP) at the top of the Weak Points watch list, contrasting with DFT leader ${dft1Name} (${dft1Pts} DFT, ${dft1Wp} WP).`;
      break;
    }
    case "15": {
      title = `${dft2Name} (${dft2Pts} DFT, ${std1Pts} STD) Balances Dual-Table Title Bid in ${ctx.activeName}`;
      summary = `${dft2Name} holds second in DFT (${dft2Pts} pts) while topping STD (${std1Pts} pts) in ${ctx.activeName}.`;
      leadNarrative = `Dual-table contention defines ${dft2Name}'s campaign in ${ctx.activeName} on ${dateStr}: second in Diploman Football Tally points at ${dft2Pts} DFT, yet first in conventional Standard standings at ${std1Pts} points.`;
      break;
    }
    case "16": {
      title = `Underlying Form Reinforces ${dft1Name}'s ${dft1Pts}-Point ${ctx.activeName} DFT Advantage`;
      summary = `${dft1Name} maintains a ${dftMargin12}-point DFT lead (${dft1Pts} vs. ${dft2Pts}) in ${ctx.activeName}.`;
      leadNarrative = `Underlying match efficiency reinforces ${dft1Name}'s hold on first place in ${ctx.activeName} at ${dft1Pts} DFT points on ${dateStr}, keeping ${dft2Name} (${dft2Pts} DFT) and ${dft3Name} (${dft3Pts} DFT) in pursuit.`;
      break;
    }
    case "17": {
      title = `Matchweek Tempo Shifts Focus to ${firstFxLabel} With ${dft1Name} on ${dft1Pts} DFT Pts`;
      summary = `${ctx.activeName} enters ${firstFxLabel} with ${dft1Name} leading DFT at ${dft1Pts} points.`;
      leadNarrative = `Focus across ${ctx.activeName} turns toward ${firstFxLabel} on ${dateStr}, with ${dft1Name} defending a ${dft1Pts}-point DFT total against ${dft2Name} (${dft2Pts} DFT) and ${dft3Name} (${dft3Pts} DFT).`;
      break;
    }
    case "18": {
      title = `Conversion vs. Margin: ${dft1Name} (${dft1Wp} WP) Outpaces ${wp1Name} (${wp1Pts} WP) in ${ctx.activeName}`;
      summary = `${dft1Name} posts ${dft1Wp} Weak Points at ${dft1Pts} DFT compared with ${wp1Name}'s ${wp1Pts} WP.`;
      leadNarrative = `Comparing Standard points against earned DFT merit in ${ctx.activeName} on ${dateStr} shows ${dft1Name} carrying ${dft1Wp} Weak Points on ${dft1Pts} DFT, whereas ${wp1Name} carries ${wp1Pts} Weak Points.`;
      break;
    }
    case "19": {
      title = `Clinical Output Keeps ${dft1Name} (${dft1Pts} DFT) Clear in ${ctx.activeName} Title Race`;
      summary = `${dft1Name} leads ${ctx.activeName} on ${dft1Pts} DFT points ahead of ${ctx.upcomingCount} remaining fixtures.`;
      leadNarrative = `Sustained clinical output keeps ${dft1Name} atop ${ctx.activeName} at ${dft1Pts} DFT points on ${dateStr}, with ${ctx.upcomingCount} fixtures remaining on the league schedule.`;
      break;
    }
    case "20": {
      title = `Table Drift Tests ${wp1Name} (${wp1Pts} WP) While ${dft1Name} Leads ${ctx.activeName} on ${dft1Pts} DFT`;
      summary = `${wp1Name} carries ${wp1Pts} Weak Points while ${dft1Name} tops ${ctx.activeName} DFT (${dft1Pts} pts).`;
      leadNarrative = `Divergence between conventional results and underlying dominance keeps ${wp1Name} at ${wp1Pts} Weak Points in ${ctx.activeName} on ${dateStr}, while ${dft1Name} leads the DFT standings at ${dft1Pts} points.`;
      break;
    }
    case "21": {
      title = `${dft1Name} Carries ${dft1Pts}-Point DFT Cushion Into Next ${ctx.activeName} Matchweek`;
      summary = `${dft1Name} (${dft1Pts} DFT) holds a ${dftMargin12}-point lead entering the next ${ctx.activeName} round.`;
      leadNarrative = `Rolling telemetry across ${ctx.activeName} on ${dateStr} keeps ${dft1Name} ahead on ${dft1Pts} DFT points, carrying a ${dftMargin12}-point cushion over ${dft2Name} (${dft2Pts} DFT) into the upcoming matchweek.`;
      break;
    }
    case "22": {
      title = `Cross-League Midweek Check: ${ctx.splitLeagues.length} of ${ctx.leagues.length} Competitions Show Split DFT/STD Leaders`;
      summary = `${ctx.splitLeagues.length} tracked leagues feature different DFT and STD leaders, led by ${ctx.activeName} (${dft1Name} vs. ${std1Name}).`;
      leadNarrative = `Cross-league telemetry on ${dateStr} shows ${ctx.splitLeagues.length} of ${ctx.leagues.length} competitions exhibiting split DFT and Standard leaders, highlighted by ${ctx.activeName} where ${dft1Name} (${dft1Pts} DFT) trails ${std1Name} (${std1Pts} STD) on conventional points.`;
      break;
    }
    case "23": {
      title = `Table Benchmark: ${dft1Name} (${dft1Pts} DFT) & ${std1Name} (${std1Pts} STD) Set ${ctx.activeName} Pace`;
      summary = `${dft1Name} (${dft1Pts} DFT) and ${std1Name} (${std1Pts} STD) anchor ${ctx.activeName} standings.`;
      leadNarrative = `Current competition telemetry on ${dateStr} places ${dft1Name} at the ${ctx.activeName} DFT benchmark of ${dft1Pts} points while ${std1Name} leads the Standard table on ${std1Pts} points.`;
      break;
    }
    case "24": {
      title = `${dft1Name} Defends ${dft1Pts}-Point ${ctx.activeName} DFT Summit Against ${dft2Name} (${dft2Pts} Pts)`;
      summary = `${dft1Name} (${dft1Pts} DFT) maintains first place ahead of ${dft2Name} (${dft2Pts} DFT) in ${ctx.activeName}.`;
      leadNarrative = `${dft1Name} extends its hold on first place in the ${ctx.activeName} DFT table at ${dft1Pts} points on ${dateStr}, keeping ${dft2Name} (${dft2Pts} DFT) and ${dft3Name} (${dft3Pts} DFT) in chase.`;
      break;
    }
    case "25": {
      title = `Season Telemetry Synthesis: ${dft1Name} (${dft1Pts} DFT) & ${wp1Name} (${wp1Pts} WP) Define ${ctx.activeName}`;
      summary = `${dft1Name} leads DFT (${dft1Pts} pts) while ${wp1Name} leads Weak Points (${wp1Pts} WP) in ${ctx.activeName}.`;
      leadNarrative = `Season-to-date telemetry across ${ctx.activeName} on ${dateStr} pairs DFT frontrunner ${dft1Name} (${dft1Pts} points) with Weak Points leader ${wp1Name} (${wp1Pts} WP) ahead of ${firstFxLabel}.`;
      break;
    }
    case "26": {
      title = `${dayLabel} Matchday Preview (${ctx.activeName}): ${dft1Name} (${dft1Pts} DFT) & ${std1Name} (${std1Pts} STD) Headline MW${firstFx?.week || ""} Slate`;
      summary = `${dayLabel} preview spotlights ${ctx.activeName} leader ${dft1Name} (${dft1Pts} DFT) and ${firstFxLabel} across 8 tracked leagues.`;
      leadNarrative = `Opening ${dayLabel}'s matchday slate on ${humanDateLabel} (standings baseline ${ctx.effectiveDataDate}), ${ctx.activeName} features DFT leader ${dft1Name} (${dft1Pts} pts) and STD leader ${std1Name} (${std1Pts} pts) as round action begins with ${firstFxLabel}${secondFx && secondFx.id !== firstFx?.id ? ` and ${secondFx.home} vs. ${secondFx.away} (${formatKickoffUtc(secondFx.utcDate)})` : ""}.`;
      break;
    }
    case "27": {
      title = `${dayLabel} Table Extremes (${ctx.activeName}): ${dft1Name} (${dft1Pts} DFT) vs. Relegation-Zone ${dftBot1.club} (${formatInt(dftBot1.dft_pts)} DFT)`;
      summary = `${dayLabel} telemetry contrasts ${ctx.activeName} leader ${dft1Name} (${dft1Pts} DFT) with bottom-three ${dftBot1.club} (${formatInt(dftBot1.dft_pts)} DFT).`;
      leadNarrative = `Mapping full table polarization in ${ctx.activeName} on ${humanDateLabel}, frontrunner ${dft1Name} (${dft1Pts} DFT, ${dft1Std} STD) sits ${Math.max(0, Number(dft1.dft_pts ?? 0) - Number(dftBot1.dft_pts ?? 0))} DFT points clear of bottom-placed ${dftBot1.club} (${formatInt(dftBot1.dft_pts)} DFT), ${dftBot2.club} (${formatInt(dftBot2.dft_pts)} DFT), and ${dftBot3.club} (${formatInt(dftBot3.dft_pts)} DFT).`;
      break;
    }
    case "28": {
      const closingTag = ctx.isWeekend ? "Kick Off Weekend" : "Anchor Midweek Slate";
      title = `${dayLabel} 8-League Dashboard: ${ctx.topGlobalDftLeague.dft_leader} (${formatInt(ctx.topGlobalDftLeague.dft_leader_pts)} DFT) & ${ctx.activeName} ${closingTag}`;
      summary = `${dayLabel} cross-league check pairs ${ctx.topGlobalDftLeague.name} leader ${ctx.topGlobalDftLeague.dft_leader} (${formatInt(ctx.topGlobalDftLeague.dft_leader_pts)} DFT) with ${ctx.activeName} (${dft1Name}, ${dft1Pts} DFT).`;
      leadNarrative = `Tracking all ${ctx.leagues.length} competitions on ${humanDateLabel}, ${ctx.topGlobalDftLeague.dft_leader} (${ctx.topGlobalDftLeague.name}, ${formatInt(ctx.topGlobalDftLeague.dft_leader_pts)} DFT pts) sets the multi-league high mark while ${ctx.activeName} spotlights ${dft1Name} (${dft1Pts} DFT) ahead of ${ctx.upcomingCount} scheduled fixtures.`;
      break;
    }
    case "29": {
      title = `${dayLabel} Matchday Telemetry (${ctx.activeName}): ${dft1Name} (${dft1Pts} DFT) & ${std1Name} (${std1Pts} STD) Anchor ${ctx.isWeekend ? "Weekend" : "Midweek"} Table`;
      summary = `${dayLabel} telemetry tracks ${ctx.activeName} leaders ${dft1Name} (${dft1Pts} DFT) and ${std1Name} (${std1Pts} STD) across ${windowLabel} fixtures.`;
      leadNarrative = `Continuing ${windowLabel} matchday coverage on ${humanDateLabel}, ${ctx.activeName} remains led on Diploman Football Tally points by ${dft1Name} (${dft1Pts} DFT, ${dft1Std} STD) while ${std1Name} holds the Standard table summit on ${std1Pts} points ahead of ${firstFxLabel}.`;
      break;
    }
    case "30": {
      title = `${dayLabel} Weak Points & Divergence Audit (${ctx.activeName}): ${wp1Name} (${wp1Pts} WP) vs. ${wpLowName} (${wpLowPts} WP)`;
      summary = `${dayLabel} Weak Points audit in ${ctx.activeName} contrasts ${wp1Name} (${wp1Pts} WP) with ${wpLowName} (${wpLowPts} WP).`;
      leadNarrative = `Reviewing table divergence across ${ctx.activeName} on ${humanDateLabel}, ${wp1Name} carries ${wp1Pts} Weak Points (${std1Pts} STD vs. ${std1Dft} DFT) while ${wpLowName} maintains minimal variance at ${wpLowPts} Weak Point.`;
      break;
    }
    case "31":
    default: {
      title = `${dayLabel} Pre-Monday Football Benchmark (${ctx.activeName}): ${dft1Name} (${dft1Pts} DFT) & 8-League Standings`;
      summary = `${dayLabel} benchmark summarizes ${ctx.activeName} (${dft1Name} ${dft1Pts} DFT) and all ${ctx.leagues.length} tracked leagues ahead of Monday's wrap-up.`;
      leadNarrative = `Establishing baseline thresholds ahead of Monday's round wrap-up, ${humanDateLabel} telemetry places ${dft1Name} atop ${ctx.activeName} on ${dft1Pts} DFT points (${dftMargin12} pts ahead of ${dft2Name}) across ${ctx.leagues.length} monitored competitions.`;
      break;
    }
  }

  const dftTop3Text = ctx.dftTop3.length
    ? formatList(
        ctx.dftTop3,
        (r, idx) =>
          `${idx + 1}. ${r.club} (${formatInt(r.dft_pts)} DFT, ${formatInt(r.std_pts)} STD, ${formatInt(r.weak_points)} WP)`
      )
    : `${dft1Name} (${dft1Pts} DFT)`;

  const p1 =
    `In ${ctx.activeName} (${ctx.activeCode}) as of ${dateStr} (latest match baseline ${ctx.latestMatchDate}), ` +
    `the Diploman Football Tally podium stands at ${dftTop3Text}. ` +
    (ctx.isLeaderSplit
      ? `By contrast, the conventional Standard table is led by ${std1Name} (${std1Pts} STD vs. ${std1Dft} DFT), creating a ${wp1Pts}-point Weak Points divergence.`
      : `${dft1Name} holds first place across both the DFT and Standard standings.`);

  const wpText = ctx.wpTop3.length
    ? formatList(
        ctx.wpTop3,
        (r) => `${r.club} (${formatInt(r.weak_points)} WP; ${formatInt(r.std_pts)} STD vs. ${formatInt(r.dft_pts)} DFT)`
      )
    : `${wp1Name} (${wp1Pts} WP)`;

  const p2 =
    `On the Weak Points watch list—which measures how far a club's conventional Standard points exceed its underlying DFT merit—the highest readings in ${ctx.activeName} belong to ${wpText}, ` +
    `while ${wpLowName} posts the lowest drift at ${wpLowPts} Weak Point.`;

  const bottomText = ctx.dftBottom3.length
    ? formatList(
        ctx.dftBottom3,
        (r) => `${r.club} (${formatInt(r.dft_pts)} DFT, ${formatInt(r.std_pts)} STD)`
      )
    : `${wpLowName} (${formatInt(ctx.wpLow1.dft_pts)} DFT)`;

  const nextSlateText = ctx.nextFixtures.length
    ? formatList(
        ctx.nextFixtures.slice(0, 4),
        (fx) => `${fx.home} vs. ${fx.away} (${formatKickoffUtc(fx.utcDate)})`
      )
    : `${ctx.activeName} round fixtures`;

  const p3 =
    `At the lower end of the ${ctx.activeName} DFT table sit ${bottomText}. ` +
    `Next on the ${ctx.activeName} schedule (${ctx.upcomingCount} remaining fixtures) are ${nextSlateText}.`;

  const crossLeagueText = ctx.leaguesSortedByDft.length
    ? formatList(
        ctx.leaguesSortedByDft,
        (l) => `${l.code}: ${l.dft_leader} (${formatInt(l.dft_leader_pts)} DFT / ${l.std_leader} ${formatInt(l.std_leader_pts)} STD)`
      )
    : `${ctx.activeCode}: ${dft1Name} (${dft1Pts} DFT)`;

  const p4 =
    `Across all ${ctx.leagues.length} tracked leagues on <a href="${FOOTBALL_SUBDOMAIN_URL}/">Diploman Football Tally</a>, current leaders stand at ${crossLeagueText}. ` +
    `Full DFT vs. Standard tables and live matchweek telemetry are updated continuously on <a href="${FOOTBALL_SUBDOMAIN_URL}/">Diploman Football Tally</a>.`;

  return {
    leagueCode: featuredLeagueCode,
    leagueName: featuredLeagueName,
    club: featuredClub,
    effectiveDataDate: ctx.effectiveDataDate,
    title,
    summary,
    leadNarrative,
    storyBody: [p1, p2, p3, p4],
    labels: [
      "News Report",
      "Diploman Times",
      verticalTag,
      ctx.activeName,
      featuredClub,
      `Angle ${ctx.angleId}`
    ],
    featuredImage: resolveFootballFeaturedImage({
      selection,
      metrics,
      leagueCode: featuredLeagueCode,
      leagueName: featuredLeagueName,
      club: featuredClub,
      angleId: ctx.angleId,
      dateStr,
      targetUrl: FOOTBALL_SUBDOMAIN_URL,
      slotType: "main",
      chartMode,
      chartBars
    })
  };
}

function queueScoredBrief({ vertical = "footballtally", selectionPath, metricsPath, queuePath, subdomainQueuePath }) {
  const activeVertical = vertical || "footballtally";
  const selection = loadJson(selectionPath, null);
  if (!selection) {
    throw new Error(`Missing angle selection file at: ${selectionPath}`);
  }
  const metrics = loadJson(metricsPath, {});
  const existingQueue = loadJson(queuePath, { newsReports: [] });
  const resolvedQueueDir = path.dirname(path.resolve(queuePath));
  const resolvedSubdomainQueuePath =
    subdomainQueuePath || path.join(resolvedQueueDir, "subdomain-queue.json");
  const existingSubdomainQueue = loadJson(resolvedSubdomainQueuePath, { newsReports: [] });

  const nowIso = new Date().toISOString();
  const todayUtc = nowIso.slice(0, 10);

  const sched = getVerticalSchedule(activeVertical);
  const prefix = sched.prefix;
  const subPrefix = sched.subdomainPrefix;
  const runDate = normalizeUtcDate(selection.run_date_utc || metrics.run_date_utc, todayUtc);
  const angleId = String(selection.selected_angle_id || "01").padStart(2, "0");
  const dailySlotId = `${prefix}-${runDate}`;
  const subDailySlotId = `${subPrefix}-${runDate}`;

  const rawList = Array.isArray(existingQueue)
    ? existingQueue
    : Array.isArray(existingQueue.newsReports)
    ? existingQueue.newsReports
    : Array.isArray(existingQueue.items)
    ? existingQueue.items
    : [];

  const existingList = promoteDueScheduledItems(rawList, nowIso, false);

  const writeQueue = (reports) => {
    const sortedReports = sortAndDedupeQueueChronologically(reports);
    if (existingQueue && typeof existingQueue === "object" && !Array.isArray(existingQueue)) {
      saveJson(queuePath, { ...existingQueue, updated_at_utc: nowIso, newsReports: sortedReports });
    } else {
      saveJson(queuePath, { updated_at_utc: nowIso, newsReports: sortedReports });
    }
    return sortedReports;
  };

  // --- 1. Queue Subdomain Dispatch (footballtally.diplomantimes.com) ---
  const rawSubList = Array.isArray(existingSubdomainQueue)
    ? existingSubdomainQueue
    : Array.isArray(existingSubdomainQueue.newsReports)
    ? existingSubdomainQueue.newsReports
    : Array.isArray(existingSubdomainQueue.items)
    ? existingSubdomainQueue.items
    : [];

  const existingSubList = promoteDueScheduledItems(rawSubList, nowIso, true);
  const subAlreadyPublished = existingSubList.find(
    (item) =>
      item &&
      String(item.vertical || "").toLowerCase() === activeVertical &&
      item.published === true &&
      (item.id === subDailySlotId ||
        String(item.id || "").startsWith(`${subDailySlotId}-`) ||
        item.run_date_utc === runDate ||
        item.published_utc_date === runDate)
  );

  const writeSubdomainQueue = (reports) => {
    const sortedReports = sortAndDedupeQueueChronologically(reports);
    if (existingSubdomainQueue && typeof existingSubdomainQueue === "object" && !Array.isArray(existingSubdomainQueue)) {
      saveJson(resolvedSubdomainQueuePath, { ...existingSubdomainQueue, updated_at_utc: nowIso, newsReports: sortedReports });
    } else {
      saveJson(resolvedSubdomainQueuePath, { updated_at_utc: nowIso, newsReports: sortedReports });
    }
    return sortedReports;
  };

  let subdomainEntry = null;
  if (subAlreadyPublished) {
    writeSubdomainQueue(existingSubList);
  } else {
    const previousSubEntry =
      existingSubList
        .filter(
          (item) =>
            item &&
            String(item.vertical || "").toLowerCase() === activeVertical &&
            normalizeUtcDate(item.run_date_utc, "") < runDate
        )
        .sort((a, b) =>
          String(b.run_date_utc || "").localeCompare(String(a.run_date_utc || ""))
        )[0] || null;

    const subDraft = buildFootballSubdomainDispatch(
      { ...selection, run_date_utc: runDate },
      metrics,
      runDate,
      previousSubEntry
    );
    const subScheduleMeta = resolveScheduleFields(runDate, activeVertical, nowIso, true);
    const subSocialExcerpt = buildSocialExcerpt({
      vertical: activeVertical,
      title: subDraft.title,
      summary: subDraft.summary,
      url: FOOTBALL_SUBDOMAIN_URL
    });

    subdomainEntry = {
      type: "subdomain_dispatch",
      id: subDailySlotId,
      run_date_utc: subScheduleMeta.run_date_utc,
      effective_data_date: subDraft.effectiveDataDate,
      cadence_mode: selection.cadence_mode || metrics.cadence_mode || "active_matchday_telemetry",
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
      title: subDraft.title,
      summary: subDraft.summary,
      social_excerpt: subSocialExcerpt,
      labels: subDraft.labels,
      featured_image: subDraft.featuredImage,
      lead_narrative: subDraft.leadNarrative,
      story_body: subDraft.storyBody,
      table_html: subDraft.tableHtml
    };

    const filteredSubList = existingSubList.filter((item) => {
      if (!item) return false;
      const sameVertical = String(item.vertical || "").toLowerCase() === activeVertical;
      const sameDate =
        item.id === subDailySlotId ||
        String(item.id || "").startsWith(`${subDailySlotId}-`) ||
        item.run_date_utc === runDate;
      return !(sameVertical && sameDate && !item.published);
    });

    writeSubdomainQueue([subdomainEntry, ...filteredSubList]);
  }

  // --- 2. Queue Main Hub Brief (www.diplomantimes.com) ---
  const alreadyPublishedForDate = existingList.find(
    (item) =>
      item &&
      String(item.vertical || "").toLowerCase() === activeVertical &&
      item.published === true &&
      (item.id === dailySlotId ||
        String(item.id || "").startsWith(`${dailySlotId}-`) ||
        item.run_date_utc === runDate ||
        item.published_utc_date === runDate)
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

  const draft = buildFootballDraft({ ...selection, run_date_utc: runDate }, metrics, runDate);
  const socialExcerpt = buildSocialExcerpt({
    vertical: activeVertical,
    title: draft.title,
    summary: draft.summary,
    url: DIPLOMAN_TIMES_URL
  });

  const scheduleMeta = resolveScheduleFields(runDate, activeVertical, nowIso, false);

  const entry = {
    type: "scored_brief",
    id: dailySlotId,
    run_date_utc: scheduleMeta.run_date_utc,
    effective_data_date: draft.effectiveDataDate,
    cadence_mode: selection.cadence_mode || metrics.cadence_mode || "active_matchday_telemetry",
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
    source_domain: selection.domain || DIPLOMAN_TIMES_URL,
    angle_id: angleId,
    angle_name: selection.angle_name || "",
    angle_family: selection.family || "general",
    opening_class: selection.opening_class || "entity_first",
    headline_skeleton: selection.headline_skeleton || "",
    lede_rule: selection.lede_rule || "",
    title: draft.title,
    summary: draft.summary,
    social_excerpt: socialExcerpt,
    labels: draft.labels,
    featured_image: draft.featuredImage,
    lead_narrative: draft.leadNarrative,
    story_body: draft.storyBody
  };

  const filteredList = existingList.filter((item) => {
    if (!item) return false;
    const sameVertical = String(item.vertical || "").toLowerCase() === activeVertical;
    const sameDate =
      item.id === dailySlotId ||
      String(item.id || "").startsWith(`${dailySlotId}-`) ||
      item.run_date_utc === runDate;
    return !(sameVertical && sameDate && !item.published);
  });

  const updatedReports = [entry, ...filteredList];
  writeQueue(updatedReports);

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
  extractFootballContext,
  resolveFootballFeaturedImage
};
