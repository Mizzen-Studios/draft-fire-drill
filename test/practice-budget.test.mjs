import test from 'node:test';
import assert from 'node:assert/strict';
import { budgetExample, roles } from '../public/fixture.mjs';
import { practiceBudget } from '../public/practice-budget.mjs';
import { solve } from '../public/engine.mjs';

test('two slots unlock a shared-flex paired exclusion that either alone cannot rescue', () => {
  const input = structuredClone(budgetExample);
  function plan(slots, bench = input.bench) { return practiceBudget(input, bench, {slots, paired:true}); }
  const one = plan(1), two = plan(2);
  const i = two.cases.findIndex(names => names.join(',') === 'Gwen,Gragas');
  assert.equal(one.baseline.filter(Boolean).length, 6);
  assert.equal(one.best.score, 14);
  assert.equal(two.best.score, 15);
  assert.equal(plan(2, {top:['Kennen']}).witness(i).legalCount, 0);
  assert.equal(plan(2, {jungle:['Nocturne']}).witness(i).legalCount, 0);
  const witness = two.witness(i);
  assert.equal(witness.legalCount, 8);
  assert.equal(witness.options[0].lineup.top, 'Kennen');
  assert.equal(witness.options[0].lineup.jungle, 'Nocturne');
  assert.equal(plan(3).best.additions.length, 2);
  assert.deepEqual(input, budgetExample);
});

test('matching scores and exact bundle optimum agree with ranked enumeration on overlapping fixtures', () => {
  let seed = 73;
  const rand = limit => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % limit;
  for (let n = 0; n < 24; n++) {
    const preferred = Object.fromEntries(roles.map((r,i) => [r,'P'+i]));
    const pools = Object.fromEntries(roles.map(r => [r,[preferred[r], 'F'+rand(5), 'P'+((roles.indexOf(r)+1)%5)]]));
    const bench = Object.fromEntries(roles.slice(0,3).map(r => [r,['B'+rand(3)]]));
    const input = { preferred, pools, opponentBan:null, burned:n%2 ? ['F0'] : [] };
    const r = practiceBudget(input, bench, {slots:2, paired:true});
    const entries = Object.entries(bench);
    const bundles = [[], ...entries.map(e => [e]), ...entries.flatMap((e,i)=>entries.slice(i+1).map(other=>[e,other]))];
    const expected = bundles.map(bundle => {
      const p = {...pools};
      bundle.forEach(([role,[name]]) => p[role] = [...p[role],name]);
      return r.cases.map(names => !!solve({...input,pools:p,burned:[...input.burned,...names]}).legalCount);
    });
    assert.deepEqual(r.baseline, expected[0]);
    assert.equal(r.best.score, Math.max(...expected.map(row => row.filter(Boolean).length)));
    assert.deepEqual(r.best.coverage, r.cases.map((_,i)=>!!r.witness(i).legalCount));
  }
});

test('coach-required backup denial overrides aggregate coverage and survives drill replay', async () => {
  const {encodeDrill, decodeDrill} = await import('../public/drill-file.mjs');
  const threats = [{label:'Top pinch',names:['gwen','nocturne']}];
  const input = decodeDrill(encodeDrill({...budgetExample, threats, practice:{slots:1,paired:true}}));
  const result = practiceBudget(input, input.bench, input.practice);
  assert.equal(result.aggregateBest.additions[0].name, 'Nocturne');
  assert.equal(result.aggregateBest.critical, 0);
  assert.equal(result.best.additions[0].name, 'Kennen');
  assert.equal(result.best.critical, 1);
  assert.ok(result.best.score < result.aggregateBest.score);
  const witness = result.witness(result.priorities[0].index);
  assert.equal(witness.legalCount, 8);
  assert.equal(witness.options[0].lineup.jungle, 'Gragas');
  assert.deepEqual(decodeDrill(encodeDrill(input)), input);
  assert.throws(()=>decodeDrill(encodeDrill({...input,threats:[...threats,...threats]})), /cannot repeat/);
  const duplicate = {...input, threats:[{label:'Shared flex',names:['Gragas','Gwen']}]};
  assert.equal(practiceBudget(duplicate,duplicate.bench,duplicate.practice).cases.length,15);
});

test('a relevant but impossible priority remains exposed and is never claimed covered', () => {
  const input = {...budgetExample, threats:[{label:'Both top alternatives denied',names:['Gwen','Gragas','Kennen']}]};
  const result = practiceBudget(input,input.bench,{slots:3,paired:true});
  assert.equal(result.best.critical,0);
  assert.equal(result.witness(result.priorities[0].index).legalCount,0);
});
