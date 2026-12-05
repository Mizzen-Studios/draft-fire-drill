import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeDrill, encodeDrill } from '../public/drill-file.mjs';
import { rankRehearsals } from '../public/engine.mjs';
const fixture = readFileSync(new URL('../docs/submission/scenarios/shared-flex.json', import.meta.url),'utf8');

test('cold replay round-trips the authored shared-flex drill and recomputes rank', () => {
  const input = decodeDrill(fixture);
  assert.deepEqual(decodeDrill(encodeDrill(input)), input);
  assert.equal(rankRehearsals(input, input.bench).covered,3);
  input.bench.jungle = ['Viego','Nocturne'];
  const plans = rankRehearsals(input,input.bench).plans;
  assert.deepEqual(plans.map(p=>[p.name,p.rescued.length]),[['Viego',2],['Nocturne',2],['Kennen',1],['Orianna',0]]);
  assert.deepEqual(plans[0].rescued.map(r=>[r.champion,r.legalCount]),[['Gwen',8],['Gragas',8]]);
});

test('rejects malformed, oversized, future-version and duplicate inputs', () => {
  for (const raw of ['{',' '.repeat(16385),fixture.replace('"version": 1','"version": 2'),fixture.replace('"Gragas", "Sejuani"','"Gragas", "gragas"')]) {
    assert.throws(()=>decodeDrill(raw));
  }
});
