export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const col = (m) => `var(--${m})`;
export const MID_LABEL = { s: "스쿱드", f: "플랫", m: "미드 강조" };
export const GAIN_LABEL = ["", "클린", "크런치", "하이게인"];
export const TYPE_LABEL = { boost: "부스트", od: "오버드라이브", dist: "디스토션", fuzz: "퍼즈" };
export const FIT = ["—", "○", "●"];

export const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* 저장 불가 환경 */ }
  },
};
