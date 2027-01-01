// เอฟเฟกต์ของเต๋าบนหน้าจอ: ผิวเต๋า, อนุภาค, รอยบนพื้น
const rf = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const MAX = 900;

/* ---------- ผิวเต๋า ---------- */
function canvas(size, draw) { const c = document.createElement("canvas"); c.width = c.height = size; draw(c.getContext("2d")); return c; }

const PATTERN = {
  wood(g, c) {
    g.strokeStyle = c.edge; g.lineWidth = 3; g.globalAlpha = .55;
    for (let y = 8; y < 256; y += rf(11, 20)) { g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + rf(-12, 12), 170, y + rf(-12, 12), 256, y + rf(-4, 4)); g.stroke(); }
  },
  steel(g, c) {
    g.globalAlpha = .22;
    for (let y = 0; y < 256; y += 2) { g.fillStyle = Math.random() < .5 ? "#fff" : c.edge; g.fillRect(0, y, 256, 1); }
    g.globalAlpha = 1; g.fillStyle = c.edge;
    for (const x of [30, 226]) for (const y of [30, 226]) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); }
  },
  crystal(g) {
    for (let i = 0; i < 9; i++) { g.globalAlpha = rf(.12, .4); g.fillStyle = pick(["#fff", "#8fd3ea", "#e3c8f5"]); g.beginPath(); g.moveTo(rf(0, 256), rf(0, 256)); g.lineTo(rf(0, 256), rf(0, 256)); g.lineTo(rf(0, 256), rf(0, 256)); g.fill(); }
  },
  ember(g) { cracks(g, "#ff5a1f"); },
  arcane(g, c) {
    g.strokeStyle = c.edge; g.lineWidth = 4; g.globalAlpha = .8; g.beginPath(); g.arc(128, 128, 108, 0, 7); g.stroke();
    g.fillStyle = "#fff"; for (let i = 0; i < 30; i++) { g.globalAlpha = rf(.2, .8); g.fillRect(rf(8, 248), rf(8, 248), 2.5, 2.5); }
  },
  slime(g) { g.fillStyle = "#fff"; for (let i = 0; i < 12; i++) { g.globalAlpha = rf(.12, .35); g.beginPath(); g.arc(rf(20, 236), rf(20, 236), rf(4, 15), 0, 7); g.fill(); } },
};
function cracks(g, color) {
  g.strokeStyle = color; g.globalAlpha = .9;
  for (let i = 0; i < 6; i++) {
    let x = pick([0, 256]), y = rf(0, 256); if (i % 2) [x, y] = [y, x];
    g.lineWidth = rf(2, 5); g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 4; k++) { x += (128 - x) * .3 + rf(-26, 26); y += (128 - y) * .3 + rf(-26, 26); g.lineTo(x, y); }
    g.stroke();
  }
}
function symbol(g, value, color) {
  g.globalAlpha = 1; g.fillStyle = g.strokeStyle = color;
  if (value) { g.fillRect(48, 108, 160, 40); if (value > 0) g.fillRect(108, 48, 40, 160); }
  else { g.lineWidth = 24; g.beginPath(); g.arc(128, 128, 66, 0, 7); g.stroke(); }
}
export function makeMaterials(THREE, id, skin) {
  const { color: c, look } = skin, out = {};
  const texture = cv => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  for (const [v, col] of [[1, c.p], [-1, c.m], [0, c.z]]) {
    const face = canvas(256, g => {
      g.fillStyle = c.bg; g.fillRect(0, 0, 256, 256);
      PATTERN[id]?.(g, c); g.globalAlpha = 1;
      g.strokeStyle = c.edge; g.lineWidth = 8; g.strokeRect(4, 4, 248, 248);
      symbol(g, v, col);
    });
    const m = new THREE.MeshStandardMaterial({ map: texture(face), roughness: look.rough, metalness: look.metal || 0, transparent: !!look.opacity, opacity: look.opacity || 1 });
    if (look.glow) { m.emissive.set("#ffffff"); m.emissiveMap = m.map; m.emissiveIntensity = look.glow * .55; }
    out[v] = m;
  }
  return out;
}

/* ---------- อนุภาค + รอยบนพื้น ---------- */
export function makeFx(THREE, scene, skin, pixelsPerUnit) {
  const { burst, trail, decal, settle } = skin.fx;
  const parts = [], decals = [];
  const pos = new Float32Array(MAX * 3), col = new Float32Array(MAX * 4), size = new Float32Array(MAX);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("tint", new THREE.BufferAttribute(col, 4));
  geo.setAttribute("size", new THREE.BufferAttribute(size, 1));
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: burst.glow ? THREE.AdditiveBlending : THREE.NormalBlending,
    defines: burst.square ? { SQUARE: 1 } : burst.glow || burst.grow ? { SOFT: 1 } : {},
    vertexShader: "attribute vec4 tint;attribute float size;varying vec4 c;void main(){c=tint;gl_PointSize=size;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `varying vec4 c;void main(){float a=c.a;
      #ifndef SQUARE
      float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;
      #ifdef SOFT
      a*=pow(1.-d,1.4);
      #endif
      #endif
      gl_FragColor=vec4(c.rgb,a);
      #include <colorspace_fragment>
    }`,
  }));
  points.frustumCulled = false; scene.add(points);

  const colors = new Map();
  const rgb = h => { if (!colors.has(h)) colors.set(h, new THREE.Color(h)); return colors.get(h); };
  function emit(cfg, x, y, z, n, power = 1) {
    for (let i = 0; i < n && parts.length < MAX; i++) {
      const a = rf(0, 6.283), s = cfg.speed * rf(.3, 1) * (.4 + .6 * power);
      parts.push({ cfg, c: rgb(pick(cfg.colors)), x: x + rf(-.3, .3), y: Math.max(.05, y), z: z + rf(-.3, .3), vx: Math.cos(a) * s, vy: rf(.2, .8) * s, vz: Math.sin(a) * s, age: 0, life: cfg.life * rf(.6, 1.1), size: cfg.size * rf(.6, 1.2), seed: rf(0, 6) });
    }
  }

  const decalMap = decal && new THREE.CanvasTexture(canvas(256, g => {
    g.strokeStyle = g.fillStyle = "#fff"; g.translate(128, 128);
    if (decal.kind === "ring") {
      g.lineWidth = 5; for (const r of [120, 98]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
      for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.fillRect(-2, -119, 4, 20); }
      g.lineWidth = 3; for (let t = 0; t < 2; t++) { g.beginPath(); for (let i = 0; i < 3; i++) { const a = i * 2.0944 + t * 1.0472; g[i ? "lineTo" : "moveTo"](Math.cos(a) * 97, Math.sin(a) * 97); } g.closePath(); g.stroke(); }
    } else if (decal.kind === "scorch") {
      const f = g.createRadialGradient(0, 0, 10, 0, 0, 125); f.addColorStop(0, "#fff"); f.addColorStop(.5, "#ffffff77"); f.addColorStop(1, "#fff0"); g.fillStyle = f; g.fillRect(-128, -128, 256, 256);
    } else for (let i = 0; i < 12; i++) { const a = i * .5236 + rf(-.2, .2), d = i ? rf(35, 88) : 0; g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, i ? rf(10, 34) : 62, 0, 7); g.fill(); }
  }));
  const plane = new THREE.PlaneGeometry(1, 1);
  function stamp(x, z, power) {
    if (!decal || decals.length > 24) return;
    const m = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: decalMap, color: decal.color, transparent: true, depthWrite: false, blending: decal.kind === "splat" ? THREE.NormalBlending : THREE.AdditiveBlending }));
    m.rotation.set(-Math.PI / 2, 0, rf(0, 6.28)); m.position.set(x, .02 + decals.length * .001, z); scene.add(m);
    decals.push({ m, age: 0, size: decal.size * (.5 + .7 * power) });
  }

  return {
    hit(x, y, z, power, onFloor) { emit(burst, x, onFloor ? .1 : y, z, Math.ceil(burst.n * (.3 + power)), power); if (onFloor && power > .12) stamp(x, z, power); },
    trail(frame, x, y, z, moving) { if (trail && moving && frame % trail.every === 0) emit(trail, x, y, z, 1); },
    settle(x, z) { if (!settle) return; emit(burst, x, .5, z, burst.n); stamp(x, z, 1); },
    update(dt) {
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]; p.age += dt;
        if (p.age >= p.life) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
        const drag = Math.exp(-2.5 * dt); p.vx *= drag; p.vz *= drag; p.vy -= p.cfg.gravity * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y < .04) { p.y = .04; p.vy *= -.3; }
      }
      parts.forEach((p, i) => {
        const t = p.age / p.life;
        pos.set([p.x, p.y, p.z], i * 3);
        col.set([p.c.r, p.c.g, p.c.b, (p.cfg.alpha ?? 1) * (1 - t) * (p.cfg.twinkle ? .35 + .65 * Math.abs(Math.sin(p.age * 14 + p.seed)) : 1)], i * 4);
        size[i] = p.size * (1 + (p.cfg.grow || 0) * t) * pixelsPerUnit;
      });
      geo.setDrawRange(0, parts.length);
      for (const a of Object.values(geo.attributes)) a.needsUpdate = true;
      for (let i = decals.length - 1; i >= 0; i--) {
        const d = decals[i]; d.age += dt; const t = d.age / decal.life;
        if (t >= 1) { scene.remove(d.m); d.m.material.dispose(); decals.splice(i, 1); continue; }
        const grow = decal.kind === "ring" ? 1 - (1 - t) ** 3 : Math.min(1, t * 8);
        d.m.scale.setScalar(d.size * Math.max(.05, grow)); d.m.material.opacity = (decal.kind === "splat" ? .75 : .9) * (1 - t);
      }
    },
  };
}
