// Tone model. Pure functions only, no DOM (tested with node:test).
// Every number is a hand-tuned heuristic, not a measurement of real sound.
// Text comes back as i18n keys (knob notes "n.*", values "v.*", advice "adv.*"); the UI translates them.

export const MID = { s: -1.5, f: 0, m: 1.5 };
export const VOICING = { flat: 0, mid: 1.2, scoop: -1.2 };
export const TARGETS = {
  clean: { need: 0.8 },
  edge: { need: 2.0 },
  crunch: { need: 3.0 },
  lead: { need: 4.3 },
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const r5 = (v) => Math.round(v / 5) * 5;
const r1 = (v) => Math.round(v * 10) / 10;

// ---- frequency balance ----------------------------------------------------

export function guitarPart(pos) {
  return { low: pos.low, mid: pos.mid, high: pos.high };
}

export function pedalPart(d) {
  const k = d.type === "boost" ? 0.6 : 1;
  return {
    low: k * (-d.tight * 0.7 + (d.mid === "s" ? 0.4 : 0)),
    mid: k * MID[d.mid] * 0.9,
    high: k * (d.bright - 3) * 0.7,
  };
}

export function ampPart(a) {
  return {
    low: a.mid === "s" ? 0.6 : a.mid === "m" ? -0.3 : 0,
    mid: MID[a.mid],
    high: a.bright - 3,
  };
}

export function cabPart(c) {
  return { low: (c.low - 3) * 0.6, mid: MID[c.mid] * 0.7, high: (c.bright - 3) * 0.8 };
}

export function profile({ pos, pedals = [], amp, cab }) {
  const parts = [];
  if (pos) parts.push({ label: "guitar", ...guitarPart(pos) });
  pedals.forEach((d) => parts.push({ label: d.name, ...pedalPart(d) }));
  if (amp) parts.push({ label: amp.name, ...ampPart(amp) });
  if (cab) parts.push({ label: cab.name, ...cabPart(cab) });
  const total = { low: 0, mid: 0, high: 0 };
  for (const p of parts) for (const b of ["low", "mid", "high"]) total[b] += p[b];
  for (const b of ["low", "mid", "high"]) total[b] = r1(total[b]);
  return { parts, total };
}

// ---- gain staging --------------------------------------------------------

export function ampMaxSat(a) {
  return 1 + (5 - a.headroom) * 0.6 + (a.gain - 1) * 1.2;
}

const PEDAL_KNOB = {
  soft: { clean: 15, edge: 25, crunch: 45, lead: 60 },
  hard: { clean: 10, edge: 25, crunch: 45, lead: 65 },
};

export function pedalGainKnob(d, target) {
  return PEDAL_KNOB[d.type === "dist" || d.type === "fuzz" ? "hard" : "soft"][target];
}

export function pedalSat(d, knob) {
  return d.gain * (knob / 100) * (d.type === "boost" ? 0.8 : 1);
}

export function satLabel(s) {
  if (s < 1.3) return "clean";
  if (s < 2.5) return "edge";
  if (s < 3.6) return "crunch";
  return "lead";
}

export function gainPlan({ pos, pedals = [], amp, target = "crunch" }) {
  const need = TARGETS[target].need;
  const guitar = pos ? (pos.out - 2.5) * 0.5 : 0;
  const ped = pedals.map((d) => {
    const knob = pedalGainKnob(d, target);
    return { id: d.id, knob, sat: r1(pedalSat(d, knob)) };
  });
  const pedalSum = ped.reduce((s, p) => s + p.sat, 0);
  const max = amp ? ampMaxSat(amp) : 0;
  const ampNeed = need - guitar - pedalSum;
  const ampKnob = amp ? clamp(r5((ampNeed / max) * 100), 5, 95) : 0;
  const ampSat = (ampKnob / 100) * max;
  return {
    need,
    guitar: r1(guitar),
    pedals: ped,
    ampMax: r1(max),
    ampNeed: r1(ampNeed),
    ampKnob,
    reachable: !amp || ampNeed <= max * 0.95,
    total: r1(guitar + pedalSum + ampSat),
  };
}

// ---- suggested settings --------------------------------------------------------

const GAIN_NAMES = ["Gain", "Drive", "Sustain", "Fuzz", "Boost"];

export function ampSettings(amp, total, plan, voicing = "flat") {
  const has = (n) => amp.knobs.includes(n);
  // Gain knob: "Gain", else "Volume", else "Volume 1" (Superb Dual Drive has two linked channels).
  const gainName = ["Gain", "Volume", "Volume 1"].find(has) || "Gain";
  const vt = VOICING[voicing];
  const out = [];
  const comp = { low: 0, mid: 0, high: 0 };
  for (const n of amp.knobs) {
    let v, note = "";
    if (n === gainName) { v = plan.ampKnob; note = "gainTarget"; }
    else if (n === "Input") { v = 50; note = "input"; }
    else if (n === "Bass") { v = clamp(r5(50 - total.low * 8), 10, 90); comp.low += (50 - v) / 8; }
    else if (n === "Middle") { v = clamp(r5(50 + (vt - total.mid) * 7), 10, 90); comp.mid += (v - 50) / 7; }
    else if (n === "Treble") { v = clamp(r5(50 - total.high * (has("Presence") ? 6 : 8)), 10, 90); comp.high += (50 - v) / 8; }
    else if (n === "Presence") { v = clamp(r5(50 - total.high * 3), 10, 90); comp.high += ((50 - v) / 8) * 0.5; }
    else if (n === "Tone 1" || n === "Tone 2") { v = clamp(r5(50 - total.high * 8), 10, 90); comp.high += (50 - v) / 16; }
    else if (n === "Tone") { v = clamp(r5(50 - total.high * 8), 10, 90); comp.high += (50 - v) / 8; }
    else if (n === "Tone Cut") { v = clamp(r5(30 + total.high * 12), 0, 90); comp.high += (v - 30) / 12; note = "toneCut"; }
    else if (n === "Edge") { v = clamp(r5(50 - total.high * 6), 10, 90); comp.high += ((50 - v) / 8) * 0.7; }
    else if (n === "Bright") { v = total.high < -0.8 ? "on" : "off"; if (v === "on") comp.high -= 0.8; }
    else { v = 50; note = "level"; }
    out.push({ name: n, value: v, note });
  }
  const after = {
    low: r1(total.low - comp.low),
    mid: r1(total.mid + comp.mid - vt),
    high: r1(total.high - comp.high),
  };
  return { knobs: out, after };
}

export function pedalSettings(d, plan, total, voicing = "flat", ampGainy = false) {
  const p = plan.pedals.find((x) => x.id === d.id);
  const inv = d.id === "magic-t"; // Timmy-style EQ cuts as you turn it up
  return d.knobs.map((n) => {
    let v, note = "";
    if (GAIN_NAMES.includes(n)) { v = p ? p.knob : 30; note = "gainTarget"; }
    else if (n === "Tone" || n === "Spectrum") v = clamp(r5(50 - total.high * 6), 20, 80);
    else if (n === "Filter") { v = clamp(r5(50 + total.high * 6), 20, 80); note = "filter"; }
    else if (n === "Treble") v = clamp(r5(inv ? 50 + total.high * 6 : 50 - total.high * 6), 20, 80);
    else if (n === "Bass") v = clamp(r5(inv ? 50 + total.low * 6 : 50 - total.low * 6), 20, 80);
    else if (n === "Middle") v = clamp(r5(50 + (VOICING[voicing] - total.mid) * 5), 20, 80);
    else if (n === "Volume" || n === "Level") {
      const push = ampGainy && (d.type === "od" || d.type === "boost");
      v = push ? 65 : 50; note = push ? "pushAmp" : "matchLevel";
    }
    else if (n === "Tight" || n === "Low Cut") v = total.low > 1 ? 60 : 40;
    else if (n === "Gate") v = plan.need >= 4 ? 30 : 10;
    else if (n === "Attack") { v = "attack3"; note = "attack"; }
    else v = 50;
    return { name: n, value: v, note };
  });
}

export function cabSettings(after, plan) {
  const s = plan.total;
  const lowCut = s >= 3 && after.low > 1 ? "lc100" : s >= 3 ? "lc80" : "lc60";
  const highCut = after.high > 1.5 ? "hc6" : s >= 3 ? "hc8" : "hc10";
  return [
    { name: "Low Cut", value: lowCut, note: s >= 3 ? "lowCutGain" : "" },
    { name: "High Cut", value: highCut, note: after.high > 1.5 ? "highCutHarsh" : "" },
  ];
}

// ---- warnings and tips --------------------------------------------------------

export function advice({ guitar, pos, pedals = [], amp }, plan, after, target) {
  const warn = [], tips = [];
  const tele = guitar && guitar.id.startsWith("tele");
  const g = tele ? "tele" : "strat";
  // per-position checks against the shared settings: the brightest and the boomiest position
  const ps = (guitar && guitar.positions) || [];
  const dHigh = ps.length && pos ? Math.max(...ps.map((p) => p.high)) - pos.high : 0;
  const dLow = ps.length && pos ? Math.max(...ps.map((p) => p.low)) - pos.low : 0;
  if (after.high > 1.5) warn.push({ k: "highLeft" });
  else if (after.high + dHigh > 1.5) warn.push({ k: tele ? "teleBridgeHigh" : "bridgeHigh" });
  if (plan.total >= 3 && after.low > 1.5) warn.push({ k: "lowMud" });
  else if (plan.total >= 3 && after.low + dLow > 1.5) warn.push({ k: "neckMud" });
  if (after.mid < -1.5) warn.push({ k: "midScoop" });
  if (amp && !plan.reachable) warn.push({ k: "unreachable", amp: amp.name });
  if (target === "clean" && plan.pedals.some((p) => p.sat > 1)) warn.push({ k: "cleanGain" });
  const fz = pedals.findIndex((d) => d.type === "fuzz");
  if (fz > 0) warn.push({ k: "fuzzFirst" });
  if (amp && pedals.length && plan.ampNeed < 0.5) tips.push({ k: "pedalPlatform" });
  if (amp && amp.gain === 3 && pedals.some((d) => d.tight >= 1 && d.gain <= 2)) tips.push({ k: "tightBoost" });
  if (guitar && amp) {
    const fit = tele ? amp.tele : amp.strat;
    if (fit === 0) warn.push({ k: "fitBad", amp: amp.name, g });
    if (fit === 2) tips.push({ k: "fitGood", amp: amp.name, g });
  }
  if (ps.some((p) => p.id === "bridge-mid" || p.id === "mid-neck")) tips.push({ k: "halfTone" });
  return { warn, tips };
}

// The rig (and its settings) is shared by every pickup position, so the chain is computed for the
// guitar as a whole: the average of its positions. Position-specific risks come back as advice.
export function buildChain(input) {
  const ctx = { ...input, pos: avgPos(input.guitar, input.pos) };
  const prof = profile(ctx);
  const plan = gainPlan(ctx);
  const amp = ctx.amp ? ampSettings(ctx.amp, prof.total, plan, ctx.voicing) : null;
  const after = amp ? amp.after : prof.total;
  const ampGainy = !!ctx.amp && ctx.amp.gain >= 2;
  return {
    prof, plan, amp, after,
    pedals: (ctx.pedals || []).map((d) => ({ d, knobs: pedalSettings(d, plan, prof.total, ctx.voicing, ampGainy) })),
    cab: ctx.cab ? cabSettings(after, plan) : null,
    advice: advice(ctx, plan, after, ctx.target),
  };
}

// ---- cab / IR suggestions --------------------------------------------------------
// Two kinds of reason, kept apart so the UI can say which is which:
//  "stock"   the original amp's usual cab (amp.stock, a well-known pairing)
//  "balance" the cab that brings the chain's raw balance (guitar + pedals + amp) closest to the
//            wanted voicing. Rated from the same subjective values as everything else.
// Returns up to one stock pick, then the best Guitar Cab and the best Celestion IR by balance.
// The pickup position does not matter: the guitar counts as the average of all its positions.
export function cabScore(base, cab, { target = "edge", voicing = "flat", fam = null } = {}) {
  const c = cabPart(cab), heavy = target === "crunch" || target === "lead";
  const want = { low: heavy ? 0.6 : 0, mid: VOICING[voicing], high: 0 }; // high gain: a full, closed-back bottom
  const t = { low: base.low + c.low, mid: base.mid + c.mid, high: base.high + c.high };
  let s = 0.7 * (t.low - want.low) ** 2 + (t.mid - want.mid) ** 2 + (t.high - want.high) ** 2;
  if (heavy && cab.open) s += 0.4; // open backs loosen the lows at high gain
  if (fam && cab.family === fam) s -= 0.15; // on a near tie, stay close to the amp's own speaker family
  return { score: r1(s), t, want };
}

// Which band this cab helps most, as an i18n key suffix (rc.*).
function cabReason(base, cab, want) {
  const c = cabPart(cab);
  const gainOf = (b) => Math.abs(base[b] - want[b]) - Math.abs(base[b] + c[b] - want[b]);
  const b = ["high", "mid", "low"].reduce((m, k) => (gainOf(k) > gainOf(m) ? k : m), "high");
  if (gainOf(b) <= 0.05) return "even";
  return { high: c.high < 0 ? "tameHigh" : "addHigh", mid: c.mid > 0 ? "addMid" : "cutMid", low: c.low < 0 ? "tightLow" : "addLow" }[b];
}

export function avgPos(guitar, fallback) {
  const ps = guitar && guitar.positions;
  if (!ps || !ps.length) return fallback;
  const m = (k) => r1(ps.reduce((t, p) => t + p[k], 0) / ps.length);
  return { id: "all", low: m("low"), mid: m("mid"), high: m("high"), out: m("out") };
}

export function recommendCabs(ctx, cabs) {
  const { amp } = ctx;
  // Gear is chosen once for the whole guitar, not per pickup position (all positions get played),
  // so the guitar enters as the average of its positions.
  const base = profile({ ...ctx, pos: avgPos(ctx.guitar, ctx.pos), cab: null }).total;
  const stock = amp && amp.stock ? cabs.find((c) => c.id === amp.stock[0]) : null;
  const opts = { target: ctx.target, voicing: ctx.voicing, fam: stock && stock.family };
  const out = [];
  if (stock) out.push({ cab: stock, why: "stock", k: "stock" });
  const ranked = cabs.filter((c) => c !== stock)
    .map((c) => ({ cab: c, ...cabScore(base, c, opts) }))
    .sort((a, b) => a.score - b.score || a.cab.name.localeCompare(b.cab.name));
  for (const isIR of [false, true]) {
    const r = ranked.find((x) => (x.cab.block === "Celestion IR") === isIR);
    if (r) out.push({ cab: r.cab, why: isIR ? "ir" : "cab", k: cabReason(base, r.cab, r.want), score: r.score });
  }
  return out;
}
