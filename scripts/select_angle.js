// scripts/select_angle.js — Selects Daily Angle From 31-Angle Matrix With Anti-Repetition & Cadence Routing
const fs = require("fs");
const path = require("path");
const { resolveContractPath } = require("./validate_inputs");

const UTC_DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday"
];

const SATURDAY_ONLY_IDS = new Set(["26", "27", "28"]);
const SUNDAY_ONLY_IDS = new Set(["29", "30", "31"]);
const WEEKEND_ONLY_IDS = new Set(["26", "27", "28", "29", "30", "31"]);

function normalizeAngleId(id) {
  const raw = String(id ?? "").trim();
  if (!raw) return "";
  return /^\d+$/.test(raw) ? raw.padStart(2, "0") : raw;
}

function loadJson(filePath, fallback) {
  if (!filePath || !fs.existsSync(filePath)) return fallback;
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function saveJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + "\n", "utf8");
}

function getUtcDayOfWeek(dateStr) {
  const d = new Date(`${String(dateStr || "").slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d.getUTCDay(); // 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat
}

function getUtcDayName(dateStr) {
  const dow = getUtcDayOfWeek(dateStr);
  return dow === null ? "Wednesday" : UTC_DAY_NAMES[dow];
}

function isMondayUtc(dateStr) {
  return getUtcDayOfWeek(dateStr) === 1;
}

function isMidweekTueToFriUtc(dateStr) {
  const dow = getUtcDayOfWeek(dateStr);
  return dow !== null && dow >= 2 && dow <= 5;
}

function isFridayUtc(dateStr) {
  return getUtcDayOfWeek(dateStr) === 5;
}

function isSaturdayUtc(dateStr) {
  return getUtcDayOfWeek(dateStr) === 6;
}

function isSundayUtc(dateStr) {
  return getUtcDayOfWeek(dateStr) === 0;
}

function alignDayLabelText(text, dateStr) {
  if (!text) return text;
  const dow = getUtcDayOfWeek(dateStr);
  if (dow === null) return text;
  const dayName = UTC_DAY_NAMES[dow];
  const isWeekend = dow === 0 || dow === 6;
  let out = String(text).replace(
    /\b(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)\b/g,
    dayName
  );
  if (!isWeekend) {
    out = out.replace(/\bKick Off Weekend\b/gi, "Anchor Midweek Slate");
  }
  return out;
}

function resolveAnglesFilePath(explicitPath) {
  if (explicitPath && fs.existsSync(explicitPath)) return explicitPath;
  const thirtyOne = path.join("config", "angles-31-master.json");
  if (fs.existsSync(thirtyOne)) return thirtyOne;
  return explicitPath || path.join("config", "angles-25-master.json");
}

function evaluateCondition(cond, m) {
  if (!cond || typeof cond !== "object") return true;

  for (const [key, expected] of Object.entries(cond)) {
    if (key === "maxPositiveDelta_gte") {
      if (Number(m.maxPositiveDelta || 0) < Number(expected)) return false;
    } else if (key === "maxNegativeDelta_lte") {
      if (Number(m.maxNegativeDelta || 0) > Number(expected)) return false;
    } else if (key === "flatTopWatchCount_gte") {
      if (Number(m.flatTopWatchCount || 0) < Number(expected)) return false;
    } else if (key === "creepStreakDays_gte") {
      if (Number(m.creepStreakDays || 0) < Number(expected)) return false;
    } else if (key === "maxZoneClusterCount_gte") {
      if (Number(m.maxZoneClusterCount || 0) < Number(expected)) return false;
    } else if (key === "leaderStreakRuns_gte") {
      if (Number(m.leaderStreakRuns || 0) < Number(expected)) return false;
    } else if (key === "maxWeakPoints_gte") {
      if (Number(m.maxWeakPoints || 0) < Number(expected)) return false;
    } else if (key === "minWeakPoints_lte") {
      if (Number(m.minWeakPoints || 0) > Number(expected)) return false;
    } else {
      if (Boolean(m[key]) !== Boolean(expected)) return false;
    }
  }
  return true;
}

function pickDeterministic(candidates, seedStr) {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  return candidates[hash % candidates.length];
}

function selectFromPool(
  searchPool,
  {
    recentIds,
    recentFamilies,
    lastAngleId,
    lastFamily,
    lastOpeningClass,
    staleBaseline,
    metrics,
    seedStr,
    priorEntries
  }
) {
  const normLastId = normalizeAngleId(lastAngleId);
  const notImmediateRepeat = (a) => !normLastId || normalizeAngleId(a.id) !== normLastId;
  const notImmediateFamily = (a) => !staleBaseline || !lastFamily || a.family !== lastFamily;

  // 1. Strictest: condition match + 12-run ID cooldown + 2-run family cooldown + new opening_class + stale-baseline family shift
  let candidates = searchPool.filter(
    (a) =>
      !recentIds.has(normalizeAngleId(a.id)) &&
      notImmediateRepeat(a) &&
      (!a.family || !recentFamilies.has(a.family)) &&
      notImmediateFamily(a) &&
      (!lastOpeningClass || a.opening_class !== lastOpeningClass) &&
      evaluateCondition(a.condition, metrics)
  );

  // 2. Relax opening_class while preserving 12-run ID cooldown & 2-run family cooldown
  if (candidates.length === 0) {
    candidates = searchPool.filter(
      (a) =>
        !recentIds.has(normalizeAngleId(a.id)) &&
        notImmediateRepeat(a) &&
        (!a.family || !recentFamilies.has(a.family)) &&
        evaluateCondition(a.condition, metrics)
    );
  }

  // 3. Relax family cooldown while preserving 12-run ID cooldown & immediate repeat guard
  if (candidates.length === 0) {
    candidates = searchPool.filter(
      (a) =>
        !recentIds.has(normalizeAngleId(a.id)) &&
        notImmediateRepeat(a) &&
        evaluateCondition(a.condition, metrics)
    );
  }

  // 4. Relax condition match while preserving 12-run ID cooldown & immediate repeat guard
  if (candidates.length === 0) {
    candidates = searchPool.filter(
      (a) => !recentIds.has(normalizeAngleId(a.id)) && notImmediateRepeat(a)
    );
  }

  // 5. Fallback to last-7 ID cooldown
  if (candidates.length === 0) {
    const last7 = new Set(priorEntries.slice(-7).map((e) => normalizeAngleId(e.angle_id)));
    candidates = searchPool.filter(
      (a) => !last7.has(normalizeAngleId(a.id)) && notImmediateRepeat(a)
    );
  }

  // 6. Never repeat the immediately preceding run's angle_id if alternatives exist
  if (candidates.length === 0 && normLastId) {
    candidates = searchPool.filter(notImmediateRepeat);
  }

  if (candidates.length === 0) {
    candidates = searchPool;
  }

  return pickDeterministic(candidates, seedStr);
}

function selectDailyAngle({ vertical, runDateUtc, anglesPath, metricsPath, historyPath, contractPath }) {
  const activeVertical = vertical || "footballtally";
  const isFootball = activeVertical === "footballtally";
  const contract = loadJson(contractPath, { domain: "https://www.diplomantimes.com/" });
  const resolvedAnglesPath = resolveAnglesFilePath(anglesPath);
  const anglesDoc = loadJson(resolvedAnglesPath, { angles: [] });
  const allAngles = Array.isArray(anglesDoc.angles) ? anglesDoc.angles : [];
  const metrics = loadJson(metricsPath, {});
  const historyDoc = loadJson(historyPath, { entries: [] });
  const historyEntries = Array.isArray(historyDoc.entries) ? historyDoc.entries : [];

  const isMonday = isMondayUtc(runDateUtc);
  const isMidweekTueToFri = isMidweekTueToFriUtc(runDateUtc);
  const isFriday = isFridayUtc(runDateUtc);
  const isSaturday = isSaturdayUtc(runDateUtc);
  const isSunday = isSundayUtc(runDateUtc);
  const hasNewMatches = Boolean(metrics.hasNewMatchOutcomes ?? metrics.has_new_matches);
  const effectiveDataDate = metrics.effective_data_date || metrics.latest_match_date_utc || runDateUtc;

  const priorEntries = historyEntries.filter(
    (e) => !(e.run_date_utc === runDateUtc && e.vertical === activeVertical)
  );

  // Enforce 12-run angle_id cooldown and 2-run family cooldown so consecutive days shift analytical focus
  const recentIds = new Set(
    priorEntries.slice(-12).map((e) => normalizeAngleId(e.angle_id)).filter(Boolean)
  );
  const recentFamilies = new Set(priorEntries.slice(-2).map((e) => e.family).filter(Boolean));
  const lastEntry = priorEntries.length ? priorEntries[priorEntries.length - 1] : null;
  const lastAngleId = lastEntry ? normalizeAngleId(lastEntry.angle_id) : null;
  const lastFamily = lastEntry ? lastEntry.family : null;
  const lastOpeningClass = lastEntry ? lastEntry.opening_class : null;
  const staleBaseline = Boolean(
    lastEntry &&
      lastEntry.effective_data_date &&
      String(lastEntry.effective_data_date).slice(0, 10) === String(effectiveDataDate).slice(0, 10) &&
      !hasNewMatches
  );

  const eligibleForVertical = allAngles.filter((a) => {
    const idStr = normalizeAngleId(a.id);
    const hasSyntax = a.syntax && typeof a.syntax === "object" && Boolean(a.syntax[activeVertical]);
    const hasVerticalArray = Array.isArray(a.verticals) && a.verticals.includes(activeVertical);
    if (!hasSyntax && !hasVerticalArray) return false;

    // Strictly gate Saturday-only (26-28) and Sunday-only (29-31) angles to their exact UTC days
    if (SATURDAY_ONLY_IDS.has(idStr) && !isSaturday) return false;
    if (SUNDAY_ONLY_IDS.has(idStr) && !isSunday) return false;

    if (!isFootball && idStr === "23" && !isFriday) return false;
    return true;
  });

  if (eligibleForVertical.length === 0) {
    throw new Error(`No angles configured for vertical "${activeVertical}" in ${resolvedAnglesPath}`);
  }

  let chosen = null;
  let cadenceMode = "matchday_active";
  const seedBase = `${runDateUtc}:${activeVertical}:${staleBaseline ? effectiveDataDate : "fresh"}`;

  if (isFootball) {
    if (isSaturday || isSunday) {
      cadenceMode = isSaturday ? "saturday_matchday" : "sunday_matchday";
      const dayWeekendIds = isSaturday ? SATURDAY_ONLY_IDS : SUNDAY_ONLY_IDS;
      const weekendDayPool = eligibleForVertical.filter((a) =>
        dayWeekendIds.has(normalizeAngleId(a.id))
      );
      const directPool = eligibleForVertical.filter(
        (a) =>
          !WEEKEND_ONLY_IDS.has(normalizeAngleId(a.id)) &&
          a.family !== "weekend_and_quiet_cycle_synthesis" &&
          normalizeAngleId(a.id) !== "23"
      );
      const primaryPool = !hasNewMatches && weekendDayPool.length > 0
        ? weekendDayPool
        : directPool.length > 0
        ? directPool
        : eligibleForVertical;

      chosen = selectFromPool(primaryPool, {
        recentIds,
        recentFamilies,
        lastAngleId,
        lastFamily,
        lastOpeningClass,
        staleBaseline,
        metrics,
        seedStr: `${seedBase}:${cadenceMode}`,
        priorEntries
      });
    } else if (isMonday || (isMidweekTueToFri && hasNewMatches)) {
      cadenceMode = isMonday ? "matchday_active" : "midweek_matchday_active";
      const directPool = eligibleForVertical.filter(
        (a) =>
          !WEEKEND_ONLY_IDS.has(normalizeAngleId(a.id)) &&
          a.family !== "weekend_and_quiet_cycle_synthesis" &&
          normalizeAngleId(a.id) !== "23"
      );
      const searchPool = directPool.length > 0 ? directPool : eligibleForVertical;

      chosen = selectFromPool(searchPool, {
        recentIds,
        recentFamilies,
        lastAngleId,
        lastFamily,
        lastOpeningClass,
        staleBaseline,
        metrics,
        seedStr: `${seedBase}:${cadenceMode}`,
        priorEntries
      });
    } else {
      cadenceMode = isFriday ? "friday_rollover_synthesis" : "midweek_synthesis";
      const weekdaySafePool = eligibleForVertical.filter(
        (a) => !WEEKEND_ONLY_IDS.has(normalizeAngleId(a.id))
      );
      const searchPool = weekdaySafePool.length > 0 ? weekdaySafePool : eligibleForVertical;

      chosen = selectFromPool(searchPool, {
        recentIds,
        recentFamilies,
        lastAngleId,
        lastFamily,
        lastOpeningClass,
        staleBaseline,
        metrics,
        seedStr: `${seedBase}:${cadenceMode}`,
        priorEntries
      });
    }
  } else {
    if (isFriday) {
      cadenceMode = "friday_rollover";
      chosen = eligibleForVertical.find((a) => normalizeAngleId(a.id) === "23") || null;
    } else if (isSaturday || isSunday) {
      cadenceMode = isSaturday ? "saturday_deep_dive" : "sunday_synthesis";
      const targetRole = isSaturday ? "saturday_deep_dive" : "sunday_synthesis";
      const preferredIds = isSaturday ? SATURDAY_ONLY_IDS : SUNDAY_ONLY_IDS;
      const pool = eligibleForVertical.filter(
        (a) => a.role === targetRole || preferredIds.has(normalizeAngleId(a.id))
      );

      if (pool.length > 0) {
        let weekendCandidates = pool.filter(
          (a) =>
            !recentIds.has(normalizeAngleId(a.id)) &&
            (!lastAngleId || normalizeAngleId(a.id) !== lastAngleId) &&
            (!lastOpeningClass || a.opening_class !== lastOpeningClass) &&
            evaluateCondition(a.condition, metrics)
        );
        if (weekendCandidates.length === 0) {
          weekendCandidates = pool.filter(
            (a) =>
              !recentIds.has(normalizeAngleId(a.id)) &&
              (!lastAngleId || normalizeAngleId(a.id) !== lastAngleId)
          );
        }
        if (weekendCandidates.length === 0) {
          weekendCandidates = pool;
        }
        chosen = pickDeterministic(weekendCandidates, `${seedBase}:${cadenceMode}`);
      }
    }

    if (!chosen) {
      const activePool = eligibleForVertical.filter(
        (a) =>
          !WEEKEND_ONLY_IDS.has(normalizeAngleId(a.id)) &&
          a.family !== "weekend_and_quiet_cycle_synthesis"
      );
      const searchPool = activePool.length > 0 ? activePool : eligibleForVertical;
      chosen = selectFromPool(searchPool, {
        recentIds,
        recentFamilies,
        lastAngleId,
        lastFamily,
        lastOpeningClass,
        staleBaseline,
        metrics,
        seedStr: seedBase,
        priorEntries
      });
    }
  }

  const chosenId = normalizeAngleId(chosen.id);
  const rawSkeleton =
    (chosen.syntax && chosen.syntax[activeVertical]) || chosen.headline_skeleton || "";
  const resolvedSkeleton = alignDayLabelText(rawSkeleton, runDateUtc);
  const resolvedAngleName = alignDayLabelText(chosen.name || "", runDateUtc);

  const selection = {
    schema_version: "2.0.0",
    run_date_utc: runDateUtc,
    run_day_utc: getUtcDayName(runDateUtc),
    effective_data_date: effectiveDataDate,
    cadence_mode: cadenceMode,
    vertical: activeVertical,
    domain: contract.domain || "https://www.diplomantimes.com/",
    is_friday_rollover: isFriday,
    selected_angle_id: chosenId,
    angle_name: resolvedAngleName,
    family: chosen.family || "general",
    opening_class: chosen.opening_class || "entity_first",
    headline_skeleton: resolvedSkeleton,
    lede_rule: chosen.lede_rule || "",
    stale_baseline_rotation: staleBaseline,
    weak_points_context: {
      has_divergence: Boolean(metrics.hasWeakPointsDivergence),
      top_club: metrics.top_weak_points_club || null,
      max_weak_points: Number(metrics.maxWeakPoints || 0),
      lowest_club: metrics.lowest_weak_points_club || null,
      min_weak_points: Number(metrics.minWeakPoints || 0)
    },
    excluded_recent_ids: Array.from(recentIds),
    excluded_recent_families: Array.from(recentFamilies)
  };

  const nextEntries = priorEntries
    .concat({
      run_date_utc: runDateUtc,
      effective_data_date: effectiveDataDate,
      cadence_mode: cadenceMode,
      vertical: activeVertical,
      angle_id: chosenId,
      angle_name: resolvedAngleName,
      family: chosen.family || "general",
      opening_class: chosen.opening_class || "entity_first"
    })
    .slice(-30);

  return {
    selection,
    updatedHistory: {
      schema_version: "2.0.0",
      vertical: activeVertical,
      entries: nextEntries
    }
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
    const runDateUtc = getArg("--date", new Date().toISOString().slice(0, 10));
    const anglesPath = resolveAnglesFilePath(getArg("--angles", ""));
    const metricsPath = getArg("--metrics", path.join("state", vertical, "daily_metrics_summary.json"));
    const historyPath = getArg("--history", path.join("state", vertical, "angle_history.json"));
    const outPath = getArg("--out", path.join("state", vertical, "latest_selection.json"));
    const contractPath = resolveContractPath(vertical, getArg("--contract", ""));

    const { selection, updatedHistory } = selectDailyAngle({
      vertical,
      runDateUtc,
      anglesPath,
      metricsPath,
      historyPath,
      contractPath
    });

    saveJson(outPath, selection);
    saveJson(historyPath, updatedHistory);

    console.log(JSON.stringify(selection, null, 2));
  } catch (err) {
    console.error(JSON.stringify({ status: "ERROR", message: err.message }, null, 2));
    process.exit(1);
  }
}

module.exports = { selectDailyAngle };
