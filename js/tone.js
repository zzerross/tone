// 톤 계산 모델. DOM에 의존하지 않는 순수 함수만 둔다 (node:test로 테스트).
// 모든 값은 감으로 정한 휴리스틱이다. 실제 소리를 측정한 값이 아니다.

export const MID = { s: -1.5, f: 0, m: 1.5 };
export const VOICING = { flat: 0, mid: 1.2, scoop: -1.2 };
export const TARGETS = {
  clean: { label: "클린", need: 0.8 },
  edge: { label: "엣지 오브 브레이크업", need: 2.0 },
  crunch: { label: "크런치", need: 3.0 },
  lead: { label: "리드 · 하이게인", need: 4.3 },
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const r5 = (v) => Math.round(v / 5) * 5;
const r1 = (v) => Math.round(v * 10) / 10;

// ---- 주파수 밸런스 ----------------------------------------------------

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
  if (pos) parts.push({ label: "기타", ...guitarPart(pos) });
  pedals.forEach((d) => parts.push({ label: d.name, ...pedalPart(d) }));
  if (amp) parts.push({ label: amp.name, ...ampPart(amp) });
  if (cab) parts.push({ label: cab.name, ...cabPart(cab) });
  const total = { low: 0, mid: 0, high: 0 };
  for (const p of parts) for (const b of ["low", "mid", "high"]) total[b] += p[b];
  for (const b of ["low", "mid", "high"]) total[b] = r1(total[b]);
  return { parts, total };
}

// ---- 게인 배분 --------------------------------------------------------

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
  if (s < 1.3) return "클린";
  if (s < 2.5) return "엣지";
  if (s < 3.6) return "크런치";
  return "리드 · 하이게인";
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

// ---- 추천 세팅 --------------------------------------------------------

const GAIN_NAMES = ["Gain", "Drive", "Sustain", "Fuzz", "Boost"];

export function ampSettings(amp, total, plan, voicing = "flat") {
  const has = (n) => amp.knobs.includes(n);
  const gainName = has("Gain") ? "Gain" : "Volume";
  const vt = VOICING[voicing];
  const out = [];
  const comp = { low: 0, mid: 0, high: 0 };
  for (const n of amp.knobs) {
    let v, note = "";
    if (n === gainName) { v = plan.ampKnob; note = "목표 게인에 맞춘 값"; }
    else if (n === "Input") { v = 50; note = "입력 감도, 기본값에서 시작"; }
    else if (n === "Bass") { v = clamp(r5(50 - total.low * 8), 10, 90); comp.low += (50 - v) / 8; }
    else if (n === "Middle") { v = clamp(r5(50 + (vt - total.mid) * 7), 10, 90); comp.mid += (v - 50) / 7; }
    else if (n === "Treble") { v = clamp(r5(50 - total.high * (has("Presence") ? 6 : 8)), 10, 90); comp.high += (50 - v) / 8; }
    else if (n === "Presence") { v = clamp(r5(50 - total.high * 3), 10, 90); comp.high += ((50 - v) / 8) * 0.5; }
    else if (n === "Tone") { v = clamp(r5(50 - total.high * 8), 10, 90); comp.high += (50 - v) / 8; }
    else if (n === "Tone Cut") { v = clamp(r5(30 + total.high * 12), 0, 90); comp.high += (v - 30) / 12; note = "올릴수록 고음이 깎임"; }
    else if (n === "Edge") { v = clamp(r5(50 - total.high * 6), 10, 90); comp.high += ((50 - v) / 8) * 0.7; }
    else if (n === "Bright") { v = total.high < -0.8 ? "켬" : "끔"; if (v === "켬") comp.high -= 0.8; }
    else { v = 50; note = "전체 음량에 맞춰 조절"; }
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
  const inv = d.id === "magic-t"; // Timmy 계열 EQ는 돌릴수록 깎인다
  return d.knobs.map((n) => {
    let v, note = "";
    if (GAIN_NAMES.includes(n)) { v = p ? p.knob : 30; note = "목표 게인 기준"; }
    else if (n === "Tone" || n === "Spectrum") v = clamp(r5(50 - total.high * 6), 20, 80);
    else if (n === "Filter") { v = clamp(r5(50 + total.high * 6), 20, 80); note = "시계 방향이 어두움"; }
    else if (n === "Treble") v = clamp(r5(inv ? 50 + total.high * 6 : 50 - total.high * 6), 20, 80);
    else if (n === "Bass") v = clamp(r5(inv ? 50 + total.low * 6 : 50 - total.low * 6), 20, 80);
    else if (n === "Middle") v = clamp(r5(50 + (VOICING[voicing] - total.mid) * 5), 20, 80);
    else if (n === "Volume" || n === "Level") {
      const push = ampGainy && (d.type === "od" || d.type === "boost");
      v = push ? 65 : 50; note = push ? "앰프 입력을 밀어줌" : "바이패스와 음량 맞춤";
    }
    else if (n === "Tight" || n === "Low Cut") v = total.low > 1 ? 60 : 40;
    else if (n === "Gate") v = plan.need >= 4 ? 30 : 10;
    else if (n === "Attack") { v = "3단"; note = "6단 중, 올릴수록 타이트"; }
    else v = 50;
    return { name: n, value: v, note };
  });
}

export function cabSettings(after, plan) {
  const s = plan.total;
  const lowCut = s >= 3 && after.low > 1 ? "100~120Hz" : s >= 3 ? "80Hz 안팎" : "60~80Hz";
  const highCut = after.high > 1.5 ? "6~7kHz" : s >= 3 ? "8kHz 안팎" : "10kHz 이상";
  return [
    { name: "Low Cut", value: lowCut, note: s >= 3 ? "게인이 높을수록 저음을 정리" : "" },
    { name: "High Cut", value: highCut, note: after.high > 1.5 ? "쏘는 고음 정리" : "" },
  ];
}

// ---- 경고와 팁 --------------------------------------------------------

export function advice({ guitar, pos, pedals = [], amp }, plan, after, target) {
  const warn = [], tips = [];
  const tele = guitar && guitar.id.startsWith("tele");
  if (after.high > 1.5) warn.push(tele && pos && pos.id === "bridge"
    ? "텔레 브릿지에 고음이 쏠 수 있어요. 캐비닛 High Cut을 낮추거나 어두운 스피커를 써 보세요."
    : "고음이 많이 남아요. 캐비닛 High Cut을 낮추거나 어두운 스피커를 써 보세요.");
  if (after.low > 1.5 && plan.total >= 3) warn.push("게인이 높은데 저음이 많아 뭉칠 수 있어요. Low Cut을 올리거나 TS 계열 부스트를 앞에 두세요.");
  if (after.mid < -1.5) warn.push("미드가 많이 빠졌어요. 혼자 칠 땐 좋지만 밴드 안에선 묻힐 수 있어요.");
  if (amp && !plan.reachable) warn.push(`${amp.name}만으로는 목표 게인에 못 미쳐요. 드라이브 페달을 더하거나 더 하이게인 앰프를 고르세요.`);
  if (target === "clean" && plan.pedals.some((p) => p.sat > 1)) warn.push("목표는 클린인데 게인 페달이 켜져 있어요.");
  const fz = pedals.findIndex((d) => d.type === "fuzz");
  if (fz > 0) warn.push("퍼즈는 체인 맨 앞에 둘 때 기타 볼륨으로 클린업이 잘 돼요.");
  if (amp && pedals.length && plan.ampNeed < 0.5) tips.push("게인은 페달이 거의 다 만들고 있어요. 앰프는 클린하게 두는 '페달 플랫폼' 구성이에요.");
  if (amp && amp.gain === 3 && pedals.some((d) => d.tight >= 1 && d.gain <= 2)) tips.push("로우게인 부스트로 저음을 조여 타이트한 하이게인을 만드는 고전적인 조합이에요.");
  if (guitar && amp) {
    const fit = tele ? amp.tele : amp.strat;
    if (fit === 0) warn.push(`${amp.name}은 ${tele ? "텔레" : "스트랫"}와 궁합이 낮은 편이에요.`);
    if (fit === 2) tips.push(`${amp.name}은 ${tele ? "텔레" : "스트랫"}와 잘 맞는 앰프예요.`);
  }
  if (pos && (pos.id === "bridge-mid" || pos.id === "mid-neck")) tips.push("하프톤 포지션은 미드가 빠져 '쿽' 소리가 나요. 앰프 Middle을 조금 올려도 좋아요.");
  return { warn, tips };
}

export function buildChain(ctx) {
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
