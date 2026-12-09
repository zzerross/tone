import { buildChain, TARGETS, satLabel } from "./tone.js";
import { esc, col, MID_LABEL, GAIN_LABEL, TYPE_LABEL, store } from "./util.js";

const KEY = "tone.chain.v1";
const DEFAULT = { guitar: "tele-ultra2", pos: "bridge", pedals: [null, null], amp: "black-deluxe", cab: "black-dlx-1x12-b", target: "edge", voicing: "flat" };
const VOICES = [["flat", "균형"], ["mid", "미드 강조"], ["scoop", "스쿱"]];

export function initChain(data) {
  const find = (arr, id) => arr.find((x) => x.id === id) || null;
  const st = { ...DEFAULT, ...store.get(KEY, {}) };
  if (!Array.isArray(st.pedals) || st.pedals.length !== 2) st.pedals = [null, null];
  const $ = (id) => document.getElementById(id);
  const form = $("controls");

  const guitar = () => find(data.guitars, st.guitar) || data.guitars[0];
  const pos = () => guitar().positions.find((p) => p.id === st.pos) || guitar().positions[0];
  const ctx = () => ({
    guitar: guitar(), pos: pos(),
    pedals: st.pedals.map((id) => find(data.drives, id)).filter(Boolean),
    amp: find(data.amps, st.amp), cab: find(data.cabs, st.cab),
    target: st.target, voicing: st.voicing,
  });

  const opt = (v, l, selv) => `<option value="${esc(v)}"${v === selv ? " selected" : ""}>${esc(l)}</option>`;
  const groups = (arr, key, labels, selv, none) => (none ? opt("", "없음", selv || "") : "")
    + Object.entries(labels).map(([g, l]) => `<optgroup label="${esc(l)}">${arr.filter((x) => String(x[key]) === g).map((x) => opt(x.id, x.name, selv)).join("")}</optgroup>`).join("");
  const seg = (name, opts, v) => `<div class="seg" data-name="${name}">${opts.map(([k, l]) => `<button type="button" data-v="${esc(k)}" aria-pressed="${k === v}">${esc(l)}</button>`).join("")}</div>`;

  function controls() {
    const g = guitar();
    form.innerHTML = `
      <div class="ctl"><span class="lbl">기타</span>${seg("guitar", data.guitars.map((x) => [x.id, `${x.role} · ${x.short}`]), st.guitar)}<p class="sub">${esc(g.name)} · ${esc(g.spec)}</p></div>
      <div class="ctl"><span class="lbl">픽업 포지션</span>${seg("pos", g.positions.map((p) => [p.id, p.name]), pos().id)}</div>
      <div class="ctl"><label for="ped0">페달 1</label><select id="ped0" data-k="ped0">${groups(data.drives, "type", TYPE_LABEL, st.pedals[0], true)}</select></div>
      <div class="ctl"><label for="ped1">페달 2</label><select id="ped1" data-k="ped1">${groups(data.drives, "type", TYPE_LABEL, st.pedals[1], true)}</select></div>
      <div class="ctl"><label for="amp">앰프</label><select id="amp" data-k="amp">${groups(data.amps, "gain", { 1: "클린", 2: "크런치", 3: "하이게인" }, st.amp, true)}</select></div>
      <div class="ctl"><label for="cab">캐비닛 / IR</label><select id="cab" data-k="cab">${groups(data.cabs, "block", { "Guitar Cab S": "Guitar Cab S", "Guitar Cab L": "Guitar Cab L", "Celestion IR": "Celestion IR" }, st.cab, true)}</select></div>
      <div class="ctl"><span class="lbl">목표 게인</span>${seg("target", Object.entries(TARGETS).map(([k, t]) => [k, t.label]), st.target)}</div>
      <div class="ctl"><span class="lbl">원하는 미드</span>${seg("voicing", VOICES, st.voicing)}</div>
      <div class="ctl"><button type="button" class="f" id="reset">처음 상태로</button></div>`;
  }

  form.addEventListener("click", (e) => {
    if (e.target.id === "reset") { Object.assign(st, structuredClone(DEFAULT)); save(); controls(); render(); return; }
    const b = e.target.closest(".seg button"); if (!b) return;
    const name = b.parentElement.dataset.name;
    st[name] = b.dataset.v;
    if (name === "guitar") st.pos = guitar().positions[0].id;
    save(); controls(); render();
  });
  form.addEventListener("change", (e) => {
    const k = e.target.dataset.k, v = e.target.value || null;
    if (k === "ped0") st.pedals[0] = v; else if (k === "ped1") st.pedals[1] = v; else if (k) st[k] = v;
    save(); render();
  });
  const save = () => store.set(KEY, st);

  function flow(c) {
    const node = (label, name, m, off) => `<div class="node${off ? " off" : ""}" style="--c:${m ? col(m) : "var(--line)"}"><small>${esc(label)}</small><b>${esc(name)}</b></div>`;
    const arrow = `<div class="arrow" aria-hidden="true">→</div>`;
    const ps = st.pedals.map((id, i) => { const d = find(data.drives, id); return node(`페달 ${i + 1}`, d ? d.name : "없음", d && d.mid, !d); });
    return [node(c.guitar.role, `${c.guitar.short} · ${c.pos.name}`, null, false), ...ps,
      node("앰프", c.amp ? c.amp.name : "없음", c.amp && c.amp.mid, !c.amp), node("캐비닛", c.cab ? c.cab.name : "없음", c.cab && c.cab.mid, !c.cab)].join(arrow);
  }

  function balance(r, vt) {
    const pre = { ...r.prof.total, mid: r.prof.total.mid - vt };
    const bar = (v, cls) => { const w = Math.min(Math.abs(v), 4) / 8 * 100; const left = v < 0 ? 50 - w : 50; return `<i class="${cls}" style="left:${left}%;width:${w}%"></i>`; };
    const row = (k, l) => `<span>${l}</span><div class="track">${bar(pre[k], "pre")}${bar(r.after[k], "post")}</div><span class="num">${r.after[k] > 0 ? "+" : ""}${r.after[k]}</span>`;
    return `<div class="bal">${row("low", "저음")}${row("mid", "중음")}${row("high", "고음")}</div>
      <div class="legend"><span><i style="background:color-mix(in srgb,var(--ink) 25%,transparent)"></i>체인 합계</span><span><i style="background:var(--ink)"></i>추천 EQ 적용 후</span><span>가운데 = 균형${vt ? " (중음은 원하는 미드 기준)" : ""}</span></div>`;
  }

  function gain(r) {
    const p = r.plan, pct = (v) => Math.min(Math.max(v, 0), 5) / 5 * 100;
    const parts = [];
    if (p.pedals.length) parts.push(`페달 ${p.pedals.reduce((s, x) => s + x.sat, 0).toFixed(1)}`);
    parts.push(`앰프 ${p.ampKnob}%`);
    return `<div class="sat"><span></span><span></span><span></span><span></span><strong style="left:${pct(p.need)}%" title="목표"></strong><em style="left:calc(${pct(p.total)}% - 1px)" title="예상"></em></div><div class="satlab"><span>클린</span><span>엣지</span><span>크런치</span><span>리드</span></div>
      <p class="satnote">예상 <b>${satLabel(p.total)}</b> · 목표 ${TARGETS[st.target].label} (점선) · ${parts.join(", ")}${p.reachable ? "" : " · 목표에 못 미침"}</p>`;
  }

  const setCard = (title, sub, knobs) => `<div class="set"><h3>${esc(title)}</h3><small>${esc(sub)}</small><table>${knobs.map((k) =>
    `<tr><td>${esc(k.name)}${k.note ? `<span class="n">${esc(k.note)}</span>` : ""}</td><td>${esc(k.value)}</td></tr>`).join("")}</table></div>`;

  function render() {
    const c = ctx(), r = buildChain(c);
    $("flow").innerHTML = flow(c);
    const vt = { flat: 0, mid: 1.2, scoop: -1.2 }[st.voicing];
    const sets = [
      ...r.pedals.map(({ d, knobs }) => setCard(d.name, `${TYPE_LABEL[d.type]} · ${d.real}`, knobs)),
      c.amp ? setCard(c.amp.name, `AMP 블록 · ${c.amp.real}`, r.amp.knobs) : "",
      c.cab ? setCard(c.cab.name, `${c.cab.block} · ${c.cab.speaker}`, r.cab) : "",
    ].join("");
    const adv = r.advice;
    $("result").innerHTML = `
      <div class="panel"><h2>주파수 밸런스</h2>${balance(r, vt)}</div>
      <div class="panel"><h2>게인</h2>${gain(r)}</div>
      <div class="panel"><h2>추천 시작 세팅</h2>${sets ? `<div class="sets">${sets}</div>` : "<p>앰프나 페달을 골라 주세요.</p>"}
        <p class="hint">0~100 기준의 출발점입니다. ${c.amp ? `${esc(c.amp.name)}: ${MID_LABEL[c.amp.mid]}, ${GAIN_LABEL[c.amp.gain]}까지.` : ""} 귀로 들으며 조정하세요.</p></div>
      ${adv.warn.length || adv.tips.length ? `<div class="panel"><h2>체크할 점</h2>
        ${adv.warn.length ? `<ul class="adv w">${adv.warn.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
        ${adv.tips.length ? `<ul class="adv t" style="margin-top:${adv.warn.length ? 10 : 0}px">${adv.tips.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}</div>` : ""}`;
  }

  function put(kind, id) {
    if (kind === "amp") st.amp = id;
    else if (kind === "cab") st.cab = id;
    else if (kind === "pedal" && !st.pedals.includes(id)) {
      const i = st.pedals.indexOf(null);
      st.pedals[i === -1 ? 1 : i] = id;
    }
    save(); controls();
  }

  controls();
  return { render, put };
}
