// scripts/validate_inputs.js — Validates Football Tally Daily Metrics Against Contract Rules
const fs = require("fs");
const path = require("path");

function loadJson(filePath, fallback = null) {
  if (!filePath || !fs.existsSync(filePath)) return fallback;
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function resolveContractPath(vertical, explicitPath = "") {
  if (explicitPath) return explicitPath;
  const map = {
    governancescore: path.join("config", "governance-contract.json"),
    footballtally: path.join("config", "football-contract.json"),
    policingintel: path.join("config", "policing-contract.json")
  };
  return map[vertical] || path.join("config", `${vertical || "footballtally"}-contract.json`);
}

function isFiniteNum(val) {
  return typeof val === "number" && Number.isFinite(val);
}

function isValidIsoDate(val) {
  return typeof val === "string" && /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

function validateInputs({ vertical = "footballtally", runDateUtc, metricsPath, contractPath }) {
  const activeVertical = vertical || "footballtally";
  const errors = [];
  const contract = loadJson(contractPath);
  if (!contract) {
    return {
      valid: false,
      errors: [`Missing vertical contract file at: ${contractPath}`]
    };
  }

  const metrics = loadJson(metricsPath);
  if (!metrics || typeof metrics !== "object") {
    return {
      valid: false,
      errors: [`Missing or unreadable daily metrics summary at: ${metricsPath}`]
    };
  }

  if (metrics.vertical !== activeVertical) {
    errors.push(`Expected vertical "${activeVertical}", received "${metrics.vertical}".`);
  }

  const hasNewMatches = Boolean(metrics.hasNewMatchOutcomes ?? metrics.has_new_matches);
  const isQuietWeekday = Boolean(metrics.isQuietWeekdayRotation ?? metrics.is_quiet_weekday_rotation);
  const effectiveDataDate = metrics.effective_data_date || metrics.latest_matchday_date || metrics.run_date_utc;

  if (runDateUtc && metrics.run_date_utc !== runDateUtc) {
    const isCarryoverOrQuiet =
      isQuietWeekday ||
      !hasNewMatches ||
      (isValidIsoDate(effectiveDataDate) && metrics.run_date_utc === effectiveDataDate && metrics.run_date_utc <= runDateUtc);

    if (!isCarryoverOrQuiet) {
      errors.push(
        `Payload run_date_utc ("${metrics.run_date_utc}") does not match run date ("${runDateUtc}").`
      );
    }
  }

  const requiredFields = contract.required_summary_fields || [
    "run_date_utc",
    "vertical",
    "top_primary_entity",
    "top_primary_score"
  ];
  for (const field of requiredFields) {
    if (metrics[field] === undefined || metrics[field] === null || metrics[field] === "") {
      errors.push(`Missing required summary field: ${field}`);
    }
  }

  if (contract.coverage && contract.coverage.scope_type === "jurisdictions") {
    const expectedCount = contract.coverage.expected_count || 37;
    if (metrics.jurisdiction_count !== expectedCount) {
      errors.push(
        `Expected ${expectedCount} jurisdictions for ${activeVertical}, received ${metrics.jurisdiction_count}.`
      );
    }
  }

  const leagues = Array.isArray(metrics.leagues) ? metrics.leagues : [];
  if (contract.coverage && contract.coverage.scope_type === "leagues") {
    const expectedLeagues = contract.coverage.expected_league_count || 8;
    if (leagues.length !== expectedLeagues) {
      errors.push(
        `Expected ${expectedLeagues} leagues for ${activeVertical}, received ${leagues.length}.`
      );
    }
  }

  if (activeVertical === "footballtally") {
    if (metrics.active_league_code !== undefined && String(metrics.active_league_code).trim() === "") {
      errors.push(`Invalid active_league_code for ${activeVertical}: expected non-empty string.`);
    }

    if (metrics.active_league_standings !== undefined) {
      if (!metrics.active_league_standings || typeof metrics.active_league_standings !== "object") {
        errors.push(`Invalid active_league_standings for ${activeVertical}: expected object.`);
      }
    }

    if (metrics.maxWeakPoints !== undefined && !isFiniteNum(metrics.maxWeakPoints)) {
      errors.push(
        `Invalid maxWeakPoints for ${activeVertical}: expected finite number, received ${metrics.maxWeakPoints}.`
      );
    }
    if (metrics.minWeakPoints !== undefined && !isFiniteNum(metrics.minWeakPoints)) {
      errors.push(
        `Invalid minWeakPoints for ${activeVertical}: expected finite number, received ${metrics.minWeakPoints}.`
      );
    }

    for (const lg of leagues) {
      if (lg.top_weak_points !== undefined && !isFiniteNum(lg.top_weak_points)) {
        errors.push(
          `Invalid top_weak_points for league ${lg.code || "unknown"}: ${lg.top_weak_points}.`
        );
      }
      if (lg.lowest_weak_points !== undefined && !isFiniteNum(lg.lowest_weak_points)) {
        errors.push(
          `Invalid lowest_weak_points for league ${lg.code || "unknown"}: ${lg.lowest_weak_points}.`
        );
      }
    }

    const wpRules = contract.weak_points_rules;
    if (wpRules && typeof wpRules === "object") {
      if (wpRules.require_divergence_flag && typeof metrics.hasWeakPointsDivergence !== "boolean") {
        errors.push(`Missing or non-boolean hasWeakPointsDivergence for ${activeVertical}.`);
      }
      if (
        isFiniteNum(wpRules.max_allowed) &&
        isFiniteNum(metrics.maxWeakPoints) &&
        metrics.maxWeakPoints > wpRules.max_allowed
      ) {
        errors.push(
          `maxWeakPoints (${metrics.maxWeakPoints}) exceeds contract max_allowed (${wpRules.max_allowed}).`
        );
      }
      if (
        isFiniteNum(wpRules.min_allowed) &&
        isFiniteNum(metrics.minWeakPoints) &&
        metrics.minWeakPoints < wpRules.min_allowed
      ) {
        errors.push(
          `minWeakPoints (${metrics.minWeakPoints}) below contract min_allowed (${wpRules.min_allowed}).`
        );
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    contract,
    metrics
  };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const getArg = (flag, def = "") => {
    const idx = args.indexOf(flag);
    return idx >= 0 && args[idx + 1] ? args[idx + 1] : def;
  };

  const vertical = getArg("--vertical", "footballtally");
  const runDateUtc = getArg("--date", "");
  const metricsPath = getArg(
    "--metrics",
    path.join("state", vertical, "daily_metrics_summary.json")
  );
  const contractPath = resolveContractPath(vertical, getArg("--contract", ""));

  const res = validateInputs({ vertical, runDateUtc, metricsPath, contractPath });
  if (!res.valid) {
    console.error(
      JSON.stringify(
        {
          status: "INVALID",
          errors: res.errors
        },
        null,
        2
      )
    );
    process.exit(1);
  }

  console.log(
    JSON.stringify(
      {
        status: "VALID",
        vertical,
        run_date_utc: res.metrics.run_date_utc,
        effective_data_date:
          res.metrics.effective_data_date || res.metrics.latest_matchday_date || res.metrics.run_date_utc,
        top_primary_entity: res.metrics.top_primary_entity,
        top_primary_score: res.metrics.top_primary_score
      },
      null,
      2
    )
  );
}

module.exports = { validateInputs, resolveContractPath };
