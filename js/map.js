import { esc, col, FIT, store } from "./util.js";
import { t, tx } from "./i18n.js";

// Interactive tone map.
// Overview: one bubble per family, placed at its members' average (x, y) and pushed apart so
// bubbles don't overlap. The dots inside a bubble are its members, colored by midrange voicing.
// Click a bubble to zoom into that family: the axes rescale to the family's range and every
// member gets its own labeled dot. Everything is drawn in screen space each frame so text stays sharp.

const MIDS = ["s", "f", "m"];
const CATS = {
  amps: {
    kind: "amp", fit: true,
    groups: () => [["1", t("gain.1")], ["2", t("gain.2")], ["3", t("gain.3")]],
    norm: (a) => ({ x: a.bright, y: a.headroom, group: String(a.gain), sub: tx(a.real), tele: a.tele, strat: a.strat,
      chips: a.channels.concat(a.hq ? [t("chip.hq")] : []),
      meta: t("meta.amp", { mid: t(`mid.${a.mid}`), gain: t(`gain.${a.gain}`) }) }),
  },
  drives: {
    kind: "pedal", fit: true,
    groups: () => ["boost", "od", "dist", "fuzz"].map((k) => [k, t(`type.${k}`)]),
    norm: (d) => ({ x: d.bright, y: d.gain, group: d.type, sub: tx(d.real), tele: d.tele, strat: d.strat,
      chips: [t(`type.${d.type}`)].concat(d.tight ? [t(d.tight > 1 ? "chip.tight2" : "chip.tight1")] : []),
      meta: `${t(`mid.${d.mid}`)} · ${t(`type.${d.type}`)}` }),
  },
  cabs: {
    kind: "cab", fit: false,
    groups: () => ["Guitar Cab S", "Guitar Cab L", "Celestion IR"].map((k) => [k, k.replace("Guitar ", "")]),
    norm: (c) => ({ x: c.bright, y: c.low, group: c.block, sub: `${tx(c.desc)} · ${tx(c.speaker)}`,
      chips: [c.block, c.size, t(c.open ? "chip.open" : "chip.closed")].concat(c.estimated ? [t("chip.est")] : []),
      meta: `${t(`mid.${c.mid}`)} · ${c.size}` }),
  },
};
const D0 = { x0: 0.5, x1: 5.5, y0: 0.5, y1: 5.5 };
// Meter in the same colors as the map background: the fill shows the slice of the full 1-5 gradient up to v.
const bar = (v, k) => `<div class="bar g${k}"><i style="width:${v * 20}%;background-size:${(500 / v).toFixed(1)}% 100%"></i></div>`;
const ease = (p) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
const lerpD = (a, b, p) => ({ x0: a.x0 + (b.x0 - a.x0) * p, x1: a.x1 + (b.x1 - a.x1) * p, y0: a.y0 + (b.y0 - a.y0) * p, y1: a.y1 + (b.y1 - a.y1) * p });

export function initMap(data, { addToChain }) {
  const $ = (id) => document.getElementById(id);
  const svg = $("map"), fig = $("fig");
  const saved = store.get("tone.map.v1", {});
  const st = { cat: saved.cat in CATS ? saved.cat : "amps", mid: "all", group: "all", fit: "all", q: "", fam: null };
  const sel = { amps: "black-deluxe", drives: "faun-drive", cabs: "v30-2x12" };
  let items = {};
  function build() {
    for (const k of Object.keys(CATS)) {
      items[k] = data[k].map((r) => ({ id: r.id, name: r.name, label: r.name.split(" · ")[0], fam: r.family, m: r.mid,
        note: tx(r.note), ...CATS[k].norm(r) }));
    }
  }
  const cur = () => items[st.cat];
  const fams = () => data.families[st.cat];
  const famName = (id) => tx(fams().find((f) => f.id === id));
  const ok = (d) => (st.mid === "all" || d.m === st.mid) && (st.group === "all" || d.group === st.group)
    && (st.fit === "all" || (st.fit === "t" ? d.tele === 2 : d.strat === 2))
    && (!st.q || `${d.name} ${d.sub} ${famName(d.fam)} ${d.chips.join(" ")}`.toLowerCase().includes(st.q));
  const visible = () => cur().filter(ok);

  // ---- controls ---------------------------------------------------------
  function cats() {
    $("cats").innerHTML = Object.keys(CATS).map((k) =>
      `<button type="button" data-cat="${k}" aria-pressed="${k === st.cat}">${t(`cat.${k}`)} <small>${items[k].length}</small></button>`).join("");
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
      + MIDS.map((m) => `<button type="button" data-v="${m}" aria-pressed="${st.mid === m}" title="${esc(t(`mid.${m}.d`))}"><i class="dot" style="background:${col(m)}"></i>${t(`mid.${m}`)}</button>`).join("");
  }
  $("voices").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    st.mid = b.dataset.v; voices(); render();
  });

  function filters() {
    const c = CATS[st.cat];
    const grp = (key, label, opts) => `<div class="grp"><span>${label}</span>${[["all", t("all")], ...opts].map(([v, l]) =>
      `<button type="button" class="f" data-k="${key}" data-v="${v}" aria-pressed="${st[key] === v}">${esc(l)}</button>`).join("")}</div>`;
    $("filters").innerHTML = grp("group", t(`${st.cat}.group`), c.groups())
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

  // ---- detail panel -----------------------------------------------------
  function info() {
    const d = cur().find((x) => x.id === sel[st.cat]);
    if (!d || !ok(d)) { $("info").innerHTML = `<p class="real">${t("none")}</p>`; return; }
    const c = CATS[st.cat];
    const m = (l, v, k) => `<div class="meter"><span>${l}</span>${bar(v, k)}</div>`;
    $("info").innerHTML = `<p class="famtag"><button type="button" class="linkish" data-fam="${d.fam}">${esc(famName(d.fam))}</button></p>
      <h2>${esc(d.name)}</h2><p class="real">${esc(d.sub)}</p>
      <div class="chips">${d.chips.map((x) => `<span class="chip">${esc(x)}</span>`).join("")}<span class="chip" style="border-color:${col(d.m)};color:${col(d.m)}">${t(`mid.${d.m}`)}</span></div>
      ${m(t("x.name"), d.x, "x")}${m(t(`${st.cat}.y.name`), d.y, "y")}<p style="margin:0">${esc(d.note)}</p>
      ${c.fit ? `<div class="fit"><span>${t("tele")} <b>${FIT[d.tele]}</b></span><span>${t("strat")} <b>${FIT[d.strat]}</b></span><span style="color:var(--mute)">${t("fit.key")}</span></div>` : ""}
      <div><button type="button" class="btn" id="add">${t("add")}</button></div>`;
    $("add").onclick = () => addToChain(c.kind, d.id);
  }
  $("info").addEventListener("click", (e) => { const b = e.target.closest("[data-fam]"); if (b) zoomTo(b.dataset.fam); });

  // ---- layout -----------------------------------------------------------
  const ctx = document.createElement("canvas").getContext("2d");
  const measure = (s, fs, w = 700) => { ctx.font = `${w} ${fs}px Archivo, "Noto Sans KR", sans-serif`; return ctx.measureText(s).width; };
  let view = null; // { W, H, g, bubbles, zoom } for the current size and filters
  let anim = null; // { from, to, p, t0 }

  function geom() {
    const W = svg.clientWidth, H = svg.clientHeight, sm = W < 520;
    return { W, H, sm, L: sm ? 26 : 40, R: sm ? 6 : 10, T: sm ? 8 : 10, B: sm ? 28 : 34, fs: sm ? 11.5 : 13 };
  }
  const sx = (g, D, x) => g.L + (x - D.x0) / (D.x1 - D.x0) * (g.W - g.L - g.R);
  const sy = (g, D, y) => g.T + (D.y1 - y) / (D.y1 - D.y0) * (g.H - g.T - g.B);
  const ix = (g, D, X) => D.x0 + (X - g.L) / (g.W - g.L - g.R) * (D.x1 - D.x0);
  const iy = (g, D, Y) => D.y1 - (Y - g.T) / (g.H - g.T - g.B) * (D.y1 - D.y0);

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
  function placeLabels(cs, g, others = []) {
    const boxes = [];
    const ovl = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    const circ = (b, c) => ovl(b, { x: c.x - c.r, y: c.y - c.r, w: c.r * 2, h: c.r * 2 }) * 0.8;
    const all = cs.concat(others);
    for (const c of [...cs].sort((a, b) => b.r - a.r)) {
      const { w, h } = c.lab, r = c.r, gp = 4;
      const spots = [
        [c.x + r + gp, c.y - h / 2], [c.x - w / 2, c.y + r + 2], [c.x - r - gp - w, c.y - h / 2], [c.x - w / 2, c.y - r - 2 - h],
        [c.x + r * 0.7, c.y + r * 0.7], [c.x - r * 0.7 - w, c.y + r * 0.7], [c.x + r * 0.7, c.y - r * 0.7 - h], [c.x - r * 0.7 - w, c.y - r * 0.7 - h],
      ];
      let best = null, bs = Infinity;
      spots.forEach(([x, y], i) => {
        const b = { x, y, w, h };
        let s = i * 0.5;
        for (const o of boxes) s += ovl(b, o) * 20;
        const gap = (o) => Math.hypot(Math.max(b.x - o.x, 0, o.x - b.x - w), Math.max(b.y - o.y, 0, o.y - b.y - h)) - o.r;
        const own = gap(c);
        for (const o of all) if (o !== c) { s += circ(b, o); if (gap(o) < own + 3) s += 60 * h; } // reads as another circle's label
        const out = Math.max(0, g.L - x) + Math.max(0, x + w - (g.W - g.R)) + Math.max(0, g.T - y) + Math.max(0, y + h - (g.H - g.B));
        s += out * h * 40;
        if (s < bs) { bs = s; best = b; }
      });
      boxes.push(best);
      c.lab.x = best.x; c.lab.y = best.y; c.lab.dx = best.x - c.x; c.lab.dy = best.y - c.y;
    }
  }

  function lines(text, fs, maxW) {
    if (measure(text, fs) <= maxW || !text.includes(" ")) return [text];
    let best = [text], bw = Infinity;
    const words = text.split(" ");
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
      const r = rb + rk * Math.sqrt(ms.length), x = sx(g, D0, mx), y = sy(g, D0, my);
      const name = famName(f.id), ln = lines(name, g.fs, (g.sm ? 84 : 150) - measure(` ${ms.length}`, g.fs, 500));
      const w = Math.max(...ln.map((l, i) => measure(l, g.fs) + (i === ln.length - 1 ? measure(` ${ms.length}`, g.fs, 500) : 0)));
      return { id: f.id, name, ms, x, y, tx: x, ty: y, r, lab: { ln, w: w + 2, h: ln.length * g.fs * 1.18 } };
    });
    relax(bubbles, g);
    placeLabels(bubbles, g);
    for (const b of bubbles) { // member dots inside, sunflower pattern
      const n = b.ms.length, dr = Math.max(2.2, Math.min(g.sm ? 4.2 : 5, (b.r - 2) / Math.sqrt(n) * 0.5));
      b.dr = dr;
      b.dots = b.ms.map((d, k) => {
        const rad = n === 1 ? 0 : Math.sqrt((k + 0.5) / n) * (b.r - dr - 2.5), ang = k * 2.39996;
        return { d, ox: Math.cos(ang) * rad, oy: Math.sin(ang) * rad };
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
    // Background gradients are anchored to data values 1 and 5 (userSpaceOnUse), so a zoomed view
    // shows only the matching slice of the full color range.
    const gx = `x1="${X(1)}" y1="0" x2="${X(5)}" y2="0" gradientUnits="userSpaceOnUse"`, gy = `x1="0" y1="${Y(1)}" x2="0" y2="${Y(5)}" gradientUnits="userSpaceOnUse"`;
    let o = `<defs><clipPath id="plot"><rect x="${g.L}" y="${g.T}" width="${pw - g.L}" height="${ph - g.T}"/></clipPath>
      <linearGradient id="gx" ${gx}><stop offset="0" style="stop-color:var(--gx0)"/><stop offset="1" style="stop-color:var(--gx1)"/></linearGradient>
      <linearGradient id="gy" ${gy}><stop offset="0" style="stop-color:var(--gy);stop-opacity:0"/><stop offset="1" style="stop-color:var(--gy);stop-opacity:1"/></linearGradient>
      <linearGradient id="gys" ${gy}><stop offset="0" style="stop-color:var(--gy0)"/><stop offset="1" style="stop-color:var(--gy)"/></linearGradient></defs>`;
    o += `<rect class="bg" x="${g.L}" y="${g.T}" width="${pw - g.L}" height="${ph - g.T}"/>`;
    o += `<rect class="tint tx" x="${g.L}" y="${g.T}" width="${pw - g.L}" height="${ph - g.T}" fill="url(#gx)"/>`;
    o += `<rect class="tint ty" x="${g.L}" y="${g.T}" width="${pw - g.L}" height="${ph - g.T}" fill="url(#gy)"/>`;
    o += `<rect x="${g.L}" y="${ph}" width="${pw - g.L}" height="4" fill="url(#gx)"/><rect x="${g.L - 4}" y="${g.T}" width="4" height="${ph - g.T}" fill="url(#gys)"/>`;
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
    o += `<text class="axis" transform="translate(${g.sm ? 10 : 14},${ph}) rotate(-90)">${esc(t(`${st.cat}.${yl}.lo`))} ←</text><text class="axis" transform="translate(${g.sm ? 10 : 14},${g.T}) rotate(-90)" text-anchor="end">→ ${esc(t(`${st.cat}.${yl}.hi`))}</text>`;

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
          + `<circle class="b${on ? " on" : ""}" cx="${cx}" cy="${cy}" r="${r}" style="fill:${col(dom)};stroke:${col(dom)}"/>`
          + b.dots.map(({ d, ox, oy }) => `<circle cx="${cx + ox * s}" cy="${cy + oy * s}" r="${b.dr * (d.id === selId ? 1.5 : 1)}" fill="${col(d.m)}"${d.id === selId ? ' class="seld"' : ""}/>`).join("")
          + "</g>";
        if (ob > 0.15) {
          const lx = cx + b.lab.dx * s, ly = cy + b.lab.dy * s, n = b.lab.ln.length;
          labs += `<text class="flab" opacity="${ob}" style="font-size:${fs}px">${b.lab.ln.map((l, i) =>
            `<tspan x="${lx}" y="${ly + fs * (0.95 + i * 1.18)}">${esc(l)}${i === n - 1 ? `<tspan class="cnt"> ${b.ms.length}</tspan>` : ""}</tspan>`).join("")}</text>`;
        }
      }
    }
    // zoom layer
    const z = anim ? (anim.zoomIn ? anim.toZoom : anim.fromZoom) : zoom;
    if (z && p > 0.01) {
      body += `<g opacity="${p}" clip-path="url(#plot)">` + z.ctx.map((d) => `<circle cx="${X(d.x)}" cy="${Y(d.y)}" r="2.6" fill="${col(d.m)}" opacity=".35"/>`).join("") + "</g>";
      for (const q of z.pts) {
        const cx = X(q.dx), cy = Y(q.dy), on = q.d.id === selId;
        if (on) labs += `<rect class="labbg" x="${cx + q.lab.dx - 3}" y="${cy + q.lab.dy - 1}" width="${q.lab.w + 6}" height="${q.lab.h + 2}" rx="4" opacity="${p}"/>`;
        body += `<g class="mem hit" data-id="${q.d.id}" tabindex="${p > 0.5 ? 0 : -1}" role="button" aria-label="${esc(q.d.name)}" opacity="${p}"><title>${esc(`${q.d.name}\n${q.d.sub}`)}</title>`
          + `<circle class="tap" cx="${cx}" cy="${cy}" r="${q.r + 9}"/>`
          + `<circle cx="${cx}" cy="${cy}" r="${on ? q.r + 2.5 : q.r}" fill="${col(q.d.m)}" class="${on ? "seld" : ""}"/></g>`;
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
    const fromZoom = view.zoom, from = fromZoom ? fromZoom.D : D0;
    st.fam = fam;
    view = layout();
    const toZoom = view.zoom, to = toZoom ? toZoom.D : D0;
    if (toZoom && !toZoom.pts.some((q) => q.d.id === sel[st.cat])) { sel[st.cat] = toZoom.pts[0].d.id; info(); markList(); }
    crumb();
    if (reduce.matches) { anim = null; paint(); return; }
    anim = { from, to, p: 0, t0: performance.now(), zoomIn: !!toZoom, fromZoom, toZoom };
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
    crumb(); info(); paint(); list();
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
