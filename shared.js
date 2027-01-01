// กติกาและรูปแบบข้อมูลที่ใช้ร่วมกันระหว่างแผง (app.js) และ background.js — ไม่แตะ DOM / OBR
import { skinId } from "./skins.js";

export const NS = "com.fatecore.dice";
export const MAX_HISTORY = 50;

const LADDER = { 8: "Legendary", 7: "Epic", 6: "Fantastic", 5: "Superb", 4: "Great", 3: "Good", 2: "Fair", 1: "Average", 0: "Mediocre", "-1": "Poor", "-2": "Terrible" };
export const ladName = n => LADDER[n] ?? (n > 8 ? "Beyond Legendary" : "Abysmal");
export const sgn = n => (n < 0 ? "−" : "+") + Math.abs(n);

export const ACTIONS = ["overcome", "advantage", "attack", "defend", "free"];

/* ---------- ลูกเต๋า ---------- */
export function rnd(n) {
  // ตัดค่าท้ายที่หารไม่ลงตัวทิ้ง เพื่อให้ทุกหน้าออกเท่ากันพอดี
  const limit = 4294967296 - (4294967296 % n), buf = new Uint32Array(1);
  do crypto.getRandomValues(buf); while (buf[0] >= limit);
  return buf[0] % n;
}
export const rollDice = () => Array.from({ length: 4 }, () => rnd(3) - 1);

export const DIST = [1, 4, 10, 16, 19, 16, 10, 4, 1]; // 4dF: จำนวนวิธีที่ได้ผลรวม -4..+4 จากทั้งหมด 81
/** โอกาส (%) ของผลแต่ละแบบ เมื่อค่ารวมก่อนทอดคือ base และเทียบกับ opp */
export function odds(base, opp) {
  const n = { fail: 0, tie: 0, success: 0, style: 0 };
  DIST.forEach((ways, i) => { n[outcome(base + i - 4 - opp)] += ways; });
  return Object.fromEntries(Object.entries(n).map(([k, v]) => [k, (v / 81) * 100]));
}
export const outcome = shifts => (shifts < 0 ? "fail" : shifts === 0 ? "tie" : shifts < 3 ? "success" : "style");

/* ---------- ผลทอด ---------- */
const int = (v, lo, hi, def = 0) => { const n = Math.trunc(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def; };
const str = (v, max) => String(v ?? "").slice(0, max);
const hex = c => (/^#[0-9a-f]{3,8}$/i.test(c) ? c : "#888888");

/** ตรวจข้อมูลที่ได้จาก broadcast แล้วคำนวณผลใหม่เสมอ คืน null ถ้าใช้ไม่ได้ */
export function readRoll(d) {
  if (!d || typeof d !== "object" || !d.id || !d.pid) return null;
  if (!Array.isArray(d.dice) || d.dice.length !== 4 || !d.dice.every(x => x === -1 || x === 0 || x === 1)) return null;
  const r = {
    id: str(d.id, 64), pid: str(d.pid, 64), who: str(d.who, 60), color: hex(d.color), label: str(d.label, 80),
    action: ACTIONS.includes(d.action) ? d.action : "free",
    skill: int(d.skill, -20, 20),
    mods: (Array.isArray(d.mods) ? d.mods : []).slice(0, 30).map(m => ({ n: str(m?.n, 60), v: int(m?.v, -99, 99) })),
    free: int(d.free, 0, 99), paid: int(d.paid, 0, 99), rr: int(d.rr, 0, 999), rev: int(d.rev, 0, 9999),
    dice: [...d.dice], opp: d.opp == null ? null : int(d.opp, -99, 99), secret: !!d.secret, skin: skinId(d.skin), at: int(d.at, 0, 1e14),
  };
  r.sum = r.dice.reduce((a, b) => a + b, 0);
  r.total = r.sum + r.skill + r.mods.reduce((a, m) => a + m.v, 0) + 2 * (r.free + r.paid);
  if (r.opp != null) { r.shifts = r.total - r.opp; r.res = outcome(r.shifts); }
  return r;
}

/** รวมผลทอดเข้าประวัติ คืน null ถ้าเป็นข้อมูลเก่า/ซ้ำ หรือพยายามแก้ผลทอดของคนอื่น */
export function mergeRoll(history, r) {
  const prev = history.find(x => x.id === r.id);
  if (prev && (prev.pid !== r.pid || prev.rev >= r.rev)) return null;
  return { history: [r, ...history.filter(x => x.id !== r.id)].slice(0, MAX_HISTORY), rolled: !prev || prev.rr !== r.rr };
}

/* ---------- ตัวละคร ---------- */
// จำกัดความยาวข้อความ เพราะ metadata ของ Owlbear มีเพดานขนาด
export const LIMIT = { hc: 120, trouble: 120, aspects: 700, stunts: 1000, cons: 100, skill: 40, skills: 30, boxes: 10 };
export const DEFAULT_SKILLS = ["Athletics", "Burglary", "Contacts", "Crafts", "Deceive", "Drive", "Empathy", "Fight", "Investigate", "Lore", "Notice", "Physique", "Provoke", "Rapport", "Resources", "Shoot", "Stealth", "Will"];

export function readSheet(s) {
  s = s && typeof s === "object" ? s : {};
  const track = a => (Array.isArray(a) && a.length ? a.slice(0, LIMIT.boxes).map(x => (x ? 1 : 0)) : [0, 0]);
  return {
    fp: int(s.fp, 0, 99, 3), refresh: int(s.refresh, 0, 99, 3),
    hc: str(s.hc, LIMIT.hc), trouble: str(s.trouble, LIMIT.trouble), aspects: str(s.aspects, LIMIT.aspects), stunts: str(s.stunts, LIMIT.stunts),
    skills: (Array.isArray(s.skills) ? s.skills : []).slice(0, LIMIT.skills).map(k => ({ n: str(k?.n, LIMIT.skill), v: int(k?.v, -2, 8) })),
    phys: track(s.phys), ment: track(s.ment),
    cons: { mild: str(s.cons?.mild, LIMIT.cons), mod: str(s.cons?.mod, LIMIT.cons), sev: str(s.cons?.sev, LIMIT.cons) },
  };
}
