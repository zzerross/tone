import { buildChain, recommendCabs, TARGETS, satLabel } from "./tone.js";
import { esc, col, store } from "./util.js";
import { t, tx } from "./i18n.js";

const KEY = "tone.chain.v1";
const DEFAULT = { guitar: "tele-ultra2", pos: "bridge", pedals: [null, null], amp: "black-deluxe", cab: "black-dlx-1x12-b", target: "edge", voicing: "flat" };
const TYPES = ["boost", "od", "dist", "fuzz"];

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
  const groups = (arr, key, labels, selv, none) => (none ? opt("", t("c.none"), selv || "") : "")
    + Object.entries(labels).map(([g, l]) => `<optgroup label="${esc(l)}">${arr.filter((x) => String(x[key]) === g).map((x) => opt(x.id, x.name, selv)).join("")}</optgroup>`).join("");
  const seg = (name, opts, v) => `<div class="seg" data-name="${name}">${opts.map(([k, l]) => `<button type="button" data-v="${esc(k)}" aria-pressed="${k === v}">${esc(l)}</button>`).join("")}</div>`;

  function controls() {
    const g = guitar(), typeLabels = Object.fromEntries(TYPES.map((k) => [k, t(`type.${k}`)]));
    form.innerHTML = `
      <div class="ctl"><span class="lbl">${t("c.guitar")}</span>${seg("guitar", data.guitars.map((x) => [x.id, `${tx(x.role)} · ${x.short}`]), st.guitar)}<p class="sub">${esc(g.name)} · ${esc(tx(g.spec))}</p></div>
      <div class="ctl"><span class="lbl">${t("c.pos")}</span>${seg("pos", g.positions.map((p) => [p.id, tx(p.name)]), pos().id)}</div>
      <div class="ctl"><label for="ped0">${t("c.pedal", { n: 1 })}</label><select id="ped0" data-k="ped0">${groups(data.drives, "type", typeLabels, st.pedals[0], true)}</select></div>
      <div class="ctl"><label for="ped1">${t("c.pedal", { n: 2 })}</label><select id="ped1" data-k="ped1">${groups(data.drives, "type", typeLabels, st.pedals[1], true)}</select></div>
      <div class="ctl"><label for="amp">${t("c.amp")}</label><select id="amp" data-k="amp">${groups(data.amps, "gain", { 1: t("gain.1"), 2: t("gain.2"), 3: t("gain.3") }, st.amp, true)}</select></div>
      <div class="ctl"><label for="cab">${t("c.cab")}</label><select id="cab" data-k="cab">${groups(data.cabs, "block", { "Guitar Cab S": "Guitar Cab S", "Guitar Cab L": "Guitar Cab L", "Celestion IR": "Celestion IR" }, st.cab, true)}</select></div>
      <div class="ctl"><span class="lbl">${t("c.target")}</span>${seg("target", Object.keys(TARGETS).map((k) => [k, t(`target.${k}`)]), st.target)}</div>
      <div class="ctl"><span class="lbl">${t("c.voicing")}</span>${seg("voicing", ["flat", "mid", "scoop"].map((k) => [k, t(`voicing.${k}`)]), st.voicing)}</div>
      <div class="ctl"><button type="button" class="f" id="reset">${t("c.reset")}</button></div>`;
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
    const none = t("c.none");
    const ps = st.pedals.map((id, i) => { const d = find(data.drives, id); return node(t("c.pedal", { n: i + 1 }), d ? d.name : none, d && d.mid, !d); });
    return [node(tx(c.guitar.role), `${c.guitar.short} · ${tx(c.pos.name)}`, null, false), ...ps,
      node(t("c.amp"), c.amp ? c.amp.name : none, c.amp && c.amp.mid, !c.amp), node(t("c.cabNode"), c.cab ? c.cab.name : none, c.cab && c.cab.mid, !c.cab)].join(arrow);
  }

  function balance(r, vt) {
    const pre = { ...r.prof.total, mid: r.prof.total.mid - vt };
    const bar = (v, cls) => { const w = Math.min(Math.abs(v), 4) / 8 * 100; const left = v < 0 ? 50 - w : 50; return `<i class="${cls}" style="left:${left}%;width:${w}%"></i>`; };
    const row = (k, l) => `<span>${l}</span><div class="track">${bar(pre[k], "pre")}${bar(r.after[k], "post")}</div><span class="num">${r.after[k] > 0 ? "+" : ""}${r.after[k]}</span>`;
    return `<div class="bal">${row("low", t("b.low"))}${row("mid", t("b.mid"))}${row("high", t("b.high"))}</div>
      <div class="legend"><span><i style="background:color-mix(in srgb,var(--ink) 25%,transparent)"></i>${t("b.pre")}</span><span><i style="background:var(--ink)"></i>${t("b.post")}</span><span>${t("b.center")}${vt ? t("b.vt") : ""}</span></div>`;
  }

  function gain(r) {
    const p = r.plan, pct = (v) => Math.min(Math.max(v, 0), 5) / 5 * 100;
    const parts = [];
    if (p.pedals.length) parts.push(t("g.pedals", { v: p.pedals.reduce((s, x) => s + x.sat, 0).toFixed(1) }));
    parts.push(t("g.amp", { v: p.ampKnob }));
    return `<div class="sat"><span></span><span></span><span></span><span></span><strong style="left:${pct(p.need)}%" title="${t("g.target")}"></strong><em style="left:calc(${pct(p.total)}% - 1px)" title="${t("g.pred")}"></em></div><div class="satlab">${["clean", "edge", "crunch", "lead"].map((k) => `<span>${t(`satlab.${k}`)}</span>`).join("")}</div>
      <p class="satnote">${t("g.note", { sat: esc(t(`sat.${satLabel(p.total)}`)), target: esc(t(`target.${st.target}`)), parts: esc(parts.join(", ")) })}${p.reachable ? "" : t("g.short")}</p>`;
  }

  const setCard = (title, sub, knobs) => `<div class="set"><h3>${esc(title)}</h3><small>${esc(sub)}</small><table>${knobs.map((k) =>
    `<tr><td>${esc(k.name)}${k.note ? `<span class="n">${esc(t(`n.${k.note}`))}</span>` : ""}</td><td>${esc(typeof k.value === "number" ? `${k.value}%` : t(`v.${k.value}`))}</td></tr>`).join("")}</table></div>`;

  // Cab / IR suggestions: the stock pairing (fact-ish) and two balance picks (estimates), labelled apart.
  function recs(c) {
    const list = recommendCabs(c, data.cabs);
    if (!list.length) return "";
    return `<ul class="recs">${list.map(({ cab, why, k }) => {
      const on = c.cab && c.cab.id === cab.id;
      return `<li><span class="rtag">${t(`rc.why.${why}`)}</span><b>${esc(cab.name)}</b><small>${esc(`${cab.block} · ${tx(cab.speaker)}`)}</small>
        <span class="rwhy">${esc(t(`rc.${k}`, { amp: c.amp ? c.amp.name : "" }))}</span>
        <button type="button" class="f use" data-cab="${esc(cab.id)}"${on ? ' aria-pressed="true" disabled' : ""}>${t(on ? "rc.inuse" : "rc.use")}</button></li>`;
    }).join("")}</ul><p class="hint">${t("rc.note")}</p>`;
  }
  $("result").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-cab]"); if (!b) return;
    st.cab = b.dataset.cab; save(); controls();
  });

  function render() {
    const c = ctx(), r = buildChain(c);
    $("flow").innerHTML = flow(c);
    const vt = { flat: 0, mid: 1.2, scoop: -1.2 }[st.voicing];
    const sets = [
      ...r.pedals.map(({ d, knobs }) => setCard(d.name, `${t(`type.${d.type}`)} · ${tx(d.real)}`, knobs)),
      c.amp ? setCard(c.amp.name, t("p.ampBlock", { real: tx(c.amp.real) }), r.amp.knobs) : "",
      c.cab ? setCard(c.cab.name, `${c.cab.block} · ${tx(c.cab.speaker)}`, r.cab) : "",
    ].join("");
    const tr = (a) => t(`adv.${a.k}`, { amp: a.amp, g: a.g && t(`gt.${a.g}`) });
    const adv = { warn: r.advice.warn.map(tr), tips: r.advice.tips.map(tr) };
    const ampInfo = c.amp ? t("p.ampinfo", { amp: c.amp.name, mid: t(`mid.${c.amp.mid}`), gain: t(`gain.${c.amp.gain}`) }) : "";
    $("result").innerHTML = `
      <div class="panel"><h2>${t("p.balance")}</h2>${balance(r, vt)}</div>
      <div class="panel"><h2>${t("p.gain")}</h2>${gain(r)}</div>
      ${c.amp ? `<div class="panel"><h2>${t("p.recs")}</h2>${recs(c)}</div>` : ""}
      <div class="panel"><h2>${t("p.sets")}</h2>${sets ? `<div class="sets">${sets}</div>` : `<p>${t("p.pick")}</p>`}
        <p class="hint">${esc(t("p.hint", { amp: ampInfo }))}</p></div>
      ${adv.warn.length || adv.tips.length ? `<div class="panel"><h2>${t("p.check")}</h2>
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
  return { render, put, relabel() { controls(); render(); } };
}
