const ROLES = ["top", "jungle", "mid", "bot", "support"];
const MAX_POOL_SIZE = 8;
const MAX_OPTIONS = 3;

function isName(value) {
  return typeof value === "string" && value.trim().length > 0;
}

// Report the roles in minimal groups that have fewer distinct legal champions
// than slots (Hall's condition). Empty pools are singleton groups.
function findBottlenecks(candidates) {
  const minimalGroups = [];
  const bottlenecks = [];
  for (let mask = 1; mask < (1 << ROLES.length); mask++) {
    if (minimalGroups.some(group => (mask & group) === group)) continue;
    const champions = new Set();
    let slots = 0;
    for (let i = 0; i < ROLES.length; i++) {
      if (!(mask & (1 << i))) continue;
      slots++;
      for (const { name } of candidates[i]) champions.add(name);
    }
    if (champions.size < slots) {
      minimalGroups.push(mask);
      bottlenecks.push({roles: ROLES.filter((_, i) => mask & (1 << i)), champions: [...champions]});
    }
  }
  return bottlenecks;
}

/**
 * Solve for a single team's five roles using exact champion names.
 * changes is the number of changed roles; score is the sum of zero-based
 * ranks in the original pools (both lower is better). Equal results retain
 * enumeration order: top, jungle, mid, bot, support, each in pool order.
 */
export function solve({ pools, burned, opponentBan, preferred }) {
  if (!Array.isArray(burned)) throw new TypeError("burned must be an array");
  const burnedNames = new Set();
  for (const name of burned) {
    if (!isName(name)) throw new TypeError("burned must contain champion names");
    burnedNames.add(name);
  }
  if (opponentBan !== null && !isName(opponentBan)) {
    throw new TypeError("opponentBan must be a champion name or null");
  }

  const preferredIssues = [];
  const preferredRoles = new Map();
  const candidates = ROLES.map(role => {
    const pool = pools?.[role];
    if (!Array.isArray(pool)) throw new TypeError(`The ${role} pool must be an array`);
    if (pool.length > MAX_POOL_SIZE) {
      throw new RangeError(`The ${role} pool must contain at most ${MAX_POOL_SIZE} champions`);
    }
    const names = new Set();
    for (const name of pool) {
      if (!isName(name) || names.has(name)) {
        throw new TypeError(`The ${role} pool must contain unique champion names`);
      }
      names.add(name);
    }

    const name = preferred?.[role];
    if (!isName(name)) throw new TypeError(`A preferred champion name is required for ${role}`);
    if (!names.has(name)) preferredIssues.push(`${role}: ${name} is not in the role pool.`);
    if (burnedNames.has(name)) {
      preferredIssues.push(`${role}: ${name} was played earlier in the series and is unavailable to both teams.`);
    }
    if (name === opponentBan) preferredIssues.push(`${role}: ${name} is banned by the opponent.`);
    if (!preferredRoles.has(name)) preferredRoles.set(name, []);
    preferredRoles.get(name).push(role);

    return pool.map((name, rank) => ({ name, rank }))
      .filter(({ name }) => !burnedNames.has(name) && name !== opponentBan);
  });

  for (const [name, roles] of preferredRoles) {
    if (roles.length > 1) {
      preferredIssues.push(`${name} is assigned to multiple roles (${roles.join(", ")}); a champion can only be picked once.`);
    }
  }

  const bottlenecks = findBottlenecks(candidates);
  const blockedRoles = ROLES.filter(role => bottlenecks.some(group => group.roles.includes(role)));
  const options = [];
  if (blockedRoles.length) return { preferredIssues, options, blockedRoles, bottlenecks, legalCount: 0 };

  let legalCount = 0;
  const used = new Set();
  const lineup = {};
  function visit(i, changes, score) {
    if (i === ROLES.length) {
      legalCount++;
      const betterThan = options.findIndex(option =>
        changes < option.changes || (changes === option.changes && score < option.score)
      );
      if (betterThan !== -1) {
        options.splice(betterThan, 0, { lineup: { ...lineup }, changes, score });
        if (options.length > MAX_OPTIONS) options.pop();
      } else if (options.length < MAX_OPTIONS) {
        options.push({ lineup: { ...lineup }, changes, score });
      }
      return;
    }
    const role = ROLES[i];
    for (const { name, rank } of candidates[i]) {
      if (used.has(name)) continue;
      lineup[role] = name;
      used.add(name);
      visit(i + 1, changes + Number(name !== preferred[role]), score + rank);
      used.delete(name);
    }
  }
  visit(0, 0, 0);

  return { preferredIssues, options, blockedRoles, legalCount };
}

/**
 * Scan independent hypothetical bans of the original preferred picks.
 * A real opponent ban or an invalid original lineup makes the scan unavailable.
 */
export function scanBans(input) {
  const original = solve(input);
  if (input.opponentBan !== null) {
    return { available: false, reason: "current-exclusion", results: [] };
  }
  if (original.preferredIssues.length) {
    return { available: false, reason: "invalid-original", results: [] };
  }

  const results = ROLES.map(role => {
    const champion = input.preferred[role];
    const { legalCount, blockedRoles } = solve({ ...input, opponentBan: champion });
    return { role, champion, legalCount, blockedRoles };
  });
  return { available: true, reason: null, results };
}

/** Compare coach-approved, one-at-a-time pool additions against the same five bans. */
export function rankRehearsals(input, bench) {
  const baseline = scanBans(input);
  if (!baseline.available) return { available: false, baseline, covered: 0, plans: [], skipped: [] };
  const gaps = baseline.results.filter(row => !row.legalCount);
  const covered = baseline.results.length - gaps.length;
  const plans = [];
  const skipped = [];
  for (const role of ROLES) {
    const candidates = bench?.[role] ?? [];
    if (!Array.isArray(candidates) || candidates.length > 2 || candidates.some(name => !isName(name))) {
      throw new TypeError('Enter at most two valid rehearsal candidates per role.');
    }
    for (const name of new Set(candidates)) {
      const reason = input.burned.includes(name) ? 'picked earlier'
        : input.pools[role].includes(name) ? 'already in this pool'
        : input.pools[role].length === MAX_POOL_SIZE ? 'role pool is full' : null;
      if (reason) {
        skipped.push({ role, name, reason });
        continue;
      }
      const pools = { ...input.pools, [role]: [...input.pools[role], name] };
      const rescued = [];
      for (const { champion } of gaps) {
        const { legalCount, options } = solve({ ...input, pools, opponentBan: champion });
        if (legalCount) rescued.push({ champion, legalCount, lineup: options[0].lineup });
      }
      plans.push({ role, name, rescued });
    }
  }
  // An addition cannot invalidate a previously possible lineup. Compare only
  // rescued bans and keep coach entry order for equal coverage.
  plans.sort((a, b) => b.rescued.length - a.rescued.length);
  return { available: true, baseline, covered, plans, skipped };
}
