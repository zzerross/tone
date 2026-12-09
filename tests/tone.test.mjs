import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { profile, gainPlan, ampSettings, buildChain, ampMaxSat } from "../js/tone.js";

const load = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url))).items;
const amps = load("amps.json"), drives = load("drives.json"), cabs = load("cabs.json"), guitars = load("guitars.json");
const byId = (arr, id) => arr.find((x) => x.id === id);

test("데이터: id가 고유하고 필수 값이 범위 안에 있다", () => {
  for (const [arr, keys] of [[amps, ["bright", "headroom", "gain"]], [drives, ["bright", "gain"]], [cabs, ["bright", "low"]]]) {
    assert.equal(new Set(arr.map((x) => x.id)).size, arr.length);
    for (const x of arr) {
      assert.ok(["s", "f", "m"].includes(x.mid), x.id);
      for (const k of keys) assert.ok(x[k] >= 1 && x[k] <= 5, `${x.id}.${k}`);
    }
  }
  assert.equal(amps.length, 51);
  assert.equal(cabs.length, 80);
});

test("하이게인 앰프는 클린 앰프보다 최대 포화도가 크다", () => {
  assert.ok(ampMaxSat(byId(amps, "rector-dual-v")) > ampMaxSat(byId(amps, "black-twin")));
});

test("텔레 브릿지 + 밝은 앰프 + 밝은 스피커는 고음이 쌓인다", () => {
  const tele = byId(guitars, "tele-ultra2");
  const p = profile({ pos: tele.positions[0], amp: byId(amps, "black-twin"), cab: byId(cabs, "voxy-2x12-a") });
  assert.ok(p.total.high > 3);
});

test("EQ 추천은 남는 고음을 줄인다", () => {
  const tele = byId(guitars, "tele-ultra2");
  const ctx = { guitar: tele, pos: tele.positions[0], amp: byId(amps, "marshell-800"), cab: byId(cabs, "v30-4x12"), target: "crunch" };
  const r = buildChain(ctx);
  assert.ok(r.after.high < r.prof.total.high);
  assert.ok(r.amp.knobs.find((k) => k.name === "Treble").value < 50);
});

test("클린 앰프로 리드 게인은 닿지 않는다고 알려준다", () => {
  const plan = gainPlan({ amp: byId(amps, "black-twin"), target: "lead" });
  assert.equal(plan.reachable, false);
  const withPedal = gainPlan({ amp: byId(amps, "black-twin"), pedals: [byId(drives, "black-tail")], target: "lead" });
  assert.ok(withPedal.ampNeed < plan.ampNeed);
});

test("앰프 노브 추천은 해당 앰프에 있는 노브만 낸다", () => {
  const a = byId(amps, "tweed-chap");
  const s = ampSettings(a, { low: 0, mid: 0, high: 1 }, gainPlan({ amp: a, target: "edge" }));
  assert.deepEqual(s.knobs.map((k) => k.name), a.knobs);
});
