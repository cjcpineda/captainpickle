import { test } from "node:test";
import assert from "node:assert/strict";
import { assign, canPlay, emptyPlan, gameCounts, matchFormats, overusedPairs, setPlaying, sittingOut } from "./plan.ts";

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
