import test from 'node:test';
import assert from 'node:assert/strict';
import { compareSeries } from '../public/series-plan.mjs';

const fixture = {
  next: {
    pools: {
      top: ['Gwen', 'Gnar'], jungle: ['Gragas', 'Sejuani'],
      mid: ['Viktor', 'Orianna'], bot: ['Jinx', 'Ashe'], support: ['Rakan', 'Braum'],
    },
    preferred: { top: 'Gwen', jungle: 'Gragas', mid: 'Viktor', bot: 'Jinx', support: 'Rakan' },
    burned: ['Sejuani'],
    opponentBan: null,
  },
  plans: [
    { label: 'Spend the flex', picks: ['gragas', 'Vi', 'Azir', 'Caitlyn', 'Leona'] },
    { label: 'Save the flex', picks: ['Kennen', 'Vi', 'Azir', 'Caitlyn', 'Leona'] },
  ],
  opponentPicks: ['Aatrox', 'Wukong', 'Syndra', 'Ashe', 'Nautilus'],
  cases: [
    { label: 'No surprise', names: [] },
    { label: 'Top pinch', names: ['gwen'] },
    { label: 'Flex denied', names: ['Gragas'] },
    { label: 'Two unavailable', names: ['Gwen', 'Viktor'] },
  ],
};

test('saving a flex preserves next-game Jungle; carry both teams’ picks and isolate cases', () => {
  const input = structuredClone(fixture);
  const [spent, saved] = compareSeries(input);
  assert.deepEqual(spent.rows.map(x => x.legalCount), [0, 0, 0, 0]);
  assert.deepEqual(spent.rows[0].blockedRoles, ['jungle']);
  assert.equal(spent.rows[0].lineup, null);
  // Ashe was spent by the other team and Sejuani previously. Baseline
  // is 2×1×2×1×2; Gwen's denial does not affect other cases.
  assert.deepEqual(saved.rows.map(x => x.legalCount), [8, 4, 0, 2]);
  assert.deepEqual(saved.rows[1].lineup, { top: 'Gnar', jungle: 'Gragas', mid: 'Viktor', bot: 'Jinx', support: 'Rakan' });
  assert.deepEqual(saved.rows[2].blockedRoles, ['jungle']);
  assert.equal(saved.covered, 3);
  assert.equal(spent.covered, 0);
  assert.equal(spent.picks[0], 'Gragas');
  assert.deepEqual(input, fixture);
});

test('rejects incompatible or previously played rosters but permits common picks across alternatives', () => {
  for (const [mutate, error] of [
    [input => { input.plans[0].picks[1] = 'GRAGAS'; }, /cannot fill two roles/],
    [input => { input.plans[0].picks[4] = 'sejuani'; }, /picked earlier/],
    [input => { input.opponentPicks[0] = 'SEJUANI'; }, /picked earlier/],
    [input => { input.opponentPicks[0] = 'VI'; }, /both teams cannot pick Vi/i],
    [input => { input.plans[0].picks.pop(); }, /exactly 5/],
  ]) {
    const input = structuredClone(fixture);
    mutate(input);
    assert.throws(() => compareSeries(input), error);
  }
  assert.doesNotThrow(() => compareSeries(fixture));
});

test('rejects repeated cases and active single-game exclusions', () => {
  const input = structuredClone(fixture);
  input.cases.push({label: 'Reordered duplicate', names:['viktor','gwen']});
  assert.throws(() => compareSeries(input), /exclusion set/);
  assert.throws(() => compareSeries({...fixture, next:{...fixture.next, opponentBan:'Gragas'}}), /clear the current exclusion/i);
  assert.throws(() => compareSeries({...fixture, cases:[{label:'Missing',names:Array(1)}]}), /one trimmed name/);
});

test('agrees with an independent Cartesian enumeration for shared flex patterns', () => {
  const roles = ['top', 'jungle', 'mid', 'bot', 'support'];
  for (let pattern = 0; pattern < 32; pattern++) {
    const input = structuredClone(fixture);
    roles.forEach((role, i) => {
      if (pattern & (1 << i)) {
        input.next.pools[role].push(input.next.preferred[roles[(i + 1) % 5]]);
      }
    });
    const results = compareSeries(input);
    results.forEach((plan, j) => plan.rows.forEach((row, k) => {
      const unavailable = new Set([
        ...input.next.burned, ...input.plans[j].picks, ...input.opponentPicks, ...input.cases[k].names,
      ].map(n => n.toLowerCase()));
      const legal = names => new Set(names).size === 5 && names.every(n => !unavailable.has(n.toLowerCase()));
      const product = roles.reduce((rows, role) => rows.flatMap(r => input.next.pools[role].map(name => [...r, name])), [[]]);
      assert.equal(row.legalCount, product.filter(legal).length, `pattern=${pattern}, plan=${j}, case=${k}`);
      if (row.lineup) assert.ok(legal(roles.map(role => row.lineup[role])));
    }));
  }
});

test('series identifies a must-cover rescue and avoids an unnecessary slot', async () => {
  const {compareInvestment} = await import('../public/series-plan.mjs');
  const input = structuredClone(fixture);
  input.next.pools.top = ['Gwen'];
  input.cases = [{label:'Flex denied', names:['Gragas'],priority:true},
    {label:'Backup denied',names:['Nocturne']},{label:'Both denied',names:['Nocturne','Gragas']}];
  input.investment = {role:'jungle',name:'Nocturne'};
  const {options,best} = compareInvestment(input);
  assert.equal(best.length, 1);
  assert.equal(best[0].label, 'Save the flex');
  assert.equal(best[0].priorityCovered, 1);
  assert.equal(best[0].rows[0].lineup.jungle, 'Nocturne');
  assert.equal(compareInvestment({...input,cases:[input.cases[1]]}).best[0].investment,null);
  assert.equal(options.length,4);
  input.investment.name = 'SEJUANI';
  assert.throws(()=>compareInvestment(input), /already unavailable/);
});

test('robust series finds the smallest bundle that survives the unexpected opponent lineup',async()=>{
  const {stressSeries,contingencyPlans,findBreakingSwaps}=await import('../public/series-plan.mjs');
  const {budgetExample}=await import('../public/fixture.mjs');
  const input={
    next:{...budgetExample,pools:{...budgetExample.pools,top:['Gwen','Kennen']}},
    plans:[
      {label:'Spend Gragas',picks:['Gragas','Udyr','Vex','Jhin','Thresh']},
      {label:'Keep Gragas',picks:['Sett','Udyr','Vex','Jhin','Thresh']},
    ],
    branches:[
      {label:'Darius',picks:['Darius','Karthus','Anivia','Draven','Milio']},
      {label:'Kennen',picks:['Kennen','Karthus','Anivia','Draven','Milio']},
    ],
    cases:[
      {label:'Top pinch',names:['Gwen','Nocturne'],priority:true},
      {label:'Jungle pinch',names:['Gragas','Kennen'],priority:true},
    ],
    candidates:[{role:'top',name:'Gnar'},{role:'jungle',name:'Nocturne'}], slots:2,
  };
  const next={...input.next,pools:{...input.next.pools,jungle:['Gragas','Sejuani','Nocturne']}};
  const found=findBreakingSwaps({next,plan:input.plans[1],opponentPicks:input.branches[0].picks,
    cases:input.cases,swaps:[{out:'Darius',incoming:'Kennen'},{out:'Darius',incoming:'Sett'}]});
  assert.deepEqual(found[0].breaks.map(r=>[r.label,r.blockedRoles]),[['Top pinch',['top']]]);
  assert.equal(found[0].picks[0],'Kennen');
  assert.match(found[1].invalid,/Already picked/);
  const original=structuredClone(input);
  const result=stressSeries(input);
  assert.equal(result.best.length,1);
  const [best]=result.best;
  assert.equal(best.label,'Keep Gragas');
  assert.deepEqual(best.bundle,input.candidates);
  assert.deepEqual(best.results.map(b=>b.rows.map(r=>r.legalCount)),[[16,16],[8,16]]);
  assert.equal(best.results[1].rows[0].lineup.top,'Gnar');
  const gaps=contingencyPlans(best,result.options);
  assert.deepEqual(gaps.map(x=>x.missing),[['Kennen / Top pinch'],['Darius / Jungle pinch','Kennen / Jungle pinch']]);
  assert.ok(gaps.every(x=>!x.replacement && x.best.bundle.length===1));
  const withReserve=stressSeries({...input,candidates:[...input.candidates,{role:'top',name:'Ornn'}]});
  const gnar=withReserve.best.find(p=>p.bundle.some(c=>c.name==='Gnar'));
  const repair=contingencyPlans(gnar,withReserve.options)[0];
  assert.equal(repair.replacement.name,'Ornn');
  assert.equal(repair.best.priority,2);
  assert.equal(repair.best.results[1].rows[0].lineup.top,'Ornn');
  const one=result.options.find(p=>p.label==='Keep Gragas' && p.bundle.length===1 && p.bundle[0].name==='Nocturne');
  assert.deepEqual(one.results.map(b=>b.covered),[2,1]);
  assert.equal(stressSeries({...input,slots:1}).best[0].priority,1);
  const oneMandatory=structuredClone(input);
  oneMandatory.cases[0].priority=false;
  assert.equal(stressSeries(oneMandatory).best[0].bundle.length,1);
  assert.deepEqual(input,original);
  const scoped=structuredClone(input);
  scoped.branches[1].planIndex=1;
  scoped.branches.push({label:'Sett counterpick',picks:['Sett',...input.branches[0].picks.slice(1)],planIndex:0});
  const scopedResult=stressSeries(scoped);
  assert.deepEqual(scopedResult.best[0].results.map(x=>x.label),['Darius','Kennen']);
  assert.ok(scopedResult.options.filter(x=>x.label==='Spend Gragas').every(x=>x.results.some(b=>b.label==='Sett counterpick')&&!x.results.some(b=>b.label==='Kennen')));
  assert.throws(()=>stressSeries({...scoped,branches:scoped.branches.map(({planIndex,...branch})=>branch)}),/Sett counterpick: Keep Gragas: both teams cannot pick Sett/i);
  assert.throws(()=>stressSeries({...scoped,branches:scoped.branches.slice(0,2).map(b=>({...b,planIndex:1}))}),/Spend Gragas: enter at least one opponent response/);
  input.branches[1].picks[0]='sett';
  assert.throws(()=>stressSeries(input), /Kennen: Keep Gragas: both teams cannot pick Sett/i);
});

test('actual exclusions, rehearsal and fixed picks stay separate from the modeled threat; next-pick counts match exhaustive enumeration', async () => {
  const {checkNextPick}=await import('../public/series-plan.mjs');
  const request=structuredClone(fixture);
  request.next.pools.top=['Gwen','Gragas'];
  const option={...request.plans[1],picks:['Sett','Vi','Azir','Caitlyn','Leona'],bundle:[{role:'top',name:'Kennen'}]};
  function enumerate(pools, unavailable, assigned) {
    const roles=Object.keys(pools);
    function recurse(i,used) {
      if(i===roles.length) return 1;
      const r=roles[i];
      return (assigned[r]?[assigned[r]]:pools[r]).filter(c=>!used.includes(c))
        .reduce((sum,c)=>sum+recurse(i+1,[...used,c]),0);
    }
    return recurse(0,unavailable);
  }
  const pools={...request.next.pools,top:['Gwen','Gragas','Kennen']};
  for(const input of [
    {excluded:['gwen'],locked:{mid:'Viktor'},role:'top'},
    {excluded:['Braum'],locked:{support:'Rakan'},role:'jungle'},
  ]) {
    const result=checkNextPick(request,option,request.opponentPicks,input);
    const unavailable=[...request.next.burned,...option.picks,...request.opponentPicks,...input.excluded.map(n=>n==='gwen'?'Gwen':n)];
    const locked=input.locked;
    assert.equal(result.baseline.count,enumerate(pools,unavailable,locked));
    for(const row of result.picks) {
      assert.equal(row.count,enumerate(pools,unavailable,{...locked,[input.role]:row.champion}));
      if(row.lineup) assert.equal(row.lineup[input.role],row.champion);
    }
  }
  const state=checkNextPick(request,option,request.opponentPicks,{excluded:['Gwen'],locked:{},role:'top'});
  assert.deepEqual(state.picks.map(p=>[p.champion,p.count]),[['Kennen',4],['Gragas',0]]);
  assert.deepEqual(state.picks[1].bottlenecks,[{roles:['top','jungle'],champions:['Gragas']}]);
  assert.throws(()=>checkNextPick(request,option,request.opponentPicks,{excluded:['ASHE'],locked:{},role:'top'}),/earlier pick/);
  assert.throws(()=>checkNextPick(request,option,request.opponentPicks,{excluded:[],locked:{top:'Gwen'},role:'top'}),/already locked/);
  assert.throws(()=>checkNextPick(request,option,request.opponentPicks,{excluded:[],locked:{mid:'Gwen'},role:'top'}),/not in/);
});
