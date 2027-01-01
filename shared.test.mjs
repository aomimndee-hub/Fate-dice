// รัน: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { ladName, mergeRoll, odds, readRoll, readSheet, rollDice, sgn } from "./shared.js";

const base = { id: "a", pid: "p1", who: "A", color: "#fff", action: "attack", skill: 3, mods: [{ n: "x", v: -1 }], free: 1, paid: 1, rr: 0, rev: 1, dice: [1, 1, 0, -1], opp: 4 };

test("คำนวณผลใหม่เสมอ ไม่เชื่อค่าที่ส่งมา", () => {
  const r = readRoll({ ...base, total: 99, res: "fail" });
  assert.equal(r.total, 7); assert.equal(r.shifts, 3); assert.equal(r.res, "style");
});
test("ปฏิเสธข้อมูลผิดรูปแบบ", () => {
  for (const d of [null, {}, { ...base, dice: [1, 1, 1] }, { ...base, dice: [2, 0, 0, 0] }, { ...base, pid: "" }]) assert.equal(readRoll(d), null);
  const r = readRoll({ ...base, action: "__proto__", color: "red;x", mods: "no" });
  assert.equal(r.action, "free"); assert.equal(r.color, "#888888"); assert.deepEqual(r.mods, []);
});
test("รวมประวัติ: invoke ไม่กลิ้งใหม่ reroll ที่ได้หน้าเดิมกลิ้งใหม่ และทิ้งของเก่า", () => {
  const r = readRoll(base), h = mergeRoll([], r).history;
  assert.equal(mergeRoll(h, r), null);
  assert.equal(mergeRoll(h, { ...r, rev: 2 }).rolled, false);
  assert.equal(mergeRoll(h, { ...r, rev: 2, rr: 1 }).rolled, true);
  assert.equal(mergeRoll(h, { ...r, rev: 2, pid: "p2" }), null);
});
test("โอกาสรวมได้ 100% และตรงกับการแจกแจง 4dF", () => {
  const o = odds(2, 2);
  assert.ok(Math.abs(o.fail + o.tie + o.success + o.style - 100) < 1e-9);
  assert.equal(Math.round(o.tie), 23); assert.equal(Math.round(o.style), 6);
  assert.equal(odds(10, 0).style, 100);
});
test("ชีตรุ่นเก่าและชีตเสียยังอ่านได้", () => {
  const s = readSheet({ fp: 0, refresh: 2, phys: [1, 0, 0], cons: { mild: "แขนช้ำ" } });
  assert.equal(s.fp, 0); assert.deepEqual(s.phys, [1, 0, 0]); assert.equal(s.cons.mild, "แขนช้ำ"); assert.deepEqual(s.skills, []);
  assert.equal(readSheet("x").fp, 3); assert.equal(readSheet({ fp: -4 }).fp, 0);
});
test("เต๋าออกเฉพาะ -1, 0, 1 และชื่อ ladder ครบ", () => {
  for (let i = 0; i < 200; i++) assert.ok(rollDice().every(d => [-1, 0, 1].includes(d)));
  assert.equal(ladName(9), "Beyond Legendary"); assert.equal(ladName(-3), "Abysmal"); assert.equal(sgn(-2), "−2");
});
test("สกิน: ค่าที่ไม่รู้จักกลับเป็นค่าเริ่มต้น", () => {
  assert.equal(readRoll({ ...base, skin: "steel" }).skin, "steel");
  for (const skin of [undefined, "nope", "__proto__", "toString"]) assert.equal(readRoll({ ...base, skin }).skin, "bone");
});
