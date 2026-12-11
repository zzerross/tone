import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { profile, gainPlan, ampSettings, buildChain, ampMaxSat, recommendCabs, avgPos, advice } from "../js/tone.js";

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
  assert.equal(amps.length, 69);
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

test("i18n: every key tone.js can emit has English and Korean text", async () => {
  const { DICT } = await import("../js/i18n.js");
  const keys = new Set();
  for (const g of guitars) for (const pos of g.positions) for (const amp of amps) for (const target of ["clean", "edge", "crunch", "lead"]) {
    const ped = [drives[amps.indexOf(amp) % drives.length], drives.find((d) => d.type === "fuzz")];
    const r = buildChain({ guitar: g, pos, amp, cab: cabs[amps.indexOf(amp)], pedals: ped, target, voicing: "scoop" });
    for (const a of [...r.advice.warn, ...r.advice.tips]) keys.add(`adv.${a.k}`);
    for (const k of [...r.amp.knobs, ...r.cab, ...r.pedals.flatMap((p) => p.knobs)]) {
      if (k.note) keys.add(`n.${k.note}`);
      if (typeof k.value === "string") keys.add(`v.${k.value}`);
    }
    for (const x of recommendCabs({ guitar: g, pos, amp, pedals: ped, target, voicing: "scoop" }, cabs)) keys.add(`rc.${x.k}`).add(`rc.why.${x.why}`);
  }
  assert.ok(keys.size > 10);
  for (const k of keys) for (const l of ["en", "ko"]) assert.ok(DICT[l][k], `${l} ${k}`);
  assert.deepEqual(Object.keys(DICT.en).sort(), Object.keys(DICT.ko).sort());
});

test("data: text fields are bilingual and every item belongs to a family", () => {
  const walk = (o, path) => {
    if (o && typeof o === "object" && !Array.isArray(o) && ("en" in o || "ko" in o)) {
      assert.ok(o.en && o.ko, path);
      assert.ok(!/[가-힣]/.test(o.en), `Korean in en: ${path}`);
    } else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) walk(v, `${path}.${k}`);
    else if (typeof o === "string") assert.ok(!/[가-힣]/.test(o), `untranslated: ${path}`);
  };
  for (const f of ["amps", "drives", "cabs", "guitars"]) {
    const j = JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url)));
    walk(j.items, f);
    if (f !== "guitars") {
      const ids = new Set(j.meta.families.map((x) => x.id));
      for (const x of j.items) assert.ok(ids.has(x.family), `${f} ${x.id} family`);
      for (const id of ids) assert.ok(j.items.some((x) => x.family === id), `${f} empty family ${id}`);
    }
  }
});

test("앰프의 stock은 실제 캐비닛 id를 가리킨다", () => {
  for (const a of amps) for (const id of a.stock || []) assert.ok(byId(cabs, id), `${a.id} → ${id}`);
});

test("캐비닛 추천: 원래 짝이 먼저, 그다음 균형 캐비닛 하나와 IR 하나", () => {
  const tele = byId(guitars, "tele-ultra2");
  const ctx = { guitar: tele, pos: tele.positions[0], pedals: [], amp: byId(amps, "black-deluxe"), target: "edge", voicing: "flat" };
  const r = recommendCabs(ctx, cabs);
  assert.deepEqual(r.map((x) => x.why), ["stock", "cab", "ir"]);
  assert.equal(r[0].cab.id, "black-dlx-1x12-b");
  assert.notEqual(r[1].cab.block, "Celestion IR");
  assert.equal(r[2].cab.block, "Celestion IR");
  assert.ok(!r.slice(1).some((x) => x.cab.id === r[0].cab.id));
  // stock이 없는 앰프는 균형 추천 두 개만
  assert.deepEqual(recommendCabs({ ...ctx, amp: byId(amps, "jazz-clean") }, cabs).map((x) => x.why), ["cab", "ir"]);
});

test("하이게인 목표에서는 오픈 백 캐비닛을 추천하지 않는다", () => {
  const strat = byId(guitars, "strat-2005") || guitars[1];
  const r = recommendCabs({ guitar: strat, pos: strat.positions[0], pedals: [], amp: byId(amps, "rector-dual-v"), target: "lead", voicing: "scoop" }, cabs);
  for (const x of r.slice(1)) assert.equal(x.cab.open, false, x.cab.id);
});

test("캐비닛 추천은 픽업 포지션에 따라 바뀌지 않는다", () => {
  const tele = byId(guitars, "tele-ultra2");
  const base = { guitar: tele, pedals: [], amp: byId(amps, "marshell-800"), target: "crunch", voicing: "flat" };
  const ids = (pos) => recommendCabs({ ...base, pos }, cabs).map((x) => x.cab.id).join();
  for (const pos of tele.positions) assert.equal(ids(pos), ids(tele.positions[0]));
});

test("체인 결과는 픽업 포지션과 무관하고, 튀는 포지션은 경고로 알린다", () => {
  const tele = byId(guitars, "tele-ultra2");
  const ctx = { guitar: tele, pedals: [], amp: byId(amps, "black-deluxe"), cab: byId(cabs, "black-dlx-1x12-b"), target: "edge", voicing: "flat" };
  const a = buildChain({ ...ctx, pos: tele.positions[0] }), b = buildChain({ ...ctx, pos: tele.positions[2] });
  assert.deepEqual(a.amp.knobs, b.amp.knobs);
  assert.deepEqual(a.after, b.after);
  // 평균 고음 +1.0이면 브릿지(평균보다 +1.0 밝음)는 +2.0 → 브릿지 경고만
  const avg = avgPos(tele);
  const w = advice({ guitar: tele, pos: avg, pedals: [] }, { total: 2, pedals: [], reachable: true, ampNeed: 1 }, { low: 0, mid: 0, high: 1.0 }, "edge").warn.map((x) => x.k);
  assert.deepEqual(w, ["teleBridgeHigh"]);
});

test("amps with clean and dirty channels are split into one item per gain class", () => {
  for (const id of ["dumbell-ods-1", "dumbell-ods-2", "soloist-100-crunch", "petrus-lead", "fryman-hb", "boger-xt-red"]) assert.ok(byId(amps, id), id);
  assert.equal(byId(amps, "dumbell-ods-1").gain, 1);
  assert.equal(byId(amps, "dumbell-ods-2").gain, 2);
  const r = ampSettings(byId(amps, "superb-dual-drive"), { low: 0, mid: 0, high: 1 }, { ampKnob: 60 });
  assert.equal(r.knobs.find((k) => k.name === "Volume 1").value, 60);
  assert.ok(r.knobs.find((k) => k.name === "Tone 2").value < 50);
});

test("NAM search query keeps the gear name and drops channel notes", async () => {
  const { namQuery, namLink } = await import("../js/util.js");
  assert.equal(namQuery("Mesa/Boogie Mark IIC+ (Lead)"), "Mesa/Boogie Mark IIC+");
  assert.equal(namQuery({ en: "Boss SD-1 style", ko: "Boss SD-1 계열" }), "Boss SD-1");
  assert.equal(namQuery("Early overdrive in the Boss OD-1 style"), "Boss OD-1");
  assert.equal(namQuery("Ibanez TS-9 Tube Screamer"), "Ibanez TS-9 Tube Screamer");
  assert.equal(namQuery("Modified TS style"), "Tube Screamer");
  assert.ok(namLink("Dumble Overdrive Special").startsWith("https://www.google.com/search?q=site%3Atone3000.com%20Dumble"));
  for (const a of [...amps, ...drives]) assert.ok(namQuery(a.real).length >= 3, a.id);
});

test("amp gain follows the Ampero AMP category (Effect List: Clean / Drive / Hi Gain)", () => {
  const clean = ["tweed-chap", "tweed-lux", "tweed-prince", "black-deluxe", "black-prince", "brown-vibra", "brown-super",
    "voxy-15-tb", "match-30-clean", "dr-66", "press-wrecker", "pool-wrecker", "black-twin", "dumbell-ods-1"];
  for (const id of clean) assert.equal(byId(amps, id).gain, 1, id);
  for (const id of ["baseman-bright", "marshell-800", "dumbell-ods-2", "fryman-b"]) assert.equal(byId(amps, id).gain, 2, id);
  for (const id of ["marshell-900", "fryman-hb", "rector-dual-v"]) assert.equal(byId(amps, id).gain, 3, id);
});

test("every amp has an Effect List summary in both languages", () => {
  for (const a of amps) assert.ok(a.pdf && a.pdf.en.length > 20 && a.pdf.ko.length > 10, a.id);
});

test("cab and IR name terms are valid regexes and explain every name", () => {
  const meta = JSON.parse(readFileSync(new URL("../data/cabs.json", import.meta.url))).meta;
  for (const c of cabs) {
    const list = meta.terms[c.block === "Celestion IR" ? "irs" : "cabs"];
    const hit = list.filter((x) => new RegExp(x.m).test(c.name));
    assert.ok(hit.length >= 2, `${c.name}: ${hit.map((x) => x.k)}`);
    for (const x of list) assert.ok(x.en && x.ko && (!x.snd || (x.snd.en && x.snd.ko)), x.k);
  }
  const ir = (n) => meta.terms.irs.filter((x) => new RegExp(x.m).test(n)).map((x) => x.k);
  assert.ok(ir("V30 4x12").includes("Close"));
  assert.ok(ir("Blue 1x12 Open").includes("Open") && !ir("Blue 1x12 Open").includes("Close"));
});

test("every Celestion speaker term and Open/Close has a sound tendency", () => {
  const irs = JSON.parse(readFileSync(new URL("../data/cabs.json", import.meta.url))).meta.terms.irs;
  for (const k of ["Close", "Open", "Blue", "G12H-A", "G12H-C", "G12M-C", "Green", "V30", "G12-65"]) assert.ok(irs.find((x) => x.k === k).snd, k);
});
