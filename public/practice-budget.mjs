import { roles } from './fixture.mjs';
import { solve } from './engine.mjs';

// Feasibility only: augmenting paths in the role–champion graph. The
// ranked solver is used separately to produce a coach-readable witness.
function feasible(pools, excluded) {
  const assignment = new Map();
  function augment(role, seen) {
    for (const name of pools[role]) {
      if (excluded.has(name) || seen.has(name)) continue;
      seen.add(name);
      if (!assignment.has(name) || augment(assignment.get(name), seen)) {
        assignment.set(name, role);
        return true;
      }
    }
    return false;
  }
  return roles.every(role => augment(role, new Set()));
}
export function practiceBudget(input, bench, { slots, paired = false }) {
  if (!Number.isInteger(slots) || slots < 1 || slots > 3) throw new RangeError('Choose one to three slots.');
  if (input.opponentBan !== null || solve(input).preferredIssues.length) return null;
  const picks = roles.map(role => input.preferred[role]);
  const cases = picks.map(name => [name]);
  if (paired) {
    picks.forEach((name, i) => picks.slice(i + 1).forEach(other => cases.push([name, other])));
  }
  const priorities = [];
  const same = (a, b) => a.length === b.length && a.every(name => b.includes(name));
  for (const threat of input.threats || []) {
    let index = cases.findIndex(names => same(names, threat.names));
    if (index < 0) index = cases.push(threat.names) - 1;
    priorities.push({ index, label: threat.label });
  }
  const exclusions = cases.map(names => new Set([...input.burned, ...names]));
  const baseline = exclusions.map(set => feasible(input.pools, set));
  const candidates = roles.flatMap(role => [...new Set(bench?.[role] ?? [])].slice(0, 2)
    .filter(name => !input.burned.includes(name) && !input.pools[role].includes(name) && input.pools[role].length < 8)
    .map(name => ({role, name})));
  function evaluate(additions) {
    const pools = Object.fromEntries(roles.map(role => [role, [...input.pools[role]]]));
    for (const { role, name } of additions) pools[role].push(name);
    if (roles.some(role => pools[role].length > 8)) return null;
    const coverage = exclusions.map((set, i) => baseline[i] || feasible(pools, set));
    return { pools, additions, coverage, critical: priorities.filter(({index}) => coverage[index]).length, score: coverage.filter(Boolean).length };
  }
  const options = [];
  function visit(start, additions) {
    const entry = evaluate(additions);
    if (!entry) return;
    options.push(entry);
    if (additions.length === slots) return;
    for (let i = start; i < candidates.length; i++) visit(i + 1, [...additions, candidates[i]]);
  }
  visit(0, []);
  const aggregateOrder = (a, b) => b.score - a.score || a.additions.length - b.additions.length;
  const aggregateBest = [...options].sort(aggregateOrder)[0];
  options.sort((a, b) => b.critical - a.critical || aggregateOrder(a, b));
  const best = options[0];
  const alternatives = options.filter(o => o.critical === best.critical && o.score === best.score && o.additions.length === best.additions.length);
  return {
    best, aggregateBest, alternatives, baseline, cases, priorities, tested: options.length,
    witness(index, option = best) {
      return solve({ ...input, pools:option.pools, burned:[...input.burned, ...cases[index]] });
    },
  };
}
