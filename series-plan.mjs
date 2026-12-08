import { normalizer } from './drill-file.mjs';
import { solve } from './engine.mjs';
import { roles } from './fixture.mjs';

function bounded(items, min, max, label) {
  if (!Array.isArray(items) || items.length < min || items.length > max) {
    throw Error(label + (min === max ? ': enter exactly ' + min + '.' : ': enter ' + min + '–' + max + '.'));
  }
  return Array.from(items);
}
function labelFor(value, seen, kind) {
  if (typeof value !== 'string' || !value.trim() || value.length > 48 || /[\p{Cc}]/u.test(value)) {
    throw Error(kind + ' needs a label of 1–48 characters.');
  }
  const label = value.trim();
  const key = label.normalize('NFKC').toLocaleLowerCase('en-GB');
  if (seen.has(key)) throw Error(kind + ' labels must be different.');
  seen.add(key);
  return label;
}

/**
 * Compare declared first-game lineups. next.burned contains picks BEFORE
 * the first game. Add both sides' first-game picks and each independent
 * next-game exclusion set. Ordinary first-game bans do not carry.
 * The next game's other team and pick order are not simulated.
 */
export function compareSeries(request) { return compareDeclared(request, 2); }

function compareDeclared({ next, plans, opponentPicks, cases }, minPlans = 1) {
  if (next?.opponentBan !== null) throw Error('Clear the current exclusion before comparing series plans.');
  const name = normalizer();
  const pools = Object.fromEntries(roles.map(role => [
    role, bounded(next.pools?.[role], 1, 8, 'Next-game ' + role + ' pool').map(name),
  ]));
  const preferred = Object.fromEntries(roles.map(role => [role, name(next.preferred?.[role])]));
  const burned = bounded(next.burned, 0, 80, 'Earlier picks').map(name);
  const earlier = new Set(burned);
  if (earlier.size !== burned.length) throw Error('Earlier picks contain a duplicate champion.');
  function picks(list, label) {
    const out = bounded(list, roles.length, roles.length, label).map(name);
    if (new Set(out).size !== out.length) throw Error(label + ': a champion cannot fill two roles.');
    const locked = out.find(champion => earlier.has(champion));
    if (locked) throw Error(label + ': ' + locked + ' was picked earlier in the series.');
    return out;
  }
  const opponent = new Set(picks(opponentPicks, 'Opponent first-game picks'));
  const planLabels = new Set();
  const alternatives = bounded(plans, minPlans, 4, 'First-game alternatives').map(plan => {
    const label = labelFor(plan?.label, planLabels, 'Plan');
    const ourPicks = picks(plan?.picks, label);
    const collision = ourPicks.find(champion => opponent.has(champion));
    if (collision) throw Error(label + ': both teams cannot pick ' + collision + '.');
    return { label, picks: ourPicks };
  });
  const caseLabels = new Set();
  const caseSets = new Set();
  const stressCases = bounded(cases, 1, 8, 'Next-game cases').map(entry => {
    const label = labelFor(entry?.label, caseLabels, 'Case');
    const names = bounded(entry?.names, 0, 3, label + ' exclusions').map(name);
    const key = JSON.stringify([...names].sort());
    if (new Set(names).size !== names.length || caseSets.has(key)) throw Error('Cases cannot repeat an exclusion or an exclusion set.');
    caseSets.add(key);
    if (entry.priority !== undefined && typeof entry.priority !== 'boolean') throw Error('Case priority must be true or false.');
    return { label, names, priority: entry.priority === true };
  });

  return alternatives.map(plan => {
    const carried = [...burned, ...opponent, ...plan.picks];
    const rows = stressCases.map(({ label, names, priority }) => {
      // Feeding all unavailable picks to the existing solver gives the
      // same eligibility without mutating the lock history or other cases.
      const result = solve({ pools, preferred, opponentBan: null, burned: [...carried, ...names] });
      return {
        label, priority, legalCount: result.legalCount,
        lineup: result.options[0]?.lineup ?? null, blockedRoles: result.blockedRoles, bottlenecks: result.bottlenecks ?? [],
      };
    });
    return { ...plan, rows, covered: rows.filter(row => row.legalCount > 0).length };
  });
}

/** Rank by named must-cover cases, then total coverage, then least practice.
 * Keep ties visible; none of these counts are a probability. */
export function compareInvestment(request) {
  const base = compareSeries(request).map(plan => ({ ...plan, investment: null }));
  const options = [...base];
  if (request.investment != null) {
    const { role, name } = request.investment;
    if (!roles.includes(role)) throw Error('Choose a role for the practice slot.');
    const normalize = normalizer();
    const pool = request.next.pools[role];
    const known = [...pool, ...request.next.burned].map(normalize);
    const canonical = normalize(name);
    if (known.includes(canonical) || pool.length >= 8) throw Error('This investment is already unavailable, in the pool, or exceeds the role pool limit.');
    const pools = { ...request.next.pools, [role]: [...pool, canonical] };
    const rehearsed = compareSeries({ ...request, next: { ...request.next, pools } });
    options.push(...rehearsed.map(plan => ({ ...plan, investment: {role, name:canonical} })));
  }
  for (const option of options) option.priorityCovered = option.rows.filter(row => row.priority && row.lineup).length;
  const compare = (a,b) => b.priorityCovered - a.priorityCovered || b.covered - a.covered ||
    Number(Boolean(a.investment)) - Number(Boolean(b.investment));
  const ordered = [...options].sort(compare);
  return { options, best: ordered.filter(option => compare(ordered[0], option) === 0) };
}

/** Every branch is a separate declared Game 4 roster, not a probability.
 * A threat is robust only if it has a witness in every branch. */
export function stressSeries({next, plans, branches, cases, candidates, slots}) {
  const labels = new Set();
  const normalize = normalizer();
  const alternatives=bounded(plans,2,4,'First-game alternatives');
  const names=new Set();
  alternatives.forEach(plan=>labelFor(plan?.label,names,'Plan'));
  const opponents = bounded(branches, 2, 3, 'Opponent branches').map(b => {
    const label = labelFor(b?.label, labels, 'Opponent branch');
    const picks = bounded(b?.picks, 5, 5, label + ' picks').map(normalize);
    const planIndex = b.planIndex;
    if (planIndex !== undefined && (!Number.isInteger(planIndex) || !alternatives[planIndex])) throw Error(label + ': choose a valid plan.');
    return {label, picks, planIndex};
  });
  if (![0,1,2].includes(slots)) throw Error('Choose zero, one or two practice slots.');
  const applicable=alternatives.map((plan,i)=>{
    const branches=opponents.filter(b=>b.planIndex===undefined || b.planIndex===i);
    if (!branches.length) throw Error(plan.label + ': enter at least one opponent response.');
    const rosters=new Set();
    for (const b of branches) {
      const key=JSON.stringify([...b.picks].sort());
      if (rosters.has(key)) throw Error(plan.label + ': opponent responses must contain different picks.');
      rosters.add(key);
    }
    return branches;
  });
  const evaluate = next => alternatives.map((plan,i)=>applicable[i].map(branch=>{
    try {
      const [tested]=compareDeclared({next,plans:[plan],opponentPicks:branch.picks,cases});
      return {...branch,...tested, label:branch.label, opponentPicks:branch.picks};
    } catch(e) { throw Error(branch.label + ': ' + e.message); }
  }));
  const baseline=evaluate(next);
  const seen = new Set();
  const bench = bounded(candidates, 0, 4, 'Practice shortlist').map(c => {
    if (!roles.includes(c?.role)) throw Error('Each practice candidate needs a role.');
    const name = normalize(c.name);
    const key = JSON.stringify([c.role,name]);
    if (seen.has(key) || next.pools[c.role].map(normalize).includes(name) ||
        next.burned.map(normalize).includes(name)) throw Error('Practice shortlist contains a duplicate or unavailable pairing.');
    seen.add(key);
    return {role:c.role,name};
  });
  const bundles = [[]];
  if (slots > 0) bench.forEach(c => bundles.push([c]));
  if (slots > 1) bench.forEach((a,i) => bench.slice(i+1).forEach(b => bundles.push([a,b])));
  const options = [];
  for (const bundle of bundles) {
    const pools = Object.fromEntries(roles.map(role => [role,[...next.pools[role], ...bundle.filter(c=>c.role===role).map(c=>c.name)]]));
    if (roles.some(role=>pools[role].length>8)) continue;
    const matrix = bundle.length ? evaluate({...next,pools}) : baseline;
    matrix.forEach((results,i)=>{
      const robust = results[0].rows.filter((_,j)=>results.every(branch=>branch.rows[j].lineup));
      options.push({label:alternatives[i].label.trim(),picks:results[0].picks,bundle,results,
        robust:robust.length, priority:robust.filter(row=>row.priority).length,
        worst:Math.min(...results.map(b=>b.covered)),
        total:results.reduce((sum,b)=>sum+b.covered,0)});
    });
  }
  const must = baseline[0][0].rows.filter(row=>row.priority).length;
  const rank = (a,b) => {
    const slotsUsed = a.bundle.length-b.bundle.length;
    const allMust = must > 0 && a.priority === must && b.priority === must;
    // Never reward a plan merely for having more authored responses.
    const scoped = opponents.some(b=>b.planIndex!==undefined);
    return b.priority-a.priority || (allMust ? slotsUsed : 0) || b.robust-a.robust ||
      slotsUsed || b.worst-a.worst || (scoped ? 0 : b.total-a.total);
  };
  options.sort(rank);
  return {best:options.filter(option=>rank(options[0],option)===0),options};
}

/** Hold Game 4 fixed. Retain the rehearsals still available and reallocate
 * only the canceled slot; never spend more than the original bundle. */
export function contingencyPlans(selected, options) {
  const has=(bundle,pair)=>bundle.some(p=>p.role===pair.role&&p.name===pair.name);
  return selected.bundle.map(lost=>{
    const retained=selected.bundle.filter(pair=>pair!==lost);
    const legal=options.filter(p=>p.label===selected.label && !has(p.bundle,lost) &&
      p.bundle.length<=selected.bundle.length && retained.every(pair=>has(p.bundle,pair)));
    const remaining=legal.find(p=>p.bundle.length===retained.length);
    const best=legal[0];
    const missing=(plan)=>plan.results.flatMap(b=>b.rows.filter(r=>r.priority&&!r.lineup).map(r=>b.label+' / '+r.label));
    return {lost,remaining,best,missing:missing(best),replacement:best.bundle.find(pair=>!has(retained,pair))};
  });
}

/** Exhaustively test the supplied one-pick changes against one fixed plan.
 * A counterexample must newly break a named threat relative to baseline. */
export function findBreakingSwaps({next, plan, opponentPicks, cases, swaps}) {
  const input={next,plans:[plan],opponentPicks,cases};
  const [baseline]=compareDeclared(input);
  const name=normalizer();
  const known=opponentPicks.map(name);
  const locked=new Set([...known,...next.burned.map(name),...plan.picks.map(name)]);
  const seen=new Set();
  return bounded(swaps,1,4,'Opponent substitutions').map(s=>{
    const out=name(s.out), incoming=name(s.incoming);
    const at=known.indexOf(out);
    if (at<0) throw Error(out+' is not in the baseline opponent roster.');
    const key=JSON.stringify([out,incoming]);
    if (seen.has(key)) throw Error('Opponent substitutions must be distinct.');
    seen.add(key);
    if (locked.has(incoming)) return {out,incoming,invalid:'Already picked in this roster, our plan or an earlier game.'};
    const picks=[...known];picks[at]=incoming;
    const [trial]=compareDeclared({...input,opponentPicks:picks});
    return {out,incoming,picks,breaks:trial.rows.filter((row,i)=>row.priority && baseline.rows[i].lineup && !row.lineup)};
  });
}

// Resolve an observed roster with the already-committed practice bundle.
export function observedPlaybook(request, option, opponentPicks) {
  const pools = Object.fromEntries(roles.map(role => [role, [
    ...request.next.pools[role], ...option.bundle.filter(pair => pair.role === role).map(pair => pair.name),
  ]]));
  return compareDeclared({
    next: {...request.next, pools}, plans: [{label: option.label, picks: option.picks}],
    opponentPicks, cases: request.cases,
  }, 1)[0];
}

/** Check every available candidate for one role against actual partial draft
 * inputs. The resulting witnesses are feasibility proofs, not pick ratings. */
export function checkNextPick(request, option, opponentPicks, { excluded, locked, role }) {
  observedPlaybook({...request,cases:[{label:'Validate carried picks',names:[]}]},option,opponentPicks);
  if (!roles.includes(role)) throw Error('Choose a role to check.');
  const name=normalizer();
  const pools=Object.fromEntries(roles.map(r=>[r,[...request.next.pools[r],
    ...option.bundle.filter(p=>p.role===r).map(p=>p.name)].map(name)]));
  const preferred=Object.fromEntries(roles.map(r=>[r,name(request.next.preferred[r])]));
  const carried=[...request.next.burned,...option.picks,...opponentPicks].map(name);
  const current=bounded(excluded,0,15,'Current bans and opponent picks').map(name);
  const burned=[...carried,...current];
  if(new Set(burned).size!==burned.length) throw Error('Current exclusions repeat a champion or include an earlier pick.');
  const assigned={};
  for(const [r,value] of Object.entries(locked)) {
    if(!roles.includes(r)) throw Error('Unrecognized locked role.');
    const champion=name(value);
    if(!pools[r].includes(champion)) throw Error(champion+' is not in the committed '+r+' pool.');
    if(burned.includes(champion)||Object.values(assigned).includes(champion)) throw Error(champion+' is unavailable for '+r+'.');
    assigned[r]=champion;
  }
  if(assigned[role]) throw Error('Choose a role that is not already locked.');
  function evaluate(fixed) {
    const constrained=Object.fromEntries(roles.map(r=>[r,fixed[r]?[fixed[r]]:pools[r]]));
    const result=solve({pools:constrained, preferred, opponentBan:null,burned});
    return {count:result.legalCount,lineup:result.options[0]?.lineup??null,bottlenecks:result.bottlenecks??[]};
  }
  return { baseline:evaluate(assigned), picks:pools[role]
    .filter(champion=>!burned.includes(champion)&&!Object.values(assigned).includes(champion))
    .map(champion=>({champion,...evaluate({...assigned,[role]:champion})}))
    .sort((a,b)=>Number(b.count>0)-Number(a.count>0)) };
}
