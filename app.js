import OBR from "https://cdn.jsdelivr.net/npm/@owlbear-rodeo/sdk@3.1.0/+esm";
import { ACTIONS, DEFAULT_SKILLS, DIST, LIMIT, NS, ladName, mergeRoll, odds, outcome, readRoll, readSheet, rnd, rollDice, sgn } from "./shared.js";
import { playHits, sfxChannel, simpleHits, unlock } from "./sfx.js";
import { SKINS, skinId, skinVars } from "./skins.js";
import { SHEET_KEY, loadHistory, loadSheet, local, saveHistory, updateSheet } from "./store.js";

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const ACT = {
  overcome: { name: "Overcome", short: "Overcome", th: "ฝ่าอุปสรรค", icon: '<path d="M3 19h5v-5h5V9h5V4M14 4h4v4"/>' },
  advantage: { name: "Create Advantage", short: "Advantage", th: "สร้างความได้เปรียบ", icon: '<path d="M12 3l2.6 6.4L21 12l-6.4 2.6L12 21l-2.6-6.4L3 12l6.4-2.6z"/>' },
  attack: { name: "Attack", short: "Attack", th: "โจมตี", icon: '<path d="M20 4l-1 5L9 19l-4-4L15 5zM4 13l7 7M6.500 17.500L3 21"/>' },
  defend: { name: "Defend", short: "Defend", th: "ป้องกัน", icon: '<path d="M12 3l8 3v5c0 5-3.500 8.500-8 10-4.500-1.500-8-5-8-10V6z"/>' },
  free: { name: "ทอดอิสระ", short: "ทอดอิสระ", th: "ไม่ผูกกับแอ็กชัน", icon: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8.500v7M8.500 12h7"/>' },
};
const OUT = {
  overcome: { fail: "ล้มเหลว (หรือสำเร็จโดยแลกต้นทุนหนัก)", tie: "สำเร็จ แต่มีต้นทุนเล็กน้อย", success: "สำเร็จ", style: "สำเร็จอย่างโดดเด่น ได้ boost เพิ่ม" },
  advantage: { fail: "ล้มเหลว (หรือได้ aspect แต่ศัตรูใช้ฟรี 1 ครั้ง)", tie: "ได้ boost (ใช้ฟรี 1 ครั้ง)", success: "ได้ aspect ใช้ฟรี 1 ครั้ง", style: "ได้ aspect ใช้ฟรี 2 ครั้ง" },
  attack: { fail: "พลาด", tie: "ไม่โดน แต่ได้ boost", success: "โดน! stress = shifts", style: "โดน! stress = shifts (ลด 1 เพื่อรับ boost ได้)" },
  defend: { fail: "ป้องกันไม่สำเร็จ", tie: "ฝ่ายตรงข้ามได้ผลระดับเสมอ", success: "ป้องกันสำเร็จ", style: "ป้องกันสำเร็จ + ได้ boost" },
  free: { fail: "ต่ำกว่าเป้า", tie: "เท่าเป้า", success: "สูงกว่าเป้า", style: "สูงกว่าเป้า 3+" },
};
const RES_TH = { fail: "ไม่ถึงเป้า", tie: "เสมอ", success: "สำเร็จ", style: "มีสไตล์" };

let me = { id: "", name: "", color: "#888888", role: "PLAYER" };
let party = [];
let history = [];
let mine = null;
let sheet = readSheet(null);
let dmode = local.get("panelDice", "3d");
let skin = skinId(local.get("skin", ""));
let volume = local.get("volume", .6);

/* ค่าที่กรอกค้างไว้ จำข้ามการปิดแผง */
const st = { action: "overcome", skill: 2, label: "", opp: "2", free: 0, paid: 0, mods: [], secret: false, ...local.get("form", {}) };
if (!ACTIONS.includes(st.action)) st.action = "overcome";
if (!Array.isArray(st.mods)) st.mods = [];
const MOD = "modifier";                    // ชื่อเมื่อไม่ได้ตั้งเอง
const saveForm = () => local.set("form", { ...st, free: 0, paid: 0 });

const err = m => OBR.notification.show(m, "ERROR");
const num = v => { const n = parseInt(v, 10); return Number.isNaN(n) ? null : n; };

/* ---------- ชีต: แสดงผลทันที แล้วค่อยเขียน metadata ---------- */
let writes = 0;
const pending = new Map();                 // ช่องข้อความที่พิมพ์ค้าง ยังไม่ได้เขียน
let pendingTimer;

function editSheet(change) {
  change(sheet); sheet = readSheet(sheet);
  refreshSheetViews();
  writes++;
  return updateSheet(change).then(
    saved => { writes--; adoptSheet(saved); },
    e => { writes--; err("บันทึกตัวละครไม่สำเร็จ: " + (e?.message || e)); });
}
function editText(key, change) {
  change(sheet); pending.set(key, change);
  clearTimeout(pendingTimer); pendingTimer = setTimeout(flushText, 400);
}
function flushText() {
  clearTimeout(pendingTimer);
  if (!pending.size) return;
  const changes = [...pending.values()]; pending.clear();
  editSheet(s => changes.forEach(c => c(s)));
}
/** แผงกำลังถูกปิด: ไม่มีเวลารออ่านก่อนเขียน จึงส่งค่าล่าสุดไปตรง ๆ */
function saveOnClose() {
  if (pending.size || writes) OBR.player.setMetadata({ [SHEET_KEY]: readSheet(sheet) }).catch(() => {});
}
function refreshSheetViews() {
  const fp = $("#fpn"); if (fp) fp.textContent = sheet.fp;
  $("#fpbar").textContent = `${sheet.fp} FP`;
  renderSkillChips(); renderParty();
}
/** ชีตถูกแก้จากที่อื่น (เช่น GM ให้ Fate Point) */
function adoptSheet(saved) {
  if (!saved || writes || pending.size) return;
  const next = readSheet(saved);
  if (JSON.stringify(next) === JSON.stringify(sheet)) return;
  sheet = next;
  refreshSheetViews();
  if (!$("#sheet").contains(document.activeElement)) renderSheet();
}
function spendFp(n) {
  if (n > sheet.fp) { err(`Fate Point ไม่พอ (มี ${sheet.fp})`); return false; }
  if (n) editSheet(s => { s.fp -= n; });
  return true;
}

/* ---------- แท็บทอด ---------- */
const stepper = (id, label, v, min) => `<div><label for="${id}">${label}</label><div class="step"><button type="button" data-step="${id}" data-d="-1" aria-label="ลด ${label}">−</button><input id="${id}" type="number" ${min != null ? `min="${min}"` : ""} value="${esc(v)}"><button type="button" data-step="${id}" data-d="1" aria-label="เพิ่ม ${label}">+</button></div></div>`;
const ladderOptions = sel => { let o = ""; for (let n = 8; n >= -2; n--) o += `<option value="${n}" ${n === sel ? "selected" : ""}>${sgn(n)} ${ladName(n)}</option>`; return o; };

function buildRoll() {
  $("#roll").innerHTML = `
  <div id="last" class="tray" aria-live="polite"></div>
  <div class="seg" role="group" aria-label="แอ็กชัน">${ACTIONS.map(k => `<button type="button" data-act="${k}" title="${ACT[k].name}: ${ACT[k].th}"><svg viewBox="0 0 24 24" aria-hidden="true">${ACT[k].icon}</svg>${ACT[k].short}</button>`).join("")}</div>
  <div class="chips" id="skills"></div>
  <div class="row">
    <div><label for="lbl">ทักษะ</label><input id="lbl" maxlength="80" placeholder="เช่น Fight, Notice" value="${esc(st.label)}"></div>
    <div class="fix" style="width:142px"><label for="skill">ระดับ</label><select id="skill">${ladderOptions(+st.skill)}</select></div>
  </div>
  <div class="row">
    ${stepper("opp", "เป้า (เว้นว่างได้)", st.opp)}
    ${stepper("free", "Invoke ฟรี", 0, 0)}
    ${stepper("paid", "Invoke ใช้ FP", 0, 0)}
  </div>
  <div><label for="mn">Modifier</label>
  <div class="row">
    <input id="mn" maxlength="60" placeholder="ตั้งชื่อ (ไม่บังคับ)">
    ${[-2, -1, 1, 2].map(v => `<button type="button" class="btn fix q ${v > 0 ? "p" : "m"}" data-q="${v}" aria-label="เพิ่ม modifier ${sgn(v)}">${sgn(v)}</button>`).join("")}
  </div></div>
  <div class="chips" id="mchips"></div>`;
  $("#secret").checked = st.secret;
  renderAction(); renderSkillChips(); renderMods(); renderLast();
}
function renderAction() { document.querySelectorAll("[data-act]").forEach(b => { const on = b.dataset.act === st.action; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); }); }
function renderSkillChips() {
  const el = $("#skills"); if (!el) return;
  const list = sheet.skills.map((k, i) => ({ ...k, i })).filter(k => k.n).sort((a, b) => b.v - a.v);
  el.innerHTML = list.length
    ? list.map(k => `<button type="button" class="chip ${k.n === st.label && k.v === +st.skill ? "sel" : ""}" data-skill="${k.i}">${esc(k.n)} <b>${sgn(k.v)}</b></button>`).join("")
    : `<span class="mu">เพิ่มทักษะในแท็บตัวละคร เพื่อกดเลือกได้จากตรงนี้</span>`;
}
function renderMods() {
  $("#mchips").innerHTML = st.mods.map((m, i) => `<span class="chip ${m.v >= 0 ? "p" : "m"} ${m.on ? "" : "off"}"><button type="button" data-i="${i}" aria-pressed="${!!m.on}">${esc(m.n)} <b>${sgn(m.v)}</b></button><button type="button" data-x="${i}" aria-label="ลบ ${esc(m.n)}">✕</button></span>`).join("") + (st.mods.length > 1 ? `<button type="button" class="chip mu" data-clear="1">ล้างทั้งหมด</button>` : "");
  renderOdds(); saveForm();
}
/** กราฟ 4dF: แต่ละแท่งคือผลรวมที่เป็นไปได้ สูงตามโอกาส สีตามผล */
function renderOdds() {
  const opp = num(st.opp);
  const base = +st.skill + st.mods.filter(m => m.on).reduce((a, m) => a + m.v, 0) + 2 * ((+st.free || 0) + (+st.paid || 0));
  const bars = DIST.map((ways, i) => {
    const t = base + i - 4, res = opp == null ? "tie" : outcome(t - opp);
    return `<div class="${t === opp ? "aim" : ""}" title="${sgn(t)} ${ladName(t)}: ${(ways / 81 * 100).toFixed(1)}%"><i class="${res}" style="height:${4 + ways * 2}px"></i>${sgn(t)}</div>`;
  }).join("");
  const side = opp == null ? `<div>ผลเฉลี่ย</div><div><b style="margin:0">${sgn(base)} ${ladName(base)}</b></div>`
    : Object.entries(odds(base, opp)).reverse().map(([k, v]) => `<div><i class="${k}"></i>${RES_TH[k]}<b>${Math.round(v)}%</b></div>`).join("");
  $("#odds").innerHTML = `<div class="bell" aria-hidden="true">${bars}</div><div class="legend">${side}</div>`;
  $("#go").textContent = `ทอด ${st.label.trim() || "4dF"}`;
}

function publish(r) {
  r.rev = (r.rev || 0) + 1;
  applyRoll(r);                            // แสดงในแผงนี้ทันที ไม่ต้องรอข้อความวนกลับ
  OBR.broadcast.sendMessage(NS + "/roll", r, { destination: r.secret ? "LOCAL" : "ALL" })
    .catch(e => err("ส่งผลทอดไม่สำเร็จ: " + (e?.message || e)));
}
function doRoll() {
  const free = Math.max(0, +st.free || 0), paid = Math.max(0, +st.paid || 0);
  if (!spendFp(paid)) return;
  const r = { id: crypto.randomUUID(), pid: me.id, who: me.name, color: me.color, label: st.label.trim(), action: st.action, skill: +st.skill,
    mods: st.mods.filter(m => m.on).map(({ n, v }) => ({ n, v })), free, paid, rr: 0, dice: rollDice(), opp: num(st.opp), secret: st.secret, skin, at: Date.now() };
  st.free = st.paid = 0; $("#free").value = 0; $("#paid").value = 0; renderOdds();
  publish(r);
  showTab("roll"); $("main").scrollTop = 0;
}
function post(kind) {
  if (!mine) return;
  const r = structuredClone(mine);
  if (kind.endsWith("Fp") && !spendFp(1)) return;
  if (kind === "invFree") r.free++;
  if (kind === "invFp") r.paid++;
  if (kind.startsWith("rr")) { r.dice = rollDice(); r.rr++; }
  publish(r);
}

/* ---------- ลูกเต๋า 2D / 3D ---------- */
const FACE_OF = { 1: ["front", "top"], "-1": ["back", "bottom"], 0: ["right", "left"] };
const SHOW = { front: [0, 0], back: [0, -180], right: [0, -90], left: [0, 90], top: [-90, 0], bottom: [90, 0] };
const FACE_T = { front: "rotateY(0deg)", back: "rotateY(180deg)", right: "rotateY(90deg)", left: "rotateY(-90deg)", top: "rotateX(90deg)", bottom: "rotateX(-90deg)" };
const SYM = d => (d > 0 ? "+" : d < 0 ? "−" : "○");
const CLS = d => (d > 0 ? "p" : d < 0 ? "m" : "z");
function die(d, anim, flat) {
  if (flat || dmode !== "3d") return `<div class="die ${CLS(d)} ${anim ? "spin" : ""}">${SYM(d)}</div>`;
  const [x, y] = SHOW[FACE_OF[d][rnd(2)]];
  const faces = Object.entries(FACE_OF).flatMap(([v, names]) => names.map(n => `<div class="face ${CLS(+v)}" style="transform:${FACE_T[n]} translateZ(22px)">${SYM(+v)}</div>`)).join("");
  return `<div class="scene"><div class="tilt"><div class="cube" data-x="${x}" data-y="${y}" data-a="${anim ? 1 : 0}" style="transform:rotateX(${x}deg) rotateY(${y}deg)">${faces}</div></div></div>`;
}
function animate3d() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.querySelectorAll('.cube[data-a="1"]').forEach(c => {
    const x = +c.dataset.x, y = +c.dataset.y;
    c.dataset.a = "0";
    c.style.transition = "none";
    c.style.transform = `rotateX(${x - 360 * (2 + rnd(2))}deg) rotateY(${y - 360 * (2 + rnd(2))}deg)`;
    c.getBoundingClientRect();
    c.style.transition = `transform ${0.8 + rnd(5) / 10}s cubic-bezier(.15,.7,.2,1)`;
    c.style.transform = `rotateX(${x}deg) rotateY(${y}deg)`;
  });
}

/* ---------- การ์ดผลทอด ---------- */
function card(r, { own, anim } = {}) {
  const inv = r.free + r.paid;
  const parts = [`เต๋า ${sgn(r.sum)}`, `${esc(r.label) || "ทักษะ"} ${sgn(r.skill)}`, ...r.mods.map(m => `${esc(m.n)} ${sgn(m.v)}`)];
  if (inv) parts.push(`invoke ${inv} ครั้ง ${sgn(2 * inv)}`);
  const meta = [r.secret && "ทอดลับ", r.rr && `ทอดใหม่ ${r.rr} ครั้ง`, r.opp != null && "เป้า " + sgn(r.opp), !own && r.at && new Date(r.at).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })].filter(Boolean);
  const res = r.res ? `<div class="res ${r.res}"><b>${sgn(r.shifts)} shifts</b> ${OUT[r.action][r.res]}</div>` : "";
  const btn = (k, t, title) => `<button type="button" class="btn sm" data-p="${k}" title="${title}">${t}</button>`;
  const acts = own ? `<span class="g">Invoke +2 ${btn("invFree", "ฟรี", "เพิ่ม +2 ด้วย invoke ฟรี")}${btn("invFp", `<span class="fp">1 FP</span>`, "เพิ่ม +2 ใช้ 1 Fate Point")}</span><span class="g">ทอดใหม่ ${btn("rrFree", "ฟรี", "ทอดใหม่ด้วย invoke ฟรี")}${btn("rrFp", `<span class="fp">1 FP</span>`, "ทอดใหม่ ใช้ 1 Fate Point")}</span>`
    : r.action === "attack" && r.pid !== me.id ? `<button type="button" class="btn sm" data-def="${r.total}">ตั้งรับ เป้า ${sgn(r.total)}</button>` : "";
  const total = own ? `${sgn(r.total)}<small>${ladName(r.total)}</small>` : `<small>${ladName(r.total)}</small>${sgn(r.total)}`;
  return `<div class="card">
    <div class="who"><span><span class="dot" style="background:${esc(r.color)}"></span><b>${esc(r.who)}</b> <span class="mu">${ACT[r.action].name}</span></span><span class="mu meta">${meta.map(m => `<span>${m}</span>`).join("")}</span></div>
    <div class="dice" style="${skinVars(r.skin)}">${r.dice.map(d => die(d, anim, !own)).join("")}<div class="tot">${total}</div></div>
    ${res}<div class="sum">${parts.map(p => `<span>${p}</span>`).join("")}</div>
    ${acts ? `<div class="acts">${acts}</div>` : ""}</div>`;
}
function renderLast(anim) { const el = $("#last"); if (el) { el.classList.toggle("empty", !mine); el.innerHTML = mine ? card(mine, { own: true, anim }) : `<div class="dice" style="${skinVars(skin)}">${[1, -1, 0, 1].map(d => die(d, false, true)).join("")}</div><div>เลือกแอ็กชันและทักษะ แล้วกดทอด ผลจะขึ้นตรงนี้</div>`; } animate3d(); }
function renderLog(animId) { $("#log").innerHTML = history.length ? history.map(r => card(r, { anim: r.id === animId })).join("") : `<div class="mu">ยังไม่มีการทอดในห้องนี้ เมื่อมีคนทอด ผลจะเก็บไว้ที่นี่แม้คุณปิดแผงอยู่</div>`; }

function applyRoll(data) {
  const r = readRoll(data); if (!r) return;
  const merged = mergeRoll(history, r); if (!merged) return;
  history = merged.history;
  if (r.pid === me.id) { mine = r; renderLast(merged.rolled); }
  if (merged.rolled && !local.get("screen", 1)) playHits(r.skin, simpleHits(), volume);   // ปิดเต๋าบนหน้าจอไว้ ก็ยังได้ยินเสียง
  renderLog(merged.rolled ? r.id : null);
}

/* ---------- แท็บตัวละคร ---------- */
const boxes = (arr, k) => `<div class="boxes">${arr.map((b, i) => k
  ? `<button type="button" class="box ${b ? "x" : ""}" data-st="${k}" data-i="${i}" aria-pressed="${!!b}" aria-label="stress ช่อง ${i + 1}">${i + 1}</button>`
  : `<span class="box ${b ? "x" : ""}">${i + 1}</span>`).join("")}${k ? `<button type="button" class="btn sm" data-sz="${k}" data-d="1" aria-label="เพิ่มช่อง">+</button><button type="button" class="btn sm" data-sz="${k}" data-d="-1" aria-label="ลดช่อง">−</button>` : ""}</div>`;
const field = (k, label, v, max) => `<input data-k="${k}" aria-label="${label}" placeholder="${label}" maxlength="${max}" value="${esc(v)}">`;
function renderSheet() {
  const s = sheet;
  $("#sheet").innerHTML = `
  <div class="purse"><div class="coin" id="fpn">${s.fp}</div>
    <div><b>Fate Points</b><div class="fpc" style="margin-top:4px"><button type="button" class="btn sm" data-fp="-1" aria-label="ลด Fate Point">−</button><button type="button" class="btn sm" data-fp="1" aria-label="เพิ่ม Fate Point">+</button></div></div>
    <div class="rf"><div><label for="refresh">Refresh</label><input id="refresh" data-k="refresh" type="number" min="0" value="${s.refresh}"></div><button type="button" class="btn" id="rf" title="เริ่มเซสชัน: เติม Fate Point ให้ถึงค่า Refresh">เติมแต้ม</button></div></div>
  <h3>Aspects</h3>
  ${field("hc", "High Concept", s.hc, LIMIT.hc)}${field("trouble", "Trouble", s.trouble, LIMIT.trouble)}
  <textarea data-k="aspects" maxlength="${LIMIT.aspects}" aria-label="Aspects อื่น ๆ" placeholder="Aspects อื่น ๆ (บรรทัดละอัน)">${esc(s.aspects)}</textarea>
  <h3>ทักษะ</h3>
  <datalist id="sk">${DEFAULT_SKILLS.map(n => `<option value="${n}">`).join("")}</datalist>
  ${s.skills.map((k, i) => `<div class="row sk"><input data-sn="${i}" list="sk" maxlength="${LIMIT.skill}" aria-label="ชื่อทักษะ" placeholder="ชื่อทักษะ" value="${esc(k.n)}"><select data-sv="${i}" class="fix" style="width:130px" aria-label="ระดับ ${esc(k.n)}">${ladderOptions(k.v)}</select><button type="button" class="btn fix" data-sx="${i}" aria-label="ลบทักษะ ${esc(k.n)}">✕</button></div>`).join("")}
  ${s.skills.length < LIMIT.skills ? `<button type="button" class="btn sm" id="sadd">+ เพิ่มทักษะ</button>` : ""}
  <h3>Stunts</h3>
  <textarea data-k="stunts" maxlength="${LIMIT.stunts}" aria-label="Stunts" placeholder="Stunts (บรรทัดละอัน)">${esc(s.stunts)}</textarea>
  <h3>Physical Stress</h3>${boxes(s.phys, "phys")}
  <h3>Mental Stress</h3>${boxes(s.ment, "ment")}
  <div style="margin-top:8px"><button type="button" class="btn sm" id="clr">ล้าง Stress (จบฉาก)</button></div>
  <h3>Consequences</h3>
  ${[["mild", "Mild −2"], ["mod", "Moderate −4"], ["sev", "Severe −6"]].map(([k, n]) => `<div class="con"><label for="c-${k}">${n}</label><input id="c-${k}" data-k="cons.${k}" maxlength="${LIMIT.cons}" placeholder="ว่าง" value="${esc(s.cons[k])}"></div>`).join("")}`;
}

/* ---------- แท็บปาร์ตี้ ---------- */
function renderParty() {
  const list = [{ id: me.id, name: me.name + " (คุณ)", color: me.color, s: sheet },
    ...party.map(p => ({ id: p.id, name: p.name, color: p.color, s: p.metadata?.[SHEET_KEY] && readSheet(p.metadata[SHEET_KEY]) }))];
  $("#party").innerHTML = list.map(p => {
    const s = p.s, name = `<span><span class="dot" style="background:${esc(p.color)}"></span><b>${esc(p.name)}</b></span>`;
    if (!s) return `<div class="card">${name} <span class="mu">ยังไม่มีข้อมูล</span></div>`;
    const cons = [s.cons.mild && "Mild: " + s.cons.mild, s.cons.mod && "Moderate: " + s.cons.mod, s.cons.sev && "Severe: " + s.cons.sev].filter(Boolean);
    const aspects = [s.hc, s.trouble, ...s.aspects.split("\n")].map(a => a.trim()).filter(Boolean);
    const gm = me.role === "GM" && p.id !== me.id ? `<button type="button" class="btn sm" data-g="${esc(p.id)}" data-d="-1">−FP</button> <button type="button" class="btn sm" data-g="${esc(p.id)}" data-d="1">+FP</button>` : "";
    return `<div class="card party"><div class="who">${name}<span class="fpc">${gm}<span class="coin" title="Fate Points">${s.fp}</span></span></div>
      ${aspects.length ? `<ul class="aspects">${aspects.map(a => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}
      <div class="tracks"><div><div class="mu">Physical</div>${boxes(s.phys)}</div><div><div class="mu">Mental</div>${boxes(s.ment)}</div></div>
      ${cons.length ? `<div class="bad" style="margin-top:6px">${cons.map(esc).join("<br>")}</div>` : ""}</div>`;
  }).join("");
}

/* ---------- แท็บตั้งค่า ---------- */
function buildSettings() {
  $("#settings").innerHTML = `
  <h3 style="margin-top:0">สกินลูกเต๋า</h3>
  <div class="skins" role="radiogroup" aria-label="สกินลูกเต๋า">${Object.entries(SKINS).map(([k, s]) => `<button type="button" role="radio" data-skin="${k}" style="${skinVars(k)}"><span class="pair">${die(1, false, true)}${die(-1, false, true)}</span><b>${s.name}</b><span class="mu">${s.note}</span></button>`).join("")}</div>
  <button type="button" class="btn" id="try" style="margin-top:8px;width:100%">ลองทอย (เห็นเฉพาะคุณ)</button>
  <p class="mu" style="margin:6px 0 0">คนอื่นจะเห็นและได้ยินสกินของคุณเมื่อคุณทอย</p>
  <h3>เสียงและการแสดงผล</h3>
  <label for="vol">ความดังเสียงเต๋า <span id="voln"></span></label>
  <input id="vol" type="range" min="0" max="100" step="5" value="${Math.round(volume * 100)}">
  <label for="scr">เต๋าบนหน้าจอ (เห็นเมื่อมีคนทอด)</label>
  <select id="scr"><option value="1">เปิด</option><option value="0">ปิด</option></select>
  <label for="dmode">รูปแบบลูกเต๋าในแผงนี้</label>
  <select id="dmode"><option value="3d">3D (ลูกบาศก์)</option><option value="2d">2D (แบน)</option></select>
  <h3>ประวัติ</h3>
  <button type="button" class="btn" id="hclr">ล้างประวัติในเครื่องนี้</button>`;
  const markSkin = () => document.querySelectorAll("[data-skin]").forEach(b => { const on = b.dataset.skin === skin; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
  const showVol = () => { $("#voln").textContent = volume ? Math.round(volume * 100) + "%" : "ปิดเสียง"; };
  markSkin(); showVol();
  const sample = async () => { if (await unlock()) playHits(skin, [[0, .8, 0], [.14, .4, 0]], volume); };
  $(".skins").onclick = e => { const b = e.target.closest("[data-skin]"); if (!b) return; skin = b.dataset.skin; local.set("skin", skin); markSkin(); if (!mine) renderLast(); sample(); };
  $("#vol").oninput = e => { volume = e.target.value / 100; local.set("volume", volume); showVol(); };
  $("#vol").onchange = sample;
  $("#try").onclick = () => OBR.broadcast.sendMessage(NS + "/preview", { skin }, { destination: "LOCAL" });
  $("#scr").value = local.get("screen", 1) ? "1" : "0";
  $("#dmode").value = dmode;
  $("#scr").onchange = e => local.set("screen", +e.target.value);
  $("#dmode").onchange = e => { dmode = e.target.value; local.set("panelDice", dmode); renderLast(); };
  let armed = null;
  $("#hclr").onclick = e => {               // กดสองครั้งเพื่อยืนยัน เพราะกู้คืนไม่ได้
    const b = e.currentTarget, reset = () => { clearTimeout(armed); armed = null; b.textContent = "ล้างประวัติในเครื่องนี้"; };
    if (!armed) { b.textContent = "กดอีกครั้งเพื่อยืนยัน"; armed = setTimeout(reset, 3000); return; }
    reset(); history = []; mine = null; saveHistory([]); renderLast(); renderLog();
  };
}

/* ---------- Event ---------- */
function showTab(id) {
  document.querySelectorAll("nav button").forEach(b => { const on = b.dataset.t === id; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
  document.querySelectorAll("section").forEach(s => s.classList.toggle("on", s.id === id));
  $("footer").hidden = id !== "roll";
  if (id === "sheet") { flushText(); renderSheet(); }
}
/** เพิ่ม modifier ถ้าชื่อซ้ำจะรวมกับอันเดิม และหายไปเมื่อรวมกันได้ 0 */
function addMod(v) {
  const n = $("#mn").value.trim() || MOD, old = st.mods.find(m => m.n === n && m.on);
  if (!old) st.mods.push({ n, v, on: true });
  else if (!(old.v += v)) st.mods.splice(st.mods.indexOf(old), 1);
  renderMods();
}
function setField(id, v) { st[id] = v; $("#" + id).value = v; renderOdds(); saveForm(); }

function bind() {
  document.querySelectorAll("nav button").forEach(b => { b.onclick = () => showTab(b.dataset.t); });
  $("#go").onclick = doRoll;
  $("#secret").onchange = e => { st.secret = e.target.checked; saveForm(); };

  const roll = $("#roll");
  roll.addEventListener("input", e => {
    const { id, value } = e.target;
    if (id === "lbl") st.label = value;
    else if (id === "skill") st.skill = +value;
    else if (["opp", "free", "paid"].includes(id)) st[id] = value;
    else return;
    renderSkillChips(); renderOdds(); saveForm();
  });
  roll.addEventListener("keydown", e => {
    if (e.key !== "Enter" || e.isComposing || e.target.tagName !== "INPUT") return;
    e.preventDefault();
    if (e.target.id === "mn") addMod(1); else doRoll();
  });
  roll.addEventListener("click", e => {
    const t = e.target.closest("button"); if (!t) return;
    const d = t.dataset;
    if (d.act) { st.action = d.act; renderAction(); saveForm(); }
    else if (d.skill) { const k = sheet.skills[+d.skill]; st.label = k.n; $("#lbl").value = k.n; setField("skill", k.v); renderSkillChips(); }
    else if (d.step) { const v = (num(st[d.step]) ?? 0) + +d.d; setField(d.step, d.step === "opp" ? v : Math.max(0, v)); }
    else if (d.q) addMod(+d.q);
    else if (d.clear) { st.mods = []; renderMods(); }
    else if (d.x) { st.mods.splice(+d.x, 1); renderMods(); }
    else if (d.i) { const m = st.mods[+d.i]; m.on = !m.on; renderMods(); }
    else if (d.p) post(d.p);
  });

  $("#log").addEventListener("click", e => {
    const b = e.target.closest("[data-def]"); if (!b) return;
    st.action = "defend"; renderAction(); setField("opp", +b.dataset.def); showTab("roll");
  });

  const sh = $("#sheet");
  sh.addEventListener("click", e => {
    const t = e.target.closest("button"); if (!t) return;
    const d = t.dataset, i = +d.i, by = +d.d;
    flushText();
    if (d.fp) return void editSheet(s => { s.fp += +d.fp; });
    if (t.id === "rf") return void editSheet(s => { s.fp = Math.max(s.refresh, s.fp); });
    if (t.id === "clr") editSheet(s => { s.phys = s.phys.map(() => 0); s.ment = s.ment.map(() => 0); });
    else if (d.st) { const on = sheet[d.st][i] ? 0 : 1; editSheet(s => { s[d.st][i] = on; }); }
    else if (d.sz) editSheet(s => { const a = s[d.sz]; if (by > 0) a.push(0); else if (a.length > 1) a.pop(); });
    else if (t.id === "sadd") editSheet(s => { s.skills.push({ n: "", v: 1 }); });
    else if (d.sx) editSheet(s => { s.skills.splice(+d.sx, 1); });
    else return;
    renderSheet();
    if (t.id === "sadd") [...sh.querySelectorAll("[data-sn]")].at(-1)?.focus();
  });
  sh.addEventListener("input", e => {
    const { dataset: d, value: v } = e.target;
    if (d.sn) editText("sn" + d.sn, s => { if (s.skills[+d.sn]) s.skills[+d.sn].n = v; });
    else if (d.sv) editText("sv" + d.sv, s => { if (s.skills[+d.sv]) s.skills[+d.sv].v = +v; });
    else if (d.k?.startsWith("cons.")) editText(d.k, s => { s.cons[d.k.slice(5)] = v; });
    else if (d.k) editText(d.k, s => { s[d.k] = v; });
  });
  sh.addEventListener("change", flushText);
  addEventListener("pagehide", saveOnClose);

  $("#party").addEventListener("click", e => {
    const g = e.target.closest("[data-g]"); if (!g) return;
    OBR.broadcast.sendMessage(NS + "/fp", { to: g.dataset.g, delta: +g.dataset.d }, { destination: "REMOTE" });
  });
}

/* ---------- เริ่มต้น ---------- */
if (!OBR.isAvailable) $("main").textContent = "เปิดหน้านี้ผ่านส่วนขยายใน Owlbear Rodeo";

OBR.onReady(async () => {
  const [id, name, color, role, theme] = await Promise.all([OBR.player.getId(), OBR.player.getName(), OBR.player.getColor(), OBR.player.getRole(), OBR.theme.getTheme()]);
  me = { id, name, color, role };
  [sheet, party] = await Promise.all([loadSheet(), OBR.party.getPlayers()]);
  history = loadHistory();                 // background บันทึกไว้ให้ แม้ตอนแผงปิด
  mine = history.find(r => r.pid === me.id) ?? null;

  const setTheme = t => document.documentElement.classList.toggle("light", t.mode === "LIGHT");
  setTheme(theme); OBR.theme.onChange(setTheme);

  buildRoll(); buildSettings(); renderSheet(); renderLog(); refreshSheetViews(); bind(); showTab("roll");

  /* เปิดเสียงเมื่อคลิกครั้งแรก แล้วรับจังหวะจากหน้าเต๋าบนจอมาเล่นที่นี่ ถ้าหน้านั้นถูกเบราว์เซอร์ห้ามเสียง */
  addEventListener("pointerdown", unlock); addEventListener("keydown", unlock);
  new BroadcastChannel(sfxChannel(me.id)).onmessage = ({ data }) => playHits(data.skin, data.hits, volume);

  OBR.broadcast.onMessage(NS + "/roll", ev => applyRoll(ev.data));
  OBR.player.onChange(p => { me = { id: me.id, name: p.name, color: p.color, role: p.role }; adoptSheet(p.metadata[SHEET_KEY]); renderParty(); });
  OBR.party.onChange(p => { party = p; renderParty(); });
});
