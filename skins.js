// สกินลูกเต๋า: สี, ฟิสิกส์, เสียง และเอฟเฟกต์ของแต่ละแบบ (ข้อมูลล้วน ไม่แตะ DOM / three.js)
//
// voice.tones  = [ความถี่ Hz, ความดัง, เวลาจางเป็นวินาที, ความถี่ปลายทาง (ถ้ากวาดเสียง)]
// voice.noise  = [ชนิดฟิลเตอร์, ความถี่, ความดัง, เวลาจาง]
// voice.notes  = ตัวคูณระดับเสียงที่สุ่มเลือก (ให้ออกมาเป็นโน้ต), ไม่ใส่ = สุ่มเพี้ยนเล็กน้อย
// fx.burst     = อนุภาคตอนกระทบ, fx.trail = อนุภาคตามหลังตอนกลิ้ง, fx.decal = รอยบนพื้น
export const SKINS = {
  bone: {
    name: "งาช้าง", note: "ฝุ่นฟุ้ง",
    color: { bg: "#f2e8d0", edge: "#cbbd9c", p: "#14734a", m: "#b5392a", z: "#6d6a5e" },
    phys: { gravity: 60, bounce: .45 }, look: { rough: .45 },
    voice: { tones: [[900, .5, .045], [2100, .5, .035], [3400, .3, .025]], noise: ["highpass", 2500, .35, .02] },
    fx: { burst: { n: 7, colors: ["#d9ccab", "#b9ab8a"], size: .5, speed: 2.5, life: .7, gravity: 0, alpha: .45, grow: 1.6 } },
  },
  wood: {
    name: "ไม้โอ๊ก", note: "เศษไม้กระเด็น",
    color: { bg: "#6b4226", edge: "#472a16", p: "#b9efb0", m: "#ffb09c", z: "#dcc3a4" },
    phys: { gravity: 60, bounce: .35 }, look: { rough: .85 },
    voice: { tones: [[310, .9, .09], [640, .55, .06], [1180, .25, .035]], noise: ["bandpass", 900, .5, .035] },
    fx: { burst: { n: 10, colors: ["#a8713f", "#d8a468", "#6b4226"], size: .16, speed: 6, life: .8, gravity: 22, square: true } },
  },
  steel: {
    name: "เหล็กกล้า", note: "ประกายไฟ",
    color: { bg: "#a3afb8", edge: "#5f6c76", p: "#0b4a2c", m: "#7d1212", z: "#2d353b" },
    phys: { gravity: 85, bounce: .28 }, look: { rough: .35, metal: .25 },
    voice: { tones: [[1240, .3, .4], [1985, .32, .32], [3170, .22, .24], [5230, .12, .15]], noise: ["highpass", 5000, .35, .015] },
    fx: { burst: { n: 18, colors: ["#fff3c4", "#ffc14d", "#ff8a2b"], size: .24, speed: 13, life: .45, gravity: 18, glow: true } },
  },
  crystal: {
    name: "คริสตัล", note: "เกล็ดแสงระยิบ",
    color: { bg: "#bfe6f2", edge: "#f4fdff", p: "#0a5b50", m: "#9c1f4a", z: "#3f6b80" },
    phys: { gravity: 55, bounce: .5 }, look: { rough: .08, opacity: .86, glow: .18, sharp: true },
    voice: { tones: [[1568, .3, .7], [3136, .22, .5], [4704, .12, .35]], noise: ["highpass", 7000, .15, .01], notes: [1, 1.122, 1.26, 1.498, 1.682] },
    fx: {
      burst: { n: 12, colors: ["#ffffff", "#9fe8ff", "#ffc4ec"], size: .2, speed: 5, life: .9, gravity: 3, glow: true, twinkle: true },
      trail: { every: 3, colors: ["#d8f6ff", "#ffd9f3"], size: .15, speed: .6, life: .7, gravity: 0, glow: true, twinkle: true },
      settle: true,
    },
  },
  ember: {
    name: "ลาวา", note: "ไฟลุกตามทาง",
    color: { bg: "#2b1512", edge: "#5a2016", p: "#ffd257", m: "#ff6a45", z: "#c89a88" },
    phys: { gravity: 65, bounce: .3 }, look: { rough: .9, glow: 1 },
    voice: { tones: [[150, 1, .2, 48], [90, .5, .16]], noise: ["lowpass", 600, .8, .12], crackle: 5 },
    fx: {
      burst: { n: 12, colors: ["#ffb13d", "#ff5a1f", "#ffe08a"], size: .26, speed: 4.5, life: .9, gravity: -4, glow: true },
      trail: { every: 1, colors: ["#ff7a1f", "#ffb13d", "#d8340f"], size: .34, speed: .9, life: .6, gravity: -5, glow: true },
      decal: { kind: "scorch", color: "#ff5a1f", size: 1.5, life: 1.6 },
    },
  },
  arcane: {
    name: "เวทมนตร์", note: "วงเวทแผ่ออก",
    color: { bg: "#33205f", edge: "#8a6cf0", p: "#8ef0c8", m: "#ff9ac2", z: "#c9b9f5" },
    phys: { gravity: 34, bounce: .4 }, look: { rough: .4, glow: .9 },
    voice: { tones: [[440, .4, .9], [443, .3, .9], [880, .2, .6], [1320, .1, .4]], noise: ["bandpass", 3000, .08, .15], notes: [1, 1.189, 1.335, 1.498, 1.782], attack: .012 },
    fx: {
      burst: { n: 9, colors: ["#b49bff", "#7fe9ff"], size: .2, speed: 3, life: 1, gravity: -2, glow: true },
      trail: { every: 2, colors: ["#9a7bff", "#5fd8ff", "#e3a6ff"], size: .2, speed: .5, life: .9, gravity: -1, glow: true },
      decal: { kind: "ring", color: "#a58bff", size: 3.2, life: .9 }, settle: true,
    },
  },
  slime: {
    name: "เจลลี่", note: "เด้งดึ๋ง ยุบพอง",
    color: { bg: "#8fdc5a", edge: "#5fae34", p: "#14532d", m: "#8c1c3a", z: "#3f6b23" },
    phys: { gravity: 50, bounce: .62 }, look: { rough: .12, opacity: .9, round: .2 },
    voice: { tones: [[170, .9, .14, 520], [85, .5, .1, 190]], noise: ["lowpass", 800, .45, .06] },
    fx: {
      burst: { n: 9, colors: ["#8fdc5a", "#b6f284", "#5fae34"], size: .24, speed: 5, life: .7, gravity: 20 },
      decal: { kind: "splat", color: "#7cc94a", size: 1.3, life: 2.2 }, squash: true,
    },
  },
};
export const DEFAULT_SKIN = "bone";
export const skinId = id => (Object.hasOwn(SKINS, id) ? id : DEFAULT_SKIN);
/** ตัวแปร CSS สำหรับเต๋าแบบ CSS (ในแผง และเวอร์ชันสำรองบนหน้าจอ) */
export const skinVars = id => { const c = SKINS[skinId(id)].color; return `--bone:${c.bg};--d-edge:${c.edge};--d-plus:${c.p};--d-minus:${c.m};--d-zero:${c.z}`; };
