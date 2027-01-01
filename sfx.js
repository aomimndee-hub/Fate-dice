// เสียงเต๋ากระทบ สังเคราะห์สดด้วย Web Audio (ไม่มีไฟล์เสียง)
import { SKINS, skinId } from "./skins.js";

const rf = (a, b) => a + Math.random() * (b - a);
let ctx = null, out = null, noiseBuf = null;

function setup() {
  if (ctx) return;
  ctx = new AudioContext();
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.connect(ctx.destination);
  out = ctx.createGain(); out.connect(comp);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
/** พยายามเปิดเสียง คืน true ถ้าเบราว์เซอร์ยอมให้เล่นในหน้านี้ */
export async function unlock() {
  try {
    setup();
    if (ctx.state !== "running") await Promise.race([ctx.resume(), new Promise(r => setTimeout(r, 120))]);
    return ctx.state === "running";
  } catch { return false; }
}

function envelope(dest, at, peak, attack, decay) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  g.connect(dest); return g;
}
function noise(dest, at, [type, freq, gain, decay], level) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
  s.buffer = noiseBuf; f.type = type; f.frequency.value = freq;
  s.connect(f).connect(envelope(dest, at, gain * level, .001, decay));
  s.start(at, Math.random() * .8, decay + .05);
}
function strike(voice, at, power, pan) {
  const level = .08 + .5 * power ** 1.3, p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(out);
  const pitch = voice.notes ? voice.notes[Math.floor(Math.random() * voice.notes.length)] : rf(.92, 1.08);
  for (const [freq, gain, decay, to] of voice.tones) {
    const o = ctx.createOscillator(), len = decay * (.6 + .6 * power) * 3;
    o.frequency.setValueAtTime(freq * pitch, at);
    if (to) o.frequency.exponentialRampToValueAtTime(to * pitch, at + decay);
    o.connect(envelope(p, at, gain * level, voice.attack ?? .001, len)); o.start(at); o.stop(at + len + .05);
  }
  noise(p, at, voice.noise, level);
  for (let i = 0; i < (voice.crackle || 0) * power; i++) noise(p, at + rf(.05, .4), ["bandpass", rf(1800, 5000), rf(.3, .9), rf(.004, .014)], level);
}

/** hits = [[วินาทีนับจากตอนนี้, ความแรง 0..1, ตำแหน่งซ้ายขวา -1..1], ...] */
export function playHits(skin, hits, volume) {
  if (!ctx || ctx.state !== "running" || !(volume > 0) || !Array.isArray(hits)) return;
  out.gain.value = Math.min(1, volume);
  const voice = SKINS[skinId(skin)].voice, t0 = ctx.currentTime + .005;
  for (const [t, power, pan] of hits.slice(0, 60)) strike(voice, t0 + Math.max(0, t), Math.min(1, Math.max(0, power)), Math.min(1, Math.max(-1, pan)));
}
/** จังหวะเต๋า 4 ลูกแบบสำเร็จรูป ใช้เมื่อไม่มีฟิสิกส์ */
export const simpleHits = (start = .1, n = 4) => Array.from({ length: n }, (_, i) => [[start + i * .09, .8, (i - 1.5) * .3], [start + .42 + i * .1, .3, (i - 1.5) * .3]]).flat();
export const sfxChannel = player => `com.fatecore.dice/sfx/${player}`;
