import test from 'node:test';
import assert from 'node:assert/strict';
import { scanBans } from '../public/engine.mjs';
import { scenario } from '../public/fixture.mjs';

test('independent hand count: one stranded role and four survivable bans', () => {
  const input = {...structuredClone(scenario), opponentBan:null};
  const before = structuredClone(input);
  const scan = scanBans(input);
  assert.equal(scan.available, true);
  assert.deepEqual(scan.results.map(x=>[x.champion,x.legalCount,x.blockedRoles]),[
    ['Gwen',8,[]], ['Gragas',0,['jungle']], ['Viktor',8,[]], ['Miss Fortune',8,[]], ['Neeko',8,[]],
  ]);
  assert.deepEqual(input,before);
  assert.deepEqual(scanBans({...input,opponentBan:'Gwen'}),{available:false,reason:'current-exclusion',results:[]});
});
