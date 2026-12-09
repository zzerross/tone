import { esc, col, MID_LABEL, GAIN_LABEL, TYPE_LABEL, FIT, store } from "./util.js";

// 카테고리마다 축과 필터가 다르다. 각 항목은 공통 모양(x, y, m ...)으로 바꿔 그린다.
const CATS = {
  amps: {
    label: "앰프", kind: "amp", y: ["빨리 깨짐", "클린 유지"], yShort: ["깨짐", "클린"], yName: "헤드룸",
    groupName: "게인", groups: [["1", "클린"], ["2", "크런치"], ["3", "하이게인"]], fit: true,
    norm: (a) => ({ id: a.id, name: a.name, sub: a.real, x: a.bright, y: a.headroom, m: a.mid, group: String(a.gain),
      chips: a.channels.concat(a.hq ? ["HQ 있음"] : []), note: a.note, tele: a.tele, strat: a.strat,
      meta: `${MID_LABEL[a.mid]} · ${GAIN_LABEL[a.gain]}까지` }),
  },
  drives: {
    label: "드라이브", kind: "pedal", y: ["약한 게인", "강한 게인"], yShort: ["약함", "강함"], yName: "게인",
    groupName: "종류", groups: Object.entries(TYPE_LABEL), fit: true,
    norm: (d) => ({ id: d.id, name: d.name, sub: d.real, x: d.bright, y: d.gain, m: d.mid, group: d.type,
      chips: [TYPE_LABEL[d.type]].concat(d.tight ? [d.tight > 1 ? "저음 많이 조임" : "저음 조임"] : []), note: d.note,
      tele: d.tele, strat: d.strat, meta: `${MID_LABEL[d.mid]} · ${TYPE_LABEL[d.type]}` }),
  },
  cabs: {
    label: "캐비닛", kind: "cab", y: ["저음 가벼움", "저음 풍부"], yShort: ["가벼움", "풍부"], yName: "저음",
    groupName: "블록", groups: [["Guitar Cab S", "Cab S"], ["Guitar Cab L", "Cab L"], ["Celestion IR", "Celestion IR"]], fit: false,
    norm: (c) => ({ id: c.id, name: c.name, sub: `${c.desc} · ${c.speaker}`, x: c.bright, y: c.low, m: c.mid, group: c.block,
      chips: [c.block, c.size, c.open ? "오픈 백" : "클로즈드 백"].concat(c.estimated ? ["스피커 추정"] : []), note: c.note,
      meta: `${MID_LABEL[c.mid]} · ${c.size}` }),
  },
};

export function initMap(data, { addToChain }) {
  const items = { amps: data.amps.map(CATS.amps.norm), drives: data.drives.map(CATS.drives.norm), cabs: data.cabs.map(CATS.cabs.norm) };
  const saved = store.get("tone.map.v1", {});
  const st = { cat: saved.cat in CATS ? saved.cat : "amps", mid: "all", group: "all", fit: "all", q: "" };
  const sel = { amps: "black-deluxe", drives: "faun-drive", cabs: "v30-2x12" };

  const $ = (id) => document.getElementById(id);
  const svg = $("map");
  const cur = () => items[st.cat];
  const ok = (d) => (st.mid === "all" || d.m === st.mid) && (st.group === "all" || d.group === st.group)
    && (st.fit === "all" || (st.fit === "t" ? d.tele === 2 : d.strat === 2))
    && (!st.q || `${d.name} ${d.sub} ${d.chips.join(" ")}`.toLowerCase().includes(st.q));

  function cats() {
    $("cats").innerHTML = Object.entries(CATS).map(([k, c]) =>
      `<button type="button" data-cat="${k}" aria-pressed="${k === st.cat}">${c.label} <small>${items[k].length}</small></button>`).join("");
  }
  $("cats").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    Object.assign(st, { cat: b.dataset.cat, mid: "all", group: "all", fit: "all", q: "" });
    store.set("tone.map.v1", { cat: st.cat });
    cats(); filters(); render();
  });

  function filters() {
    const c = CATS[st.cat];
    const grp = (key, label, opts) => `<div class="grp"><span>${label}</span>${[["all", "전체"], ...opts].map(([v, l]) =>
      `<button type="button" class="f" data-k="${key}" data-v="${v}" aria-pressed="${st[key] === v}">${esc(l)}</button>`).join("")}</div>`;
    $("filters").innerHTML = grp("mid", "미드", [["s", "스쿱드"], ["f", "플랫"], ["m", "미드 강조"]])
      + grp("group", c.groupName, c.groups)
      + (c.fit ? grp("fit", "추천", [["t", "텔레"], ["st", "스트랫"]]) : "")
      + `<input id="q" type="search" placeholder="이름 검색" aria-label="검색" value="${esc(st.q)}"><span id="count"></span>`;
  }
  $("filters").addEventListener("click", (e) => {
    const b = e.target.closest(".f"); if (!b) return;
    st[b.dataset.k] = b.dataset.v;
    $("filters").querySelectorAll(`.f[data-k=${b.dataset.k}]`).forEach((x) => x.setAttribute("aria-pressed", x === b));
    render();
  });
  $("filters").addEventListener("input", (e) => { if (e.target.id === "q") { st.q = e.target.value.trim().toLowerCase(); render(); } });

  function info() {
    const c = CATS[st.cat], d = cur().find((x) => x.id === sel[st.cat]);
    if (!d) { $("info").innerHTML = `<p class="real">조건에 맞는 항목이 없습니다.</p>`; return; }
    const m = (l, v) => `<div class="meter"><span>${l}</span><div class="bar"><i style="width:${v * 20}%"></i></div></div>`;
    $("info").innerHTML = `<h2>${esc(d.name)}</h2><p class="real">${esc(d.sub)}</p>
      <div class="chips">${d.chips.map((x) => `<span class="chip">${esc(x)}</span>`).join("")}<span class="chip" style="border-color:${col(d.m)};color:${col(d.m)}">${MID_LABEL[d.m]}</span></div>
      ${m("밝기", d.x)}${m(c.yName, d.y)}<p style="margin:0">${esc(d.note)}</p>
      ${c.fit ? `<div class="fit"><span>텔레 <b>${FIT[d.tele]}</b></span><span>스트랫 <b>${FIT[d.strat]}</b></span><span style="color:var(--mute)">● 잘 맞음 ○ 조정하면 좋음 — 비추천</span></div>` : ""}
      <div><button type="button" class="btn" id="add">체인에 넣기</button></div>`;
    $("add").onclick = () => addToChain(c.kind, d.id);
  }

  // 칸마다 항목을 "점 + 이름" 줄로 쌓는다. 칸이 넓으면 여러 열로 나누고,
  // 가장 붐비는 칸이 들어가도록 가로줄(y값)마다 높이를 따로 정해 지도 전체 높이를 늘린다.
  const fig = $("fig"), ctx = document.createElement("canvas").getContext("2d");
  const fit = (s, w) => {
    if (ctx.measureText(s).width <= w) return s;
    let n = s.length;
    while (n > 1 && ctx.measureText(s.slice(0, n) + "…").width > w) n--;
    return s.slice(0, n).trimEnd() + "…";
  };
  function draw() {
    const W = svg.clientWidth; if (!W) return;
    const c = CATS[st.cat], sm = W < 520, L = sm ? 22 : 44, R = 4, T = 6, B = sm ? 30 : 40;
    const fs = sm ? 10.5 : 12.5, lh = sm ? 15 : 18, r = sm ? 3.5 : 4.5, pad = sm ? 6 : 10, colMin = 112;
    ctx.font = `700 ${fs}px Archivo, "Noto Sans KR", sans-serif`;
    const all = cur(), cells = {};
    all.forEach((d) => (cells[`${d.x}_${d.y}`] ??= []).push(d));
    Object.values(cells).forEach((a) => a.sort((p, q) => p.name.localeCompare(q.name)));
    const nm = (d) => d.name.split(" · ")[0]; // 채널 목록은 빼고 원본 이름만. 전체 이름은 title과 상세에
    // 세로줄(x값) 너비: 빈 줄은 좁게. 나머지는 최소 너비를 준 뒤, 항목이 많은 줄부터 이름이 다 들어갈 때까지 넓힌다.
    const lead = pad / 2 + r * 2 + 6, xs = [1, 2, 3, 4, 5];
    const want = xs.map((x) => Math.max(0, ...all.filter((d) => d.x === x).map((d) => ctx.measureText(nm(d)).width + lead)));
    const wt = xs.map((x, i) => want[i] * Math.sqrt(all.filter((d) => d.x === x).length));
    const xw = want.map((v) => (v ? Math.min(v, sm ? 44 : 90) : sm ? 18 : 56));
    let rest = W - L - R - xw.reduce((s, v) => s + v, 0);
    for (let guard = 0; rest > 0.5 && guard < 10; guard++) {
      const act = xs.map((_, i) => i).filter((i) => xw[i] < want[i]);
      if (!act.length) break;
      const tw = act.reduce((s, i) => s + wt[i], 0), r0 = rest;
      act.forEach((i) => { const add = Math.min(want[i] - xw[i], r0 * wt[i] / tw); xw[i] += add; rest -= add; });
    }
    if (rest > 0.5) { const tw = want.reduce((s, v) => s + v, 0); xw.forEach((_, i) => (xw[i] += rest * want[i] / tw)); }
    const xl = [L];
    xw.forEach((v, i) => xl.push(xl[i] + v));
    const colsAt = want.map((v, i) => (sm || !v ? 1 : Math.max(1, Math.floor(xw[i] / Math.max(colMin, v)))));
    // 가로줄 높이: y=5(위)부터 1(아래)
    const band = [5, 4, 3, 2, 1].map((y) => {
      let rows = 0;
      for (let x = 1; x <= 5; x++) rows = Math.max(rows, Math.ceil((cells[`${x}_${y}`]?.length || 0) / colsAt[x - 1]));
      return Math.max(sm ? 36 : 52, rows * lh + pad * 2);
    });
    const minH = parseFloat(getComputedStyle(fig).minHeight) || 0, need = T + B + band.reduce((s, v) => s + v, 0);
    if (need < minH) band.forEach((v, i) => (band[i] = v + (minH - need) / 5));
    const H = Math.max(need, minH), top = [T];
    band.forEach((v, i) => top.push(top[i] + v));
    fig.style.height = `${H}px`;

    let o = "";
    for (let i = 0; i <= 5; i++) o += `<line x1="${xl[i]}" y1="${T}" x2="${xl[i]}" y2="${H - B}" stroke="var(--line)"/><line x1="${L}" y1="${top[i]}" x2="${W - R}" y2="${top[i]}" stroke="var(--line)"/>`;
    o += `<text x="${L}" y="${H - B + 20}">← 어두움</text><text x="${W - R}" y="${H - B + 20}" text-anchor="end">밝음 →</text>`;
    const yl = sm ? c.yShort : c.y;
    o += `<text transform="translate(${L - 8},${H - B}) rotate(-90)">${esc(yl[0])}</text><text transform="translate(${L - 8},${T}) rotate(-90)" text-anchor="end">${esc(yl[1])}</text>`;
    let hi = "", pts = "", labs = "";
    for (const a of Object.values(cells)) {
      const cols = colsAt[a[0].x - 1], colW = xw[a[0].x - 1] / cols, rows = Math.ceil(a.length / cols), bi = 5 - a[0].y;
      const y0 = top[bi] + (band[bi] - rows * lh) / 2;
      a.forEach((d, k) => {
        const x = xl[d.x - 1] + (k % cols) * colW, y = y0 + Math.floor(k / cols) * lh + lh / 2;
        const v = ok(d), on = d.id === sel[st.cat], op = v ? 1 : 0.18, tx = x + pad / 2 + r * 2 + 4;
        if (on) hi = `<rect x="${x + 1}" y="${y - lh / 2}" width="${colW - 2}" height="${lh}" rx="3" fill="var(--panel)" stroke="var(--ink)"/>`;
        pts += `<g class="pt" data-id="${d.id}" opacity="${op}"><title>${esc(d.name)}</title><rect x="${x}" y="${y - lh / 2}" width="${colW}" height="${lh}" fill="transparent"/>`
          + `<circle cx="${x + pad / 2 + r}" cy="${y}" r="${r}" fill="${col(d.m)}"/></g>`;
        labs += `<text class="lab${v ? "" : " dim"}" x="${tx}" y="${y + fs * 0.36}" opacity="${op}">${esc(fit(nm(d), x + colW - tx - 2))}</text>`;
      });
    }
    svg.style.setProperty("--fs", `${fs}px`);
    svg.innerHTML = o + hi + pts + labs;
  }
  let lastW = 0;
  new ResizeObserver(() => { if (svg.clientWidth !== lastW) { lastW = svg.clientWidth; draw(); } }).observe(fig);
  document.fonts?.ready.then(draw);
  svg.addEventListener("click", (e) => { const p = e.target.closest(".pt"); if (p) pick(p.dataset.id); });

  function list() {
    const c = CATS[st.cat], v = cur().filter(ok);
    $("count").textContent = `${v.length} / ${cur().length}`;
    $("list").innerHTML = v.length ? v.map((d) => `<article class="item${d.id === sel[st.cat] ? " on" : ""}" style="--c:${col(d.m)}" data-id="${d.id}" tabindex="0">
      <h3>${esc(d.name)}</h3><p class="real">${esc(d.sub)}</p>
      <div class="chips">${d.chips.map((x) => `<span class="chip">${esc(x)}</span>`).join("")}</div>
      <div class="mini"><span>밝기</span><div class="bar"><i style="width:${d.x * 20}%"></i></div><span>${c.yName}</span><div class="bar"><i style="width:${d.y * 20}%"></i></div></div>
      <p class="note">${esc(d.note)}</p>
      <div class="fit" style="font-size:13px"><span>${esc(d.meta)}</span>${c.fit ? `<span>텔레 <b>${FIT[d.tele]}</b> 스트랫 <b>${FIT[d.strat]}</b></span>` : ""}</div>
    </article>`).join("") : `<p class="empty">조건에 맞는 항목이 없습니다. 필터를 줄여 보세요.</p>`;
  }
  const lst = $("list");
  lst.addEventListener("click", (e) => { const a = e.target.closest(".item"); if (a) { pick(a.dataset.id); $("fig").scrollIntoView({ behavior: "smooth", block: "start" }); } });
  lst.addEventListener("keydown", (e) => { if (e.key === "Enter") { const a = e.target.closest(".item"); if (a) pick(a.dataset.id); } });

  function pick(id) {
    sel[st.cat] = id; info(); draw();
    lst.querySelectorAll(".item").forEach((a) => a.classList.toggle("on", a.dataset.id === id));
  }
  function render() {
    const s = cur().find((x) => x.id === sel[st.cat]);
    if (!s || !ok(s)) { const f = cur().find(ok); if (f) sel[st.cat] = f.id; }
    info(); draw(); list();
  }

  cats(); filters(); render();
  return { redraw: draw };
}
