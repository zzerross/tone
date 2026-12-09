// Family icons: small hand-drawn-style gear illustrations in a 48x48 box.
// Generic shapes and colors only (no logos or brand marks).

const INK = "var(--icon-ink)";
const S = `stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"`;

export const ICON_DEFS = `
<pattern id="pt-tweed" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3" height="3" fill="#cfae6e"/><rect width="1.3" height="3" fill="#a9844a"/></pattern>
<pattern id="pt-wheat" width="2.4" height="2.4" patternUnits="userSpaceOnUse"><rect width="2.4" height="2.4" fill="#e3cfa6"/><rect width="2.4" height=".7" fill="#c7ad7e"/></pattern>
<pattern id="pt-silver" width="2" height="2" patternUnits="userSpaceOnUse"><rect width="2" height="2" fill="#d6d3cc"/><rect width="2" height=".6" fill="#a8a49b"/></pattern>
<pattern id="pt-diamond" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="4" fill="#8d5f3e"/><path d="M0 0H4M0 0V4" stroke="#5e3d27" stroke-width=".8"/></pattern>
<pattern id="pt-basket" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="3" fill="#d4c39c"/><rect width="1.5" height="1.5" fill="#b8a57c"/><rect x="1.5" y="1.5" width="1.5" height="1.5" fill="#b8a57c"/></pattern>
<pattern id="pt-black" width="2" height="2" patternUnits="userSpaceOnUse"><rect width="2" height="2" fill="#3b3734"/><circle cx="1" cy="1" r=".4" fill="#58524d"/></pattern>
<pattern id="pt-plate" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#bdb8ae"/><path d="M1 3l1-2M3 3.6l.8-1.4" stroke="#8f8a80" stroke-width=".7"/></pattern>`;

const knobs = (x, y, n, gap, r = 1.1, fill = "#f3ead6") =>
  Array.from({ length: n }, (_, i) => `<circle cx="${x + i * gap}" cy="${y}" r="${r}" fill="${fill}" stroke="${INK}" stroke-width=".6"/>`).join("");

// ---- amps ----
function combo({ tolex, grille, panel = "#2c2826", x = 4, w = 40, y = 10, h = 32, knobN = 5 }) {
  return `<rect x="${24 - 6}" y="${y - 4}" width="12" height="4.5" rx="2" fill="none" ${S}/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${tolex}" ${S}/>
    <rect x="${x + 3}" y="${y + 2.5}" width="${w - 6}" height="5.5" rx="1" fill="${panel}" ${S}/>
    ${knobs(x + 7, y + 5.25, knobN, (w - 14) / (knobN - 1))}
    <rect x="${x + 3.5}" y="${y + 10.5}" width="${w - 7}" height="${h - 14}" rx="1.5" fill="${grille}" ${S}/>
    <rect x="${x + 4}" y="${y + h}" width="4" height="2" fill="${INK}"/><rect x="${x + w - 8}" y="${y + h}" width="4" height="2" fill="${INK}"/>`;
}
function stack({ tolex, grille, panel = "#c9a24b", head = true, accent }) {
  return `${head ? `<rect x="7" y="4" width="34" height="12.5" rx="2" fill="${tolex}" ${S}/>
      <rect x="9.5" y="7.5" width="29" height="5.5" rx="1" fill="${panel}" ${S}/>${knobs(13, 10.25, 6, 4.4, 1, "#2c2826")}` : ""}
    <rect x="5" y="18" width="38" height="26" rx="2" fill="${tolex}" ${S}/>
    <rect x="8" y="21" width="32" height="20" rx="1.2" fill="${grille}" ${S}/>
    ${accent || ""}`;
}
function smallCombo({ tolex, grille }) {
  return `<path d="M11 42V18a8 8 0 0 1 8-8h10a8 8 0 0 1 8 8v24z" fill="${tolex}" ${S}/>
    <circle cx="24" cy="29" r="8.5" fill="${grille}" ${S}/>${knobs(18, 15, 3, 6, 1, "#f3ead6")}`;
}
function boutiqueHead({ tolex, panel, grille }) {
  return `<rect x="5" y="14" width="38" height="20" rx="3" fill="${tolex}" ${S}/>
    <rect x="8" y="17" width="32" height="6.5" rx="1" fill="${panel}" ${S}/>${knobs(12, 20.25, 5, 6, 1.2, "#f3ead6")}
    <rect x="8" y="25.5" width="32" height="5.5" rx="1" fill="${grille}" ${S}/>
    <path d="M10 34v4M38 34v4" ${S}/><path d="M14 9q10-5 20 0" fill="none" ${S}/>`;
}

// ---- pedals ----
function pedal({ body, knobN = 3, knobFill = "#f3ead6", w = 24, h = 36, extra = "" }) {
  const x = 24 - w / 2, y = 24 - h / 2;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3.5" fill="${body}" ${S}/>
    ${knobs(24 - ((knobN - 1) * 6.5) / 2, y + 6, knobN, 6.5, 2.4, knobFill)}
    <circle cx="24" cy="${y + 13.5}" r="1.1" fill="#d9483b"/>
    ${extra}
    <circle cx="24" cy="${y + h - 7}" r="3.6" fill="#cfcac0" ${S}/>`;
}
function bossPedal({ body }) {
  return `<rect x="11" y="6" width="26" height="36" rx="3" fill="${body}" ${S}/>
    ${knobs(16.5, 11.5, 3, 7.5, 2.4, "#2c2826")}
    <rect x="13" y="20" width="22" height="20" rx="2" fill="${body}" ${S}/><path d="M15 23h18" stroke="${INK}" stroke-width=".6" opacity=".5"/>`;
}
function fuzzFace({ body }) {
  return `<circle cx="24" cy="25" r="17" fill="${body}" ${S}/>${knobs(17, 18, 2, 14, 2.6, "#2c2826")}
    <circle cx="24" cy="30" r="3.6" fill="#cfcac0" ${S}/><path d="M17 37q7 4 14 0" fill="none" stroke="#f3ead6" stroke-width=".9" opacity=".7"/>`;
}

// ---- cabs ----
const cone = (cx, cy, r, cap) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#45403b" ${S}/><circle cx="${cx}" cy="${cy}" r="${r * 0.72}" fill="#5a544e"/><circle cx="${cx}" cy="${cy}" r="${r * 0.32}" fill="${cap}" ${S}/>`;
function cab({ cap, layout = "4x12", tolex = "#2c2826", grille }) {
  let inner = "";
  if (grille) inner = `<rect x="8" y="9" width="32" height="30" rx="1.5" fill="${grille}" ${S}/>`;
  else if (layout === "4x12") inner = cone(16, 16.5, 7, cap) + cone(32, 16.5, 7, cap) + cone(16, 31.5, 7, cap) + cone(32, 31.5, 7, cap);
  else if (layout === "2x12") inner = cone(15, 24, 8.5, cap) + cone(33, 24, 8.5, cap);
  else inner = cone(24, 24, 12.5, cap);
  const y = layout === "2x12" && !grille ? 11 : 5, h = layout === "2x12" && !grille ? 26 : 38;
  return `<rect x="4" y="${y}" width="40" height="${h}" rx="3" fill="${tolex}" ${S}/>${inner}`;
}

const ICONS = {
  amps: {
    tweed: () => combo({ tolex: "url(#pt-tweed)", grille: "#7d5f3d", panel: "#5c4630" }),
    brownface: () => combo({ tolex: "#7a4f32", grille: "url(#pt-wheat)", panel: "#5a3a26" }),
    blackface: () => combo({ tolex: "#2c2826", grille: "url(#pt-silver)" }),
    classa: () => combo({ tolex: "#2c2826", grille: "url(#pt-diamond)", panel: "#b07a4a", knobN: 6 }),
    marshall: () => stack({ tolex: "#2c2826", grille: "url(#pt-basket)" }),
    hotbrit: () => stack({ tolex: "#2c2826", grille: "url(#pt-black)", panel: "#9a9a96", accent: `<path d="M20 34l4-8 4 8" fill="none" stroke="#c4552a" stroke-width="1.4"/>` }),
    boutique: () => boutiqueHead({ tolex: "#e7dcc2", panel: "#a87a4c", grille: "url(#pt-wheat)" }),
    mesa: () => stack({ tolex: "#2c2826", grille: "url(#pt-black)", panel: "#bdb8ae", accent: `<rect x="5" y="40" width="38" height="4" fill="url(#pt-plate)" ${S}/>` }),
    modern: () => stack({ tolex: "#2c2826", grille: "url(#pt-black)", panel: "#6e6a65", accent: `<path d="M26 24l-5 8h4l-2 7 6-9h-4l2-6z" fill="#d9b25a" stroke="${INK}" stroke-width=".6"/>` }),
    orange: () => stack({ tolex: "#d9772e", grille: "url(#pt-basket)", panel: "#efe3c6" }),
    smallus: () => smallCombo({ tolex: "#56707e", grille: "url(#pt-wheat)" }),
    bigclean: () => combo({ tolex: "#2c2826", grille: "url(#pt-silver)", x: 2, w: 44, y: 14, h: 26, knobN: 7 }),
  },
  drives: {
    ts: () => pedal({ body: "#5e9b6a" }),
    klon: () => pedal({ body: "#c8a24a", extra: `<path d="M19 27h10" stroke="${INK}" stroke-width=".6" opacity=".5"/>` }),
    boss: () => bossPedal({ body: "#e2b53b" }),
    tubey: () => pedal({ body: "#e6d9b8", knobN: 2, extra: `<rect x="21" y="21" width="6" height="7" rx="3" fill="#f6d68a" stroke="${INK}" stroke-width=".6"/>` }),
    brit: () => pedal({ body: "#2f2a28", knobFill: "#c9a24b", knobN: 4 }),
    dist: () => pedal({ body: "#d9783a", knobFill: "#2c2826" }),
    fuzz: () => fuzzFace({ body: "#b9473b" }),
    clean: () => pedal({ body: "#bdb8ae", knobN: 1, w: 18, h: 30, knobFill: "#2c2826" }),
    color: () => pedal({ body: "#efe3c6", knobN: 2, w: 22, h: 32 }),
    metal: () => pedal({ body: "#3a3633", knobFill: "#c4552a", knobN: 3, extra: `<path d="M17 25l3-3 3 3 3-3 3 3 3-3" fill="none" stroke="#c9c4bb" stroke-width=".9"/>` }),
  },
  cabs: {
    v30: () => cab({ cap: "#b5483c" }),
    greenback: () => cab({ cap: "#5e8f5a" }),
    creamback: () => cab({ cap: "#e6d6a8" }),
    alnico: () => cab({ cap: "#4e7bb0", layout: "2x12", tolex: "#e7dcc2" }),
    g12h: () => cab({ cap: "#dcd9d2" }),
    fender: () => cab({ cap: "#cfd8df", layout: "1x12", tolex: "#2c2826" }),
    british: () => cab({ grille: "url(#pt-basket)" }),
    voxgibson: () => cab({ grille: "url(#pt-diamond)", tolex: "#2c2826" }),
    modern: () => cab({ grille: "url(#pt-black)", tolex: "#3a3633" }),
  },
};

export const icon = (cat, fam) => (ICONS[cat]?.[fam] || (() => ""))();
