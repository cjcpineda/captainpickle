import { test } from "node:test";
import assert from "node:assert/strict";
import { mixPairs } from "./mix.ts";
import { assign, canPlay, emptyPlan, gameCounts, matchFormats, overusedPairs, pairCounts, setCourts, setPlaying, sittingOut } from "./plan.ts";

const withPlayers = (...names: string[]) => names.reduce((plan, name) => setPlaying(plan, name, true), emptyPlan());

test("gender leagues play one format; mixed leagues alternate", () => {
  assert.deepEqual(new Set(matchFormats("NJ / PA 4.0 Womens").flat()), new Set(["womens"]));
  assert.deepEqual(new Set(matchFormats("NJ / PA 4.0 Mens").flat()), new Set(["mens"]));
  assert.deepEqual(matchFormats("NJ / PA 4.0").slice(0, 2), [
    ["mixed", "mixed", "mixed", "mixed"],
    ["womens", "womens", "mens", "mens"],
  ]);
});

test("mixed lists the man first, and unknown genders fit anywhere", () => {
  assert.equal(canPlay({ name: "Al", gender: "M" }, "mixed", 0), true);
  assert.equal(canPlay({ name: "Al", gender: "M" }, "mixed", 1), false);
  assert.equal(canPlay({ name: "Sam", gender: null }, "womens", 0), true);
});

test("picking a player twice in a round moves them", () => {
  let plan = assign(withPlayers("Ann", "Bea"), 0, 0, 0, "Ann");
  plan = assign(plan, 0, 2, 1, "Ann");
  assert.deepEqual(plan.rounds[0], [["", ""], ["", ""], ["", "Ann"], ["", ""]]);
  assert.deepEqual(sittingOut(plan, 0), ["Bea"]);
});

test("marking a player out clears them from every round", () => {
  const plan = setPlaying(assign(withPlayers("Ann"), 3, 0, 0, "Ann"), "Ann", false);
  assert.deepEqual(plan, emptyPlan());
});

test("counts games by type, and flags pairs over the limit", () => {
  let plan = withPlayers("Ann", "Bea");
  for (const round of [0, 1, 2]) plan = assign(assign(plan, round, 0, 0, "Ann"), round, 0, 1, "Bea");
  assert.deepEqual(gameCounts(plan, matchFormats(null))[0], { name: "Ann", games: 3, mixed: 2, gendered: 1, sitsOut: [] });
  assert.deepEqual(overusedPairs(plan), ["Ann & Bea"]);
});

test("practice flags a repeated pair sooner than match day", () => {
  let plan = withPlayers("Ann", "Bea");
  for (const round of [0, 1]) plan = assign(assign(plan, round, 0, 0, "Ann"), round, 0, 1, "Bea");
  assert.deepEqual(overusedPairs(plan), ["Ann & Bea"]);
  assert.deepEqual(overusedPairs({ ...plan, kind: "match" }), []);
});

test("mixing pairs keeps picks, evens out games and avoids repeat partners", () => {
  const formats = matchFormats("4.0 Womens");
  for (const size of [8, 9, 10, 12, 14]) {
    const names = Array.from({ length: size }, (_, i) => `P${i}`);
    const start = assign(withPlayers(...names), 0, 0, 0, "P3");
    const mix = mixPairs(start, names.map((name) => ({ name, gender: "F" as const })), formats);
    assert.equal(mix.rounds[0][0][0], "P3");
    for (const games of mix.rounds) assert.equal(new Set(games.flat()).size, 8);
    const games = gameCounts(mix, formats).map((p) => p.games);
    assert.ok(Math.max(...games) - Math.min(...games) <= 1, `${size} players: uneven games`);
    // Eight players only have 28 possible pairs for 32 spots, so a few must repeat.
    assert.ok(Math.max(...pairCounts(mix).values()) <= (size === 8 ? 2 : 1), `${size} players: repeated pair`);
  }
});

test("with fewer than eight players, mixing fills one court and leaves the other empty", () => {
  const names = ["A", "B", "C", "D", "E"];
  const mix = mixPairs(withPlayers(...names), names.map((name) => ({ name, gender: null })), matchFormats("4.0 Womens"));
  for (const games of mix.rounds) assert.equal(games.flat().filter(Boolean).length, 4);
});

test("a third court adds two pairs a round, and mixing uses it", () => {
  const formats = matchFormats("4.0 Womens", 6);
  for (const size of [12, 13, 14]) {
    const names = Array.from({ length: size }, (_, i) => `P${i}`);
    const start = setCourts(withPlayers(...names), 3);
    const mix = mixPairs(start, names.map((name) => ({ name, gender: "F" as const })), formats);
    for (const pairs of mix.rounds) assert.equal(new Set(pairs.flat().filter(Boolean)).size, 12);
    assert.ok(Math.max(...pairCounts(mix).values()) === 1, `${size} players: repeated pair`);
    assert.equal(setCourts(mix, 2).rounds[0].length, 4);
  }
});
