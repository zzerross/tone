import { esc, col, FIT, store, namLink } from "./util.js";
import { t, tx } from "./i18n.js";
import { icon, ICON_DEFS } from "./icons.js";

// Interactive tone map.
// Overview: one bubble per family, placed at its members' average (x, y) and pushed apart so
// bubbles don't overlap. The dots inside a bubble are its members, colored by midrange voicing.
// Click a bubble to zoom into that family: the axes rescale to the family's range and every
// member gets its own labeled dot. Everything is drawn in screen space each frame so text stays sharp.

const MIDS = ["s", "f", "m"];
const CATS = {
  // Amps are split by gain class into three maps (amps.json, shared families and icons).
  ...Object.fromEntries([1, 2, 3].map((n) => [`amp${n}`, {
    kind: "amp", fit: true, src: "amps", icons: "amps", pick: (a) => a.gain === n, groups: () => [],
    norm: (a) => ({ x: a.bright, y: a.headroom, group: String(a.gain), sub: tx(a.real), tele: a.tele, strat: a.strat,
      chips: a.channels.concat(a.hq ? [t("chip.hq")] : []),
      meta: t("meta.amp", { mid: t(`mid.${a.mid}`), gain: t(`gain.${a.gain}`) }) }),
  }])),
  drives: {
    kind: "pedal", fit: true, flip: true,
    groups: () => ["boost", "od", "dist", "fuzz"].map((k) => [k, t(`type.${k}`)]),
    norm: (d) => ({ x: d.bright, y: d.gain, group: d.type, sub: tx(d.real), tele: d.tele, strat: d.strat,
      chips: [t(`type.${d.type}`)].concat(d.tight ? [t(d.tight > 1 ? "chip.tight2" : "chip.tight1")] : []),
      meta: `${t(`mid.${d.mid}`)} · ${t(`type.${d.type}`)}` }),
  },
  cabs: {
    kind: "cab", fit: false, flip: true, src: "cabs", pick: (c) => c.block !== "Celestion IR",
    groups: () => ["Guitar Cab S", "Guitar Cab L"].map((k) => [k, k.replace("Guitar ", "")]),
    norm: (c) => ({ x: c.bright, y: c.low, group: c.block, sub: `${tx(c.desc)} · ${tx(c.speaker)}`,
      chips: [c.block, c.size, t(c.open ? "chip.open" : "chip.closed")].concat(c.estimated ? [t("chip.est")] : []),
      meta: `${t(`mid.${c.mid}`)} · ${c.size}` }),
  },
  // Celestion IRs share cabs.json (and its families and icons) but get their own map.
  irs: {
    kind: "cab", fit: false, flip: true, src: "cabs", icons: "cabs", pick: (c) => c.block === "Celestion IR",
    groups: () => ["1x12", "2x12", "4x12"].map((k) => [k, k]),
    norm: (c) => ({ x: c.bright, y: c.low, group: c.size, sub: `${tx(c.desc)} · ${tx(c.speaker)}`,
      chips: [c.size, t(c.open ? "chip.open" : "chip.closed")],
      meta: `${t(`mid.${c.mid}`)} · ${c.size}` }),
  },
};
const D0 = { x0: 0.5, x1: 5.5, y0: 0.5, y1: 5.5 };
// Meter in the same colors as the map background: the fill shows the slice of the full 1-5 gradient up to v.
const bar = (v, k) => `<span class="pips p${k}" role="img" aria-label="${v} / 5">${[1, 2, 3, 4, 5].map((i) => `<i${i <= v ? ' class="on"' : ""}></i>`).join("")}</span>`;
const ease = (p) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
const lerpD = (a, b, p) => ({ x0: a.x0 + (b.x0 - a.x0) * p, x1: a.x1 + (b.x1 - a.x1) * p, y0: a.y0 + (b.y0 - a.y0) * p, y1: a.y1 + (b.y1 - a.y1) * p });

export function initMap(data, { addToChain }) {
  const $ = (id) => document.getElementById(id);
  const svg = $("map"), fig = $("fig");
  const saved = store.get("tone.map.v1", {});
  const st = { cat: saved.cat in CATS ? saved.cat : "amp2", mid: "all", group: "all", fit: "all", q: "", fam: null };
  const sel = { amp1: "black-twin", amp2: "marshell-800", amp3: "marshell-900", drives: "faun-drive", cabs: "black-1x12", irs: "v30-2x12" };
  let items = {};
  function build() {
    for (const k of Object.keys(CATS)) {
      const c = CATS[k];
      items[k] = data[c.src || k].filter(c.pick || (() => true)).map((r) => ({ id: r.id, name: r.name, label: r.name.split(" · ")[0], fam: r.family, m: r.mid,
        note: tx(r.note), real: r.real, pdf: r.pdf ? tx(r.pdf) : "", raw: r, ...CATS[k].norm(r) }));
    }
  }
  const cur = () => items[st.cat];
  const fams = () => { const c = CATS[st.cat]; return data.families[c.src || st.cat].filter((f) => items[st.cat].some((d) => d.fam === f.id)); };
  const famName = (id) => tx(fams().find((f) => f.id === id));
  const ok = (d) => (st.mid === "all" || d.m === st.mid) && (st.group === "all" || d.group === st.group)
    && (st.fit === "all" || (st.fit === "t" ? d.tele === 2 : d.strat === 2))
    && (!st.q || `${d.name} ${d.sub} ${famName(d.fam)} ${d.chips.join(" ")}`.toLowerCase().includes(st.q));
  const visible = () => cur().filter(ok);

  // ---- controls ---------------------------------------------------------
  function cats() {
    const btn = (k) => `<button type="button" data-cat="${k}" aria-pressed="${k === st.cat}">${t(`cat.${k}`)} <small>${items[k].length}</small></button>`;
    const keys = Object.keys(CATS), amps = keys.filter((k) => CATS[k].src === "amps");
    $("cats").innerHTML = `<span class="catgrp"><span class="catlab">${t("cat.amps")}</span>${amps.map(btn).join("")}</span>`
      + `<span class="catgrp">${keys.filter((k) => !amps.includes(k)).map(btn).join("")}</span>`;
  }
  $("cats").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b || b.dataset.cat === st.cat) return;
    Object.assign(st, { cat: b.dataset.cat, group: "all", fit: "all", q: "", fam: null });
    store.set("tone.map.v1", { cat: st.cat });
    view = null;
    cats(); filters(); render();
  });

  function voices() {
    $("voices").innerHTML = `<button type="button" data-v="all" aria-pressed="${st.mid === "all"}">${t("voice.all")}</button>`
      + MIDS.map((m) => `<button type="button" data-v="${m}" aria-pressed="${st.mid === m}" title="${esc(t(`mid.${m}.d`))}"><i class="dot v-${m}" style="background:${col(m)}"></i>${t(`mid.${m}`)}</button>`).join("");
  }
  $("voices").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    st.mid = b.dataset.v; voices(); render();
  });

  function filters() {
    const c = CATS[st.cat];
    const grp = (key, label, opts) => `<div class="grp"><span>${label}</span>${[["all", t("all")], ...opts].map(([v, l]) =>
      `<button type="button" class="f" data-k="${key}" data-v="${v}" aria-pressed="${st[key] === v}">${esc(l)}</button>`).join("")}</div>`;
    const gs = c.groups();
    $("filters").innerHTML = (gs.length ? grp("group", t(`${st.cat}.group`), gs) : "")
      + (c.fit ? grp("fit", t("fit"), [["t", t("tele")], ["st", t("strat")]]) : "")
      + `<input id="q" type="search" placeholder="${esc(t("search"))}" aria-label="${esc(t("search.aria"))}" value="${esc(st.q)}"><span id="count"></span>`;
  }
  $("filters").addEventListener("click", (e) => {
    const b = e.target.closest(".f"); if (!b) return;
    st[b.dataset.k] = b.dataset.v;
    $("filters").querySelectorAll(`.f[data-k=${b.dataset.k}]`).forEach((x) => x.setAttribute("aria-pressed", x === b));
    render();
  });
  $("filters").addEventListener("input", (e) => { if (e.target.id === "q") { st.q = e.target.value.trim().toLowerCase(); render(); } });

  // ---- cab / IR terms (Effect List) ---------------------------------------
  const termList = () => (CATS[st.cat].kind === "cab" ? data.terms[st.cat] || [] : []);
  // A term row: the Effect List meaning, then (if any) the sound tendency, which is an estimate.
  const term = (x) => `<dt>${esc(x.k)}</dt><dd>${esc(tx(x))}${x.snd
    ? `<span class="snd"><b>${t("snd.lab")}</b> ${esc(tx(x.snd))}</span>` : ""}</dd>`;
  // The terms that explain the selected cab's name ("m" is a regex on the name; "$^" never matches).
  function nameTerms(d) {
    const hit = termList().filter((x) => new RegExp(x.m).test(d.name));
    if (!hit.length) return "";
    return `<div class="src"><span class="srclab">${t("src.name")}</span><dl class="terms-dl">${hit.map(term).join("")}</dl>
      ${hit.some((x) => x.snd) ? `<p class="snd-note">${t("snd.mark")}</p>` : ""}</div>`;
  }
  function terms() {
    const el = $("terms"), list = termList();
    if (!list.length) { el.innerHTML = ""; return; }
    const open = el.querySelector("details")?.open ? " open" : "";
    el.innerHTML = `<details class="terms"${open}><summary>${t(`terms.${st.cat}`)}</summary>
      <dl class="terms-dl">${list.map(term).join("")}</dl>
      <p class="hint">${esc(tx(data.terms.note))} ${esc(tx(data.terms.sndNote))}</p></details>`;
  }

  // ---- detail panel -----------------------------------------------------
  function info() {
    const d = cur().find((x) => x.id === sel[st.cat]);
    if (!d || !ok(d)) { $("info").innerHTML = `<p class="real">${t("none")}</p>`; return; }
    const c = CATS[st.cat];
    const m = (l, v, k) => `<div class="meter"><span>${l}</span>${bar(v, k)}</div>`;
    $("info").innerHTML = `<p class="famtag"><button type="button" class="linkish" data-fam="${d.fam}">${esc(famName(d.fam))}</button></p>
      <h2>${esc(d.name)}</h2><p class="real">${esc(d.sub)}</p>
      <div class="chips">${d.chips.map((x) => `<span class="chip">${esc(x)}</span>`).join("")}<span class="chip" style="border-color:${col(d.m)};color:${col(d.m)}">${t(`mid.${d.m}`)}</span></div>
      ${m(t("x.name"), d.x, "x")}${m(t(`${st.cat}.y.name`), d.y, "y")}
      ${d.pdf ? `<div class="src"><span class="srclab">${t("src.pdf")}</span><p>${esc(d.pdf)}</p></div>` : ""}
      ${nameTerms(d)}
      <div class="src"><span class="srclab">${t("src.ours")}</span><p>${esc(d.note)}</p></div>
      ${c.fit ? `<div class="fit"><span>${t("tele")} <b>${FIT[d.tele]}</b></span><span>${t("strat")} <b>${FIT[d.strat]}</b></span><span style="color:var(--mute)">${t("fit.key")}</span></div>` : ""}
      <div class="acts"><button type="button" class="btn" id="add">${t("add")}</button>
        ${c.kind !== "cab" ? `<a class="nam" href="${esc(namLink(d.real))}" target="_blank" rel="noopener">${t("nam.find")} ↗</a>` : ""}</div>
      ${c.kind !== "cab" ? `<p class="hint nam-note">${t("nam.note")}</p>` : ""}`;
    $("add").onclick = () => addToChain(c.kind, d.id);
  }
  $("info").addEventListener("click", (e) => { const b = e.target.closest("[data-fam]"); if (b) zoomTo(b.dataset.fam); });

  // ---- layout -----------------------------------------------------------
  const ctx = document.createElement("canvas").getContext("2d");
  // labels are measured in the map's current font (it changes with the page style)
  const measure = (s, fs, w = 600) => { ctx.font = `${w} ${fs}px ${getComputedStyle(svg).getPropertyValue("--map-font") || "sans-serif"}`; return ctx.measureText(s).width; };
  let view = null; // { W, H, g, bubbles, zoom } for the current size and filters
  let anim = null; // { from, to, p, t0 }

  function geom() {
    const W = svg.clientWidth, H = svg.clientHeight, sm = W < 520;
    return { W, H, sm, L: sm ? 26 : 40, R: sm ? 6 : 10, T: sm ? 8 : 10, B: sm ? 28 : 34, fs: (sm ? 11.5 : 13) * (parseFloat(getComputedStyle(svg).getPropertyValue("--map-fs")) || 1) };
  }
  const sx = (g, D, x) => g.L + (x - D.x0) / (D.x1 - D.x0) * (g.W - g.L - g.R);
  // Map rule: left = dark, down = heavy (breaks up, more gain, fuller lows). Amps keep headroom
  // (clean) up; drives and cabs draw high values at the bottom (flip).
  const flip = () => !!CATS[st.cat].flip;
  const sy = (g, D, y) => g.T + (flip() ? y - D.y0 : D.y1 - y) / (D.y1 - D.y0) * (g.H - g.T - g.B);
  const ix = (g, D, X) => D.x0 + (X - g.L) / (g.W - g.L - g.R) * (D.x1 - D.x0);
  const iy = (g, D, Y) => { const f = (Y - g.T) / (g.H - g.T - g.B) * (D.y1 - D.y0); return flip() ? D.y0 + f : D.y1 - f; };

  // Push circles apart while pulling each toward its target point. Mutates x, y.
  function relax(cs, g, iters = 220, pull = 0.03, gap = 4) {
    for (let it = 0; it < iters; it++) {
      for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
        const a = cs[i], b = cs[j];
        let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        const min = a.r + b.r + gap;
        if (d >= min) continue;
        if (d < 0.01) { dx = Math.cos(i + j); dy = Math.sin(i + j); d = 1; }
        const push = (min - d) / 2;
        a.x -= dx / d * push; a.y -= dy / d * push; b.x += dx / d * push; b.y += dy / d * push;
      }
      for (const c of cs) {
        c.x += (c.tx - c.x) * pull; c.y += (c.ty - c.y) * pull;
        c.x = Math.min(g.W - g.R - c.r - 2, Math.max(g.L + c.r + 2, c.x));
        c.y = Math.min(g.H - g.B - c.r - 2, Math.max(g.T + c.r + 2, c.y));
      }
    }
  }

  // Greedy label placement: try spots around each circle, keep the one with the least overlap.
  // Label placement: candidate spots around each mark; greedy first pass, then a few refinement passes
  // where every label re-picks its best spot against all the others (fixes order effects).
  function placeLabels(cs, g, others = []) {
    const ovl = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    const foot = (c) => ({ x: c.x - c.r, y: c.y - c.r, w: c.r * 2, h: c.r * 2 });
    const all = cs.concat(others);
    const spotsOf = (c) => {
      const { w, h } = c.lab, r = c.r, gp = 4;
      return [
        [c.x + r + gp, c.y - h / 2], [c.x - w / 2, c.y + r + 2], [c.x - r - gp - w, c.y - h / 2], [c.x - w / 2, c.y - r - 2 - h],
        [c.x + r * 0.7, c.y + r * 0.7], [c.x - r * 0.7 - w, c.y + r * 0.7], [c.x + r * 0.7, c.y - r * 0.7 - h], [c.x - r * 0.7 - w, c.y - r * 0.7 - h],
        [c.x - w / 2, c.y + r + 12], [c.x - w / 2, c.y - r - 12 - h], [c.x + r + 14, c.y - h / 2], [c.x - r - 14 - w, c.y - h / 2],
      ].map(([x, y], i) => ({ x, y, w, h, i })).concat(
        // far spots with a leader line, for crowded clusters
        [[1, 0], [-1, 0], [0, 1], [0, -1], [0.75, 0.75], [-0.75, 0.75], [0.75, -0.75], [-0.75, -0.75]].map(([ux, uy], k) => {
          const d = r + 24, cx = c.x + ux * d + ux * w / 2, cy = c.y + uy * d + uy * h / 2;
          return { x: cx - w / 2, y: cy - h / 2, w, h, i: 12 + k, far: true };
        }));
    };
    const score = (c, b, placed) => {
      let s = b.far ? 500 + b.i : b.i * (b.i >= 8 ? 3 : 0.5);
      for (const o of placed) if (o.c !== c) s += ovl(b, o.b) * 25;
      const gap = (o) => Math.hypot(Math.max(b.x - o.x, 0, o.x - b.x - b.w), Math.max(b.y - o.y, 0, o.y - b.y - b.h)) - o.r;
      const own = gap(c);
      for (const o of all) if (o !== c) { s += ovl(b, foot(o)) * 12; if (!b.far && gap(o) < own + 3) s += 60 * b.h; }
      if (b.far) { // the leader line should not cross other marks
        const lx = Math.max(b.x, Math.min(c.x, b.x + b.w)), ly = Math.max(b.y, Math.min(c.y, b.y + b.h));
        for (const o of all) if (o !== c) { const t = Math.max(0, Math.min(1, ((o.x - c.x) * (lx - c.x) + (o.y - c.y) * (ly - c.y)) / ((lx - c.x) ** 2 + (ly - c.y) ** 2 || 1)));
          if (Math.hypot(c.x + t * (lx - c.x) - o.x, c.y + t * (ly - c.y) - o.y) < o.r) s += 400; }
      }
      const out = Math.max(0, g.L - b.x) + Math.max(0, b.x + b.w - (g.W - g.R)) + Math.max(0, g.T - b.y) + Math.max(0, b.y + b.h - (g.H - g.B));
      return s + out * b.h * 40;
    };
    const placed = [];
    for (const c of [...cs].sort((a, b) => b.r - a.r)) {
      const best = spotsOf(c).reduce((m, b) => { const v = score(c, b, placed); return v < m.v ? { b, v } : m; }, { v: Infinity }).b;
      placed.push({ c, b: best });
    }
    for (let pass = 0; pass < 6; pass++) {
      let moved = false;
      for (const pl of placed) {
        const cur = score(pl.c, pl.b, placed);
        const best = spotsOf(pl.c).reduce((m, b) => { const v = score(pl.c, b, placed); return v < m.v ? { b, v } : m; }, { v: cur, b: pl.b });
        if (best.b !== pl.b) { pl.b = best.b; moved = true; }
      }
      if (!moved) break;
    }
    for (const { c, b } of placed) { c.lab.x = b.x; c.lab.y = b.y; c.lab.dx = b.x - c.x; c.lab.dy = b.y - c.y; c.lab.far = !!b.far; }
  }


  function lines(text, fs, maxW) {
    if (measure(text, fs) <= maxW || !text.includes(" ")) return [text];
    let best = [text], bw = Infinity;
    // keep joiners ("·", "&") with the word before so a line never starts with one
    const words = text.split(" ").reduce((a, w) => { if ((w === "·" || w === "&") && a.length) a[a.length - 1] += ` ${w}`; else a.push(w); return a; }, []);
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(" "), b = words.slice(i).join(" "), w = Math.max(measure(a, fs), measure(b, fs));
      if (w < bw) { bw = w; best = [a, b]; }
    }
    return best;
  }

  function layout() {
    const g = geom(); if (!g.W || !g.H) return null;
    const vis = visible(), by = {};
    vis.forEach((d) => (by[d.fam] ??= []).push(d));
    const rb = g.sm ? 9 : 12, rk = g.sm ? 6.5 : 8.5;
    const bubbles = fams().filter((f) => by[f.id]).map((f) => {
      const ms = by[f.id].sort((a, b) => MIDS.indexOf(a.m) - MIDS.indexOf(b.m) || a.name.localeCompare(b.name));
      const mx = ms.reduce((s, d) => s + d.x, 0) / ms.length, my = ms.reduce((s, d) => s + d.y, 0) / ms.length;
      const sz = (g.sm ? 32 : 42) + Math.sqrt(ms.length) * 2, rows = Math.ceil(ms.length / 6);
      const r = sz / 2 + 2 + rows * 3, x = sx(g, D0, mx), y = sy(g, D0, my);
      const name = famName(f.id), ln = lines(name, g.fs, (g.sm ? 84 : 150) - measure(` ${ms.length}`, g.fs, 500));
      const w = Math.max(...ln.map((l, i) => measure(l, g.fs) + (i === ln.length - 1 ? measure(` ${ms.length}`, g.fs, 500) : 0)));
      return { id: f.id, name, ms, sz, x, y, tx: x, ty: y, r, lab: { ln, w: w + 2, h: ln.length * g.fs * 1.18 } };
    });
    relax(bubbles, g, 260, 0.03, 10);
    placeLabels(bubbles, g);
    // crowded clusters: nudge icons out from under other families' labels, then re-place
    for (let round = 0; round < 14; round++) {
      let hit = false;
      for (const a of bubbles) for (const o of bubbles) {
        if (o === a) continue;
        const L = a.lab, ox = Math.min(L.x + L.w, o.x + o.r) - Math.max(L.x, o.x - o.r), oy = Math.min(L.y + L.h, o.y + o.r) - Math.max(L.y, o.y - o.r);
        if (ox <= 0 || oy <= 0) continue;
        hit = true;
        const cx = L.x + L.w / 2, cy = L.y + L.h / 2, push = Math.min(ox, oy) / 2 + 1;
        if (ox < oy) { const d = Math.sign(o.x - cx) || 1; o.x += d * push; a.x -= d * push; }
        else { const d = Math.sign(o.y - cy) || 1; o.y += d * push; a.y -= d * push; }
      }
      if (!hit) break;
      relax(bubbles, g, 60, 0.005, 10);
      placeLabels(bubbles, g);
    }
    for (const b of bubbles) { // member dots inside, sunflower pattern
      // member voicing pips in rows of up to 6 under the icon
      const n = b.ms.length, dr = g.sm ? 2.1 : 2.5, gap = dr * 2 + 2.2, per = Math.min(6, n);
      b.dr = dr;
      b.dots = b.ms.map((d, k) => {
        const row = Math.floor(k / 6), inRow = row === Math.floor((n - 1) / 6) ? n - row * 6 : per;
        return { d, ox: ((k % 6) - (inRow - 1) / 2) * gap, oy: b.sz / 2 - 1 + row * gap };
      });
      b.dx = ix(g, D0, b.x); b.dy = iy(g, D0, b.y); // data-space center, so zoom transitions can move it
    }
    const v = { g, bubbles, zoom: null, vis };
    if (st.fam && by[st.fam]) v.zoom = zoomLayout(g, by[st.fam], vis);
    else st.fam = null;
    return v;
  }

  function zoomLayout(g, ms, vis) {
    const xs = ms.map((d) => d.x), ys = ms.map((d) => d.y);
    const span = (lo, hi, min) => { const c = (lo + hi) / 2, s = Math.max(min, hi - lo + 1.3); return [c - s / 2, c + s / 2]; };
    const [x0, x1] = span(Math.min(...xs), Math.max(...xs), g.sm ? 2.2 : 2.6), [y0, y1] = span(Math.min(...ys), Math.max(...ys), 2.2);
    const D = { x0, x1, y0, y1 }, r = g.sm ? 6.5 : 7.5;
    const pts = ms.map((d) => { const x = sx(g, D, d.x), y = sy(g, D, d.y); return { d, x, y, tx: x, ty: y, r: r + 3 }; });
    relax(pts, g, 260, 0.04, 6);
    pts.forEach((p) => { p.r = r; p.lab = { ln: [p.d.label], w: measure(p.d.label, g.fs) + 2, h: g.fs * 1.2 }; });
    placeLabels(pts, g);
    pts.forEach((p) => { p.dx = ix(g, D, p.x); p.dy = iy(g, D, p.y); });
    return { D, pts, ctx: vis.filter((d) => !ms.includes(d)) };
  }

  // Duotone filter: icons in one ink on paper (used by styles that set --duo:1). Colours are read from
  // the page so they follow the style and light/dark scheme.
  const probe = document.createElement("i");
  probe.hidden = true; document.body.append(probe);
  const rgb = (v) => { probe.style.color = `var(${v})`; return getComputedStyle(probe).color.match(/[\d.]+/g).slice(0, 3).map((n) => (n / 255).toFixed(3)); };
  function duo() {
    if (getComputedStyle(svg).getPropertyValue("--duo").trim() !== "1") return "";
    const ink = rgb("--ink"), paper = rgb("--card");
    return `<filter id="duo" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0.3 0.59 0.11 0 0 0.3 0.59 0.11 0 0 0.3 0.59 0.11 0 0 0 0 0 1 0"/>`
      + `<feComponentTransfer>${[0, 1, 2].map((i) => `<feFunc${"RGB"[i]} type="table" tableValues="${ink[i]} ${paper[i]}"/>`).join("")}</feComponentTransfer></filter>`;
  }

  // ---- painting ---------------------------------------------------------
  function paint() {
    if (!view) return;
    const { g, bubbles, zoom } = view;
    // p = 0 overview, 1 zoomed in. During animation interpolate domain and fade layers.
    let p = zoom ? 1 : 0, D = zoom ? zoom.D : D0;
    if (anim) { p = anim.zoomIn ? ease(anim.p) : 1 - ease(anim.p); D = lerpD(anim.from, anim.to, ease(anim.p)); }
    const k = (D0.x1 - D0.x0) / (D.x1 - D.x0); // zoom factor for bubble radii
    const X = (x) => sx(g, D, x), Y = (y) => sy(g, D, y);
    const yl = g.sm ? "ys" : "y", pw = g.W - g.R, ph = g.H - g.B;
    // Plot frame: paper plot, an inset hairline frame, a faint axis wash, and italic
    // quadrant captions (faded out when zoomed in) so position reads in words, not colors.
    let o = `<defs>${ICON_DEFS}${duo()}<clipPath id="plot"><rect x="${g.L}" y="${g.T}" width="${pw - g.L}" height="${ph - g.T}"/></clipPath>`
      + `<linearGradient id="wx" gradientUnits="userSpaceOnUse" x1="${X(1)}" y1="0" x2="${X(5)}" y2="0"><stop offset="0" class="wx0"/><stop offset="1" class="wx1"/></linearGradient>`
      + `<linearGradient id="wy" gradientUnits="userSpaceOnUse" x1="0" y1="${Y(flip() ? 5 : 1)}" x2="0" y2="${Y(flip() ? 1 : 5)}"><stop offset="0" class="wy0"/><stop offset="1" class="wy1"/></linearGradient></defs>`;
    o += `<rect class="bg" x="${g.L}" y="${g.T}" width="${pw - g.L}" height="${ph - g.T}"/>`;
    o += `<rect class="wash wx" x="${g.L}" y="${g.T}" width="${pw - g.L}" height="${ph - g.T}" fill="url(#wx)"/><rect class="wash wy" x="${g.L}" y="${g.T}" width="${pw - g.L}" height="${ph - g.T}" fill="url(#wy)"/>`;
    o += `<rect class="frame" x="${g.L + 4}" y="${g.T + 4}" width="${pw - g.L - 8}" height="${ph - g.T - 8}" rx="6"/>`;
    if (p < 0.99) {
      const q = (txt, x, y, anchor) => `<text class="quad" x="${x}" y="${y}" text-anchor="${anchor}" opacity="${1 - p}">${esc(txt)}</text>`;
      const lo = t(`${st.cat}.ys.lo`), hi = t(`${st.cat}.ys.hi`);
      const ylo = flip() ? hi : lo, yhi = flip() ? lo : hi, xlo = t("x.lo"), xhi = t("x.hi");
      // skip a caption that would collide with a family icon or label
      const free = (txt, x, y, anchor) => {
        const w = measure(txt, 12, 500), bx = anchor === "end" ? x - w : x, box = { x: bx - 4, y: y - 13, w: w + 8, h: 18 };
        const hit = (a) => a.x < box.x + box.w && a.x + a.w > box.x && a.y < box.y + box.h && a.y + a.h > box.y;
        return !bubbles.some((b) => hit({ x: b.x - b.r, y: b.y - b.r, w: b.r * 2, h: b.r * 2 }) || hit(b.lab));
      };
      for (const [txt, x, y, an] of [[`${xlo} · ${yhi}`, g.L + 34, g.T + 24, "start"], [`${xhi} · ${yhi}`, pw - 34, g.T + 24, "end"],
        [`${xlo} · ${ylo}`, g.L + 34, ph - 16, "start"], [`${xhi} · ${ylo}`, pw - 34, ph - 16, "end"]]) if (free(txt, x, y, an)) o += q(txt, x, y, an);
    }
    o += `<g clip-path="url(#plot)">`;
    for (let i = 1; i <= 5; i++) {
      o += `<line class="grid" x1="${X(i)}" y1="${g.T}" x2="${X(i)}" y2="${ph}"/><line class="grid" x1="${g.L}" y1="${Y(i)}" x2="${pw}" y2="${Y(i)}"/>`;
    }
    o += "</g>";
    for (let i = 1; i <= 5; i++) {
      const x = X(i), y = Y(i);
      if (x > g.L + 4 && x < pw - 4) o += `<text class="tick" x="${x}" y="${ph + 15}" text-anchor="middle">${i}</text>`;
      if (y > g.T + 4 && y < ph - 4) o += `<text class="tick" x="${g.L - 7}" y="${y + 3.5}" text-anchor="end">${i}</text>`;
    }
    o += `<text class="axis" x="${g.L}" y="${ph + 25}">← ${esc(t("x.lo"))}</text><text class="axis" x="${pw}" y="${ph + 25}" text-anchor="end">${esc(t("x.hi"))} →</text>`;
    const [ybot, ytop] = flip() ? ["hi", "lo"] : ["lo", "hi"];
    o += `<text class="axis" transform="translate(${g.sm ? 10 : 14},${ph}) rotate(-90)">${esc(t(`${st.cat}.${yl}.${ybot}`))} ←</text><text class="axis" transform="translate(${g.sm ? 10 : 14},${g.T}) rotate(-90)" text-anchor="end">→ ${esc(t(`${st.cat}.${yl}.${ytop}`))}</text>`;

    const fs = g.fs, selId = sel[st.cat];
    let body = "", labs = "";
    // overview layer
    const ob = 1 - p;
    if (ob > 0.01) {
      for (const b of bubbles) {
        const cx = X(b.dx), cy = Y(b.dy), r = b.r * (1 + (k - 1) * 0.5), s = r / b.r;
        const on = b.ms.some((d) => d.id === selId);
        const dom = MIDS.map((m) => [m, b.ms.filter((d) => d.m === m).length]).sort((a, c) => c[1] - a[1])[0][0];
        body += `<g class="bub hit" data-fam="${b.id}" tabindex="${ob > 0.5 ? 0 : -1}" role="button" aria-label="${esc(`${b.name}, ${b.ms.length}`)}" opacity="${ob}">`
          + `<title>${esc(`${b.name} (${b.ms.length})\n${b.ms.map((d) => d.label).join(", ")}`)}</title>`
          + `<rect class="b${on ? " on" : ""}" x="${cx - (b.sz * s) / 2 - 5}" y="${cy - (b.sz * s) / 2 - 8}" width="${b.sz * s + 10}" height="${(b.r * 2 - 2) * s}" rx="8"/>`
          + `<g class="ico" transform="translate(${cx - (b.sz * s) / 2},${cy - (b.sz * s) / 2 - 4}) scale(${(b.sz * s) / 48})">${icon(CATS[st.cat].icons || st.cat, b.id)}</g>`
          + b.dots.map(({ d, ox, oy }) => `<circle cx="${cx + ox * s}" cy="${cy + oy * s}" r="${b.dr * (d.id === selId ? 1.45 : 1)}" fill="${col(d.m)}" class="v-${d.m}${d.id === selId ? " seld" : ""}"/>`).join("")
          + "</g>";
        if (ob > 0.15) {
          const lx = cx + b.lab.dx * s, ly = cy + b.lab.dy * s, n = b.lab.ln.length;
          if (b.lab.far) { // leader from the icon edge to the nearest point of the label box
            const ex = Math.max(lx, Math.min(cx, lx + b.lab.w)), ey = Math.max(ly, Math.min(cy, ly + b.lab.h)), dd = Math.hypot(ex - cx, ey - cy) || 1, rr = b.r * s;
            labs += `<line class="lead" opacity="${ob}" x1="${cx + (ex - cx) / dd * rr}" y1="${cy + (ey - cy) / dd * rr}" x2="${ex - (ex - cx) / dd * 2}" y2="${ey - (ey - cy) / dd * 2}"/>`;
          }
          labs += `<text class="flab" opacity="${ob}" style="font-size:${fs}px">${b.lab.ln.map((l, i) =>
            `<tspan x="${lx}" y="${ly + fs * (0.95 + i * 1.18)}">${esc(l)}${i === n - 1 ? `<tspan class="cnt"> ${b.ms.length}</tspan>` : ""}</tspan>`).join("")}</text>`;
        }
      }
    }
    // zoom layer
    const z = anim ? (anim.zoomIn ? anim.toZoom : anim.fromZoom) : zoom;
    if (z && p > 0.01) {
      const wm = g.sm ? 96 : 130, famId = (anim ? (anim.zoomIn ? st.fam : anim.fromFam) : st.fam);
      if (famId) { // watermark in the emptiest corner
        const cs = [[g.L + 14, g.T + 14], [pw - wm - 14, g.T + 14], [g.L + 14, ph - wm - 14], [pw - wm - 14, ph - wm - 14]];
        const hits = ([x, y]) => z.pts.filter((q) => { const X2 = sx(g, z.D, q.d.x), Y2 = sy(g, z.D, q.d.y); return X2 > x - 20 && X2 < x + wm + 90 && Y2 > y - 20 && Y2 < y + wm + 20; }).length;
        const [wx, wy] = cs.reduce((a, c) => (hits(c) < hits(a) ? c : a));
        body += `<g class="wm" opacity="${0.14 * p}" transform="translate(${wx},${wy}) scale(${wm / 48})">${icon(CATS[st.cat].icons || st.cat, famId)}</g>`;
      }
      body += `<g opacity="${p}" clip-path="url(#plot)">` + z.ctx.map((d) => `<circle cx="${X(d.x)}" cy="${Y(d.y)}" r="2.6" fill="${col(d.m)}" class="v-${d.m}" opacity=".35"/>`).join("") + "</g>";
      for (const q of z.pts) {
        const cx = X(q.dx), cy = Y(q.dy), on = q.d.id === selId;
        if (on) labs += `<rect class="labbg" x="${cx + q.lab.dx - 3}" y="${cy + q.lab.dy - 1}" width="${q.lab.w + 6}" height="${q.lab.h + 2}" rx="4" opacity="${p}"/>`;
        body += `<g class="mem hit" data-id="${q.d.id}" tabindex="${p > 0.5 ? 0 : -1}" role="button" aria-label="${esc(q.d.name)}" opacity="${p}"><title>${esc(`${q.d.name}\n${q.d.sub}`)}</title>`
          + `<circle class="tap" cx="${cx}" cy="${cy}" r="${q.r + 9}"/>`
          + `<circle cx="${cx}" cy="${cy}" r="${on ? q.r + 2.5 : q.r}" fill="${col(q.d.m)}" class="v-${q.d.m}${on ? " seld" : ""}"/></g>`;
        if (q.lab.far) { const lx = cx + q.lab.dx, ly = cy + q.lab.dy, ex = Math.max(lx, Math.min(cx, lx + q.lab.w)), ey = Math.max(ly, Math.min(cy, ly + q.lab.h)), dd = Math.hypot(ex - cx, ey - cy) || 1;
          labs += `<line class="lead" opacity="${p}" x1="${cx + (ex - cx) / dd * (q.r + 1)}" y1="${cy + (ey - cy) / dd * (q.r + 1)}" x2="${ex - (ex - cx) / dd * 2}" y2="${ey - (ey - cy) / dd * 2}"/>`; }
        labs += `<text class="mlab${on ? " on" : ""}" x="${cx + q.lab.dx}" y="${cy + q.lab.dy + fs * 0.95}" opacity="${p}" style="font-size:${fs}px" data-id="${q.d.id}">${esc(q.d.label)}</text>`;
      }
    }
    svg.innerHTML = o + body + labs;
  }

  function crumb() {
    if (!view) return;
    const vis = view ? view.vis.length : 0, total = cur().length;
    const meta = `<span class="cmeta">${vis === total ? "" : t("crumb.in", { n: vis, total })}</span>`;
    if (!st.fam) { $("crumb").innerHTML = `<b>${t("crumb.all")}</b><span class="ctip">${t("crumb.tip")}</span>${meta}`; return; }
    const list = view.bubbles, i = list.findIndex((b) => b.id === st.fam), b = list[i];
    const n = b.ms.length;
    $("crumb").innerHTML = `<button type="button" class="back" data-act="out">← ${t("crumb.back")}</button>
      <span class="cname"><b>${esc(b.name)}</b> <span class="cmeta">${n === 1 ? t("model1") : t("models", { n })}</span></span>
      <span class="cnav">${list.length > 1 ? `<button type="button" data-act="prev" aria-label="prev">‹</button><button type="button" data-act="next" aria-label="next">›</button>` : ""}</span>`;
  }
  $("crumb").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-act]"); if (!b) return;
    if (b.dataset.act === "out") return zoomTo(null);
    const list = view.bubbles, i = list.findIndex((x) => x.id === st.fam);
    zoomTo(list[(i + (b.dataset.act === "next" ? 1 : list.length - 1)) % list.length].id);
  });

  // ---- zoom -------------------------------------------------------------
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  function zoomTo(fam) {
    if (!view) return;
    if (fam && !view.bubbles.some((b) => b.id === fam)) fam = null;
    if (fam === st.fam) return;
    const fromZoom = view.zoom, from = fromZoom ? fromZoom.D : D0, fromFam = st.fam;
    st.fam = fam;
    view = layout();
    const toZoom = view.zoom, to = toZoom ? toZoom.D : D0;
    if (toZoom && !toZoom.pts.some((q) => q.d.id === sel[st.cat])) { sel[st.cat] = toZoom.pts[0].d.id; info(); markList(); }
    crumb();
    if (reduce.matches) { anim = null; paint(); return; }
    anim = { from, to, p: 0, t0: performance.now(), zoomIn: !!toZoom, fromZoom, toZoom, fromFam };
    const step = (now) => {
      if (!anim) return;
      anim.p = Math.min(1, (now - anim.t0) / 480);
      paint();
      if (anim.p < 1) requestAnimationFrame(step); else { anim = null; paint(); }
    };
    requestAnimationFrame(step);
  }

  function activate(el) {
    if (!el) return;
    if (el.dataset.fam) {
      zoomTo(el.dataset.fam);
    } else if (el.dataset.id) pick(el.dataset.id, false);
  }
  svg.addEventListener("click", (e) => activate(e.target.closest(".hit")));
  svg.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { const h = e.target.closest(".hit"); if (h) { e.preventDefault(); activate(h); } }
  });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && st.fam && svg.clientWidth && !e.target.closest("input,select")) zoomTo(null); });

  // ---- list -------------------------------------------------------------
  function list() {
    const c = CATS[st.cat], vis = visible();
    $("count").textContent = `${vis.length} / ${cur().length}`;
    if (!vis.length) { $("list").innerHTML = `<p class="empty">${t("empty")}</p>`; return; }
    $("list").innerHTML = fams().map((f) => {
      const ms = vis.filter((d) => d.fam === f.id); if (!ms.length) return "";
      return `<section class="fam"><h3><button type="button" class="famh" data-fam="${f.id}">${esc(tx(f))}<small>${ms.length}</small>
        <span class="mixbar">${MIDS.map((m) => { const n = ms.filter((d) => d.m === m).length; return n ? `<i style="flex:${n};background:${col(m)}"></i>` : ""; }).join("")}</span></button></h3>
        <div class="list">${ms.map((d) => `<article class="item${d.id === sel[st.cat] ? " on" : ""}" style="--c:${col(d.m)}" data-id="${d.id}" tabindex="0">
          <h4>${esc(d.name)}</h4><p class="real">${esc(d.sub)}</p>
          <div class="chips">${d.chips.map((x) => `<span class="chip">${esc(x)}</span>`).join("")}</div>
          <div class="mini"><span>${t("x.name")}</span>${bar(d.x, "x")}<span>${t(`${st.cat}.y.name`)}</span>${bar(d.y, "y")}</div>
          <p class="note">${esc(d.note)}</p>
          <div class="fit" style="font-size:13px"><span>${esc(d.meta)}</span>${c.fit ? `<span>${t("tele")} <b>${FIT[d.tele]}</b> ${t("strat")} <b>${FIT[d.strat]}</b></span>` : ""}</div>
        </article>`).join("")}</div></section>`;
    }).join("");
  }
  const lst = $("list");
  const toMap = () => $("crumb").scrollIntoView({ behavior: reduce.matches ? "auto" : "smooth", block: "start" });
  lst.addEventListener("click", (e) => {
    const h = e.target.closest(".famh"); if (h) { zoomTo(h.dataset.fam); toMap(); return; }
    const a = e.target.closest(".item"); if (a) { pick(a.dataset.id, true); toMap(); }
  });
  lst.addEventListener("keydown", (e) => { if (e.key === "Enter") { const a = e.target.closest(".item"); if (a) pick(a.dataset.id, true); } });
  const markList = () => lst.querySelectorAll(".item").forEach((a) => a.classList.toggle("on", a.dataset.id === sel[st.cat]));

  function pick(id, follow) {
    sel[st.cat] = id; info(); markList();
    const d = cur().find((x) => x.id === id);
    if (follow && d && d.fam !== st.fam) zoomTo(d.fam); else paint();
  }

  function render() {
    const s = cur().find((x) => x.id === sel[st.cat]);
    if (!s || !ok(s)) { const f = visible()[0]; if (f) sel[st.cat] = f.id; }
    anim = null;
    view = layout();
    crumb(); info(); paint(); list(); terms();
  }

  let lastW = 0, lastH = 0;
  new ResizeObserver(() => {
    if (svg.clientWidth === lastW && svg.clientHeight === lastH) return;
    lastW = svg.clientWidth; lastH = svg.clientHeight;
    anim = null; view = layout(); crumb(); paint();
  }).observe(fig);
  document.fonts?.ready.then(() => { view = layout(); paint(); });

  build(); cats(); voices(); filters(); render();
  return {
    redraw() { view = layout(); crumb(); paint(); },
    relabel() { build(); cats(); voices(); filters(); render(); },
  };
}
