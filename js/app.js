import { initMap } from "./map.js";
import { initChain } from "./chain.js";
import { lang, setLang, t } from "./i18n.js";

function applyStatic() {
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll("[data-i18n-aria]").forEach((el) => el.setAttribute("aria-label", t(el.dataset.i18nAria)));
  document.querySelectorAll(".langs button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.lang === lang));
  const style = document.documentElement.dataset.style;
  document.querySelectorAll(".styles button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.style === style));
}

const load = (f) => fetch(`data/${f}`).then((r) => {
  if (!r.ok) throw new Error(`${f}: ${r.status}`);
  return r.json();
});

async function start() {
  applyStatic();
  let data;
  try {
    const [amps, drives, cabs, guitars] = await Promise.all(["amps.json", "drives.json", "cabs.json", "guitars.json"].map(load));
    data = { amps: amps.items, drives: drives.items, cabs: cabs.items, guitars: guitars.items,
      families: { amps: amps.meta.families, drives: drives.meta.families, cabs: cabs.meta.families }, terms: cabs.meta.terms };
  } catch (e) {
    document.querySelector("main").innerHTML = `<div class="band"><div class="wrap"><p>${t("load.fail")}</p></div></div>`;
    console.error(e);
    return;
  }

  const views = { map: document.getElementById("view-map"), chain: document.getElementById("view-chain") };
  const chain = initChain(data);
  const map = initMap(data, {
    addToChain(kind, id) { chain.put(kind, id); location.hash = "chain"; },
  });

  function route() {
    const tab = location.hash.slice(1) in views ? location.hash.slice(1) : "map";
    for (const [k, el] of Object.entries(views)) el.hidden = k !== tab;
    document.querySelectorAll(".tabs a").forEach((a) => {
      if (a.dataset.tab === tab) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    if (tab === "map") map.redraw(); else chain.render();
  }
  document.querySelector(".langs").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-lang]");
    if (!b || b.dataset.lang === lang) return;
    setLang(b.dataset.lang);
    applyStatic();
    map.relabel();
    chain.relabel();
  });
  // page style (field | modern); the inline script in index.html applies the saved one before paint
  document.querySelector(".styles").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-style]");
    if (!b || b.dataset.style === document.documentElement.dataset.style) return;
    document.documentElement.dataset.style = b.dataset.style;
    try { localStorage.setItem("tone.style", b.dataset.style); } catch {}
    applyStatic();
    document.fonts.ready.then(() => { if (!views.map.hidden) map.redraw(); });
  });
  addEventListener("hashchange", route);
  route();
}

start();
