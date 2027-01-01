// การเก็บข้อมูล: localStorage (ในเบราว์เซอร์) และชีตตัวละครใน player metadata
import OBR from "https://cdn.jsdelivr.net/npm/@owlbear-rodeo/sdk@3.1.0/+esm";
import { NS, readRoll, readSheet } from "./shared.js";

export const SHEET_KEY = NS + "/sheet";

export const local = {
  get(k, def) { try { const v = localStorage.getItem(`${NS}/${k}`); return v == null ? def : JSON.parse(v); } catch { return def; } },
  set(k, v) { try { localStorage.setItem(`${NS}/${k}`, JSON.stringify(v)); } catch { /* ถูกบล็อกหรือเต็ม: ทำงานต่อได้ แค่ไม่จำค่า */ } },
};

// แยกตามห้องและผู้เล่น: เปิดสองบัญชีในเบราว์เซอร์เดียวกันต้องไม่เห็นชีตหรือผลทอดลับของกัน
const scope = () => `${OBR.room.id}/${OBR.player.id}`;
const historyKey = () => "history/" + scope();
const backupKey = () => "sheet/" + scope();

export function loadHistory() {
  const h = local.get(historyKey(), []);
  return Array.isArray(h) ? h.map(readRoll).filter(Boolean) : [];
}
export const saveHistory = h => local.set(historyKey(), h);

/** อ่านชีต ถ้า metadata ว่าง (เช่นเพิ่งเข้าห้องใหม่) จะกู้จากสำเนาในเบราว์เซอร์ */
export async function loadSheet() {
  const saved = (await OBR.player.getMetadata())[SHEET_KEY];
  return readSheet(saved ?? local.get(backupKey(), null));
}

let queue = Promise.resolve();
/** แก้ชีตแบบอ่าน-แก้-เขียนทีละคิว เพื่อไม่ให้แผงกับ background เขียนทับกัน */
export function updateSheet(change) {
  const job = queue.then(async () => {
    const s = await loadSheet();
    change(s);
    const next = readSheet(s);
    await OBR.player.setMetadata({ [SHEET_KEY]: next });
    local.set(backupKey(), next);
    return next;
  });
  queue = job.catch(() => {});
  return job;
}
