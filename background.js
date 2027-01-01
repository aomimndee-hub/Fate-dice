import OBR from "https://cdn.jsdelivr.net/npm/@owlbear-rodeo/sdk@3.1.0/+esm";
import { NS, ladName, mergeRoll, readRoll, rollDice } from "./shared.js";
import { loadHistory, local, saveHistory, updateSheet } from "./store.js";

// background ทำงานตลอดแม้แผงปิดอยู่ จึงเป็นที่เดียวที่บันทึกประวัติ รับ Fate Point และเปิดเต๋าบนหน้าจอ
const BASE = new URL(".", location.href).href;
const SHOW_MS = 8000;                // เวลาที่หน้าต่างเต๋าค้างอยู่
const sleep = ms => new Promise(r => setTimeout(r, ms));

let current = null, timer = null, counter = 0, queue = Promise.resolve();

async function closeCurrent() {
  clearTimeout(timer);
  if (!current) return;
  const old = current; current = null;
  try { await OBR.modal.close(old); } catch { /* ปิดไปแล้ว */ }
  await sleep(300);                  // รอให้หน้าต่างเก่าหายจริงก่อนเปิดอันใหม่
}

async function show(r, force) {
  if (!force && !local.get("screen", 1)) return;
  await closeCurrent();
  const id = `${NS}/screen-roll-${++counter}`;   // ID ใหม่ทุกครั้ง
  const q = new URLSearchParams({ d: r.dice.join(), t: r.total, l: ladName(r.total), n: r.who, c: r.color, s: r.skin, v: local.get("volume", .6), p: OBR.player.id });
  try {
    await OBR.modal.open({
      id,
      url: BASE + "dice.html?" + q,
      fullScreen: true,
      hideBackdrop: true,
      hidePaper: true,
      disablePointerEvents: true,
    });
    current = id;
    timer = setTimeout(() => { if (current === id) closeCurrent(); }, SHOW_MS);
  } catch (e) {
    console.error("[Fate Dice] overlay error", e);
    OBR.notification.show("เต๋าบนหน้าจอเปิดไม่ได้: " + (e?.message || e), "ERROR");
  }
}

function onRoll(ev) {
  const r = readRoll(ev.data); if (!r) return;
  const merged = mergeRoll(loadHistory(), r); if (!merged) return;
  saveHistory(merged.history);
  if (merged.rolled) queue = queue.then(() => show(r)).catch(() => {});   // แค่ Invoke ไม่ต้องกลิ้งใหม่
}

/** ปุ่ม "ลองทอย" ในแท็บตั้งค่า: เห็นเฉพาะเครื่องตัวเอง ไม่เข้าประวัติ */
async function onPreview(ev) {
  if (ev.connectionId !== await OBR.player.getConnectionId()) return;
  const dice = rollDice(), total = dice.reduce((a, b) => a + b, 0);
  queue = queue.then(() => show({ dice, total, who: "ลองทอย", color: "#f5c451", skin: ev.data?.skin }, true)).catch(() => {});
}

async function onFatePoint(ev) {
  if (ev.data?.to !== OBR.player.id) return;
  const delta = Math.sign(Number(ev.data.delta)); if (!delta) return;
  const sender = (await OBR.party.getPlayers()).find(p => p.connectionId === ev.connectionId);
  if (sender?.role !== "GM") return;               // เฉพาะ GM เท่านั้นที่ให้/หักแต้มได้
  const s = await updateSheet(x => { x.fp += delta; });
  OBR.notification.show(`GM ${delta > 0 ? "ให้" : "หัก"} Fate Point 1 แต้ม (ตอนนี้ ${s.fp})`, "INFO");
}

OBR.onReady(() => {
  OBR.broadcast.onMessage(NS + "/roll", onRoll);
  OBR.broadcast.onMessage(NS + "/preview", ev => onPreview(ev).catch(e => console.error("[Fate Dice] preview error", e)));
  OBR.broadcast.onMessage(NS + "/fp", ev => onFatePoint(ev).catch(e => console.error("[Fate Dice] fate point error", e)));
  updateSheet(() => {}).catch(e => console.error("[Fate Dice] sheet restore error", e));   // กู้ชีตให้ปาร์ตี้เห็นทันทีที่เข้าห้อง
});
