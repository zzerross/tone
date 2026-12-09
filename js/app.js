import { initMap } from "./map.js";
import { initChain } from "./chain.js";

const load = (f) => fetch(`data/${f}`).then((r) => {
  if (!r.ok) throw new Error(`${f}: ${r.status}`);
  return r.json();
}).then((j) => j.items);

async function start() {
  let data;
  try {
    const [amps, drives, cabs, guitars] = await Promise.all(["amps.json", "drives.json", "cabs.json", "guitars.json"].map(load));
    data = { amps, drives, cabs, guitars };
  } catch (e) {
    document.querySelector("main").innerHTML = `<div class="band"><div class="wrap"><p>데이터를 불러오지 못했습니다. 파일을 직접 열었다면 로컬 서버로 열어 주세요 (README 참고).</p></div></div>`;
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
  addEventListener("hashchange", route);
  route();
}

start();
