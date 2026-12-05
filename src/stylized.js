// Stylized Fortnite / World of Warcraft procedural geometry & hand-painted texture kit.
// Zero external assets — generates beveled chunky silhouettes, painterly brush gradients,
// stylized sky-glint glass, lush meadow turf, and soft grounded contact shadows.

import * as THREE from 'three';

/**
 * Creates a centered, chunky beveled 3D box (signature stylized Fortnite/WoW silhouette
 * where edges catch warm sunlight highlights instead of razor-sharp CAD corners).
 */
export function createBeveledBox(w, h, d, radius = 0.09) {
  const r = Math.min(radius, w * 0.28, h * 0.28, d * 0.28);
  if (r < 0.015) {
    return new THREE.BoxGeometry(w, h, d);
  }

  const hw = w * 0.5 - r;
  const hh = h * 0.5 - r;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh - r);
  shape.lineTo(hw, -hh - r);
  shape.quadraticCurveTo(hw + r, -hh - r, hw + r, -hh);
  shape.lineTo(hw + r, hh);
  shape.quadraticCurveTo(hw + r, hh + r, hw, hh + r);
  shape.lineTo(-hw, hh + r);
  shape.quadraticCurveTo(-hw - r, hh + r, -hw - r, hh);
  shape.lineTo(-hw - r, -hh);
  shape.quadraticCurveTo(-hw - r, -hh - r, -hw, -hh - r);

  const depth = Math.max(0.01, d - r * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: r,
    bevelThickness: r,
    curveSegments: 3,
  });
  geo.center();
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    const sx = geo.boundingBox.max.x - geo.boundingBox.min.x;
    const sy = geo.boundingBox.max.y - geo.boundingBox.min.y;
    const sz = geo.boundingBox.max.z - geo.boundingBox.min.z;
    if (sx > 0 && sy > 0 && sz > 0) {
      geo.scale(w / sx, h / sy, d / sz);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Painterly hand-brushed surface texture (white-tinted so multiplying with any material color
 * gives rich WoW/Fortnite brushstrokes + subtle warm highlight & deeper base tone).
 */
export function createStylizedPaintTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = makeRng(4242);

  // Seamless bright base so multiplying with any color stays vibrant & tile-seam-free
  ctx.fillStyle = '#f5f4f8';
  ctx.fillRect(0, 0, size, size);

  // Seamless hand-painted broad WoW/Fortnite brushstrokes (wrapped across edges!)
  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 22 + rand() * 48;
    const thick = 6 + rand() * 12;
    const rot = (rand() - 0.5) * 0.45;
    const col = rand() > 0.48 ? 'rgba(255,255,255,0.12)' : 'rgba(50,45,85,0.065)';
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const px = x + ox;
        const py = y + oy;
        if (px < -60 || px > size + 60 || py < -60 || py > size + 60) continue;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(rot);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.roundRect(-len * 0.5, -thick * 0.5, len, thick, thick * 0.5);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.45, 0.45);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Stylized Fortnite-style windshield texture: deep saturated sky-teal glass with crisp
 * diagonal specular paint-glint streaks!
 */
export function createStylizedGlassTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#4ea3d1');
  grad.addColorStop(0.45, '#25537a');
  grad.addColorStop(1, '#172e4a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Iconic bold cartoon/Fortnite diagonal sky reflection slashes
  ctx.fillStyle = 'rgba(220, 246, 255, 0.34)';
  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.lineTo(84, 0);
  ctx.lineTo(18, size);
  ctx.lineTo(-36, size);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(220, 246, 255, 0.2)';
  ctx.beginPath();
  ctx.moveTo(104, 0);
  ctx.lineTo(124, 0);
  ctx.lineTo(58, size);
  ctx.lineTo(38, size);
  ctx.closePath();
  ctx.fill();

  // Bright top sky-rim glaze
  const rim = ctx.createLinearGradient(0, 0, 0, 48);
  rim.addColorStop(0, 'rgba(200, 240, 255, 0.38)');
  rim.addColorStop(1, 'rgba(200, 240, 255, 0)');
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, size, 48);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Hand-painted cool indigo-slate stylized asphalt (keeps vibrant vehicles popping like Fortnite!).
 */
export function createStylizedAsphaltTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = makeRng(7711);

  ctx.fillStyle = '#363d4f';
  ctx.fillRect(0, 0, size, size);

  // Soft painterly patches (subtle cool blue-slate & warm charcoal strokes)
  for (let i = 0; i < 180; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 14 + rand() * 48;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    const col =
      rand() > 0.5
        ? 'rgba(130, 155, 200, 0.055)'
        : 'rgba(24, 28, 42, 0.08)';
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stylized tiny pebble flecks
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 1.5 + rand() * 2.5;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(15,18,28,0.12)';
    ctx.fillRect(x, y, s, s);
  }

  // Subtle stylized hand-drawn tarmac cracks
  ctx.strokeStyle = 'rgba(20, 24, 38, 0.22)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let c = 0; c < 4; c++) {
    let cx = rand() * size;
    let cy = rand() * size;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (rand() - 0.5) * 44;
      cy += (rand() - 0.5) * 44;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Lush stylized Fortnite/WoW meadow grass texture with warm sunlit painterly patches.
 */
export function createStylizedGrassTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = makeRng(9090);

  ctx.fillStyle = '#5eb857';
  ctx.fillRect(0, 0, size, size);

  // Soft sunlit yellow-green & cool emerald painterly blotches
  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 18 + rand() * 58;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    const col =
      rand() > 0.45
        ? 'rgba(163, 230, 82, 0.14)'
        : 'rgba(34, 125, 72, 0.14)';
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stylized grass tuft strokes
  ctx.lineCap = 'round';
  for (let i = 0; i < 240; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.strokeStyle = rand() > 0.5 ? 'rgba(195, 245, 110, 0.25)' : 'rgba(38, 118, 62, 0.22)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 8, y - 6 - rand() * 8);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Stylized warm limestone/concrete curb block texture with chunky painted joints.
 */
export function createStylizedCurbTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const rand = makeRng(3031);

  ctx.fillStyle = '#e6dfd3';
  ctx.fillRect(0, 0, 256, 128);

  // Subtle warm stone brush variation
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,250,240,0.14)' : 'rgba(130,118,108,0.1)';
    ctx.fillRect(rand() * 256, rand() * 128, 12 + rand() * 26, 6 + rand() * 14);
  }

  // Chunky stone block joints
  ctx.strokeStyle = 'rgba(100, 92, 88, 0.35)';
  ctx.lineWidth = 4;
  for (let x = 64; x < 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.45, 0.45);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Soft dark painterly contact-shadow blob placed just above the asphalt under vehicles
 * so every stylized car & semi looks grounded, weighty, and punchy.
 */
let _cachedShadowTex = null;
export function getContactShadowTex() {
  if (_cachedShadowTex) return _cachedShadowTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 18, 64, 64, 62);
  grad.addColorStop(0, 'rgba(12, 16, 30, 0.62)');
  grad.addColorStop(0.68, 'rgba(12, 16, 30, 0.32)');
  grad.addColorStop(1, 'rgba(12, 16, 30, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  _cachedShadowTex = new THREE.CanvasTexture(canvas);
  return _cachedShadowTex;
}

export function createContactShadowMesh(w, l) {
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTex(),
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.38, l * 1.18), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.022;
  return mesh;
}
