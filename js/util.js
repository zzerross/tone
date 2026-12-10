export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const col = (m) => `var(--${m})`;
export const FIT = ["—", "○", "●"];

export const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ }
  },
};

// NAM capture search: TONE3000 (the NAM capture library) through Google's site: search, because
// TONE3000's own search URL is not documented. Channel notes "(Lead)", "style" and similar words are dropped.
export const namQuery = (real) => (typeof real === "string" ? real : real.en)
  .replace(/\(.*?\)/g, " ").replace(/\b(early overdrive in the|modified|style|amp)\b/gi, " ")
  .replace(/'/g, "").replace(/\s+/g, " ").trim().replace(/^TS$/, "Tube Screamer");
export const namLink = (real) => `https://www.google.com/search?q=${encodeURIComponent(`site:tone3000.com ${namQuery(real)}`)}`;
