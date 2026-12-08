import assert from "node:assert/strict";
import test from "node:test";
import { solve } from "../public/engine.mjs";

const preferred = { top: "Ornn", jungle: "Vi", mid: "Ahri", bot: "Jinx", support: "Rell" };
const pools = {
  top: ["Ornn", "Gnar"],
  jungle: ["Vi", "Sejuani"],
  mid: ["Ahri", "Orianna"],
  bot: ["Jinx", "Xayah"],
  support: ["Rell", "Nautilus"],
};
const base = { pools, preferred, burned: [], opponentBan: null };

test("returns the three best lineups and resolves equal scores by role/pool order", () => {
  assert.deepEqual(solve(base), {
    preferredIssues: [],
    options: [
      { lineup: preferred, changes: 0, score: 0 },
      { lineup: { ...preferred, support: "Nautilus" }, changes: 1, score: 1 },
      { lineup: { ...preferred, bot: "Xayah" }, changes: 1, score: 1 },
    ],
    blockedRoles: [],
    legalCount: 32,
  });
});

test("keeps a legal preferred pick even when it costs more pool rank", () => {
  const result = solve({ ...base, preferred: { ...preferred, top: "Gnar" } });
  assert.deepEqual(result.options[0], {
    lineup: { ...preferred, top: "Gnar" }, changes: 0, score: 1,
  });
  assert.deepEqual(result.options[1], { lineup: preferred, changes: 1, score: 0 });
});

test("explains Fearless burn, opponent ban, missing membership and duplicate picks", () => {
  const result = solve({
    ...base,
    burned: ["Ornn"],
    opponentBan: "Vi",
    preferred: { ...preferred, mid: "Jinx" },
  });
  assert.equal(result.preferredIssues.length, 4);
  assert.match(result.preferredIssues[0], /top: Ornn.*unavailable to both teams/);
  assert.match(result.preferredIssues[1], /jungle: Vi.*banned by the opponent/);
  assert.match(result.preferredIssues[2], /mid: Jinx.*not in the role pool/);
  assert.match(result.preferredIssues[3], /Jinx.*multiple roles \(mid, bot\)/);
  assert.equal(result.legalCount, 8);
  assert.deepEqual(result.options[0], {
    lineup: { ...preferred, top: "Gnar", jungle: "Sejuani" }, changes: 3, score: 2,
  });
});

test("backtracks when the most preferred flex pick is another role's sole pick", () => {
  const result = solve({
    ...base,
    pools: { top: ["Ornn", "Gnar"], jungle: ["Ornn"], mid: ["Ahri"], bot: ["Jinx"], support: ["Rell"] },
    preferred: { ...preferred, jungle: "Ornn" },
  });
  assert.equal(result.legalCount, 1);
  assert.deepEqual(result.options, [
    { lineup: { ...preferred, top: "Gnar", jungle: "Ornn" }, changes: 1, score: 1 },
  ]);
});

test("reports empty legal pools and flex contention, without partial lineups", () => {
  const result = solve({
    ...base,
    pools: { ...pools, top: ["Ornn"], jungle: ["Ornn"] },
    burned: ["Rell", "Nautilus"],
  });
  assert.deepEqual(result.blockedRoles, ["top", "jungle", "support"]);
  assert.deepEqual(result.options, []);
  assert.equal(result.legalCount, 0);
});

test("counts all 8^5 legal lineups at the boundary and rejects oversized pools", () => {
  const maxPools = Object.fromEntries(Object.keys(pools).map(
    role => [role, Array.from({ length: 8 }, (_, i) => role + i)],
  ));
  assert.equal(solve({ ...base, pools: maxPools }).legalCount, 8 ** 5);
  assert.throws(() => solve({
    ...base, pools: { ...maxPools, top: [...maxPools.top, "Ornn"] },
  }), /top.*at most 8/);
  assert.throws(() => solve({ ...base, pools: { ...pools, top: ["Ornn", "Ornn"] } }), /top.*unique/);
  assert.throws(() => solve({ ...base, preferred: {} }), /preferred.*top/);
});

// Independent oracle: generate the full Cartesian product before checking any
// constraints, then sort all legal entries rather than tracking a top three.
test("matches an exhaustive Cartesian-product oracle across seeded overlap cases", () => {
  const roles = Object.keys(pools);
  const names = ["A", "B", "C", "D", "E", "F", "G"];
  let state = 92;
  function next(bound) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state >>> 16) % bound;
  }
  for (let i = 0; i < 120; i++) {
    const input = {
      pools: Object.fromEntries(roles.map(role => {
        const shuffled = [...names];
        for (let j = shuffled.length - 1; j > 0; j--) {
          const k = next(j + 1);
          [shuffled[j], shuffled[k]] = [shuffled[k], shuffled[j]];
        }
        return [role, shuffled.slice(0, next(6))];
      })),
      burned: i % 3 === 0 ? [names[next(names.length)]] : [],
      opponentBan: i % 2 === 0 ? names[next(names.length)] : null,
      preferred: Object.fromEntries(roles.map(role => [role, names[next(names.length)]])),
    };
    const product = roles.reduce((tuples, role) =>
      tuples.flatMap(tuple => input.pools[role].map(name => [...tuple, name])), [[]]);
    const legal = product
      .filter(tuple => new Set(tuple).size === 5 &&
        tuple.every(name => name !== input.opponentBan && !input.burned.includes(name)))
      .map(tuple => ({
        lineup: Object.fromEntries(roles.map((role, j) => [role, tuple[j]])),
        changes: roles.filter((role, j) => tuple[j] !== input.preferred[role]).length,
        score: roles.reduce((sum, role, j) => sum + input.pools[role].indexOf(tuple[j]), 0),
      }))
      .sort((a, b) => a.changes - b.changes || a.score - b.score);
    const actual = solve(input);
    assert.equal(actual.legalCount, legal.length, `case ${i}`);
    assert.deepEqual(actual.options, legal.slice(0, 3), `case ${i}`);
    assert.equal(actual.blockedRoles.length > 0, legal.length === 0, `case ${i}`);
  }
});

test('certifies a shared-role bottleneck and verifies a minimal roster repair', () => {
  const shared = {...pools, jungle:['Gragas','Vi'], mid:['Gragas','Aurora']};
  const request = {pools:shared, preferred, burned:['Vi','Aurora'], opponentBan:null};
  const result = solve(request);
  assert.deepEqual(result.bottlenecks, [{roles:['jungle','mid'], champions:['Gragas']}]);
  const repair = solve({...request,pools:{...shared,mid:[...shared.mid,'Viktor']}});
  assert.equal(repair.options[0].lineup.jungle,'Gragas');
  assert.equal(repair.options[0].lineup.mid,'Viktor');
});
