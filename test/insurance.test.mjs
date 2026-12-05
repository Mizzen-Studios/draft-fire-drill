import assert from "node:assert/strict";
import test from "node:test";
import { scanBans, solve } from "../public/engine.mjs";

const preferred = { top: "Ornn", jungle: "Vi", mid: "Ahri", bot: "Jinx", support: "Rell" };
const pools = {
  top: ["Ornn", "Gnar"],
  jungle: ["Vi", "Sejuani"],
  mid: ["Ahri", "Orianna"],
  bot: ["Jinx", "Xayah"],
  support: ["Rell", "Nautilus"],
};
const base = { pools, preferred, burned: [], opponentBan: null };

test("scans each original pick independently in role order without mutating input", () => {
  const input = structuredClone(base);
  const before = structuredClone(input);
  Object.values(input.pools).forEach(Object.freeze);
  Object.freeze(input.pools);
  Object.freeze(input.preferred);
  Object.freeze(input.burned);
  Object.freeze(input);
  assert.deepEqual(scanBans(input), {
    available: true,
    reason: null,
    results: Object.entries(preferred).map(([role, champion]) => ({
      role, champion, legalCount: 16, blockedRoles: [],
    })),
  });
  assert.deepEqual(input, before);
});

test("reports zero lineups and all roles stranded by flex contention", () => {
  const input = {
    ...base,
    pools: { top: ["Ornn", "Flex"], jungle: ["Vi", "Flex"], mid: ["Ahri"], bot: ["Jinx"], support: ["Rell"] },
  };
  const result = scanBans(input);
  assert.deepEqual(result.results[2], {
    role: "mid", champion: "Ahri", legalCount: 0, blockedRoles: ["mid"],
  });
  assert.equal(result.results[0].legalCount, 1);
  assert.deepEqual(result.results[0].blockedRoles, []);

  const contention = {
    ...base,
    pools: { top: ["Ornn", "Flex"], jungle: ["Vi", "Flex"], mid: ["Ahri", "Ornn", "Vi"], bot: ["Jinx"], support: ["Rell"] },
    burned: ["Ornn"],
    preferred: { ...preferred, top: "Flex", jungle: "Vi" },
  };
  assert.deepEqual(scanBans(contention).results[1], {
    role: "jungle", champion: "Vi", legalCount: 0, blockedRoles: ["top", "jungle"],
  });
});

test("does not scan with an active current exclusion or an invalid original", () => {
  assert.deepEqual(scanBans({ ...base, opponentBan: "Gnar" }), {
    available: false, reason: "current-exclusion", results: [],
  });
  for (const input of [
    { ...base, burned: ["Ornn"] },
    { ...base, preferred: { ...preferred, top: "Vi" } },
    { ...base, preferred: { ...preferred, top: "Missing" } },
  ]) {
    assert.deepEqual(scanBans(input), { available: false, reason: "invalid-original", results: [] });
  }
});

test("retains solver validation and counts at the maximum pool size", () => {
  const maxPools = Object.fromEntries(Object.keys(pools).map(role => [
    role, Array.from({ length: 8 }, (_, i) => `${role}${i}`),
  ]));
  const input = {
    pools: maxPools,
    preferred: Object.fromEntries(Object.keys(pools).map(role => [role, `${role}0`])),
    burned: [], opponentBan: null,
  };
  assert.deepEqual(scanBans(input).results.map(result => result.legalCount), Array(5).fill(7 * 8 ** 4));
  assert.throws(() => scanBans({ ...input, opponentBan: "active", burned: null }), /burned must be an array/);
  assert.throws(() => scanBans({ ...input, pools: { ...maxPools, top: [...maxPools.top, "extra"] } }), /at most 8/);
  assert.equal(solve(input).legalCount, 8 ** 5);
});