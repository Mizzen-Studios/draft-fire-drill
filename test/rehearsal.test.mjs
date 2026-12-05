import assert from 'node:assert/strict';
import test from 'node:test';
import { rankRehearsals } from '../public/engine.mjs';
import { scenario, demoBench } from '../public/fixture.mjs';

test('synthetic Game 5: hand-counted Viego backup adds 16 lineups without changing input', () => {
  const input = { ...structuredClone(scenario), opponentBan: null };
  const original = structuredClone(input);
  const r = rankRehearsals(input, demoBench);
  assert.equal(r.covered, 4);
  assert.deepEqual(r.plans, [
    { role: 'jungle', name: 'Viego', rescued: [{ champion: 'Gragas', legalCount: 16,
      lineup: { ...scenario.preferred, jungle: 'Viego' } }] },
    { role: 'top', name: 'Camille', rescued: [] },
  ]);
  assert.deepEqual(r.skipped, [{ role: 'jungle', name: 'Sejuani', reason: 'picked earlier' }]);
  assert.deepEqual(input, original);
});

test('shared-flex bottleneck: two roles claim F; a distinct backup for either resolves the incident', () => {
  const preferred = {top:'A',jungle:'F',mid:'M',bot:'B',support:'S'};
  const pools = {top:['A','F'],jungle:['F','X'],mid:['M','N'],bot:['B','C'],support:['S','T']};
  const r = rankRehearsals({pools,preferred,burned:['X'],opponentBan:null}, {
    top:['Y','F'],jungle:['Z','X'],mid:['Q'],
  });
  assert.equal(r.covered, 3);
  assert.deepEqual(r.plans.map(p => [p.name, p.rescued.map(x => [x.champion,x.legalCount])]),
    [['Z',[['A',8],['F',8]]],['Y',[['A',8]]],['Q',[]]]);
  assert.deepEqual(r.baseline.results[0].blockedRoles,['top','jungle']);
  assert.deepEqual(r.skipped.map(x=>x.reason),['already in this pool','picked earlier']);
});

test('a viable but higher-swap fallback is covered; do not imply an extra pick is necessary', () => {
  const preferred = {top:'A',jungle:'F',mid:'M',bot:'B',support:'S'};
  const pools = {top:['A','F'],jungle:['F','X'],mid:['M','N'],bot:['B','C'],support:['S','T']};
  const input = {pools,preferred,burned:[],opponentBan:null};
  const r = rankRehearsals(input, {top:['Y']});
  assert.equal(r.covered, 5);
  assert.equal(r.baseline.results[0].legalCount, 8);
  assert.deepEqual(r.plans[0].rescued, []);
  assert.equal(rankRehearsals({...input,opponentBan:'A'}, {top:['Y']}).available,false);
  assert.throws(()=>rankRehearsals(input,{top:['Y','Z','W']}), /two valid/);
});
