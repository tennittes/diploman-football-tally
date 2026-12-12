// scripts/queue_scored_brief.js — Generates Dynamic, Boilerplate-Free Football Tally Briefs Into news-queue.json & subdomain-queue.json
const fs = require("fs");
const path = require("path");
const { Resvg } = require("@resvg/resvg-js");

const DIPLOMAN_TIMES_URL = "https://www.diplomantimes.com";
const FOOTBALL_SUBDOMAIN_URL = "https://footballtally.diplomantimes.com";
const FOOTBALL_REPO_RAW_BASE = "https://raw.githubusercontent.com/tennittes/diploman-football-tally/main";
const FOOTBALL_FALLBACK_BANNER =
  "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEiEjynaVCtt3sYwWSMmZt6p3IJG5W9t1DwrfmFCawdojeihYVuNN75wZymwVLZ_fx6Ampvi6r7j1xQ1IhAkOcdfl4BrGf6Bs6xi_hkvmR6nHQXbr7KQyHbooyUOXqNW_TrZZiAkz5iSFglPx0irzR23AoBeG0Ren9o1ZV9GlRTNSYJqRcvaBHom2hXhvTM/s1080/Diploman%20Football%20Stats%20Logo.png";

const CARD_WIDTH = 1200;
const CARD_HEIGHT = 600;

const LEAGUE_PAGE_PATHS = {
  PL: "/p/premier-league-diploman-football-tally.html",
  LL: "/p/la-liga-diploman-football-tally.html",
  SA: "/p/serie-a-diploman-football-tally.html",
  BL: "/p/bundesliga-diploman-football-tally.html",
  L1: "/p/ligue-1-diploman-football-tally.html",
  ED: "/p/eredivisie-diploman-football-tally.html",
  PPL: "/p/primeira-liga-diploman-football-tally.html",
  BSA: "/p/brasileirao-diploman-football-tally.html"
};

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

const SOCIAL_EXCERPT_CTA = {
  governancescore: "Read the full 37-jurisdiction brief:",
  policingintel: "Read the full 37-jurisdiction brief:",
  footballtally: "Read the full multi-league telemetry brief:"
};

function buildSocialExcerpt({ vertical, title, summary, url }) {
  const cleanTitle = String(title || "").trim();
  const cleanSummary = String(summary || "").trim();
  const targetUrl = String(url || DIPLOMAN_TIMES_URL).trim();
  const cta = SOCIAL_EXCERPT_CTA[vertical] || "Read the full multi-league telemetry brief:";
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

function formatDelta(val) {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) return "0";
  if (n > 0) return `+${n}`;
  return `${n}`;
}

function formatNum(val, decimals = 1) {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) return (0).toFixed(decimals);
  return n.toFixed(decimals);
}

function formatList(items, formatter, conjunction = "and") {
  const list = Array.isArray(items) ? items.filter(Boolean) : [];
  if (list.length === 0) return "";
  const formatted = list.map((item, idx) => formatter(item, idx));
  if (formatted.length === 1) return formatted[0];
  if (formatted.length === 2) return `${formatted[0]} ${conjunction} ${formatted[1]}`;
  return `${formatted.slice(0, -1).join(", ")}, ${conjunction} ${formatted[formatted.length - 1]}`;
}

function pickCardVariantIndex(dateStr, angleId) {
  const dayNum = Number(String(dateStr || "").replace(/-/g, ""));
  const angleNum = Number(angleId || 1);
  if (Number.isFinite(dayNum) && dayNum > 0) {
    return (dayNum + (Number.isFinite(angleNum) ? angleNum : 0)) % 5;
  }
  return (Number.isFinite(angleNum) ? angleNum : 0) % 5;
}

function normalizeUtcDate(dateStr, fallbackDate) {
  const raw = String(dateStr || "").trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  return fallbackDate;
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

/* ===========================
   SVG-FIRST -> @resvg/resvg-js 1200x600 PNG RENDERER
   =========================== */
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

function wrapSvgLines(text, maxCharsPerLine = 66, maxLines = 2) {
  const words = String(text ?? "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [""];
  const lines = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines) break;
    }
  }
  if (lines.length < maxLines && current) {
    lines.push(current);
  }
  if (lines.length === maxLines) {
    const usedWords = lines.join(" ").split(/\s+/).filter(Boolean).length;
    if (usedWords < words.length) {
      let last = lines[maxLines - 1];
      while (last.length > 3 && last.length + 3 > maxCharsPerLine) {
        last = last.slice(0, -1).trimEnd();
      }
      lines[maxLines - 1] = `${last}...`;
    }
  }
  return lines;
}

function buildFootballTelemetryCardSvg({
  dateStr,
  angleId,
  leagueName,
  leagueCode,
  focusTag,
  headline,
  rows
}) {
  const safeRows = (Array.isArray(rows) ? rows : []).slice(0, 5);
  const variant = pickCardVariantIndex(dateStr, angleId);
  const fontStack = "Inter, 'DejaVu Sans', 'Liberation Sans', Arial, sans-serif";

  const accentPalette = ["#0EA5E9", "#0284C7", "#10B981", "#2563EB", "#0EA5E9"];
  const accentColor = accentPalette[variant] || "#0EA5E9";

  const cleanLeagueName = String(leagueName || "PREMIER LEAGUE").toUpperCase();
  const cleanLeagueCode = String(leagueCode || "PL").toUpperCase();
  const leagueBadgeText = `${cleanLeagueName} (${cleanLeagueCode})`;
  const maxBadgeWidth = 560;
  const leagueBadgeWidth = Math.min(maxBadgeWidth, Math.max(220, leagueBadgeText.length * 8.5 + 36));
  const leagueBadgeFontSize = leagueBadgeWidth >= maxBadgeWidth ? 11.5 : 13;
  const leagueBadgeCenterX = 338 + leagueBadgeWidth / 2;

  const headlineLines = wrapSvgLines(headline, 66, 2);
  const headlineFontSize = headlineLines.length > 1 ? 24 : 27;
  const headlineYStart = headlineLines.length > 1 ? 114 : 122;
  const headlineTspans = headlineLines
    .map(
      (line, idx) =>
        `<tspan x="56" dy="${idx === 0 ? 0 : 30}">${escapeXml(line)}</tspan>`
    )
    .join("");

  const headerSvg = `
    <defs>
      <linearGradient id="bgGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0B132B"/>
        <stop offset="100%" stop-color="#111D4A"/>
      </linearGradient>
    </defs>
    <rect x="0" y="0" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" rx="14" fill="url(#bgGrad)"/>
    <rect x="0" y="0" width="${CARD_WIDTH}" height="6" fill="${accentColor}"/>

    <rect x="56" y="24" width="268" height="30" rx="6" fill="#0EA5E9"/>
    <text x="190" y="44" fill="#FFFFFF" font-family="${fontStack}" font-size="13" font-weight="700" letter-spacing="0.8" text-anchor="middle">DIPLOMAN FOOTBALL TALLY</text>

    <rect x="338" y="24" width="${leagueBadgeWidth}" height="30" rx="6" fill="#16224A" stroke="#3B82F6" stroke-width="1.2"/>
    <text x="${leagueBadgeCenterX}" y="44" fill="#93C5FD" font-family="${fontStack}" font-size="${leagueBadgeFontSize}" font-weight="700" letter-spacing="0.5" text-anchor="middle">${escapeXml(leagueBadgeText)}</text>

    <text x="1144" y="44" fill="#94A3B8" font-family="${fontStack}" font-size="13" font-weight="600" text-anchor="end">${escapeXml(dateStr)} UTC</text>

    <text x="56" y="84" fill="#60A5FA" font-family="${fontStack}" font-size="13" font-weight="700" letter-spacing="1.1">${escapeXml(String(focusTag || "").toUpperCase())}</text>
    <text x="56" y="${headlineYStart}" fill="#FFFFFF" font-family="${fontStack}" font-size="${headlineFontSize}" font-weight="700">${headlineTspans}</text>
  `;

  const footerSvg = `
    <line x1="56" y1="548" x2="1144" y2="548" stroke="#1E293B" stroke-width="1.5"/>
    <text x="56" y="573" fill="#64748B" font-family="${fontStack}" font-size="12" font-weight="600" letter-spacing="0.6">PROPRIETARY TWO-HALF TELEMETRY  •  FOOTBALLTALLY.DIPLOMANTIMES.COM</text>
    <text x="1144" y="573" fill="#64748B" font-family="${fontStack}" font-size="12" font-weight="600" text-anchor="end">DFT = Two-Half Pts  |  STD = Full-Time Pts  |  WP = STD - DFT</text>
  `;

  const maxPts = Math.max(
    20,
    ...safeRows.map((r) => Math.max(Number(r.dft_pts || 0), Number(r.std_pts || 0)))
  );
  const barMaxWidth = 490;
  const startY = headlineLines.length > 1 ? 186 : 176;
  const rowPitch = headlineLines.length > 1 ? 70 : 72;

  const legendSvg = `
    <rect x="56" y="${startY - 26}" width="14" height="14" rx="3" fill="#2563EB"/>
    <text x="78" y="${startY - 14}" fill="#CBD5E1" font-family="${fontStack}" font-size="13" font-weight="600">DFT (Two-Half Points)</text>
    <rect x="255" y="${startY - 26}" width="14" height="14" rx="3" fill="#10B981"/>
    <text x="277" y="${startY - 14}" fill="#CBD5E1" font-family="${fontStack}" font-size="13" font-weight="600">STD (Full-Time Points)</text>
  `;

  const rowsSvg = safeRows
    .map((r, i) => {
      const y = startY + i * rowPitch;
      const dft = Number(r.dft_pts || 0);
      const std = Number(r.std_pts || 0);
      const wpNum = Number(r.weak_points ?? std - dft);
      const wp = formatDelta(wpNum);
      const dftW = Math.max(12, Math.round((dft / maxPts) * barMaxWidth));
      const stdW = Math.max(12, Math.round((std / maxPts) * barMaxWidth));
      const wpBorder = wpNum >= 0 ? "#10B981" : "#F59E0B";

      return `
        <rect x="56" y="${y}" width="1088" height="60" rx="8" fill="#162038" stroke="#263554" stroke-width="1.2"/>
        <text x="80" y="${y + 36}" fill="#60A5FA" font-family="${fontStack}" font-size="14" font-weight="700">#${i + 1}</text>
        <text x="118" y="${y + 37}" fill="#F8FAFC" font-family="${fontStack}" font-size="18" font-weight="700">${escapeXml(r.club)}</text>

        <rect x="355" y="${y + 12}" width="${dftW}" height="14" rx="4" fill="#2563EB"/>
        <text x="${365 + dftW}" y="${y + 24}" fill="#93C5FD" font-family="${fontStack}" font-size="13" font-weight="700">${dft} DFT</text>

        <rect x="355" y="${y + 34}" width="${stdW}" height="14" rx="4" fill="#10B981"/>
        <text x="${365 + stdW}" y="${y + 46}" fill="#6EE7B7" font-family="${fontStack}" font-size="13" font-weight="700">${std} STD</text>

        <rect x="1020" y="${y + 13}" width="106" height="34" rx="6" fill="#0B132B" stroke="${wpBorder}" stroke-width="1.4"/>
        <text x="1073" y="${y + 35}" fill="#F8FAFC" font-family="${fontStack}" font-size="14" font-weight="700" text-anchor="middle">${escapeXml(wp)} WP</text>
      `;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}">
  ${headerSvg}
  ${legendSvg}
  ${rowsSvg}
  ${footerSvg}
</svg>`;
}

function generateFootballTelemetryCardPng(params) {
  const svg = buildFootballTelemetryCardSvg(params);
  const resvg = new Resvg(svg, {
    fitTo: { mode: "width", value: CARD_WIDTH },
    font: { loadSystemFonts: true }
  });
  return resvg.render().asPng();
}

function formatNextFixture(fx) {
  if (!fx) return "";
  if (typeof fx === "string") return fx.trim();
  if (typeof fx === "object") {
    if (fx.fixture) return String(fx.fixture).trim();
    if (fx.match) return String(fx.match).trim();
    const home = fx.home || fx.home_team || fx.homeTeam || "";
    const away = fx.away || fx.away_team || fx.awayTeam || "";
    if (home && away) return `${home} vs. ${away}`;
  }
  return "";
}

function getNextFixtureDate(lg) {
  if (!lg) return "";
  if (lg.next_fixture && typeof lg.next_fixture === "object" && lg.next_fixture.date) {
    return String(lg.next_fixture.date).trim();
  }
  return String(lg.next_fixture_date || "").trim();
}

function buildSubdomainStandingsTableHtml(leagues, dateStr) {
  const list = Array.isArray(leagues) ? leagues : [];
  if (!list.length) return "";

  const rowsHtml = list
    .map((lg) => {
      const code = escapeXml(lg.code || "");
      const name = escapeXml(lg.name || "");
      const pagePath = LEAGUE_PAGE_PATHS[lg.code] || "/";
      const leagueLink = `<a href="${FOOTBALL_SUBDOMAIN_URL}${pagePath}" style="color: #0284c7; font-weight: 700; text-decoration: none;">${name} (${code})</a>`;
      const dftLeader = `${escapeXml(lg.dft_leader || "—")} (${Number(lg.dft_leader_pts ?? 0)} pts)`;
      const stdLeader = `${escapeXml(lg.std_leader || "—")} (${Number(lg.std_leader_pts ?? 0)} pts)`;
      const wpLeader = `${escapeXml(lg.top_weak_points_club || "—")} (${formatDelta(lg.top_weak_points ?? 0)} WP)`;
      const fixtureLabel = formatNextFixture(lg.next_fixture);
      const fixtureDate = getNextFixtureDate(lg) || "TBD";
      const nextFix = fixtureLabel
        ? `${escapeXml(fixtureLabel)} (${escapeXml(fixtureDate)})`
        : "Fixtures updating";

      return `
        <tr style="border-bottom: 1px solid #e2e8f0;">
          <td style="padding: 10px 12px; font-size: 13px;">${leagueLink}</td>
          <td style="padding: 10px 12px; font-size: 13px; color: #0f172a; font-weight: 600;">${dftLeader}</td>
          <td style="padding: 10px 12px; font-size: 13px; color: #334155;">${stdLeader}</td>
          <td style="padding: 10px 12px; font-size: 13px; color: #0369a1; font-weight: 600;">${wpLeader}</td>
          <td style="padding: 10px 12px; font-size: 12px; color: #475569;">${nextFix}</td>
        </tr>
      `;
    })
    .join("");

  return `
    <div style="margin: 24px 0; overflow-x: auto; border: 1px solid #cbd5e1; border-radius: 8px; background: #ffffff;">
      <div style="background: #0b132b; color: #ffffff; padding: 12px 14px; font-size: 13px; font-weight: 700; letter-spacing: 0.4px;">
        FOOTBALL TALLY MULTI-LEAGUE CHART & FIXTURE SHEET (${escapeXml(dateStr)} UTC)
      </div>
      <table style="width: 100%; border-collapse: collapse; text-align: left; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
        <thead>
          <tr style="background: #f1f5f9; border-bottom: 2px solid #cbd5e1; color: #1e293b; font-size: 11.5px; text-transform: uppercase;">
            <th style="padding: 10px 12px;">Competition</th>
            <th style="padding: 10px 12px;">DFT Two-Half Leader</th>
            <th style="padding: 10px 12px;">STD Full-Time Leader</th>
            <th style="padding: 10px 12px;">Top Weak Points (WP)</th>
            <th style="padding: 10px 12px;">Next Scheduled Fixture</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
      <div style="padding: 10px 14px; background: #f8fafc; border-top: 1px solid #e2e8f0; font-size: 12px; color: #475569;">
        Explore full club-by-club tables on <a href="${FOOTBALL_SUBDOMAIN_URL}/p/results-and-fixtures-diploman-football-tally.html" style="color: #0284c7; font-weight: 600;">Football Tally Fixtures & Results</a> or review our <a href="${FOOTBALL_SUBDOMAIN_URL}/p/data-methodology.html" style="color: #0284c7; font-weight: 600;">Two-Half (DFT) Scoring Methodology</a>.
      </div>
    </div>
  `.trim();
}

function buildFootballSubdomainDispatch(selection, metrics, dateStr, repoRoot) {
  const angleId = String(selection.selected_angle_id || "01").padStart(2, "0");
  const effectiveDataDate = normalizeUtcDate(
    selection.effective_data_date || metrics.effective_data_date || metrics.latest_match_date_utc || dateStr,
    dateStr
  );
  const isCarryover = effectiveDataDate !== dateStr;
  const dataRefPhrase = isCarryover
    ? `${dateStr} (latest matchday ${effectiveDataDate})`
    : dateStr;

  const activeCode = metrics.active_league_code || "PL";
  const allLeagues = Array.isArray(metrics.leagues) ? metrics.leagues : [];
  const secondaryPool = allLeagues.filter((l) => l.code !== activeCode);

  const daySeed = String(dateStr || "")
    .split("")
    .reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, Number(angleId) || 7);

  // Pick a different primary spotlight league from the main www.diplomantimes.com brief
  const spotlightLeague =
    secondaryPool.length > 0
      ? secondaryPool[daySeed % secondaryPool.length]
      : allLeagues[0] || {
          code: activeCode,
          name: metrics.active_league_name || "Premier League",
          dft_leader: metrics.top_primary_entity || "Leader",
          dft_leader_pts: metrics.top_primary_score ?? 0,
          std_leader: metrics.top_primary_entity || "Leader",
          std_leader_pts: metrics.top_primary_score ?? 0,
          top_weak_points_club: "Leader",
          top_weak_points: 0,
          lowest_weak_points_club: "Leader",
          lowest_weak_points: 0,
          upcoming_fixture_count: 0,
          next_fixture: null,
          next_fixture_date: null
        };

  const spotName = spotlightLeague.name || "Premier League";
  const spotCode = spotlightLeague.code || "PL";
  const spotPageUrl = `${FOOTBALL_SUBDOMAIN_URL}${LEAGUE_PAGE_PATHS[spotCode] || "/"}`;
  const fixturesPageUrl = `${FOOTBALL_SUBDOMAIN_URL}/p/results-and-fixtures-diploman-football-tally.html`;
  const wpDelta = formatDelta(spotlightLeague.top_weak_points ?? 0);
  const lowWpDelta = formatDelta(spotlightLeague.lowest_weak_points ?? 0);
  const spotFixtureLabel = formatNextFixture(spotlightLeague.next_fixture);
  const spotFixtureDate = getNextFixtureDate(spotlightLeague) || "upcoming";

  const modeSelector = daySeed % 3;
  let title;
  let summary;
  let leadNarrative;
  let focusTag;

  if (modeSelector === 0) {
    focusTag = "Subdomain Telemetry • Fixtures & Table Sheet";
    title = `Football Tally Chart: ${spotName} (${spotlightLeague.dft_leader} ${spotlightLeague.dft_leader_pts} DFT) & 8-League Fixtures Sheet`;
    summary = `Multi-league Football Tally chart and upcoming fixtures slate led by ${spotlightLeague.dft_leader} (${spotlightLeague.dft_leader_pts} DFT) in ${spotName} on ${dataRefPhrase}.`;
    leadNarrative = `Updated on ${dataRefPhrase}, the <a href="${FOOTBALL_SUBDOMAIN_URL}/">Football Tally</a> multi-league telemetry sheet spotlights ${spotName} (${spotCode}), where ${spotlightLeague.dft_leader} holds ${spotlightLeague.dft_leader_pts} two-half DFT points ahead of full-time pace-setter ${spotlightLeague.std_leader} (${spotlightLeague.std_leader_pts} STD points), alongside ${Number(spotlightLeague.upcoming_fixture_count ?? 0)} scheduled fixtures on the <a href="${fixturesPageUrl}">Football Tally Fixtures</a> tracker.`;
  } else if (modeSelector === 1) {
    focusTag = "Subdomain Telemetry • Cross-League Weak Points Audit";
    title = `Football Score Tally: ${spotlightLeague.top_weak_points_club} (${wpDelta} WP) Tops ${spotName} Half-Conversion Index`;
    summary = `Cross-league Football Score Tally audit tracks ${spotlightLeague.top_weak_points_club} (${wpDelta} WP) in ${spotName} and full-time vs. two-half splits across 8 leagues.`;
    leadNarrative = `Tracking half-by-half conversion across all eight tracked competitions on ${dataRefPhrase}, <a href="${spotPageUrl}">${spotName} Football Tally</a> records ${spotlightLeague.top_weak_points_club} at ${wpDelta} Weak Points (WP = STD minus DFT), contrasting with tight-margin alignment from ${spotlightLeague.lowest_weak_points_club} (${lowWpDelta} WP) while ${spotlightLeague.dft_leader} leads two-half points on ${spotlightLeague.dft_leader_pts} DFT.`;
  } else {
    focusTag = "Subdomain Telemetry • Matchday Slate & Standings";
    title = `Football Tally Today: ${spotName} Standings Split & Next Fixtures Around ${spotlightLeague.dft_leader}`;
    summary = `Today's Football Tally dispatch breaks down ${spotName} standings (${spotlightLeague.dft_leader} ${spotlightLeague.dft_leader_pts} DFT) and upcoming matchday fixtures on ${dataRefPhrase}.`;
    leadNarrative = `Today's <a href="${FOOTBALL_SUBDOMAIN_URL}/">Football Tally</a> dispatch examines <a href="${spotPageUrl}">${spotName} (${spotCode})</a> ahead of ${spotFixtureLabel ? `${spotFixtureLabel} (${spotFixtureDate})` : "the next matchday cycle"}, comparing ${spotlightLeague.dft_leader}'s ${spotlightLeague.dft_leader_pts} two-half points against ${spotlightLeague.std_leader}'s ${spotlightLeague.std_leader_pts} standard full-time points as of ${dataRefPhrase}.`;
  }

  const subP1 =
    `Within the <a href="${spotPageUrl}">${spotName} Football Tally</a> table as of ${dataRefPhrase}, ` +
    `${spotlightLeague.dft_leader} sets the two-half benchmark at ${spotlightLeague.dft_leader_pts} DFT points, while ${spotlightLeague.std_leader} anchors the conventional full-time table with ${spotlightLeague.std_leader_pts} STD points. ` +
    `Measuring the gap between single-half surges and full-time outcomes, ${spotlightLeague.top_weak_points_club} carries a ${wpDelta} Weak Points differential, whereas ${spotlightLeague.lowest_weak_points_club} posts ${lowWpDelta} WP.`;

  const upcomingLeagues = allLeagues.filter((l) => formatNextFixture(l.next_fixture));
  const fixturesSummaryText = upcomingLeagues.length
    ? formatList(
        upcomingLeagues.slice(0, 6),
        (l) => `${l.name}: ${formatNextFixture(l.next_fixture)} (${getNextFixtureDate(l) || "scheduled"})`
      )
    : "";

  const subP2 = fixturesSummaryText
    ? `On the <a href="${fixturesPageUrl}">Football Tally Fixtures</a> schedule across Europe and South America, upcoming key pairings include ${fixturesSummaryText}. Each completed fixture is automatically parsed into first-half and second-half point tallies before updating the live league charts.`
    : `All eight tracked domestic leagues continue updating automatically on <a href="${fixturesPageUrl}">Football Tally Fixtures & Results</a> as match outcomes finalize in UTC.`;

  const chartRows = allLeagues.slice(0, 5).map((l) => ({
    club: `${l.dft_leader} (${l.code})`,
    dft_pts: Number(l.dft_leader_pts ?? 0),
    std_pts: Number(l.std_leader_pts ?? 0),
    weak_points: Number(l.top_weak_points ?? 0)
  }));

  let imageSrc = FOOTBALL_FALLBACK_BANNER;
  try {
    const relCardPath = path.posix.join("assets", "cards", `ftb-sub-${dateStr}.png`);
    const absCardPath = path.join(repoRoot || ".", "assets", "cards", `ftb-sub-${dateStr}.png`);
    const pngBuffer = generateFootballTelemetryCardPng({
      dateStr,
      angleId: Number(angleId) + 3,
      leagueName: `${spotName} & 8-League Chart`,
      leagueCode: spotCode,
      focusTag,
      headline: title,
      rows: chartRows
    });
    fs.mkdirSync(path.dirname(absCardPath), { recursive: true });
    fs.writeFileSync(absCardPath, pngBuffer);
    imageSrc = `${FOOTBALL_REPO_RAW_BASE}/${relCardPath}`;
  } catch (err) {
    console.warn(`Warning: Could not write Football subdomain PNG card: ${err.message}`);
  }

  const tableHtml = buildSubdomainStandingsTableHtml(allLeagues, effectiveDataDate);

  return {
    effectiveDataDate,
    title,
    summary,
    leadNarrative,
    storyBody: [subP1, subP2],
    tableHtml,
    labels: [
      "Football Tally",
      "Diploman Football Tally",
      spotName,
      spotCode,
      "Fixtures and Standings"
    ],
    featuredImage: {
      src: imageSrc,
      alt: `${spotName} Football Tally Chart & Fixtures — ${dateStr}`,
      target_url: FOOTBALL_SUBDOMAIN_URL
    }
  };
}

function buildFootballWeekendDraft(angleId, ctx) {
  const {
    dataRefPhrase,
    topEntity,
    topScore,
    leagueName,
    leagueCode,
    runnerUp,
    thirdClub,
    tailClub,
    secondTailClub,
    stdLeader,
    topWpClub,
    lowestWpClub,
    otherLeagues,
    dftTop3,
    dftBottom3,
    wpTop3,
    gapTop2,
    gapTop3
  } = ctx;

  const secondLeague = otherLeagues[0] || null;
  const wpVal = formatDelta(topWpClub?.weak_points ?? 0);
  const lowWpVal = formatDelta(lowestWpClub?.weak_points ?? 0);

  switch (angleId) {
    case "26":
      return {
        focusTag: "Weekend Fixture Slate & Summit Stakes",
        title: `Weekend ${leagueName} DFT Watch: ${topEntity} (${topScore} Pts) Leads ${runnerUp.club} Into Matchday`,
        summary: `${topEntity} (${topScore} pts) carries a ${gapTop2}-point two-half lead over ${runnerUp.club} into the weekend ${leagueName} slate.`,
        leadNarrative: `Entering the weekend fixture slate in the ${leagueName} (${leagueCode}) as of ${dataRefPhrase}, ${topEntity} sets the two-half benchmark at ${topScore} DFT points, staying ${gapTop2} points ahead of ${runnerUp.club} (${runnerUp.dft_pts} pts) while ${stdLeader.club} leads the standard table on ${stdLeader.std_pts} points.`,
        chartRows: dftTop3.concat(dftBottom3.slice(0, 2))
      };
    case "27":
      return {
        focusTag: "Saturday Half-Split Momentum",
        title: `Saturday Telemetry: ${topEntity} (${topScore} DFT) and ${stdLeader.club} (${stdLeader.std_pts} STD) Pace ${leagueName}`,
        summary: `Saturday standings check shows ${topEntity} leading ${leagueName} DFT (${topScore} pts) while ${stdLeader.club} anchors STD (${stdLeader.std_pts} pts).`,
        leadNarrative: `Saturday standings telemetry in the ${leagueName} (${leagueCode}) on ${dataRefPhrase} highlights ${topEntity} at the summit of the two-half table (${topScore} DFT pts) ahead of ${runnerUp.club} (${runnerUp.dft_pts} pts), contrasting with ${stdLeader.club}'s ${stdLeader.std_pts}-point full-time pace.`,
        chartRows: dftTop3.concat(dftBottom3.slice(0, 2))
      };
    case "28":
      return {
        focusTag: "Weekend Weak Points & Conversion Audit",
        title: `Weekend Conversion Audit: ${topWpClub.club} (${wpVal} WP) vs. ${lowestWpClub.club} (${lowWpVal} WP) in ${leagueName}`,
        summary: `${topWpClub.club} posts ${wpVal} WP while ${lowestWpClub.club} logs ${lowWpVal} WP in the ${leagueName} standings as of ${dataRefPhrase}.`,
        leadNarrative: `Weekend half-conversion auditing in the ${leagueName} (${leagueCode}) on ${dataRefPhrase} contrasts ${topWpClub.club}'s ${wpVal} Weak Points differential against ${lowestWpClub.club}'s ${lowWpVal} WP margin, while ${topEntity} leads pure two-half scoring on ${topScore} DFT points.`,
        chartRows: wpTop3.length ? wpTop3.concat(dftTop3.slice(0, 2)) : dftTop3
      };
    case "29":
      return {
        focusTag: "Sunday Podium & Top-Three Compression",
        title: `Sunday Podium Race: ${gapTop3} Points Separate ${topEntity}, ${runnerUp.club}, and ${thirdClub.club} in ${leagueName}`,
        summary: `${topEntity} (${topScore} pts), ${runnerUp.club} (${runnerUp.dft_pts} pts), and ${thirdClub.club} (${thirdClub.dft_pts} pts) headline Sunday's ${leagueName} DFT race.`,
        leadNarrative: `Sunday standings pressure leaves just ${gapTop3} points between ${topEntity} (${topScore} DFT pts), ${runnerUp.club} (${runnerUp.dft_pts} pts), and ${thirdClub.club} (${thirdClub.dft_pts} pts) in the ${leagueName} (${leagueCode}) as of ${dataRefPhrase}.`,
        chartRows: dftTop3.concat(dftBottom3.slice(0, 2))
      };
    case "30":
      return {
        focusTag: "Cross-League Weekend Roundup",
        title: secondLeague
          ? `Weekend Multi-League Roundup: ${topEntity} (${leagueCode}) and ${secondLeague.dft_leader} (${secondLeague.code}) Lead DFT`
          : `Weekend Roundup: ${topEntity} (${topScore} Pts) Anchors ${leagueName} Two-Half Standings`,
        summary: `${topEntity} (${topScore} pts) leads ${leagueName} two-half scoring across the weekend multi-league telemetry update on ${dataRefPhrase}.`,
        leadNarrative: secondLeague
          ? `Across tracked domestic leagues in the weekend roundup on ${dataRefPhrase}, ${topEntity} paces the ${leagueName} (${leagueCode}) with ${topScore} DFT points alongside ${secondLeague.name} leader ${secondLeague.dft_leader} (${secondLeague.dft_leader_pts} DFT pts).`
          : `Closing out the weekend fixtures in the ${leagueName} (${leagueCode}) on ${dataRefPhrase}, ${topEntity} holds first place on ${topScore} DFT points ahead of ${runnerUp.club} (${runnerUp.dft_pts} pts).`,
        chartRows: dftTop3.concat(dftBottom3.slice(0, 2))
      };
    case "31":
    default:
      return {
        focusTag: "End-of-Month & Matchday Cycle Synthesis",
        title: `Cycle Synthesis: ${topEntity} (${topScore} DFT) and ${tailClub.club} (${tailClub.dft_pts} DFT) Frame ${leagueName} Split`,
        summary: `${topEntity} (${topScore} pts) leads while ${tailClub.club} (${tailClub.dft_pts} pts) and ${secondTailClub.club} trail in ${leagueName} DFT standings.`,
        leadNarrative: `Full-cycle standings synthesis in the ${leagueName} (${leagueCode}) on ${dataRefPhrase} frames the division between summit leader ${topEntity} (${topScore} DFT pts) and lower-tier strugglers ${tailClub.club} (${tailClub.dft_pts} pts) and ${secondTailClub.club} (${secondTailClub.dft_pts} pts).`,
        chartRows: dftTop3.concat(dftBottom3.slice(0, 2))
      };
  }
}

function buildFootballDraft(selection, metrics, dateStr, repoRoot) {
  const angleId = String(selection.selected_angle_id || "01").padStart(2, "0");
  const topEntity = metrics.top_primary_entity || "Brighton Hove";
  const topScore = metrics.top_primary_score ?? 0;

  const effectiveDataDate = normalizeUtcDate(
    selection.effective_data_date || metrics.effective_data_date || metrics.latest_match_date_utc || dateStr,
    dateStr
  );
  const isCarryover = effectiveDataDate !== dateStr;
  const dataRefPhrase = isCarryover
    ? `${dateStr} (latest matchday ${effectiveDataDate})`
    : dateStr;

  const leagueName = metrics.active_league_name || "Premier League";
  const leagueCode = metrics.active_league_code || "PL";
  const standings = metrics.active_league_standings || {};
  const dftTop3 = Array.isArray(standings.dft_top3) ? standings.dft_top3 : [];
  const dftBottom3 = Array.isArray(standings.dft_bottom3) ? standings.dft_bottom3 : [];
  const stdTop3 = Array.isArray(standings.std_top3) ? standings.std_top3 : [];
  const stdBottom3 = Array.isArray(standings.std_bottom3) ? standings.std_bottom3 : [];
  const wpTop3 = Array.isArray(standings.weak_points_top3) ? standings.weak_points_top3 : [];
  const wpBottom3 = Array.isArray(standings.weak_points_bottom3) ? standings.weak_points_bottom3 : [];

  const leaderObj = dftTop3[0] || { club: topEntity, dft_pts: topScore, std_pts: topScore, weak_points: 0 };
  const runnerUp = dftTop3[1] || { club: "nearest rival", dft_pts: topScore, std_pts: topScore, weak_points: 0 };
  const thirdClub = dftTop3[2] || runnerUp;
  const tailClub = dftBottom3[0] || { club: "the bottom club", dft_pts: 0, std_pts: 0, weak_points: 0 };
  const secondTailClub = dftBottom3[1] || tailClub;
  const stdLeader = stdTop3[0] || { club: topEntity, std_pts: topScore, dft_pts: topScore, weak_points: 0 };
  const stdRunnerUp = stdTop3[1] || null;

  const topWpClub =
    wpTop3[0] ||
    (metrics.top_weak_points_club
      ? { club: metrics.top_weak_points_club, weak_points: Number(metrics.maxWeakPoints ?? 0), std_pts: 0, dft_pts: 0 }
      : stdLeader);
  const lowestWpClub =
    wpBottom3[0] ||
    (metrics.lowest_weak_points_club
      ? { club: metrics.lowest_weak_points_club, weak_points: Number(metrics.minWeakPoints ?? 0), std_pts: 0, dft_pts: 0 }
      : leaderObj);

  const otherLeagues = (Array.isArray(metrics.leagues) ? metrics.leagues : []).filter(
    (l) => l.code !== leagueCode
  );
  const secondLeague = otherLeagues[0] || null;
  const gapTop2 = Math.max(0, Number(topScore) - Number(runnerUp.dft_pts ?? topScore));
  const gapTop3 = Math.max(0, Number(topScore) - Number(thirdClub.dft_pts ?? topScore));

  let title;
  let summary;
  let leadNarrative;
  let focusTag = "Two-Half Standings & Table Leaders";
  let chartRows = dftTop3.concat(dftBottom3.slice(0, 2));

  switch (angleId) {
    case "01": {
      focusTag = "Single-Day Breakout & Summit Surge";
      title = `${topEntity} Surges to ${topScore} Pts in ${leagueName} DFT Standings Ahead of ${runnerUp.club}`;
      summary = `${topEntity} sets the ${leagueName} two-half pace on ${topScore} points ahead of ${runnerUp.club} (${runnerUp.dft_pts} points).`;
      leadNarrative = `${topEntity} surges to the summit of the ${leagueName} (${leagueCode}) two-half standings with ${topScore} DFT points as of ${dataRefPhrase}, holding a ${gapTop2}-point edge over ${runnerUp.club} (${runnerUp.dft_pts} points). Meanwhile, ${stdLeader.club} leads the standard full-time table on ${stdLeader.std_pts} points.`;
      break;
    }
    case "02": {
      focusTag = "Baseline Deficit & Lower-Tier Regression";
      title = `${tailClub.club} Falls Behind Two-Half Pace in ${leagueName} on ${tailClub.dft_pts} DFT Points`;
      summary = `${tailClub.club} trails the ${leagueName} two-half table on ${tailClub.dft_pts} points as ${topEntity} leads on ${topScore} points.`;
      leadNarrative = `${tailClub.club} sits at the bottom of the ${leagueName} (${leagueCode}) two-half standings on ${tailClub.dft_pts} points as of ${dataRefPhrase}, trailing frontrunner ${topEntity} (${topScore} points) by ${Math.max(0, Number(topScore) - Number(tailClub.dft_pts ?? 0))} points. Across the wider split, ${stdLeader.club} paces the standard full-time table with ${stdLeader.std_pts} points.`;
      chartRows = dftBottom3.concat(dftTop3.slice(0, 2));
      break;
    }
    case "03": {
      focusTag = "Two-Half Stagnation & Deadlock Watch";
      title = `${tailClub.club} and ${secondTailClub.club} Stall in ${leagueName} Two-Half Table as ${topEntity} Holds ${topScore} Pts`;
      summary = `${tailClub.club} (${tailClub.dft_pts} pts) and ${secondTailClub.club} (${secondTailClub.dft_pts} pts) remain mired near the foot of the ${leagueName} DFT standings.`;
      leadNarrative = `Two-half point accumulation remains stalled at the foot of the ${leagueName} (${leagueCode}) table on ${dataRefPhrase}, with ${tailClub.club} (${tailClub.dft_pts} pts) and ${secondTailClub.club} (${secondTailClub.dft_pts} pts) unable to close the gap. At the top, ${topEntity} continues to pace the division on ${topScore} DFT points.`;
      chartRows = dftBottom3.concat(dftTop3.slice(0, 2));
      break;
    }
    case "04": {
      focusTag = "Pace Normalization & Half-Split Reversion";
      title = `${runnerUp.club} (${runnerUp.dft_pts} Pts) Tracks ${topEntity} (${topScore} Pts) as ${leagueName} Two-Half Pace Settles`;
      summary = `${runnerUp.club} sits on ${runnerUp.dft_pts} two-half points behind ${topEntity} (${topScore} points) in the ${leagueName} standings.`;
      leadNarrative = `Following recent matchday swings in the ${leagueName} (${leagueCode}), ${runnerUp.club} holds second place on ${runnerUp.dft_pts} DFT points as of ${dataRefPhrase}, trailing leader ${topEntity} (${topScore} points) by ${gapTop2} points. Standard full-time standings remain anchored by ${stdLeader.club} on ${stdLeader.std_pts} points.`;
      break;
    }
    case "05": {
      focusTag = "Cumulative Two-Half Consistency";
      title = `Quiet Two-Half Consistency Lifts ${thirdClub.club} (${thirdClub.dft_pts} Pts) Into ${leagueName} DFT Top Three`;
      summary = `${thirdClub.club} holds a ${leagueName} two-half podium spot on ${thirdClub.dft_pts} points alongside ${topEntity} and ${runnerUp.club}.`;
      leadNarrative = `Steady half-by-half accumulation keeps ${thirdClub.club} inside the ${leagueName} (${leagueCode}) two-half top three on ${thirdClub.dft_pts} points as of ${dataRefPhrase}, behind ${topEntity} (${topScore} pts) and ${runnerUp.club} (${runnerUp.dft_pts} pts). Across full-time results, ${stdLeader.club} leads on ${stdLeader.std_pts} STD points.`;
      break;
    }
    case "06": {
      focusTag = "Primary vs. Secondary Table Tension";
      title = `${topEntity} Ranks Top of ${leagueName} DFT (${topScore} Pts) Despite ${stdLeader.club}'s Full-Time Lead`;
      summary = `${topEntity} leads ${leagueName} two-half scoring on ${topScore} points while ${stdLeader.club} commands the standard full-time table (${stdLeader.std_pts} pts).`;
      leadNarrative = `${topEntity} claims first place in the ${leagueName} (${leagueCode}) two-half standings with ${topScore} DFT points on ${dataRefPhrase}, even as ${stdLeader.club} holds the conventional full-time lead on ${stdLeader.std_pts} points. The split underscores how two-half dominance differs from single-half or late-goal full-time wins.`;
      chartRows = dftTop3.slice(0, 3).concat(stdTop3.slice(0, 2));
      break;
    }
    case "07": {
      focusTag = "Inverse Divergence & Weak Points Gap";
      const wpVal = formatDelta(topWpClub.weak_points ?? 0);
      title = `Why ${topWpClub.club} Carries ${wpVal} Weak Points Gap in ${leagueName} Standings Split`;
      summary = `${topWpClub.club} posts a ${wpVal} Weak Points gap (${topWpClub.std_pts} STD vs. ${topWpClub.dft_pts} DFT) across ${leagueName} fixtures.`;
      leadNarrative = `A ${wpVal} Weak Points differential separates ${topWpClub.club}'s full-time total (${topWpClub.std_pts} STD pts) from its two-half tally (${topWpClub.dft_pts} DFT pts) in the ${leagueName} (${leagueCode}) as of ${dataRefPhrase}. Meanwhile, ${topEntity} tops the pure two-half table on ${topScore} points.`;
      chartRows = wpTop3.length ? wpTop3.concat(dftTop3.slice(0, 2)) : dftTop3;
      break;
    }
    case "08": {
      focusTag = "Half-Control Conversion Gap";
      const wpVal = formatDelta(topWpClub.weak_points ?? 0);
      title = `Single-Half Wins Separate ${stdLeader.club} (${stdLeader.std_pts} STD) From ${topEntity} (${topScore} DFT) in ${leagueName}`;
      summary = `${stdLeader.club} leads ${leagueName} full-time points (${stdLeader.std_pts}) while ${topEntity} sets the two-half standard (${topScore} DFT).`;
      leadNarrative = `Conversion between individual halves and full-time match outcomes divides the ${leagueName} (${leagueCode}) table on ${dataRefPhrase}: ${stdLeader.club} tops the standard table on ${stdLeader.std_pts} points while ${topEntity} leads two-half points on ${topScore}, with ${topWpClub.club} logging the widest Weak Points cushion at ${wpVal} WP.`;
      break;
    }
    case "09": {
      focusTag = "Two-Half Discipline & Containment";
      const lowWpVal = formatDelta(lowestWpClub.weak_points ?? 0);
      title = `Two-Half Discipline Powers ${topEntity} (${topScore} DFT Pts) at Summit of ${leagueName}`;
      summary = `${topEntity} leads ${leagueName} two-half control on ${topScore} points, while ${lowestWpClub.club} posts the tightest Weak Points margin (${lowWpVal} WP).`;
      leadNarrative = `Sustained two-half discipline keeps ${topEntity} atop the ${leagueName} (${leagueCode}) DFT standings with ${topScore} points as of ${dataRefPhrase}. On the Weak Points index, ${lowestWpClub.club} registers the lowest differential at ${lowWpVal} WP, reflecting tight alignment between half control and final results.`;
      break;
    }
    case "10": {
      focusTag = "Dual-Table Benchmark";
      title = `${topEntity} (${topScore} DFT) and ${stdLeader.club} (${stdLeader.std_pts} STD) Anchor ${leagueName} Pace`;
      summary = `${topEntity} leads ${leagueName} two-half points (${topScore}) alongside full-time table leader ${stdLeader.club} (${stdLeader.std_pts} pts).`;
      leadNarrative = `Top-tier performance across the ${leagueName} (${leagueCode}) on ${dataRefPhrase} centers on ${topEntity} in the two-half standings (${topScore} DFT pts) and ${stdLeader.club} in the conventional table (${stdLeader.std_pts} STD pts), setting the benchmark ahead of ${runnerUp.club} (${runnerUp.dft_pts} DFT pts).`;
      break;
    }
    case "11": {
      focusTag = "Cross-League European Sweep";
      title = secondLeague
        ? `${leagueName} (${topEntity}) and ${secondLeague.name} (${secondLeague.dft_leader}) Lead European DFT Standings`
        : `Two-Half Sweeps Reshape ${leagueName} DFT Table Behind ${topEntity} (${topScore} Pts)`;
      summary = `${topEntity} (${topScore} pts) paces ${leagueName} two-half standings alongside fellow European league leaders on ${dataRefPhrase}.`;
      leadNarrative = secondLeague
        ? `Across Europe's tracked top-flight divisions on ${dataRefPhrase}, ${topEntity} sets the ${leagueName} (${leagueCode}) two-half pace on ${topScore} DFT points while ${secondLeague.dft_leader} leads ${secondLeague.name} on ${secondLeague.dft_leader_pts} DFT points.`
        : `Two-half sweeps shape the ${leagueName} (${leagueCode}) standings on ${dataRefPhrase}, with ${topEntity} leading on ${topScore} DFT points ahead of ${runnerUp.club} (${runnerUp.dft_pts} pts).`;
      break;
    }
    case "12": {
      focusTag = "Top-Four Matchday Swing";
      title = `Top-Three Standings Swing Between ${topEntity}, ${runnerUp.club}, and ${thirdClub.club} in ${leagueName}`;
      summary = `${topEntity} (${topScore} pts), ${runnerUp.club} (${runnerUp.dft_pts} pts), and ${thirdClub.club} (${thirdClub.dft_pts} pts) headline ${leagueName} DFT race.`;
      leadNarrative = `Key standings swings in the ${leagueName} (${leagueCode}) leave ${topEntity} (${topScore} pts), ${runnerUp.club} (${runnerUp.dft_pts} pts), and ${thirdClub.club} (${thirdClub.dft_pts} pts) separated by ${gapTop3} points at the top of the two-half table as of ${dataRefPhrase}.`;
      break;
    }
    case "13": {
      focusTag = "Top-Tier Margin Compression";
      title = `${gapTop3}-Point Gap Separates Top Three in ${leagueName} DFT Standings Behind ${topEntity}`;
      summary = `Only ${gapTop3} points separate ${topEntity} (${topScore} pts), ${runnerUp.club} (${runnerUp.dft_pts} pts), and ${thirdClub.club} (${thirdClub.dft_pts} pts).`;
      leadNarrative = `A tight ${gapTop3}-point margin compresses the top three of the ${leagueName} (${leagueCode}) two-half standings on ${dataRefPhrase}, with ${topEntity} on ${topScore} points, ${runnerUp.club} on ${runnerUp.dft_pts}, and ${thirdClub.club} on ${thirdClub.dft_pts}.`;
      break;
    }
    case "14": {
      focusTag = "Bottom-Tier Drag Watch";
      title = `${tailClub.club} and ${secondTailClub.club} Anchor Bottom of ${leagueName} DFT Table on ${tailClub.dft_pts} Pts`;
      summary = `${tailClub.club} (${tailClub.dft_pts} pts) and ${secondTailClub.club} (${secondTailClub.dft_pts} pts) sit at the foot of the ${leagueName} two-half table.`;
      leadNarrative = `Persistent two-half deficits keep ${tailClub.club} (${tailClub.dft_pts} pts) and ${secondTailClub.club} (${secondTailClub.dft_pts} pts) anchored at the bottom of the ${leagueName} (${leagueCode}) DFT standings as of ${dataRefPhrase}, while ${topEntity} sets the pace on ${topScore} points.`;
      chartRows = dftBottom3.concat(dftTop3.slice(0, 2));
      break;
    }
    case "15": {
      focusTag = "Podium Tier Crossover";
      title = `${runnerUp.club} (${runnerUp.dft_pts} Pts) Pressures ${topEntity} (${topScore} Pts) in ${leagueName} DFT Top Tier`;
      summary = `${runnerUp.club} holds second in ${leagueName} two-half points (${runnerUp.dft_pts}), just ${gapTop2} points behind ${topEntity}.`;
      leadNarrative = `Strong two-half accumulation places ${runnerUp.club} on ${runnerUp.dft_pts} DFT points in the ${leagueName} (${leagueCode}) as of ${dataRefPhrase}, within ${gapTop2} points of frontrunner ${topEntity} (${topScore} points) and ahead of ${thirdClub.club} (${thirdClub.dft_pts} pts).`;
      break;
    }
    case "16": {
      focusTag = "Second-Half Depth & Resilience";
      title = `Two-Half Depth Keeps ${topEntity} (${topScore} Pts) Clear of ${leagueName} Chasing Pack`;
      summary = `${topEntity} maintains a ${gapTop2}-point two-half lead in ${leagueName} on ${topScore} points ahead of ${runnerUp.club}.`;
      leadNarrative = `Consistent execution across both halves keeps ${topEntity} clear at the top of the ${leagueName} (${leagueCode}) DFT standings with ${topScore} points on ${dataRefPhrase}, holding a ${gapTop2}-point buffer over ${runnerUp.club} (${runnerUp.dft_pts} points).`;
      break;
    }
    case "17": {
      focusTag = "Tactical Half-Split Shift";
      title = `Half-By-Half Efficiency Reshapes ${leagueName} Table Around ${topEntity} and ${stdLeader.club}`;
      summary = `${topEntity} (${topScore} DFT) and ${stdLeader.club} (${stdLeader.std_pts} STD) highlight tactical splits in ${leagueName}.`;
      leadNarrative = `Contrasting half-by-half profiles define the ${leagueName} (${leagueCode}) standings on ${dataRefPhrase}, where ${topEntity} leads two-half points on ${topScore} while ${stdLeader.club} tops full-time points on ${stdLeader.std_pts}.`;
      break;
    }
    case "18": {
      focusTag = "Structural Table Accountability";
      title = `Weak Points Audit Highlights ${topWpClub.club} (${formatDelta(topWpClub.weak_points)} WP) in ${leagueName}`;
      summary = `Weak Points tracking shows ${topWpClub.club} at ${formatDelta(topWpClub.weak_points)} WP in the ${leagueName} standings as of ${dataRefPhrase}.`;
      leadNarrative = `Auditing full-time points against two-half tallies in the ${leagueName} (${leagueCode}) on ${dataRefPhrase} spotlights ${topWpClub.club} at ${formatDelta(topWpClub.weak_points)} WP (${topWpClub.std_pts} STD vs. ${topWpClub.dft_pts} DFT), while ${topEntity} leads pure two-half scoring on ${topScore} points.`;
      chartRows = wpTop3.length ? wpTop3.concat(dftTop3.slice(0, 2)) : dftTop3;
      break;
    }
    case "19": {
      focusTag = "Two-Half Sweep Milestone";
      title = `${topEntity} Reaches ${topScore} DFT Points to Lead ${leagueName} Two-Half Standings`;
      summary = `${topEntity} hits ${topScore} two-half points to lead ${leagueName} ahead of ${runnerUp.club} (${runnerUp.dft_pts} pts).`;
      leadNarrative = `${topEntity} reaches ${topScore} DFT points in the ${leagueName} (${leagueCode}) two-half standings as of ${dataRefPhrase}, pacing the league ahead of ${runnerUp.club} (${runnerUp.dft_pts} points) and ${thirdClub.club} (${thirdClub.dft_pts} points).`;
      break;
    }
    case "20": {
      focusTag = "Late-Half Point Swing Watch";
      title = `Single-Half Volatility Separates ${stdLeader.club} and ${topEntity} in ${leagueName} Race`;
      summary = `Late-match and single-half swings keep ${stdLeader.club} (${stdLeader.std_pts} STD) ahead of ${topEntity} (${topScore} DFT) in ${leagueName}.`;
      leadNarrative = `Decisive single-half swings continue to separate ${leagueName} (${leagueCode}) contenders on ${dataRefPhrase}, leaving ${stdLeader.club} atop the standard table on ${stdLeader.std_pts} points while ${topEntity} leads two-half scoring on ${topScore} DFT points.`;
      break;
    }
    case "21": {
      focusTag = "Progressive Two-Half Trajectory";
      title = `${topEntity} Two-Half Trajectory Outpaces ${leagueName} Field at ${topScore} DFT Points`;
      summary = `${topEntity} sustains its ${leagueName} two-half trajectory on ${topScore} points ahead of ${runnerUp.club}.`;
      leadNarrative = `${topEntity}'s cumulative two-half trajectory outpaces the ${leagueName} (${leagueCode}) field at ${topScore} DFT points as of ${dataRefPhrase}, staying ${gapTop2} points clear of ${runnerUp.club} (${runnerUp.dft_pts} points).`;
      break;
    }
    case "22": {
      focusTag = "Midweek Standings Inflection";
      title = `Midweek Telemetry: ${topEntity} (${topScore} DFT) vs. ${stdLeader.club} (${stdLeader.std_pts} STD) in ${leagueName}`;
      summary = `Midweek standings check shows ${topEntity} leading ${leagueName} DFT (${topScore} pts) while ${stdLeader.club} leads STD (${stdLeader.std_pts} pts).`;
      leadNarrative = `Midweek standings telemetry across the ${leagueName} (${leagueCode}) on ${dataRefPhrase} places ${topEntity} first on two-half points (${topScore} DFT) ahead of ${runnerUp.club} (${runnerUp.dft_pts}), while ${stdLeader.club} anchors the full-time table on ${stdLeader.std_pts} STD points.`;
      break;
    }
    case "23": {
      focusTag = "Weekly Friday Rollover Anchor";
      title = `Weekly Football Rollover: ${topEntity} (${topScore} DFT) and ${stdLeader.club} (${stdLeader.std_pts} STD) Lead ${leagueName}`;
      summary = `Weekly Friday rollover confirms ${topEntity} atop ${leagueName} DFT (${topScore} pts) and ${stdLeader.club} atop STD (${stdLeader.std_pts} pts).`;
      leadNarrative = `Closing the weekly rollover window on ${dataRefPhrase}, ${topEntity} anchors the ${leagueName} (${leagueCode}) two-half standings on ${topScore} DFT points while ${stdLeader.club} leads the standard full-time table on ${stdLeader.std_pts} points.`;
      break;
    }
    case "24": {
      focusTag = "Summit Defense & Title Pace";
      title = `${topEntity} Defends ${leagueName} DFT Summit on ${topScore} Points Against ${runnerUp.club}`;
      summary = `${topEntity} defends first place in ${leagueName} two-half standings (${topScore} pts) ahead of ${runnerUp.club} (${runnerUp.dft_pts} pts).`;
      leadNarrative = `${topEntity} successfully defends top spot in the ${leagueName} (${leagueCode}) two-half standings on ${dataRefPhrase} with ${topScore} DFT points, keeping ${runnerUp.club} (${runnerUp.dft_pts} pts) and ${thirdClub.club} (${thirdClub.dft_pts} pts) in pursuit.`;
      break;
    }
    case "25": {
      focusTag = "Cumulative Two-Half Index";
      title = `Cumulative Two-Half Index: ${topEntity} Sets ${leagueName} Pace on ${topScore} DFT Points`;
      summary = `${topEntity} sets the cumulative ${leagueName} two-half pace on ${topScore} points ahead of ${runnerUp.club}.`;
      leadNarrative = `Cumulative two-half telemetry across the ${leagueName} (${leagueCode}) as of ${dataRefPhrase} shows ${topEntity} setting the pace on ${topScore} DFT points (${formatDelta(leaderObj.weak_points ?? 0)} WP), ahead of ${runnerUp.club} (${runnerUp.dft_pts} points).`;
      break;
    }
    case "26":
    case "27":
    case "28":
    case "29":
    case "30":
    case "31":
    default: {
      const wk = buildFootballWeekendDraft(angleId, {
        dateStr,
        dataRefPhrase,
        topEntity,
        topScore,
        leagueName,
        leagueCode,
        runnerUp,
        thirdClub,
        tailClub,
        secondTailClub,
        stdLeader,
        topWpClub,
        lowestWpClub,
        otherLeagues,
        dftTop3,
        dftBottom3,
        wpTop3,
        gapTop2,
        gapTop3
      });
      focusTag = wk.focusTag;
      title = wk.title;
      summary = wk.summary;
      leadNarrative = wk.leadNarrative;
      chartRows = wk.chartRows;
      break;
    }
  }

  const dftPodiumText = dftTop3.length
    ? formatList(
        dftTop3,
        (c, idx) => `${idx + 1}. ${c.club} (${c.dft_pts} pts, ${formatDelta(c.weak_points ?? 0)} WP)`
      )
    : `${topEntity} (${topScore} pts)`;

  const p1 =
    `At the top of the ${leagueName} two-half standings as of ${dataRefPhrase}, the leading trio sits at ${dftPodiumText}. ` +
    `${topEntity} holds a ${gapTop2}-point cushion over ${runnerUp.club}` +
    (thirdClub ? ` and leads third-placed ${thirdClub.club} by ${gapTop3} points.` : ".");

  const stdTopText = stdTop3.length
    ? formatList(stdTop3, (c) => `${c.club} (${c.std_pts} pts, ${formatDelta(c.weak_points ?? 0)} WP)`)
    : `${stdLeader.club} (${stdLeader.std_pts} pts)`;

  const wpTopText = wpTop3.length
    ? formatList(
        wpTop3,
        (c) => `${c.club} (${formatDelta(c.weak_points)} WP: ${c.std_pts} STD vs ${c.dft_pts} DFT)`
      )
    : "";

  const wpLowText =
    lowestWpClub && (!topWpClub || lowestWpClub.club !== topWpClub.club)
      ? ` while ${lowestWpClub.club} posts the lowest Weak Points tally at ${formatDelta(lowestWpClub.weak_points)} WP`
      : "";

  const p2 =
    `The standard full-time standings present a contrasting picture, led by ${stdTopText}. ` +
    (stdRunnerUp
      ? `${stdLeader.club} stays ${Math.max(0, Number(stdLeader.std_pts ?? 0) - Number(stdRunnerUp.std_pts ?? 0))} points clear of ${stdRunnerUp.club} in full-time points, `
      : "") +
    (wpTopText
      ? `and Weak Points (STD minus DFT) show the largest positive cushions on ${wpTopText}${wpLowText}, reflecting points collected from draws or single-half wins.`
      : `showing how clubs that close out full matches can hold higher standard totals even when half-by-half tallies distribute points differently.`);

  const tailText = dftBottom3.length
    ? formatList(dftBottom3, (c) => `${c.club} (${c.dft_pts} pts, ${formatDelta(c.weak_points ?? 0)} WP)`)
    : `${tailClub.club} (${tailClub.dft_pts} pts)`;

  const stdTailText = stdBottom3.length
    ? formatList(stdBottom3, (c) => `${c.club} (${c.std_pts} pts)`)
    : "";

  const p3 =
    `At the opposite end of the ${leagueName} two-half table, ${tailText} sit under sustained points pressure` +
    (stdTailText ? `, while ${stdTailText} occupy the lower full-time spots.` : ".");

  const crossLeagueText = otherLeagues.slice(0, 7).length
    ? formatList(
        otherLeagues.slice(0, 7),
        (l) => {
          const wpNote =
            l.top_weak_points_club && Number.isFinite(Number(l.top_weak_points))
              ? `; max WP: ${l.top_weak_points_club} ${formatDelta(l.top_weak_points)}`
              : "";
          return `${l.name} (${l.dft_leader} on ${l.dft_leader_pts} two-half pts; ${l.std_leader} on ${l.std_leader_pts} full-time pts${wpNote})`;
        }
      )
    : "";

  const leagueSubPath = LEAGUE_PAGE_PATHS[leagueCode] || "/";
  const p4 = crossLeagueText
    ? `Across other tracked top-flight competitions on ${dataRefPhrase}, table leaders include ${crossLeagueText}. Full club-by-club standings and upcoming match schedules are tracked live on <a href="${FOOTBALL_SUBDOMAIN_URL}${leagueSubPath}">Diploman Football Tally</a>.`
    : `Match tallies across tracked domestic leagues continue to update alongside ${leagueName} on <a href="${FOOTBALL_SUBDOMAIN_URL}/">Diploman Football Tally</a> as fixtures conclude.`;

  let imageSrc = FOOTBALL_FALLBACK_BANNER;
  try {
    const relCardPath = path.posix.join("assets", "cards", `ftb-${dateStr}.png`);
    const absCardPath = path.join(repoRoot || ".", "assets", "cards", `ftb-${dateStr}.png`);
    const pngBuffer = generateFootballTelemetryCardPng({
      dateStr,
      angleId,
      leagueName,
      leagueCode,
      focusTag,
      headline: title,
      rows: chartRows
    });
    fs.mkdirSync(path.dirname(absCardPath), { recursive: true });
    fs.writeFileSync(absCardPath, pngBuffer);
    imageSrc = `${FOOTBALL_REPO_RAW_BASE}/${relCardPath}`;
  } catch (err) {
    console.warn(`Warning: Could not write Football telemetry PNG card: ${err.message}`);
  }

  return {
    effectiveDataDate,
    isCarryover,
    title,
    summary,
    leadNarrative,
    storyBody: [p1, p2, p3, p4],
    labels: [
      "News Report",
      "Diploman Times",
      "Football Tally",
      leagueCode,
      `Angle ${angleId}`
    ],
    featuredImage: {
      src: imageSrc,
      alt: `${leagueName} Football Tally Telemetry — ${dateStr}`,
      target_url: FOOTBALL_SUBDOMAIN_URL
    }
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

  const repoRoot = /^[a-z]{3}\d{4}$/i.test(path.basename(resolvedQueueDir))
    ? path.dirname(resolvedQueueDir)
    : resolvedQueueDir;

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
    if (existingQueue && typeof existingQueue === "object" && !Array.isArray(existingQueue)) {
      saveJson(queuePath, { ...existingQueue, newsReports: reports });
    } else {
      saveJson(queuePath, { newsReports: reports });
    }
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
    if (existingSubdomainQueue && typeof existingSubdomainQueue === "object" && !Array.isArray(existingSubdomainQueue)) {
      saveJson(resolvedSubdomainQueuePath, { ...existingSubdomainQueue, newsReports: reports });
    } else {
      saveJson(resolvedSubdomainQueuePath, { newsReports: reports });
    }
  };

  let subdomainEntry = null;
  if (subAlreadyPublished) {
    writeSubdomainQueue(existingSubList);
  } else {
    const subDraft = buildFootballSubdomainDispatch({ ...selection, run_date_utc: runDate }, metrics, runDate, repoRoot);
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
      status: subScheduleMeta.status,
      published: false,
      publish_after_utc: subScheduleMeta.publish_after_utc,
      publish_window_utc: subScheduleMeta.publish_window_utc,
      publish_window_wat: subScheduleMeta.publish_window_wat,
      prepared_at_utc: subScheduleMeta.prepared_at_utc,
      queued_at_utc: subScheduleMeta.queued_at_utc,
      target_url: FOOTBALL_SUBDOMAIN_URL,
      vertical: activeVertical,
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

  const draft = buildFootballDraft({ ...selection, run_date_utc: runDate }, metrics, runDate, repoRoot);
  const socialExcerpt = buildSocialExcerpt({
    vertical: activeVertical,
    title: draft.title,
    summary: draft.summary,
    url: DIPLOMAN_TIMES_URL
  });

  const scheduleMeta = resolveScheduleFields(runDate, activeVertical, nowIso, false);
  const isQuietWeekday = Boolean(metrics.isQuietWeekdayRotation ?? metrics.is_quiet_weekday_rotation);
  const latestMatchdayDate = metrics.latest_matchday_date || metrics.latest_match_date_utc || draft.effectiveDataDate;

  const entry = {
    type: "scored_brief",
    id: dailySlotId,
    run_date_utc: scheduleMeta.run_date_utc,
    effective_data_date: draft.effectiveDataDate,
    latest_matchday_date: latestMatchdayDate,
    is_quiet_weekday_rotation: isQuietWeekday,
    cadence_mode: selection.cadence_mode || (isQuietWeekday ? "quiet_weekday_synthesis" : "matchday_active"),
    status: scheduleMeta.status,
    published: false,
    publish_after_utc: scheduleMeta.publish_after_utc,
    publish_window_utc: scheduleMeta.publish_window_utc,
    publish_window_wat: scheduleMeta.publish_window_wat,
    prepared_at_utc: scheduleMeta.prepared_at_utc,
    queued_at_utc: scheduleMeta.queued_at_utc,
    target_url: DIPLOMAN_TIMES_URL,
    vertical: activeVertical,
    source_domain: selection.domain || DIPLOMAN_TIMES_URL,
    angle_id: angleId,
    angle_name: selection.angle_name || "",
    angle_family: selection.family || "general",
    opening_class: selection.opening_class || "entity_first",
    headline_skeleton: selection.headline_skeleton || "",
    lede_rule: selection.lede_rule || "",
    ...(selection.weak_points_context ? { weak_points_context: selection.weak_points_context } : {}),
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

module.exports = { queueScoredBrief, buildSocialExcerpt, resolveScheduleFields, promoteDueScheduledItems };
