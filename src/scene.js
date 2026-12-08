import * as THREE from 'three';
import { VEHICLE_SIZES } from './levels.js';
import { TRUCK_SPEC } from './physics.js';
import { DAILY_THEMES } from './daily.js';
import {
  buildBiomeEnvironment,
  computeLotEntrance,
  getBiomePalette,
  createUrbanFacadeTexture,
  createSidewalkTexture,
} from './biomes.js';
import {
  configureTextureCaps,
  traceRoundRect,
  canvasToDataTexture,
  cloneTextureRepeat,
  createSculptedLoft,
  createFlushPanelsGeo,
  createTaperedBox,
  createOnTheRunGlassTexture,
  createFrontFasciaTexture,
  createRearFasciaTexture,
  createCleanAsphaltTexture,
  createAsphaltBumpTexture,
  createConcreteTexture,
  createConcreteBumpTexture,
  createPouredConcreteTexture,
  createPouredConcreteBumpTexture,
  createLotConcreteWearTexture,
  createGrassTexture,
  createGrassBumpTexture,
  createDirtTexture,
  createDirtBumpTexture,
  createContactShadowMesh,
  getContactShadowTex,
} from './lowpoly.js';

function createOwnerTagSprite(username, isTrailer = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 128);

  const r = 46;
  ctx.fillStyle = '#0d1930';
  ctx.beginPath();
  traceRoundRect(ctx, 10, 14, 492, 100, r);
  ctx.fill();

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 6;
  ctx.beginPath();
  traceRoundRect(ctx, 13, 17, 486, 94, r - 3);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(username, 256, 65, 452);

  const tex = canvasToDataTexture(canvas, { colorSpace: THREE.SRGBColorSpace });
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  if (isTrailer) {
    sprite.scale.set(5.4, 1.35, 1);
  } else {
    sprite.scale.set(4.5, 1.12, 1);
  }
  return sprite;
}

function createGhostMesh(isTruck) {
  const mat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const edgeMat = new THREE.LineBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });

  const makeBox = (w, h, l, y, z = 0) => {
    const g = new THREE.Group();
    const geo = new THREE.BoxGeometry(w, h, l);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, y, z);
    const wire = new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat);
    wire.position.set(0, y, z);
    g.add(mesh, wire);
    return g;
  };

  if (!isTruck) {
    const grp = new THREE.Group();
    grp.add(makeBox(1.92, 0.56, 4.24, 0.54, 0));
    grp.add(makeBox(1.6, 0.52, 2.2, 1.06, -0.25));
    grp.visible = false;
    return { cab: grp, trailer: null };
  }

  const cab = new THREE.Group();
  cab.add(makeBox(2.34, 1.98, 1.96, 1.72, 0.52));
  cab.add(makeBox(1.96, 1.05, 1.58, 1.18, 2.0));
  cab.add(makeBox(1.2, 0.32, 5.5, 0.54, -0.05));
  cab.visible = false;

  const trailer = new THREE.Group();
  trailer.add(makeBox(2.4, 2.35, 8.4, 2.15, 0));
  trailer.visible = false;

  return { cab, trailer };
}

function createHazardTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#1f242c';
  for (let x = -64; x < 320; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 24, 0);
    ctx.lineTo(x + 56, 64);
    ctx.lineTo(x + 32, 64);
    ctx.closePath();
    ctx.fill();
  }
  return canvasToDataTexture(canvas, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    colorSpace: THREE.SRGBColorSpace,
  });
}

function createTargetDecalTexture(showExitChevron = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  ctx.beginPath();
  ctx.arc(128, 128, 78, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 12;
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.font = '800 96px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('P', 128, 133);

  return canvasToDataTexture(canvas, { anisotropy: 8, colorSpace: THREE.SRGBColorSpace });
}

function createTargetChevronTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 128);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const cy of [44, 90]) {
    ctx.beginPath();
    ctx.moveTo(64, cy - 24);
    ctx.lineTo(128, cy + 16);
    ctx.lineTo(192, cy - 24);
    ctx.stroke();
  }

  return canvasToDataTexture(canvas, { anisotropy: 8, colorSpace: THREE.SRGBColorSpace });
}

function createArrowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 256);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.beginPath();
  ctx.moveTo(64, 240);
  ctx.lineTo(116, 152);
  ctx.lineTo(84, 152);
  ctx.lineTo(84, 20);
  ctx.lineTo(44, 20);
  ctx.lineTo(44, 152);
  ctx.lineTo(12, 152);
  ctx.closePath();
  ctx.fill();

  return canvasToDataTexture(canvas, { anisotropy: 4, colorSpace: THREE.SRGBColorSpace });
}

function createHeadlightBeamTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 512);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(108, 0);
  ctx.lineTo(148, 0);
  ctx.lineTo(246, 512);
  ctx.lineTo(10, 512);
  ctx.closePath();
  ctx.clip();

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, 'rgba(255, 248, 214, 0.85)');
  grad.addColorStop(0.28, 'rgba(255, 244, 198, 0.52)');
  grad.addColorStop(0.68, 'rgba(255, 242, 190, 0.16)');
  grad.addColorStop(1.0, 'rgba(255, 242, 190, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  const edgeGrad = ctx.createLinearGradient(0, 0, 256, 0);
  edgeGrad.addColorStop(0.0, 'rgba(0,0,0,1)');
  edgeGrad.addColorStop(0.2, 'rgba(0,0,0,0)');
  edgeGrad.addColorStop(0.8, 'rgba(0,0,0,0)');
  edgeGrad.addColorStop(1.0, 'rgba(0,0,0,1)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, 256, 512);
  ctx.restore();

  return canvasToDataTexture(canvas, { colorSpace: THREE.SRGBColorSpace });
}

function createStartTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 512);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 10;
  ctx.setLineDash([22, 16]);
  ctx.strokeRect(16, 16, 224, 480);

  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = '700 42px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('START', 128, 256);

  return canvasToDataTexture(canvas, { colorSpace: THREE.SRGBColorSpace });
}

function createVehicleMesh({
  type = 'sedan',
  color = 0xef4444,
  isPlayer = false,
  skin = null,
  showShadow = true,
  glassTex = null,
  frontFasciaTex = null,
  rearFasciaTex = null,
  reflectionSeed = null,
}) {
  const group = new THREE.Group();
  const style = skin?.style || (isPlayer ? 'coupe' : type);
  const glassSeed = reflectionSeed ?? `${skin?.id || style}_${color}_${isPlayer ? 'p' : 'n'}`;
  const spec = isPlayer
    ? {
        width: 1.92,
        length: 4.24,
        height:
          style === 'offroad' || style === 'pickup'
            ? 1.56
            : style === 'sport'
              ? 1.16
              : 1.34,
      }
    : (VEHICLE_SIZES[type] || VEHICLE_SIZES.sedan);

  const w = spec.width;
  const l = spec.length;
  const h = spec.height;
  const hl = l * 0.5;
  const bodyCol = skin ? skin.bodyColor : color;
  const accentCol = skin ? skin.accentColor : 0xffffff;

  const paintMat = new THREE.MeshStandardMaterial({
    color: bodyCol,
    roughness: skin ? Math.min(0.32, Math.max(0.16, skin.roughness)) : isPlayer ? 0.22 : 0.28,
    metalness: skin ? Math.min(0.58, Math.max(0.24, skin.metalness)) : isPlayer ? 0.32 : 0.24,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentCol,
    roughness: 0.26,
    metalness: 0.24,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1a1e26,
    roughness: 0.72,
    metalness: 0.14,
  });
  const glassMat = glassTex
    ? new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: glassTex,
        roughness: 0.12,
        metalness: 0.48,
      })
    : new THREE.MeshStandardMaterial({
        color: 0x1c2533,
        roughness: 0.14,
        metalness: 0.55,
      });
  const frontFasciaMat = frontFasciaTex
    ? new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: frontFasciaTex,
        roughness: 0.32,
        metalness: 0.25,
      })
    : trimMat;
  const rearFasciaMat = rearFasciaTex
    ? new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: rearFasciaTex,
        roughness: 0.34,
        metalness: 0.22,
      })
    : trimMat;
  const rimMat = new THREE.MeshStandardMaterial({
    color: isPlayer ? 0xf1f5f9 : 0xd8dee6,
    roughness: 0.22,
    metalness: 0.82,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x15181e,
    roughness: 0.88,
    metalness: 0.05,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e1,
    emissive: 0xffe594,
    emissiveIntensity: isPlayer ? 1.15 : 0.3,
    roughness: 0.18,
  });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xff2222,
    emissiveIntensity: isPlayer ? 0.5 : 0.12,
    roughness: 0.22,
  });
  const reverseMat = new THREE.MeshStandardMaterial({
    color: 0xe4e4e7,
    emissive: 0xffffff,
    emissiveIntensity: 0.0,
    roughness: 0.22,
  });

  if (showShadow) {
    group.add(createContactShadowMesh(w, l));
  }

  const isTall = type === 'suv' || type === 'van' || style === 'offroad' || style === 'pickup';
  const wheelR =
    style === 'offroad' || style === 'pickup'
      ? 0.46
      : isTall
        ? 0.44
        : style === 'sport'
          ? 0.40
          : 0.42;

  let bodyBotY = 0.32;
  let roofY = h + 0.24;
  let roofZCenter = -hl * 0.12;
  let roofLen = l * 0.3;
  let roofW = w * 0.72;
  let beltY = 1.14;
  let noseLightY = 0.82;
  let tailLightY = 0.94;
  const wellArchR = wheelR + (isTall ? 0.12 : 0.105);
  const wellDepth = 0.48;

  if (style === 'pickup') {
    bodyBotY = 0.42;
    beltY = 1.30;
    const cabTopY = 1.90;
    const frontStations = [
      { z: -hl * 0.06, yBot: bodyBotY,        yBelt: 1.30, yTop: 1.32, wBot: w * 0.96, wBelt: w * 1.04, wTop: w * 0.96 },
      { z:  hl * 0.46, yBot: bodyBotY,        yBelt: 1.32, yTop: 1.34, wBot: w * 0.96, wBelt: w * 1.04, wTop: w * 0.94 },
      { z:  hl * 0.88, yBot: bodyBotY + 0.02, yBelt: 1.22, yTop: 1.26, wBot: w * 0.90, wBelt: w * 0.98, wTop: w * 0.88 },
      { z:  hl,        yBot: bodyBotY + 0.03, yBelt: 1.14, yTop: 1.16, wBot: w * 0.86, wBelt: w * 0.94, wTop: w * 0.84 },
    ];
    const frontLoft = createSculptedLoft(frontStations, 34, true, {
      zs: [l * 0.30],
      wheelR,
      archR: wellArchR,
      wellDepth,
    });
    const frontMesh = new THREE.Mesh(frontLoft.geometry, paintMat);
    frontMesh.castShadow = true;
    frontMesh.receiveShadow = true;
    group.add(frontMesh);
    if (frontLoft.underbodyGeometry) {
      const frontUnder = new THREE.Mesh(frontLoft.underbodyGeometry, trimMat);
      frontUnder.castShadow = true;
      frontUnder.receiveShadow = true;
      group.add(frontUnder);
    }

    const frontFasciaGeo = createFlushPanelsGeo(
      frontLoft.rings,
      [{ face: 'frontCap', insetU: 0.04, insetV: 0.06 }],
      0.018
    );
    group.add(new THREE.Mesh(frontFasciaGeo, frontFasciaMat));

    const cabStations = [
      { z: -hl * 0.06, yBot: 1.28, yBelt: 1.30, yTop: cabTopY, wBot: w * 0.94, wBelt: w * 0.98, wTop: w * 0.80 },
      { z:  hl * 0.28, yBot: 1.28, yBelt: 1.30, yTop: cabTopY, wBot: w * 0.94, wBelt: w * 0.98, wTop: w * 0.80 },
      { z:  hl * 0.56, yBot: 1.28, yBelt: 1.30, yTop: 1.32,    wBot: w * 0.92, wBelt: w * 0.96, wTop: w * 0.88 },
    ];
    const cabLoft = createSculptedLoft(cabStations, 34, true);
    const cabMesh = new THREE.Mesh(cabLoft.geometry, paintMat);
    cabMesh.castShadow = true;
    cabMesh.receiveShadow = true;
    group.add(cabMesh);

    const cabGlassGeo = createFlushPanelsGeo(cabLoft.rings, [
      { i: 1, face: 'top', insetU: 0.06, insetV: 0.08 },
      { i: 0, face: 'leftUpper', insetU: 0.07, insetV: 0.09 },
      { i: 0, face: 'rightUpper', insetU: 0.07, insetV: 0.09 },
      { i: 1, face: 'leftUpper', insetU: 0.11, insetV: 0.10 },
      { i: 1, face: 'rightUpper', insetU: 0.11, insetV: 0.10 },
      { face: 'rearUpperCap', insetU: 0.08, insetV: 0.10 },
    ], 0.02, glassSeed);
    group.add(new THREE.Mesh(cabGlassGeo, glassMat));

    const bedZBack = -hl;
    const bedZFront = -hl * 0.06;
    const bedLen = bedZFront - bedZBack;
    const bedZMid = (bedZBack + bedZFront) * 0.5;
    const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(w * 0.56, 0.20, bedLen), trimMat);
    bedFloor.position.set(0, bodyBotY + 0.16, bedZMid);
    bedFloor.castShadow = true;
    bedFloor.receiveShadow = true;
    group.add(bedFloor);

    const rearWheelZ = -l * 0.30;
    const archStart = Math.asin(Math.max(-0.5, Math.min(0.7, (bodyBotY - wheelR) / wellArchR)));
    const archDz = wellArchR * Math.cos(archStart);
    const wallTopY = beltY + 0.02;
    const wallShape = new THREE.Shape();
    wallShape.moveTo(bedZBack, bodyBotY);
    wallShape.lineTo(rearWheelZ - archDz, bodyBotY);
    for (let s = 1; s <= 6; s++) {
      const th = archStart + (s / 6) * (Math.PI - 2 * archStart);
      const az = rearWheelZ - wellArchR * Math.cos(th);
      const ay = s === 6 ? bodyBotY : wheelR + wellArchR * Math.sin(th);
      wallShape.lineTo(az, ay);
    }
    wallShape.lineTo(bedZFront, bodyBotY);
    wallShape.lineTo(bedZFront, wallTopY);
    wallShape.lineTo(bedZBack, wallTopY);
    wallShape.closePath();

    const bedWallThickness = 0.18;
    const carvedBedWallGeo = new THREE.ExtrudeGeometry(wallShape, {
      depth: bedWallThickness,
      bevelEnabled: false,
      curveSegments: 8,
    });
    carvedBedWallGeo.rotateY(-Math.PI / 2);
    const wallL = new THREE.Mesh(carvedBedWallGeo, paintMat);
    wallL.position.set(w * 0.50, 0, 0);
    wallL.castShadow = true;
    wallL.receiveShadow = true;
    const wallR = new THREE.Mesh(carvedBedWallGeo, paintMat);
    wallR.position.set(-w * 0.50 + bedWallThickness, 0, 0);
    wallR.castShadow = true;
    wallR.receiveShadow = true;

    const innerBedWellGeo = new THREE.BoxGeometry(0.06, wellArchR + 0.20, archDz * 2.04);
    const ibL = new THREE.Mesh(innerBedWellGeo, trimMat);
    ibL.position.set(w * 0.50 - wellDepth, bodyBotY + (wellArchR + 0.20) * 0.5, rearWheelZ);
    const ibR = new THREE.Mesh(innerBedWellGeo, trimMat);
    ibR.position.set(-w * 0.50 + wellDepth, bodyBotY + (wellArchR + 0.20) * 0.5, rearWheelZ);

    const tailgate = new THREE.Mesh(new THREE.BoxGeometry(w * 1.0, wallTopY - bodyBotY, 0.18), paintMat);
    tailgate.position.set(0, (wallTopY + bodyBotY) * 0.5, -hl + 0.09);
    tailgate.castShadow = true;
    group.add(wallL, wallR, ibL, ibR, tailgate);

    const tailFascia = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.90, 0.58), rearFasciaMat);
    tailFascia.rotation.y = Math.PI;
    tailFascia.position.set(0, (wallTopY + bodyBotY) * 0.5, -hl - 0.015);
    group.add(tailFascia);

    roofY = cabTopY + 0.03;
    roofZCenter = hl * 0.11;
    roofLen = hl * 0.34;
    roofW = w * 0.80;
    noseLightY = 0.94;
    tailLightY = 1.04;
  } else {
    let stations;
    let glassSpecs;

    if (style === 'sport') {
      bodyBotY = 0.28;
      beltY = 1.08;
      const topY = 1.54;
      roofY = topY + 0.03;
      noseLightY = 0.74;
      tailLightY = 0.92;
      stations = [
        { z: -hl,        yBot: bodyBotY + 0.02, yBelt: 1.08, yTop: 1.12, wBot: w * 0.96, wBelt: w * 1.04, wTop: w * 0.88 },
        { z: -hl * 0.66, yBot: bodyBotY,        yBelt: 1.12, yTop: 1.16, wBot: w * 1.00, wBelt: w * 1.10, wTop: w * 0.86 },
        { z: -hl * 0.26, yBot: bodyBotY,        yBelt: 1.10, yTop: topY, wBot: w * 1.00, wBelt: w * 1.10, wTop: w * 0.76 },
        { z:  hl * 0.18, yBot: bodyBotY,        yBelt: 1.08, yTop: topY, wBot: w * 0.98, wBelt: w * 1.06, wTop: w * 0.76 },
        { z:  hl * 0.58, yBot: bodyBotY,        yBelt: 1.04, yTop: 1.06, wBot: w * 0.96, wBelt: w * 1.02, wTop: w * 0.88 },
        { z:  hl * 0.88, yBot: bodyBotY + 0.01, yBelt: 0.96, yTop: 0.98, wBot: w * 0.90, wBelt: w * 0.98, wTop: w * 0.84 },
        { z:  hl,        yBot: bodyBotY + 0.02, yBelt: 0.86, yTop: 0.88, wBot: w * 0.86, wBelt: w * 0.90, wTop: w * 0.80 },
      ];
      glassSpecs = [
        { i: 1, face: 'top', insetU: 0.08, insetV: 0.08 },
        { i: 3, face: 'top', insetU: 0.06, insetV: 0.07 },
        { i: 2, face: 'leftUpper', insetU: 0.07, insetV: 0.09 },
        { i: 2, face: 'rightUpper', insetU: 0.07, insetV: 0.09 },
        { i: 3, face: 'leftUpper', insetU: 0.10, insetV: 0.11 },
        { i: 3, face: 'rightUpper', insetU: 0.10, insetV: 0.11 },
        { i: 1, face: 'leftUpper', insetU: 0.11, insetV: 0.11 },
        { i: 1, face: 'rightUpper', insetU: 0.11, insetV: 0.11 },
      ];
      roofZCenter = -hl * 0.04;
      roofLen = hl * 0.44;
      roofW = w * 0.76;
    } else if (style === 'van') {
      bodyBotY = 0.36;
      beltY = 1.36;
      const topY = 2.12;
      roofY = topY + 0.03;
      noseLightY = 0.94;
      tailLightY = 1.10;
      stations = [
        { z: -hl,        yBot: bodyBotY + 0.02, yBelt: 1.34, yTop: topY * 0.96, wBot: w * 0.96, wBelt: w * 1.04, wTop: w * 0.86 },
        { z: -hl * 0.82, yBot: bodyBotY,        yBelt: 1.38, yTop: topY,        wBot: w * 0.98, wBelt: w * 1.06, wTop: w * 0.88 },
        { z:  hl * 0.34, yBot: bodyBotY,        yBelt: 1.38, yTop: topY,        wBot: w * 0.98, wBelt: w * 1.06, wTop: w * 0.86 },
        { z:  hl * 0.70, yBot: bodyBotY,        yBelt: 1.30, yTop: 1.34,        wBot: w * 0.96, wBelt: w * 1.04, wTop: w * 0.90 },
        { z:  hl * 0.92, yBot: bodyBotY + 0.01, yBelt: 1.18, yTop: 1.20,        wBot: w * 0.92, wBelt: w * 0.98, wTop: w * 0.88 },
        { z:  hl,        yBot: bodyBotY + 0.02, yBelt: 1.06, yTop: 1.08,        wBot: w * 0.88, wBelt: w * 0.92, wTop: w * 0.84 },
      ];
      glassSpecs = [
        { i: 2, face: 'top', insetU: 0.05, insetV: 0.07 },
        { i: 2, face: 'leftUpper', insetU: 0.11, insetV: 0.10 },
        { i: 2, face: 'rightUpper', insetU: 0.11, insetV: 0.10 },
        { i: 1, face: 'leftUpper', insetU: 0.06, insetV: 0.10, splitB: 0.56, pillarGap: 0.04 },
        { i: 1, face: 'rightUpper', insetU: 0.06, insetV: 0.10, splitB: 0.56, pillarGap: 0.04 },
        { face: 'rearUpperCap', insetU: 0.07, insetV: 0.11 },
      ];
      roofZCenter = -hl * 0.24;
      roofLen = hl * 1.16;
      roofW = w * 0.86;
    } else if (style === 'suv' || style === 'offroad') {
      bodyBotY = 0.42;
      beltY = 1.32;
      const topY = 1.92;
      roofY = topY + 0.03;
      noseLightY = 1.00;
      tailLightY = 1.14;
      stations = [
        { z: -hl,        yBot: bodyBotY + 0.02, yBelt: 1.30, yTop: 1.34, wBot: w * 0.94, wBelt: w * 1.02, wTop: w * 0.90 },
        { z: -hl * 0.76, yBot: bodyBotY,        yBelt: 1.34, yTop: topY, wBot: w * 0.98, wBelt: w * 1.06, wTop: w * 0.82 },
        { z:  hl * 0.14, yBot: bodyBotY,        yBelt: 1.34, yTop: topY, wBot: w * 0.98, wBelt: w * 1.06, wTop: w * 0.82 },
        { z:  hl * 0.48, yBot: bodyBotY,        yBelt: 1.30, yTop: 1.32, wBot: w * 0.96, wBelt: w * 1.04, wTop: w * 0.92 },
        { z:  hl * 0.88, yBot: bodyBotY + 0.01, yBelt: 1.22, yTop: 1.24, wBot: w * 0.92, wBelt: w * 0.98, wTop: w * 0.88 },
        { z:  hl,        yBot: bodyBotY + 0.02, yBelt: 1.12, yTop: 1.14, wBot: w * 0.88, wBelt: w * 0.94, wTop: w * 0.84 },
      ];
      glassSpecs = [
        { i: 0, face: 'top', insetU: 0.07, insetV: 0.08 },
        { i: 2, face: 'top', insetU: 0.06, insetV: 0.07 },
        { i: 1, face: 'leftUpper', insetU: 0.06, insetV: 0.09, splitB: 0.56, pillarGap: 0.04 },
        { i: 1, face: 'rightUpper', insetU: 0.06, insetV: 0.09, splitB: 0.56, pillarGap: 0.04 },
        { i: 2, face: 'leftUpper', insetU: 0.10, insetV: 0.10 },
        { i: 2, face: 'rightUpper', insetU: 0.10, insetV: 0.10 },
      ];
      roofZCenter = -hl * 0.31;
      roofLen = hl * 0.90;
      roofW = w * 0.82;
    } else if (style === 'hatch') {
      bodyBotY = 0.32;
      beltY = 1.16;
      const topY = 1.72;
      roofY = topY + 0.03;
      noseLightY = 0.86;
      tailLightY = 0.98;
      stations = [
        { z: -hl,        yBot: bodyBotY + 0.02, yBelt: 1.14, yTop: 1.18, wBot: w * 0.94, wBelt: w * 1.02, wTop: w * 0.90 },
        { z: -hl * 0.72, yBot: bodyBotY,        yBelt: 1.18, yTop: topY, wBot: w * 0.98, wBelt: w * 1.06, wTop: w * 0.80 },
        { z:  hl * 0.14, yBot: bodyBotY,        yBelt: 1.18, yTop: topY, wBot: w * 0.98, wBelt: w * 1.06, wTop: w * 0.80 },
        { z:  hl * 0.50, yBot: bodyBotY,        yBelt: 1.14, yTop: 1.16, wBot: w * 0.96, wBelt: w * 1.04, wTop: w * 0.92 },
        { z:  hl * 0.88, yBot: bodyBotY + 0.01, yBelt: 1.06, yTop: 1.08, wBot: w * 0.92, wBelt: w * 0.98, wTop: w * 0.86 },
        { z:  hl,        yBot: bodyBotY + 0.02, yBelt: 0.96, yTop: 0.98, wBot: w * 0.86, wBelt: w * 0.92, wTop: w * 0.82 },
      ];
      glassSpecs = [
        { i: 0, face: 'top', insetU: 0.07, insetV: 0.08 },
        { i: 2, face: 'top', insetU: 0.06, insetV: 0.07 },
        { i: 1, face: 'leftUpper', insetU: 0.06, insetV: 0.09, splitB: 0.52, pillarGap: 0.04 },
        { i: 1, face: 'rightUpper', insetU: 0.06, insetV: 0.09, splitB: 0.52, pillarGap: 0.04 },
        { i: 2, face: 'leftUpper', insetU: 0.10, insetV: 0.10 },
        { i: 2, face: 'rightUpper', insetU: 0.10, insetV: 0.10 },
      ];
      roofZCenter = -hl * 0.29;
      roofLen = hl * 0.86;
      roofW = w * 0.80;
    } else {
      const isCoupe = style === 'coupe';
      bodyBotY = 0.32;
      beltY = 1.14;
      const topY = 1.68;
      roofY = topY + 0.03;
      noseLightY = 0.84;
      tailLightY = 0.98;
      stations = [
        { z: -hl,                           yBot: bodyBotY + 0.02, yBelt: 1.12, yTop: 1.16, wBot: w * 0.94, wBelt: w * 1.02, wTop: w * 0.90 },
        { z: -hl * (isCoupe ? 0.76 : 0.70), yBot: bodyBotY,        yBelt: 1.16, yTop: 1.18, wBot: w * 0.98, wBelt: w * 1.06, wTop: w * 0.92 },
        { z: -hl * (isCoupe ? 0.36 : 0.42), yBot: bodyBotY,        yBelt: 1.16, yTop: topY, wBot: w * 0.98, wBelt: w * 1.06, wTop: w * 0.78 },
        { z:  hl * 0.14,                    yBot: bodyBotY,        yBelt: 1.16, yTop: topY, wBot: w * 0.98, wBelt: w * 1.06, wTop: w * 0.78 },
        { z:  hl * 0.50,                    yBot: bodyBotY,        yBelt: 1.12, yTop: 1.14, wBot: w * 0.96, wBelt: w * 1.04, wTop: w * 0.92 },
        { z:  hl * 0.88,                    yBot: bodyBotY + 0.01, yBelt: 1.04, yTop: 1.06, wBot: w * 0.92, wBelt: w * 0.98, wTop: w * 0.88 },
        { z:  hl,                           yBot: bodyBotY + 0.02, yBelt: 0.94, yTop: 0.96, wBot: w * 0.86, wBelt: w * 0.94, wTop: w * 0.84 },
      ];
      glassSpecs = [
        { i: 1, face: 'top', insetU: 0.06, insetV: 0.08 },
        { i: 3, face: 'top', insetU: 0.05, insetV: 0.07 },
        { i: 2, face: 'leftUpper', insetU: 0.06, insetV: 0.09, splitB: isCoupe ? 0 : 0.5, pillarGap: 0.04 },
        { i: 2, face: 'rightUpper', insetU: 0.06, insetV: 0.09, splitB: isCoupe ? 0 : 0.5, pillarGap: 0.04 },
        { i: 3, face: 'leftUpper', insetU: 0.10, insetV: 0.10 },
        { i: 3, face: 'rightUpper', insetU: 0.10, insetV: 0.10 },
        { i: 1, face: 'leftUpper', insetU: 0.10, insetV: 0.10 },
        { i: 1, face: 'rightUpper', insetU: 0.10, insetV: 0.10 },
      ];
      roofZCenter = -hl * (isCoupe ? 0.11 : 0.14);
      roofLen = hl * (isCoupe ? 0.50 : 0.56);
      roofW = w * 0.78;
    }

    const loft = createSculptedLoft(stations, 34, true, {
      zs: [-l * 0.30, l * 0.30],
      wheelR,
      archR: wellArchR,
      wellDepth,
    });
    const bodyMesh = new THREE.Mesh(loft.geometry, paintMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    group.add(bodyMesh);
    if (loft.underbodyGeometry) {
      const underMesh = new THREE.Mesh(loft.underbodyGeometry, trimMat);
      underMesh.castShadow = true;
      underMesh.receiveShadow = true;
      group.add(underMesh);
    }

    const glassGeo = createFlushPanelsGeo(loft.rings, glassSpecs, 0.02, glassSeed);
    group.add(new THREE.Mesh(glassGeo, glassMat));

    const frontPanel = createFlushPanelsGeo(
      loft.rings,
      [{ face: 'frontCap', insetU: 0.04, insetV: 0.06 }],
      0.018
    );
    group.add(new THREE.Mesh(frontPanel, frontFasciaMat));

    const rearPanel = createFlushPanelsGeo(
      loft.rings,
      [{ face: 'rearCap', insetU: 0.04, insetV: 0.06 }],
      0.018
    );
    group.add(new THREE.Mesh(rearPanel, rearFasciaMat));
  }

  const axleGeo = new THREE.CylinderGeometry(0.06, 0.06, w * 0.82, 8);
  axleGeo.rotateZ(Math.PI / 2);
  const diffGeo = new THREE.CylinderGeometry(0.10, 0.10, 0.22, 8);
  diffGeo.rotateX(Math.PI / 2);
  for (const az of [l * 0.30, -l * 0.30]) {
    const axle = new THREE.Mesh(axleGeo, trimMat);
    axle.position.set(0, wheelR, az);
    const diff = new THREE.Mesh(diffGeo, trimMat);
    diff.position.set(0, wheelR, az);
    group.add(axle, diff);
  }

  const frontBump = new THREE.Mesh(createTaperedBox(w * 0.92, w * 0.86, 0.18, 0.22, 0.16), trimMat);
  frontBump.position.set(0, bodyBotY + 0.08, hl + 0.06);
  frontBump.castShadow = true;
  const rearBump = new THREE.Mesh(createTaperedBox(w * 0.94, w * 0.88, 0.18, 0.22, 0.16), trimMat);
  rearBump.position.set(0, bodyBotY + 0.09, -hl - 0.06);
  rearBump.castShadow = true;
  group.add(frontBump, rearBump);

  if (isPlayer) {
    const mirrorGeo = createTaperedBox(0.24, 0.18, 0.14, 0.18, 0.12);
    const mL = new THREE.Mesh(mirrorGeo, paintMat);
    mL.position.set(w * 0.56, beltY + 0.06, hl * 0.38);
    const mR = new THREE.Mesh(mirrorGeo, paintMat);
    mR.position.set(-w * 0.56, beltY + 0.06, hl * 0.38);
    group.add(mL, mR);

    if (style === 'coupe') {
      const ducktail = new THREE.Mesh(createTaperedBox(w * 0.92, w * 0.84, 0.16, 0.28, 0.16), accentMat);
      ducktail.position.set(0, beltY + 0.08, -hl * 0.86);
      const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.025, hl * 0.36), accentMat);
      hoodStripe.rotation.x = 0.11;
      hoodStripe.position.set(0, beltY - 0.03, hl * 0.68);
      group.add(ducktail, hoodStripe);
    } else if (style === 'sport') {
      for (const sx of [-0.18, 0.18]) {
        const rs = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.025, roofLen * 0.94), accentMat);
        rs.position.set(sx, roofY + 0.01, roofZCenter);
        group.add(rs);
      }
      const strutGeo = new THREE.BoxGeometry(0.08, 0.38, 0.26);
      const sL = new THREE.Mesh(strutGeo, trimMat);
      sL.position.set(w * 0.34, beltY + 0.16, -hl * 0.86);
      const sR = new THREE.Mesh(strutGeo, trimMat);
      sR.position.set(-w * 0.34, beltY + 0.16, -hl * 0.86);
      const wing = new THREE.Mesh(createTaperedBox(w * 1.14, w * 1.08, 0.09, 0.42, 0.30), accentMat);
      wing.position.set(0, beltY + 0.36, -hl * 0.88);
      wing.rotation.x = -0.12;
      wing.castShadow = true;
      const endPlateGeo = new THREE.BoxGeometry(0.06, 0.26, 0.44);
      const epL = new THREE.Mesh(endPlateGeo, trimMat);
      epL.position.set(w * 0.57, beltY + 0.34, -hl * 0.88);
      const epR = new THREE.Mesh(endPlateGeo, trimMat);
      epR.position.set(-w * 0.57, beltY + 0.34, -hl * 0.88);
      group.add(sL, sR, wing, epL, epR);
    } else if (style === 'taxi') {
      const signMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfacc15,
        emissiveIntensity: 1.25,
      });
      const sign = new THREE.Mesh(createTaperedBox(0.84, 0.68, 0.26, 0.36, 0.24), signMat);
      sign.position.set(0, roofY + 0.12, roofZCenter + 0.1);
      const sideTrim = new THREE.Mesh(new THREE.BoxGeometry(w * 1.08, 0.13, l * 0.62), accentMat);
      sideTrim.position.set(0, bodyBotY + (beltY - bodyBotY) * 0.56, -0.04);
      group.add(sign, sideTrim);
    } else if (style === 'offroad') {
      const bullbar = new THREE.Mesh(createTaperedBox(w * 0.88, w * 0.78, 0.34, 0.20, 0.14), trimMat);
      bullbar.position.set(0, bodyBotY + 0.24, hl + 0.11);
      const railGeo = new THREE.BoxGeometry(0.08, 0.09, roofLen * 0.88);
      const rL = new THREE.Mesh(railGeo, trimMat);
      rL.position.set(roofW * 0.42, roofY + 0.05, roofZCenter);
      const rR = new THREE.Mesh(railGeo, trimMat);
      rR.position.set(-roofW * 0.42, roofY + 0.05, roofZCenter);
      const crossGeo = new THREE.BoxGeometry(roofW * 0.86, 0.07, 0.09);
      const c1 = new THREE.Mesh(crossGeo, trimMat);
      c1.position.set(0, roofY + 0.07, roofZCenter + roofLen * 0.3);
      const c2 = new THREE.Mesh(crossGeo, trimMat);
      c2.position.set(0, roofY + 0.07, roofZCenter - roofLen * 0.3);
      const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.28, 16), tireMat);
      spare.rotation.x = Math.PI / 2;
      spare.position.set(0, bodyBotY + (beltY - bodyBotY) * 0.82, -hl - 0.12);
      spare.castShadow = true;
      const spareHub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.30, 12), rimMat);
      spareHub.rotation.x = Math.PI / 2;
      spareHub.position.copy(spare.position);
      group.add(bullbar, rL, rR, c1, c2, spare, spareHub);
    } else if (style === 'police') {
      const pushBar = new THREE.Mesh(createTaperedBox(0.98, 0.86, 0.46, 0.20, 0.14), trimMat);
      pushBar.position.set(0, bodyBotY + 0.28, hl + 0.10);
      const doorWrap = new THREE.Mesh(new THREE.BoxGeometry(w * 1.09, 0.56, roofLen * 1.06), accentMat);
      doorWrap.position.set(0, bodyBotY + (beltY - bodyBotY) * 0.50, roofZCenter);
      const roofPanel = new THREE.Mesh(new THREE.BoxGeometry(roofW * 0.90, 0.04, roofLen * 0.92), accentMat);
      roofPanel.position.set(0, roofY + 0.02, roofZCenter);
      const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.09, 0.28), trimMat);
      barBase.position.set(0, roofY + 0.06, roofZCenter + 0.1);
      const redLight = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, 0.16, 0.26),
        new THREE.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0xff2222, emissiveIntensity: 2.0 })
      );
      redLight.position.set(0.32, roofY + 0.14, roofZCenter + 0.1);
      const blueLight = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, 0.16, 0.26),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x2563eb, emissiveIntensity: 2.0 })
      );
      blueLight.position.set(-0.32, roofY + 0.14, roofZCenter + 0.1);
      group.add(pushBar, doorWrap, roofPanel, barBase, redLight, blueLight);
    } else if (style === 'pickup') {
      const rollZ = -hl * 0.16;
      const rollBarTop = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, w * 0.80, 12), rimMat);
      rollBarTop.rotation.z = Math.PI / 2;
      rollBarTop.position.set(0, roofY - 0.02, rollZ);
      const legGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.62, 10);
      const rLegL = new THREE.Mesh(legGeo, rimMat);
      rLegL.position.set(w * 0.38, beltY + 0.28, rollZ);
      const rLegR = new THREE.Mesh(legGeo, rimMat);
      rLegR.position.set(-w * 0.38, beltY + 0.28, rollZ);
      const braceGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.90, 10);
      braceGeo.rotateX(0.72);
      const brL = new THREE.Mesh(braceGeo, rimMat);
      brL.position.set(w * 0.38, beltY + 0.26, rollZ - 0.30);
      const brR = new THREE.Mesh(braceGeo, rimMat);
      brR.position.set(-w * 0.38, beltY + 0.26, rollZ - 0.30);
      const floodMat = new THREE.MeshStandardMaterial({ color: 0xfff8dc, emissive: 0xfef08a, emissiveIntensity: 1.5 });
      for (const fx of [-0.36, 0, 0.36]) {
        const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 12), floodMat);
        fl.rotation.x = Math.PI / 2;
        fl.position.set(fx, roofY + 0.08, rollZ + 0.03);
        group.add(fl);
      }
      group.add(rollBarTop, rLegL, rLegR, brL, brR);
    }
  }

  const frontLightZ = style === 'pickup' ? hl + 0.05 : hl + 0.058;
  const rearLightZ = style === 'pickup' ? -hl - 0.035 : -hl - 0.062;

  const hlGeo = new THREE.BoxGeometry(0.36, 0.18, 0.10);
  const hlL = new THREE.Mesh(hlGeo, headlightMat);
  hlL.position.set(w * 0.32, noseLightY, frontLightZ);
  const hlR = new THREE.Mesh(hlGeo, headlightMat);
  hlR.position.set(-w * 0.32, noseLightY, frontLightZ);
  group.add(hlL, hlR);

  const tlGeo = new THREE.BoxGeometry(0.42, 0.16, 0.10);
  const tlL = new THREE.Mesh(tlGeo, brakeMat);
  tlL.position.set(w * 0.30, tailLightY, rearLightZ);
  const tlR = new THREE.Mesh(tlGeo, brakeMat);
  tlR.position.set(-w * 0.30, tailLightY, rearLightZ);
  group.add(tlL, tlR);

  const rlGeo = new THREE.BoxGeometry(0.18, 0.12, 0.09);
  const rlL = new THREE.Mesh(rlGeo, reverseMat);
  rlL.position.set(w * 0.11, tailLightY - 0.01, rearLightZ - 0.005);
  const rlR = new THREE.Mesh(rlGeo, reverseMat);
  rlR.position.set(-w * 0.11, tailLightY - 0.01, rearLightZ - 0.005);
  group.add(rlL, rlR);

  const wheelPositions = [
    { x:  w * 0.44, z:  l * 0.30, front: true },
    { x: -w * 0.44, z:  l * 0.30, front: true },
    { x:  w * 0.44, z: -l * 0.30, front: false },
    { x: -w * 0.44, z: -l * 0.30, front: false },
  ];

  const frontPivots = [];
  const wheelSpinners = [];

  const tireGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.34, 18);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(wheelR * 0.65, wheelR * 0.65, 0.36, 14);
  rimGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(wheelR * 0.26, wheelR * 0.26, 0.38, 10);
  hubGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.37, wheelR * 1.02, 0.085);
  const spokeGeo2 = new THREE.BoxGeometry(0.37, 0.085, wheelR * 1.02);

  for (const wp of wheelPositions) {
    const pivot = new THREE.Group();
    pivot.position.set(wp.x, wheelR, wp.z);

    const spinner = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    const hub = new THREE.Mesh(hubGeo, trimMat);
    const spoke = new THREE.Mesh(spokeGeo, trimMat);
    const spoke2 = new THREE.Mesh(spokeGeo2, trimMat);
    spinner.add(tire, rim, hub, spoke, spoke2);

    pivot.add(spinner);
    group.add(pivot);

    if (wp.front) frontPivots.push(pivot);
    wheelSpinners.push(spinner);
  }

  return {
    group,
    frontPivots,
    wheelSpinners,
    brakeMat,
    reverseMat,
  };
}

function createSemiCabMesh(skinOrColor = 0xe63946, { glassTex = null, reflectionSeed = null } = {}) {
  const skin = typeof skinOrColor === 'object' && skinOrColor !== null ? skinOrColor : null;
  const model = skin?.model || 'classic';
  const cabGlassSeed = reflectionSeed ?? `truck_${skin?.id || model}_${skin ? skin.bodyColor : skinOrColor}`;
  const group = new THREE.Group();
  const w = 2.34;
  const l = 5.8;

  const paintMat = new THREE.MeshStandardMaterial({
    color: skin ? skin.bodyColor : skinOrColor,
    roughness: skin ? Math.min(0.32, Math.max(0.18, skin.roughness)) : 0.24,
    metalness: skin ? Math.min(0.58, Math.max(0.24, skin.metalness)) : 0.3,
  });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.78, metalness: 0.25 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.55, metalness: 0.5 });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: skin?.chromeColor ?? 0xe2e8f0,
    roughness: 0.16,
    metalness: 0.88,
  });
  const accentColor = skin?.accentColor ?? 0xffffff;
  const stripeMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.26,
    metalness: 0.24,
  });
  const glassMat = glassTex
    ? new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: glassTex,
        roughness: 0.12,
        metalness: 0.48,
      })
    : new THREE.MeshStandardMaterial({
        color: 0x1c2533,
        roughness: 0.14,
        metalness: 0.55,
      });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.9, flatShading: true });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e1,
    emissive: 0xffe9a8,
    emissiveIntensity: 1.0,
  });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xff2222,
    emissiveIntensity: 0.4,
  });
  const reverseMat = new THREE.MeshStandardMaterial({
    color: 0xe4e4e7,
    emissive: 0xffffff,
    emissiveIntensity: 0.0,
  });

  group.add(createContactShadowMesh(w * 1.04, l * 0.96));

  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.24, l * 0.95), frameMat);
  frame.position.set(0, 0.68, -0.05);
  frame.castShadow = true;
  frame.receiveShadow = true;
  group.add(frame);

  const wheelR = 0.52;
  const frontWell = { zs: [2.05], wheelR, archR: wheelR + 0.12, wellDepth: 0.48 };
  const axleGeo = new THREE.CylinderGeometry(0.085, 0.085, w * 0.88, 8);
  axleGeo.rotateZ(Math.PI / 2);
  const strutGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.22, 6);
  for (const az of [2.05, -1.55, -2.55]) {
    const axle = new THREE.Mesh(axleGeo, frameMat);
    axle.position.set(0, wheelR, az);
    group.add(axle);
    for (const sx of [-0.52, 0.52]) {
      const strut = new THREE.Mesh(strutGeo, frameMat);
      strut.position.set(sx, wheelR + 0.11, az);
      group.add(strut);
    }
  }

  const catwalk = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.08, 0.92), deckMat);
  catwalk.position.set(0, 0.84, -0.96);
  catwalk.receiveShadow = true;
  group.add(catwalk);

  const fifthWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.14, 10), frameMat);
  fifthWheel.position.set(0, 0.90, -2.15);
  group.add(fifthWheel);

  const fenderGeo = createTaperedBox(0.42, 0.36, 0.12, 2.15, 1.95);
  const fenderL = new THREE.Mesh(fenderGeo, frameMat);
  fenderL.position.set(w * 0.44, 1.12, -2.05);
  const fenderR = new THREE.Mesh(fenderGeo, frameMat);
  fenderR.position.set(-w * 0.44, 1.12, -2.05);
  group.add(fenderL, fenderR);

  const bumper = new THREE.Mesh(
    createTaperedBox(w * 1.08, w * 1.00, model === 'peterbilt' ? 0.42 : 0.36, 0.28, 0.22),
    chromeMat
  );
  bumper.position.set(0, 0.66, 2.92);
  bumper.castShadow = true;
  group.add(bumper);

  if (model === 'peterbilt') {
    const hoodLoft = createSculptedLoft([
      { z: 0.96, yBot: 0.78, yBelt: 1.80, yTop: 1.92, wBot: w * 0.76, wBelt: w * 0.72, wTop: w * 0.62 },
      { z: 2.62, yBot: 0.78, yBelt: 1.74, yTop: 1.84, wBot: w * 0.66, wBelt: w * 0.64, wTop: w * 0.54 },
      { z: 2.80, yBot: 0.80, yBelt: 1.70, yTop: 1.78, wBot: w * 0.62, wBelt: w * 0.60, wTop: w * 0.52 },
    ], 34, true);
    const hood = new THREE.Mesh(hoodLoft.geometry, paintMat);
    hood.castShadow = true;
    hood.receiveShadow = true;
    group.add(hood);

    const innerR = wheelR + 0.12;
    const outerR = wheelR + 0.26;
    const fendShape = new THREE.Shape();
    const aStart = 0.08;
    const aEnd = Math.PI - 0.18;
    fendShape.absarc(2.05, wheelR, outerR, aStart, aEnd, false);
    fendShape.lineTo(2.05 + innerR * Math.cos(aEnd), wheelR + innerR * Math.sin(aEnd));
    fendShape.absarc(2.05, wheelR, innerR, aEnd, aStart, true);
    fendShape.closePath();
    const noseFendGeo = new THREE.ExtrudeGeometry(fendShape, {
      depth: 0.44,
      bevelEnabled: false,
      curveSegments: 10,
    });
    noseFendGeo.rotateY(-Math.PI / 2);
    const nfL = new THREE.Mesh(noseFendGeo, paintMat);
    nfL.position.set(w * 0.52, 0, 0);
    nfL.castShadow = true;
    const nfR = new THREE.Mesh(noseFendGeo, paintMat);
    nfR.position.set(-w * 0.52 + 0.44, 0, 0);
    nfR.castShadow = true;
    group.add(nfL, nfR);

    const grille = new THREE.Mesh(createTaperedBox(w * 0.56, w * 0.48, 1.06, 0.14, 0.1), chromeMat);
    grille.position.set(0, 1.32, 2.86);
    group.add(grille);

    const breatherGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.84, 14);
    const brL = new THREE.Mesh(breatherGeo, chromeMat);
    brL.position.set(w * 0.46, 1.56, 0.96);
    const brR = new THREE.Mesh(breatherGeo, chromeMat);
    brR.position.set(-w * 0.46, 1.56, 0.96);
    group.add(brL, brR);

    const cabLoft = createSculptedLoft([
      { z: -0.46, yBot: 0.80, yBelt: 1.92, yTop: 2.74, wBot: w * 0.96, wBelt: w * 0.98, wTop: w * 0.90 },
      { z:  0.76, yBot: 0.80, yBelt: 1.92, yTop: 2.74, wBot: w * 0.96, wBelt: w * 0.98, wTop: w * 0.90 },
      { z:  1.06, yBot: 0.80, yBelt: 1.92, yTop: 1.96, wBot: w * 0.92, wBelt: w * 0.94, wTop: w * 0.90 },
    ], 34, true);
    const cab = new THREE.Mesh(cabLoft.geometry, paintMat);
    cab.castShadow = true;
    cab.receiveShadow = true;
    group.add(cab);

    const glassGeo = createFlushPanelsGeo(cabLoft.rings, [
      { i: 1, face: 'top', insetU: 0.06, insetV: 0.08 },
      { i: 0, face: 'leftUpper', insetU: 0.07, insetV: 0.10, splitB: 0.48 },
      { i: 0, face: 'rightUpper', insetU: 0.07, insetV: 0.10, splitB: 0.48 },
    ], 0.022, cabGlassSeed);
    group.add(new THREE.Mesh(glassGeo, glassMat));

    const visor = new THREE.Mesh(createTaperedBox(w * 0.9, w * 0.86, 0.12, 0.34, 0.28), chromeMat);
    visor.position.set(0, 2.66, 1.02);
    visor.rotation.x = 0.28;
    group.add(visor);

    const hornGeo = new THREE.CylinderGeometry(0.035, 0.07, 0.65, 10);
    hornGeo.rotateX(Math.PI / 2);
    const hL = new THREE.Mesh(hornGeo, chromeMat);
    hL.position.set(0.52, 2.83, 0.56);
    const hR = new THREE.Mesh(hornGeo, chromeMat);
    hR.position.set(-0.52, 2.83, 0.56);
    group.add(hL, hR);

    const hStripe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 1.72), stripeMat);
    hStripe.position.set(0, 1.90, 1.82);
    hStripe.rotation.x = 0.04;
    group.add(hStripe);

    const stackGeo = new THREE.CylinderGeometry(0.11, 0.11, 2.95, 12);
    const stackL = new THREE.Mesh(stackGeo, chromeMat);
    stackL.position.set(w * 0.5, 2.50, -0.45);
    stackL.castShadow = true;
    const stackR = new THREE.Mesh(stackGeo, chromeMat);
    stackR.position.set(-w * 0.5, 2.50, -0.45);
    stackR.castShadow = true;
    group.add(stackL, stackR);
  } else if (model === 'cabover') {
    const cabLoft = createSculptedLoft([
      { z:  0.02, yBot: 0.60, yBelt: 2.00, yTop: 3.40, wBot: w * 0.96, wBelt: w,        wTop: w * 0.88 },
      { z:  1.88, yBot: 0.60, yBelt: 2.00, yTop: 3.36, wBot: w * 0.96, wBelt: w,        wTop: w * 0.88 },
      { z:  2.42, yBot: 0.60, yBelt: 2.00, yTop: 3.00, wBot: w * 0.96, wBelt: w * 0.98, wTop: w * 0.88 },
      { z:  2.74, yBot: 0.62, yBelt: 1.96, yTop: 2.00, wBot: w * 0.92, wBelt: w * 0.94, wTop: w * 0.90 },
    ], 34, true, frontWell);
    const cab = new THREE.Mesh(cabLoft.geometry, paintMat);
    cab.castShadow = true;
    cab.receiveShadow = true;
    group.add(cab);
    if (cabLoft.underbodyGeometry) {
      const cabUnder = new THREE.Mesh(cabLoft.underbodyGeometry, frameMat);
      cabUnder.castShadow = true;
      cabUnder.receiveShadow = true;
      group.add(cabUnder);
    }

    const glassGeo = createFlushPanelsGeo(cabLoft.rings, [
      { i: 2, face: 'top', insetU: 0.06, insetV: 0.07 },
      { i: 1, face: 'leftUpper', insetU: 0.07, insetV: 0.10 },
      { i: 1, face: 'rightUpper', insetU: 0.07, insetV: 0.10 },
      { i: 2, face: 'leftUpper', insetU: 0.09, insetV: 0.10 },
      { i: 2, face: 'rightUpper', insetU: 0.09, insetV: 0.10 },
    ], 0.022, cabGlassSeed);
    group.add(new THREE.Mesh(glassGeo, glassMat));

    const grilleGeo = createFlushPanelsGeo(cabLoft.rings, [{ face: 'frontCap', insetU: 0.12, insetV: 0.12 }], 0.02);
    group.add(new THREE.Mesh(grilleGeo, frameMat));
    for (const sy of [1.58, 1.30]) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(w * 0.64, 0.09, 0.06), stripeMat);
      slat.position.set(0, sy, 2.82);
      group.add(slat);
    }

    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, w * 0.78, 10), chromeMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 3.10, 2.48);
    group.add(bar);
    const spotMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.5 });
    for (const sx of [-0.62, -0.21, 0.21, 0.62]) {
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.09, 10), spotMat);
      sp.rotation.x = Math.PI / 2;
      sp.position.set(sx, 3.16, 2.52);
      group.add(sp);
    }
  } else if (model === 'aero') {
    const aeroLoft = createSculptedLoft([
      { z: -0.50, yBot: 0.56, yBelt: 1.84, yTop: 3.30, wBot: w * 0.96, wBelt: w,        wTop: w * 0.86 },
      { z:  0.86, yBot: 0.56, yBelt: 1.84, yTop: 3.18, wBot: w * 0.96, wBelt: w,        wTop: w * 0.84 },
      { z:  1.92, yBot: 0.56, yBelt: 1.70, yTop: 2.02, wBot: w * 0.94, wBelt: w * 0.96, wTop: w * 0.86 },
      { z:  2.66, yBot: 0.58, yBelt: 1.48, yTop: 1.54, wBot: w * 0.88, wBelt: w * 0.90, wTop: w * 0.78 },
      { z:  2.84, yBot: 0.60, yBelt: 1.24, yTop: 1.28, wBot: w * 0.78, wBelt: w * 0.80, wTop: w * 0.70 },
    ], 34, true, frontWell);
    const aeroMesh = new THREE.Mesh(aeroLoft.geometry, paintMat);
    aeroMesh.castShadow = true;
    aeroMesh.receiveShadow = true;
    group.add(aeroMesh);
    if (aeroLoft.underbodyGeometry) {
      const aeroUnder = new THREE.Mesh(aeroLoft.underbodyGeometry, frameMat);
      aeroUnder.castShadow = true;
      aeroUnder.receiveShadow = true;
      group.add(aeroUnder);
    }

    const visorGeo = createFlushPanelsGeo(aeroLoft.rings, [
      { i: 1, face: 'top', insetU: 0.05, insetV: 0.06 },
      { i: 1, face: 'leftUpper', insetU: 0.06, insetV: 0.08 },
      { i: 1, face: 'rightUpper', insetU: 0.06, insetV: 0.08 },
      { i: 0, face: 'leftUpper', insetU: 0.10, insetV: 0.12 },
      { i: 0, face: 'rightUpper', insetU: 0.10, insetV: 0.12 },
    ], 0.022, cabGlassSeed);
    group.add(new THREE.Mesh(visorGeo, glassMat));

    const ledMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 2.0,
    });
    const ledBar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.66, 0.12, 0.08), ledMat);
    ledBar.position.set(0, 1.24, 2.91);
    const roofLed = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 1.32), ledMat);
    roofLed.position.set(0, 3.28, 0.18);
    roofLed.rotation.x = 0.08;
    group.add(ledBar, roofLed);
  } else {
    const cabLoft = createSculptedLoft([
      { z: -0.44, yBot: 0.60, yBelt: 1.90, yTop: 3.22, wBot: w * 0.96, wBelt: w,        wTop: w * 0.86 },
      { z:  0.66, yBot: 0.60, yBelt: 1.90, yTop: 2.82, wBot: w * 0.96, wBelt: w,        wTop: w * 0.88 },
      { z:  1.16, yBot: 0.60, yBelt: 1.86, yTop: 1.92, wBot: w * 0.94, wBelt: w * 0.96, wTop: w * 0.88 },
      { z:  2.58, yBot: 0.60, yBelt: 1.66, yTop: 1.72, wBot: w * 0.88, wBelt: w * 0.90, wTop: w * 0.76 },
      { z:  2.80, yBot: 0.62, yBelt: 1.50, yTop: 1.56, wBot: w * 0.80, wBelt: w * 0.82, wTop: w * 0.70 },
    ], 34, true, frontWell);
    const cab = new THREE.Mesh(cabLoft.geometry, paintMat);
    cab.castShadow = true;
    cab.receiveShadow = true;
    group.add(cab);
    if (cabLoft.underbodyGeometry) {
      const cabUnder = new THREE.Mesh(cabLoft.underbodyGeometry, frameMat);
      cabUnder.castShadow = true;
      cabUnder.receiveShadow = true;
      group.add(cabUnder);
    }

    const glassGeo = createFlushPanelsGeo(cabLoft.rings, [
      { i: 1, face: 'top', insetU: 0.06, insetV: 0.08 },
      { i: 0, face: 'leftUpper', insetU: 0.08, insetV: 0.10, splitB: 0.45 },
      { i: 0, face: 'rightUpper', insetU: 0.08, insetV: 0.10, splitB: 0.45 },
      { i: 1, face: 'leftUpper', insetU: 0.09, insetV: 0.10 },
      { i: 1, face: 'rightUpper', insetU: 0.09, insetV: 0.10 },
    ], 0.022, cabGlassSeed);
    group.add(new THREE.Mesh(glassGeo, glassMat));

    const grilleGeo = createFlushPanelsGeo(cabLoft.rings, [{ face: 'frontCap', insetU: 0.14, insetV: 0.12 }], 0.02);
    group.add(new THREE.Mesh(grilleGeo, chromeMat));

    const hStripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 1.36), stripeMat);
    hStripe.position.set(0, 1.82, 1.88);
    hStripe.rotation.x = 0.1;
    group.add(hStripe);

    const stackGeo = new THREE.CylinderGeometry(0.085, 0.085, 2.4, 12);
    const stackL = new THREE.Mesh(stackGeo, chromeMat);
    stackL.position.set(w * 0.46, 2.26, -0.54);
    stackL.castShadow = true;
    const stackR = new THREE.Mesh(stackGeo, chromeMat);
    stackR.position.set(-w * 0.46, 2.26, -0.54);
    stackR.castShadow = true;
    group.add(stackL, stackR);

    if (model === 'heavy') {
      const bullbar = new THREE.Mesh(createTaperedBox(w * 0.94, w * 0.86, 0.72, 0.16, 0.12), chromeMat);
      bullbar.position.set(0, 1.10, 2.96);
      const beaconMat = new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.9,
      });
      const beaconBar = new THREE.Mesh(createTaperedBox(1.42, 1.28, 0.18, 0.26, 0.2), beaconMat);
      beaconBar.position.set(0, 3.14, 0.35);
      const rack = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 1.95, 0.14), frameMat);
      rack.position.set(0, 1.83, -0.52);
      group.add(bullbar, beaconBar, rack);
    }
  }

  if (model !== 'aero') {
    const tankGeo = new THREE.CylinderGeometry(0.22, 0.22, 1.35, 10);
    tankGeo.rotateX(Math.PI / 2);
    const tankL = new THREE.Mesh(tankGeo, chromeMat);
    tankL.position.set(w * 0.46, 0.72, 0.25);
    const tankR = new THREE.Mesh(tankGeo, chromeMat);
    tankR.position.set(-w * 0.46, 0.72, 0.25);
    group.add(tankL, tankR);
  }

  const hlGeo = new THREE.BoxGeometry(0.42, 0.22, 0.10);
  const hlL = new THREE.Mesh(hlGeo, headlightMat);
  hlL.position.set(w * 0.33, 1.02, 2.88);
  const hlR = new THREE.Mesh(hlGeo, headlightMat);
  hlR.position.set(-w * 0.33, 1.02, 2.88);
  group.add(hlL, hlR);

  const tlGeo = new THREE.BoxGeometry(0.32, 0.16, 0.09);
  const tlL = new THREE.Mesh(tlGeo, brakeMat);
  tlL.position.set(0.44, 0.68, -2.86);
  const tlR = new THREE.Mesh(tlGeo, brakeMat);
  tlR.position.set(-0.44, 0.68, -2.86);
  group.add(tlL, tlR);

  const tireGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.36, 18);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(wheelR * 0.62, wheelR * 0.62, 0.38, 14);
  rimGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.34, wheelR * 0.88, 0.075);
  const spokeGeo2 = new THREE.BoxGeometry(0.34, 0.075, wheelR * 0.88);

  const wheelPositions = [
    { x:  w * 0.44, z:  2.05, front: true },
    { x: -w * 0.44, z:  2.05, front: true },
    { x:  w * 0.44, z: -1.55, front: false },
    { x: -w * 0.44, z: -1.55, front: false },
    { x:  w * 0.44, z: -2.55, front: false },
    { x: -w * 0.44, z: -2.55, front: false },
  ];

  const frontPivots = [];
  const wheelSpinners = [];

  for (const wp of wheelPositions) {
    const pivot = new THREE.Group();
    pivot.position.set(wp.x, wheelR, wp.z);

    const spinner = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, chromeMat);
    const spoke = new THREE.Mesh(spokeGeo, frameMat);
    const spoke2 = new THREE.Mesh(spokeGeo2, frameMat);
    spinner.add(tire, rim, spoke, spoke2);

    pivot.add(spinner);
    group.add(pivot);
    if (wp.front) frontPivots.push(pivot);
    wheelSpinners.push(spinner);
  }

  return { group, frontPivots, wheelSpinners, brakeMat, reverseMat };
}

function createBoxTrailerMesh({
  model = 'box',
  color = 0xf1f5f9,
  stripeColor = 0xe63946,
  trimColor = 0x334155,
  roughness = null,
  metalness = 0.14,
  hazardTex = null,
  glassTex = null,
  frontFasciaTex = null,
  rearFasciaTex = null,
  isPlayer = false,
} = {}) {
  const group = new THREE.Group();
  const w = 2.44;
  const l = 8.4;

  const boxMat = new THREE.MeshStandardMaterial({
    color,
    roughness: roughness ?? (isPlayer ? 0.28 : 0.36),
    metalness: Math.min(0.72, metalness),
  });
  const stripeMat = hazardTex
    ? new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.42 })
    : new THREE.MeshStandardMaterial({
        color: stripeColor,
        roughness: 0.28,
        metalness: 0.22,
      });
  const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.68, metalness: 0.28 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.88 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.24, metalness: 0.78 });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xff2222,
    emissiveIntensity: isPlayer ? 0.4 : 0.08,
  });
  const reverseMat = new THREE.MeshStandardMaterial({
    color: 0xe4e4e7,
    emissive: 0xffffff,
    emissiveIntensity: 0.0,
  });

  group.add(createContactShadowMesh(w * 1.02, l * 0.96));

  const boxH = 2.35;
  const boxBottom = 1.20;

  if (model === 'tanker') {
    const tankR = 1.06;
    const tankLen = l - 1.5;
    const tankY = boxBottom + tankR + 0.06;

    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(tankR, tankR, tankLen, 20), boxMat);
    cyl.rotation.x = Math.PI / 2;
    cyl.position.set(0, tankY, 0);
    cyl.castShadow = true;
    cyl.receiveShadow = true;
    group.add(cyl);

    const capGeo = new THREE.SphereGeometry(tankR, 20, 10);
    const capF = new THREE.Mesh(capGeo, boxMat);
    capF.scale.set(1, 1, 0.56);
    capF.position.set(0, tankY, tankLen * 0.5);
    const capR = new THREE.Mesh(capGeo, boxMat);
    capR.scale.set(1, 1, 0.56);
    capR.position.set(0, tankY, -tankLen * 0.5);
    group.add(capF, capR);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(tankR + 0.03, tankR + 0.03, 1.38, 20), stripeMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, tankY, 0);
    group.add(band);

    const ringGeo = new THREE.CylinderGeometry(tankR + 0.04, tankR + 0.04, 0.14, 20);
    ringGeo.rotateX(Math.PI / 2);
    for (const rz of [-2.4, 2.4]) {
      const ring = new THREE.Mesh(ringGeo, trimMat);
      ring.position.set(0, tankY, rz);
      group.add(ring);
    }

    const catwalk = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, tankLen * 0.88), trimMat);
    catwalk.position.set(0, tankY + tankR + 0.04, 0);
    group.add(catwalk);

    const hatchGeo = new THREE.CylinderGeometry(0.22, 0.24, 0.16, 8);
    for (const hz of [-2.0, 0, 2.0]) {
      const h = new THREE.Mesh(hatchGeo, trimMat);
      h.position.set(0, tankY + tankR + 0.12, hz);
      group.add(h);
    }

    const cradleGeo = createTaperedBox(w * 0.8, w * 0.72, 0.52, 0.36, 0.28);
    for (const cz of [-2.4, 0, 2.4]) {
      const cr = new THREE.Mesh(cradleGeo, trimMat);
      cr.position.set(0, boxBottom + 0.24, cz);
      group.add(cr);
    }
  } else if (model === 'flatbed') {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, l), trimMat);
    deck.position.set(0, boxBottom + 0.11, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    group.add(deck);

    const planks = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, 0.05, l - 0.2), boxMat);
    planks.position.set(0, boxBottom + 0.24, 0);
    planks.receiveShadow = true;
    group.add(planks);

    const bulkhead = new THREE.Mesh(createTaperedBox(w, w * 0.92, 1.85, 0.22, 0.16), trimMat);
    bulkhead.position.set(0, boxBottom + 1.08, l * 0.5 - 0.15);
    bulkhead.castShadow = true;
    group.add(bulkhead);

    const crateMat = new THREE.MeshStandardMaterial({ color: 0xd9a05b, roughness: 0.72, flatShading: true });
    const crateGeo = createTaperedBox(w * 0.84, w * 0.8, 1.05, 3.1, 3.0);
    for (const cz of [1.5, -2.0]) {
      const crate = new THREE.Mesh(crateGeo, crateMat);
      crate.position.set(0, boxBottom + 0.78, cz);
      crate.castShadow = true;
      crate.receiveShadow = true;
      group.add(crate);

      for (const sz of [-0.9, 0.9]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 1.1, 0.14), stripeMat);
        strap.position.set(0, boxBottom + 0.78, cz + sz);
        group.add(strap);
      }
    }
  } else if (model === 'carrier') {
    const lowerDeck = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, l), boxMat);
    lowerDeck.position.set(0, boxBottom + 0.09, 0);
    lowerDeck.castShadow = true;
    group.add(lowerDeck);

    const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.14, l * 0.94), boxMat);
    upperDeck.position.set(0, boxBottom + 1.38, 0);
    upperDeck.castShadow = true;
    group.add(upperDeck);

    const postGeo = new THREE.BoxGeometry(0.14, 1.4, 0.18);
    for (const pz of [-3.4, -0.8, 1.4, 3.6]) {
      for (const px of [-w * 0.46, w * 0.46]) {
        const post = new THREE.Mesh(postGeo, boxMat);
        post.position.set(px, boxBottom + 0.74, pz);
        post.castShadow = true;
        group.add(post);
      }
    }
    const railGeo = new THREE.BoxGeometry(0.1, 0.12, l * 0.94);
    for (const px of [-w * 0.46, w * 0.46]) {
      const rl = new THREE.Mesh(railGeo, boxMat);
      rl.position.set(px, boxBottom + 1.72, 0);
      group.add(rl);
    }

    const cargoSpecs = [
      { type: 'sport', color: 0x2ea8ff, z: 1.95 },
      { type: 'hatch', color: 0xffd147, z: -2.05 },
    ];
    for (const cs of cargoSpecs) {
      const mini = createVehicleMesh({
        type: cs.type,
        color: cs.color,
        isPlayer: false,
        showShadow: false,
        glassTex,
        frontFasciaTex,
        rearFasciaTex,
        reflectionSeed: `carrier_${cs.type}_${cs.z}_${cs.color}`,
      });
      mini.group.scale.setScalar(0.84);
      mini.group.position.set(0, boxBottom + 1.45, cs.z);
      group.add(mini.group);
    }
  } else if (model === 'container') {
    const hl = l * 0.5 - 0.08;
    const contLoft = createSculptedLoft([
      { z: -hl, yBot: boxBottom, yBelt: boxBottom + boxH - 0.16, yTop: boxBottom + boxH, wBot: w - 0.06, wBelt: w - 0.06, wTop: w - 0.14 },
      { z:  hl, yBot: boxBottom, yBelt: boxBottom + boxH - 0.16, yTop: boxBottom + boxH, wBot: w - 0.06, wBelt: w - 0.06, wTop: w - 0.14 },
    ], 34, true);
    const box = new THREE.Mesh(contLoft.geometry, boxMat);
    box.castShadow = true;
    box.receiveShadow = true;
    group.add(box);

    const ribGeo = new THREE.BoxGeometry(w + 0.04, boxH * 0.86, 0.16);
    for (let rz = -3.6; rz <= 3.61; rz += 0.9) {
      const rib = new THREE.Mesh(ribGeo, boxMat);
      rib.position.set(0, boxBottom + boxH * 0.48, rz);
      group.add(rib);
    }

    const topFrame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.14, l + 0.04), trimMat);
    topFrame.position.set(0, boxBottom + boxH + 0.03, 0);
    const botFrame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.16, l + 0.04), trimMat);
    botFrame.position.set(0, boxBottom + 0.06, 0);
    group.add(topFrame, botFrame);
  } else {
    const hl = l * 0.5 - 0.08;
    const vanLoft = createSculptedLoft([
      { z: -hl,        yBot: boxBottom, yBelt: boxBottom + boxH - 0.18, yTop: boxBottom + boxH, wBot: w,        wBelt: w,        wTop: w - 0.16 },
      { z:  hl - 0.35, yBot: boxBottom, yBelt: boxBottom + boxH - 0.18, yTop: boxBottom + boxH, wBot: w,        wBelt: w,        wTop: w - 0.16 },
      { z:  hl,        yBot: boxBottom + 0.06, yBelt: boxBottom + boxH - 0.24, yTop: boxBottom + boxH - 0.08, wBot: w - 0.2, wBelt: w - 0.2, wTop: w - 0.30 },
    ], 34, true);
    const box = new THREE.Mesh(vanLoft.geometry, boxMat);
    box.castShadow = true;
    box.receiveShadow = true;
    group.add(box);

    const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.34, l * 0.86), stripeMat);
    sideStripe.position.set(0, boxBottom + boxH * 0.48, -0.1);
    group.add(sideStripe);

    if (isPlayer) {
      const topStripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, l * 0.82), stripeMat);
      topStripe.position.set(0, boxBottom + boxH + 0.045, -0.1);
      group.add(topStripe);
    }
  }

  const under = new THREE.Mesh(new THREE.BoxGeometry(w * 0.80, 0.20, l * 0.88), trimMat);
  under.position.set(0, boxBottom - 0.10, -0.2);
  under.castShadow = true;
  under.receiveShadow = true;
  group.add(under);

  const rearGuard = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.18, 0.16), trimMat);
  rearGuard.position.set(0, 0.68, -l * 0.5 - 0.04);
  group.add(rearGuard);

  const legH = isPlayer ? 0.50 : 1.08;
  const legY = isPlayer ? 0.84 : 0.54;
  const legGeo = new THREE.BoxGeometry(0.14, legH, 0.14);
  const legL = new THREE.Mesh(legGeo, trimMat);
  legL.position.set(w * 0.36, legY, l * 0.22);
  const legR = new THREE.Mesh(legGeo, trimMat);
  legR.position.set(-w * 0.36, legY, l * 0.22);
  group.add(legL, legR);

  const tlGeo = new THREE.BoxGeometry(0.42, 0.16, 0.08);
  const tlL = new THREE.Mesh(tlGeo, brakeMat);
  tlL.position.set(w * 0.34, boxBottom + 0.12, -l * 0.5 - 0.02);
  const tlR = new THREE.Mesh(tlGeo, brakeMat);
  tlR.position.set(-w * 0.34, boxBottom + 0.12, -l * 0.5 - 0.02);
  group.add(tlL, tlR);

  const rlGeo = new THREE.BoxGeometry(0.22, 0.12, 0.08);
  const rlL = new THREE.Mesh(rlGeo, reverseMat);
  rlL.position.set(w * 0.14, boxBottom + 0.12, -l * 0.5 - 0.02);
  const rlR = new THREE.Mesh(rlGeo, reverseMat);
  rlR.position.set(-w * 0.14, boxBottom + 0.12, -l * 0.5 - 0.02);
  group.add(rlL, rlR);

  const wheelR = 0.48;
  const trAxleGeo = new THREE.CylinderGeometry(0.08, 0.08, w * 0.90, 8);
  trAxleGeo.rotateZ(Math.PI / 2);
  const trStrutGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.56, 6);
  for (const az of [-2.45, -3.45]) {
    const axle = new THREE.Mesh(trAxleGeo, trimMat);
    axle.position.set(0, wheelR, az);
    group.add(axle);
    for (const sx of [-w * 0.32, w * 0.32]) {
      const st = new THREE.Mesh(trStrutGeo, trimMat);
      st.position.set(sx, wheelR + 0.30, az);
      group.add(st);
    }
  }
  const tireGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.3, 16);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(wheelR * 0.58, wheelR * 0.58, 0.32, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.33, wheelR * 0.85, 0.075);
  const spokeGeo2 = new THREE.BoxGeometry(0.33, 0.075, wheelR * 0.85);

  const axlePositions = [
    { x:  w * 0.46, z: -2.45 },
    { x: -w * 0.46, z: -2.45 },
    { x:  w * 0.46, z: -3.45 },
    { x: -w * 0.46, z: -3.45 },
  ];

  const wheelSpinners = [];
  for (const wp of axlePositions) {
    const spinner = new THREE.Group();
    spinner.position.set(wp.x, wheelR, wp.z);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    const spoke = new THREE.Mesh(spokeGeo, trimMat);
    const spoke2 = new THREE.Mesh(spokeGeo2, trimMat);
    spinner.add(tire, rim, spoke, spoke2);
    group.add(spinner);
    wheelSpinners.push(spinner);
  }

  return { group, wheelSpinners, brakeMat, reverseMat };
}

function createTreeMesh(seedVal = 1) {
  const g = new THREE.Group();
  let safeSeed = 1;
  if (typeof seedVal === 'number' && Number.isFinite(seedVal)) {
    safeSeed = seedVal;
  } else if (typeof seedVal === 'string') {
    for (let i = 0; i < seedVal.length; i++) safeSeed = (safeSeed * 31 + seedVal.charCodeAt(i)) | 0;
  }

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6e4f3a, roughness: 0.9, flatShading: true });
  const leafPalette = [
    [0x2f7d4a, 0x43a05c],
    [0x36854d, 0x52b35d],
    [0x287043, 0x3b9654],
  ];
  const pal = leafPalette[Math.abs(Math.floor(safeSeed * 7)) % leafPalette.length] || leafPalette[0];
  const leafMat1 = new THREE.MeshStandardMaterial({ color: pal[0], roughness: 0.82, flatShading: true });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: pal[1], roughness: 0.78, flatShading: true });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 1.4, 6), trunkMat);
  trunk.position.y = 0.7;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  const c1 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.98, 0), leafMat1);
  c1.position.set(0, 1.85, 0);
  c1.scale.set(1.06, 0.88, 1.06);
  c1.castShadow = true;
  c1.receiveShadow = true;
  g.add(c1);

  const c2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7, 0), leafMat2);
  c2.position.set(0.32, 2.42, -0.2);
  c2.castShadow = true;
  g.add(c2);

  const c3 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.58, 0), leafMat2);
  c3.position.set(-0.34, 2.24, 0.24);
  c3.castShadow = true;
  g.add(c3);

  g.rotation.y = (safeSeed * 1.618) % (Math.PI * 2);
  return g;
}

export class GameScene {
  constructor(container) {
    this.container = container;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xcde0f2);
    this.scene.fog = new THREE.Fog(0xcde0f2, 46, 96);
    this.fogNearOffset = 12;
    this.fogFarOffset = 62;

    this.camera = new THREE.PerspectiveCamera(42, container.clientWidth / container.clientHeight, 0.5, 520);

    const isMobile =
      (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) ||
      window.innerWidth <= 820;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      precision: 'highp',
      powerPreference: isMobile ? 'default' : 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    this.renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    configureTextureCaps(this.renderer.capabilities.getMaxAnisotropy(), isMobile);

    this.contextLost = false;
    this._lastLoadedLevel = null;
    this.renderer.domElement.addEventListener(
      'webglcontextlost',
      (e) => {
        e.preventDefault();
        this.contextLost = true;
      },
      false
    );
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      () => {
        this.contextLost = false;
        for (const tex of this._sharedTextures) {
          if (tex) tex.needsUpdate = true;
        }
        if (this._lastLoadedLevel) {
          this.loadLevel(this._lastLoadedLevel);
        }
      },
      false
    );

    this.asphaltTex = createCleanAsphaltTexture();
    this.asphaltBumpTex = createAsphaltBumpTexture();
    this.concreteTex = createConcreteTexture();
    this.concreteBumpTex = createConcreteBumpTexture();
    this.pouredConcreteTex = createPouredConcreteTexture();
    this.pouredConcreteBumpTex = createPouredConcreteBumpTexture();
    this.grassTex = createGrassTexture();
    this.grassBumpTex = createGrassBumpTexture();
    this.dirtTex = createDirtTexture();
    this.dirtBumpTex = createDirtBumpTexture();
    this.glassTex = createOnTheRunGlassTexture();
    this.frontFasciaTex = createFrontFasciaTexture();
    this.rearFasciaTex = createRearFasciaTexture();
    this.hazardTex = createHazardTexture();
    this.targetTex = createTargetDecalTexture();
    this.targetChevronTex = createTargetChevronTexture();
    this.arrowTex = createArrowTexture();
    this.startTex = createStartTexture();
    this.headlightBeamTex = createHeadlightBeamTexture();
    this._sharedTextures = new Set([
      this.asphaltTex,
      this.asphaltBumpTex,
      this.concreteTex,
      this.concreteBumpTex,
      this.pouredConcreteTex,
      this.pouredConcreteBumpTex,
      this.grassTex,
      this.grassBumpTex,
      this.dirtTex,
      this.dirtBumpTex,
      this.glassTex,
      this.frontFasciaTex,
      this.rearFasciaTex,
      getContactShadowTex(),
      this.hazardTex,
      this.targetTex,
      this.targetChevronTex,
      this.arrowTex,
      this.startTex,
      this.headlightBeamTex,
    ]);

    this._setupLights(isMobile);

    this.levelGroup = new THREE.Group();
    this.scene.add(this.levelGroup);

    this.fxGroup = new THREE.Group();
    this.scene.add(this.fxGroup);

    this.playerCarVisual = createVehicleMesh({
      type: 'sedan',
      color: 0xe63946,
      isPlayer: true,
      glassTex: this.glassTex,
      frontFasciaTex: this.frontFasciaTex,
      rearFasciaTex: this.rearFasciaTex,
    });
    this.scene.add(this.playerCarVisual.group);

    this.playerTruckCab = createSemiCabMesh(0xe63946, { glassTex: this.glassTex });
    this.playerTruckCab.group.visible = false;
    this.scene.add(this.playerTruckCab.group);

    this.playerTrailer = createBoxTrailerMesh({
      color: 0xf1f5f9,
      stripeColor: 0xe63946,
      glassTex: this.glassTex,
      frontFasciaTex: this.frontFasciaTex,
      rearFasciaTex: this.rearFasciaTex,
      isPlayer: true,
    });
    this.playerTrailer.group.visible = false;
    this.scene.add(this.playerTrailer.group);

    this.ghostCar = createGhostMesh(false);
    this.scene.add(this.ghostCar.cab);
    this.ghostTruck = createGhostMesh(true);
    this.scene.add(this.ghostTruck.cab, this.ghostTruck.trailer);

    const beamGeo = new THREE.PlaneGeometry(2.6, 8.2);
    beamGeo.rotateX(-Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
      map: this.headlightBeamTex,
      color: 0xfff6d6,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.headlightBeam = new THREE.Group();
    this.headlightBeamL = new THREE.Mesh(beamGeo, beamMat);
    this.headlightBeamL.position.set(0.58, 0.045, 6.15);
    this.headlightBeamL.rotation.y = 0.06;
    this.headlightBeamR = new THREE.Mesh(beamGeo, beamMat);
    this.headlightBeamR.position.set(-0.58, 0.045, 6.15);
    this.headlightBeamR.rotation.y = -0.06;
    this.headlightBeam.add(this.headlightBeamL, this.headlightBeamR);
    this.headlightBeam.visible = false;
    this.scene.add(this.headlightBeam);

    this.isTruckMode = false;
    this.currentTheme = DAILY_THEMES[0];

    this._initFxPools();

    this.coneMeshes = [];
    this.targetVisuals = null;

    this._projVec = new THREE.Vector3();

    this.camYaw = 0.62;
    this.camPitch = 0.48;
    this.camDist = 34.0;
    this.targetCamYaw = this.camYaw;
    this.targetCamPitch = this.camPitch;
    this.targetCamDist = this.camDist;
    this.camFocus = new THREE.Vector3(0, 0.5, 0);
    this.targetCamFocus = new THREE.Vector3(0, 0.5, 0);
    this.freeExploreMode = false;
    this._exploreBounds = { hw: 24, hh: 20 };
    this.shakeAmount = 0;

    this._onResize = () => {
      const w = Math.max(1, this.container.clientWidth);
      const h = Math.max(1, this.container.clientHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };
    window.addEventListener('resize', this._onResize);
  }

  _setupLights(isMobile) {
    const hemi = new THREE.HemisphereLight(0xf0f6ff, 0x6b7c6e, 0.85);
    this.scene.add(hemi);
    this.hemiLight = hemi;

    const sun = new THREE.DirectionalLight(0xfff4e0, 1.85);
    sun.position.set(22, 36, 18);
    sun.castShadow = true;
    const shadowRes = isMobile ? 1024 : 2048;
    sun.shadow.mapSize.width = shadowRes;
    sun.shadow.mapSize.height = shadowRes;
    sun.shadow.camera.near = 6;
    sun.shadow.camera.far = 95;
    const d = 28;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.045;
    sun.shadow.radius = 2.2;
    this.scene.add(sun);
    this.sunLight = sun;

    const fill = new THREE.DirectionalLight(0xa5c8f8, 0.52);
    fill.position.set(-20, 18, -22);
    this.scene.add(fill);
    this.rimLight = fill;
  }

  _initFxPools() {
    this._particleGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    this.particlePool = [];
    this.particleCursor = 0;
    for (let i = 0; i < 32; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xfbbf24 : 0xffffff,
        transparent: true,
        opacity: 0,
      });
      const mesh = new THREE.Mesh(this._particleGeo, mat);
      mesh.visible = false;
      this.fxGroup.add(mesh);
      this.particlePool.push({
        mesh,
        mat,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.42,
      });
    }

    this._tireGeo = new THREE.PlaneGeometry(0.2, 0.42);
    this._tireGeo.rotateX(-Math.PI / 2);
    this.tirePool = [];
    this.tireCursor = 0;
    for (let i = 0; i < 110; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x181b20,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this._tireGeo, mat);
      mesh.visible = false;
      this.fxGroup.add(mesh);
      this.tirePool.push({
        mesh,
        mat,
        life: 0,
        maxLife: 6.0,
      });
    }
  }

  _resetFxPools() {
    for (const p of this.particlePool) {
      p.life = 0;
      p.mesh.visible = false;
    }
    for (const tm of this.tirePool) {
      tm.life = 0;
      tm.mesh.visible = false;
    }
  }

  _disposeObjectTree(root) {
    if (!root) return;
    const geos = new Set();
    const mats = new Set();
    root.traverse((obj) => {
      if (obj.geometry) geos.add(obj.geometry);
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => mats.add(m));
        else mats.add(obj.material);
      }
    });
    for (const g of geos) g.dispose();
    for (const m of mats) {
      if (m.map && !this._sharedTextures.has(m.map)) m.map.dispose();
      if (m.bumpMap && !this._sharedTextures.has(m.bumpMap)) m.bumpMap.dispose();
      if (m.emissiveMap && m.emissiveMap !== m.map && !this._sharedTextures.has(m.emissiveMap)) {
        m.emissiveMap.dispose();
      }
      m.dispose();
    }
  }

  applyPlayerSkins({ car, truck, trailer }) {
    if (!this._appliedSkinIds) {
      this._appliedSkinIds = { car: null, truck: null, trailer: null };
    }

    if (car && this._appliedSkinIds.car !== car.id) {
      this._appliedSkinIds.car = car.id;
      const vis = this.playerCarVisual.group.visible;
      const pos = this.playerCarVisual.group.position.clone();
      const rotY = this.playerCarVisual.group.rotation.y;
      this.scene.remove(this.playerCarVisual.group);
      this._disposeObjectTree(this.playerCarVisual.group);

      this.playerCarVisual = createVehicleMesh({
        isPlayer: true,
        skin: car,
        glassTex: this.glassTex,
        frontFasciaTex: this.frontFasciaTex,
        rearFasciaTex: this.rearFasciaTex,
      });
      this.playerCarVisual.group.visible = vis;
      this.playerCarVisual.group.position.copy(pos);
      this.playerCarVisual.group.rotation.y = rotY;
      this.scene.add(this.playerCarVisual.group);
    }

    if (truck && this._appliedSkinIds.truck !== truck.id) {
      this._appliedSkinIds.truck = truck.id;
      const vis = this.playerTruckCab.group.visible;
      const pos = this.playerTruckCab.group.position.clone();
      const rotY = this.playerTruckCab.group.rotation.y;
      this.scene.remove(this.playerTruckCab.group);
      this._disposeObjectTree(this.playerTruckCab.group);

      this.playerTruckCab = createSemiCabMesh(truck, { glassTex: this.glassTex });
      this.playerTruckCab.group.visible = vis;
      this.playerTruckCab.group.position.copy(pos);
      this.playerTruckCab.group.rotation.y = rotY;
      this.scene.add(this.playerTruckCab.group);
    }

    if (trailer && this._appliedSkinIds.trailer !== trailer.id) {
      this._appliedSkinIds.trailer = trailer.id;
      const vis = this.playerTrailer.group.visible;
      const pos = this.playerTrailer.group.position.clone();
      const rotY = this.playerTrailer.group.rotation.y;
      this.scene.remove(this.playerTrailer.group);
      this._disposeObjectTree(this.playerTrailer.group);

      this.playerTrailer = createBoxTrailerMesh({
        model: trailer.model || 'box',
        color: trailer.boxColor,
        stripeColor: trailer.stripeColor,
        trimColor: trailer.trimColor,
        roughness: trailer.roughness,
        metalness: trailer.metalness,
        hazardTex: trailer.hazardPattern ? this.hazardTex : null,
        glassTex: this.glassTex,
        frontFasciaTex: this.frontFasciaTex,
        rearFasciaTex: this.rearFasciaTex,
        isPlayer: true,
      });
      this.playerTrailer.group.visible = vis;
      this.playerTrailer.group.position.copy(pos);
      this.playerTrailer.group.rotation.y = rotY;
      this.scene.add(this.playerTrailer.group);
    }
  }

  _disposeLevelGroup() {
    this._disposeObjectTree(this.levelGroup);
    while (this.levelGroup.children.length > 0) {
      this.levelGroup.remove(this.levelGroup.children[0]);
    }
  }

  _applyAtmosphere(theme) {
    const t = theme || DAILY_THEMES[0];
    this.currentTheme = t;
    this.scene.background.setHex(t.skyHex);
    this.scene.fog.color.setHex(t.fogHex);
    this.sunLight.color.setHex(t.sunColor);
    this.sunLight.intensity = t.sunIntensity;
    this._sunBasePos = new THREE.Vector3(t.sunPos[0], t.sunPos[1], t.sunPos[2]);
    this.sunLight.position.copy(this._sunBasePos);
    this.sunLight.target.position.set(0, 0, 0);
    if (!this.sunLight.target.parent) this.scene.add(this.sunLight.target);
    this.hemiLight.color.setHex(t.hemiSky);
    this.hemiLight.groundColor.setHex(t.hemiGround);
    this.hemiLight.intensity = t.hemiIntensity;
    this.renderer.toneMappingExposure = t.exposure;
    this.headlightBeam.visible = Boolean(t.isNight);
  }

  loadLevel(level) {
    this._lastLoadedLevel = level;
    this._disposeLevelGroup();
    this._resetFxPools();
    this.coneMeshes = [];

    this._applyAtmosphere(level.theme || DAILY_THEMES[0]);

    this.isTruckMode = Boolean(level.isTruck);
    this.isFreeRoam = Boolean(level.isFreeRoam);
    if (this.headlightBeamL && this.headlightBeamR) {
      const zBeam = this.isTruckMode ? 6.85 : 6.15;
      const xBeam = this.isTruckMode ? 0.72 : 0.58;
      this.headlightBeamL.position.set(xBeam, 0.045, zBeam);
      this.headlightBeamR.position.set(-xBeam, 0.045, zBeam);
    }
    this.playerCarVisual.group.visible = !this.isTruckMode;
    this.playerTruckCab.group.visible = this.isTruckMode;
    this.playerTrailer.group.visible = this.isTruckMode;
    this.ghostCar.cab.visible = false;
    this.ghostTruck.cab.visible = false;
    this.ghostTruck.trailer.visible = false;

    const shadowHalf = level.isPortFreeRoam ? 72 : level.isFreeRoam ? 58 : this.isTruckMode ? 46 : 36;
    this.sunLight.shadow.camera.left = -shadowHalf;
    this.sunLight.shadow.camera.right = shadowHalf;
    this.sunLight.shadow.camera.top = shadowHalf;
    this.sunLight.shadow.camera.bottom = -shadowHalf;
    this.sunLight.shadow.camera.far = level.isFreeRoam ? 210 : this.isTruckMode ? 155 : 120;
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.fogNearOffset = level.isPortFreeRoam ? 24 : level.isFreeRoam ? 18 : this.isTruckMode ? 16 : 12;
    this.fogFarOffset = level.isPortFreeRoam ? 105 : level.isFreeRoam ? 84 : this.isTruckMode ? 76 : 62;
    const initDist = this.isTruckMode ? 48.0 : 34.0;
    this.scene.fog.near = initDist + this.fogNearOffset;
    this.scene.fog.far = initDist + this.fogFarOffset;

    const { width, height } = level.lot;
    const biomeId = level.biome || (level.isTruck ? 'industrial' : 'suburb');
    const biomePal = getBiomePalette(biomeId);

    const curbTex = cloneTextureRepeat(this.pouredConcreteTex, 2.2, 0.35);
    const curbBump = cloneTextureRepeat(this.pouredConcreteBumpTex, 2.2, 0.35);
    const curbMat = new THREE.MeshStandardMaterial({
      map: curbTex,
      bumpMap: curbBump,
      bumpScale: 0.06,
      color: biomePal.curb,
      roughness: 0.95,
      metalness: 0.0,
    });
    const curbCapMat = new THREE.MeshStandardMaterial({
      map: curbTex,
      bumpMap: curbBump,
      bumpScale: 0.05,
      color: biomePal.curbCap,
      roughness: 0.93,
      metalness: 0.0,
    });

    if (level.isPortFreeRoam) {
      const quayZ = -(height * 0.5 + 1.5);
      const horizonPortMat = new THREE.MeshStandardMaterial({
        color: 0x454c56,
        roughness: 0.98,
        metalness: 0.0,
      });
      const horizonPort = new THREE.Mesh(new THREE.PlaneGeometry(1400, 720), horizonPortMat);
      horizonPort.rotation.x = -Math.PI / 2;
      horizonPort.position.set(0, -0.04, quayZ + 360);
      horizonPort.receiveShadow = true;
      this.levelGroup.add(horizonPort);

      const portW = 520;
      const portD = 320;
      const portAsphaltTex = cloneTextureRepeat(this.asphaltTex, portW / 11.5, portD / 11.5);
      const portAsphaltBump = cloneTextureRepeat(this.asphaltBumpTex, portW / 11.5, portD / 11.5);
      const asphaltMat = new THREE.MeshStandardMaterial({
        map: portAsphaltTex,
        bumpMap: portAsphaltBump,
        bumpScale: 0.11,
        roughness: this.currentTheme.asphaltRoughness ?? 0.97,
        metalness: 0.0,
      });
      const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(portW, portD), asphaltMat);
      asphalt.rotation.x = -Math.PI / 2;
      asphalt.position.set(0, 0.01, quayZ + portD * 0.5);
      asphalt.receiveShadow = true;
      this.levelGroup.add(asphalt);

      this._buildFreeRoamPortDetails(level, biomePal);
    } else if (level.isFreeRoam) {
      const horizonRoadMat = new THREE.MeshStandardMaterial({
        color: 0x383c44,
        roughness: 0.98,
        metalness: 0.0,
      });
      const horizonRoad = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), horizonRoadMat);
      horizonRoad.rotation.x = -Math.PI / 2;
      horizonRoad.position.y = -0.04;
      horizonRoad.receiveShadow = true;
      this.levelGroup.add(horizonRoad);

      const citySpan = 520;
      const cityAsphaltTex = cloneTextureRepeat(this.asphaltTex, citySpan / 11.5, citySpan / 11.5);
      const cityAsphaltBump = cloneTextureRepeat(this.asphaltBumpTex, citySpan / 11.5, citySpan / 11.5);
      const asphaltMat = new THREE.MeshStandardMaterial({
        map: cityAsphaltTex,
        bumpMap: cityAsphaltBump,
        bumpScale: 0.11,
        roughness: this.currentTheme.asphaltRoughness ?? 0.97,
        metalness: 0.0,
      });
      const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(citySpan, citySpan), asphaltMat);
      asphalt.rotation.x = -Math.PI / 2;
      asphalt.position.y = 0.01;
      asphalt.receiveShadow = true;
      this.levelGroup.add(asphalt);

      this._buildFreeRoamCityDetails(level, biomePal);
    } else {
      const surroundSpan = 560;
      let surroundMat;
      if (biomeId === 'suburb' || biomeId === 'rural') {
        const gTex = cloneTextureRepeat(this.grassTex, surroundSpan / 9.5, surroundSpan / 9.5);
        const gBump = cloneTextureRepeat(this.grassBumpTex, surroundSpan / 9.5, surroundSpan / 9.5);
        surroundMat = new THREE.MeshStandardMaterial({
          map: gTex,
          bumpMap: gBump,
          bumpScale: 0.065,
          color: biomePal.surround,
          roughness: 0.97,
          metalness: 0.0,
        });
      } else if (biomeId === 'coastal') {
        const sandBump = cloneTextureRepeat(this.pouredConcreteBumpTex, surroundSpan / 8.0, surroundSpan / 8.0);
        surroundMat = new THREE.MeshStandardMaterial({
          bumpMap: sandBump,
          bumpScale: 0.045,
          color: biomePal.surround,
          roughness: 0.97,
          metalness: 0.0,
        });
      } else {
        surroundMat = new THREE.MeshStandardMaterial({
          color: biomePal.surround,
          roughness: 0.96,
          metalness: 0.0,
        });
      }
      const surround = new THREE.Mesh(new THREE.PlaneGeometry(surroundSpan, surroundSpan), surroundMat);
      surround.rotation.x = -Math.PI / 2;
      surround.position.y = -0.18;
      surround.receiveShadow = true;
      this.levelGroup.add(surround);

      let sidewalkMat;
      if (biomeId === 'city' || biomeId === 'suburb') {
        const swTex = cloneTextureRepeat(this.concreteTex, (width + 4.6) / 6.0, (height + 4.6) / 6.0);
        const swBump = cloneTextureRepeat(this.concreteBumpTex, (width + 4.6) / 6.0, (height + 4.6) / 6.0);
        sidewalkMat = new THREE.MeshStandardMaterial({
          map: swTex,
          bumpMap: swBump,
          bumpScale: 0.065,
          color: biomePal.sidewalk,
          roughness: 0.96,
          metalness: 0.0,
        });
      } else if (biomeId === 'industrial') {
        const indTex = cloneTextureRepeat(this.pouredConcreteTex, (width + 4.6) / 10.0, (height + 4.6) / 10.0);
        const indBump = cloneTextureRepeat(this.pouredConcreteBumpTex, (width + 4.6) / 10.0, (height + 4.6) / 10.0);
        sidewalkMat = new THREE.MeshStandardMaterial({
          map: indTex,
          bumpMap: indBump,
          bumpScale: 0.07,
          color: biomePal.sidewalk,
          roughness: 0.96,
          metalness: 0.0,
        });
      } else if (biomeId === 'rural') {
        const dirTex = cloneTextureRepeat(this.dirtTex, (width + 4.6) / 9.5, (height + 4.6) / 9.5);
        const dirBump = cloneTextureRepeat(this.dirtBumpTex, (width + 4.6) / 9.5, (height + 4.6) / 9.5);
        sidewalkMat = new THREE.MeshStandardMaterial({
          map: dirTex,
          bumpMap: dirBump,
          bumpScale: 0.085,
          color: 0xe6dac4,
          roughness: 0.98,
          metalness: 0.0,
        });
      } else {
        const rawBump = cloneTextureRepeat(this.pouredConcreteBumpTex, (width + 4.6) / 8.0, (height + 4.6) / 8.0);
        sidewalkMat = new THREE.MeshStandardMaterial({
          bumpMap: rawBump,
          bumpScale: 0.055,
          color: biomePal.sidewalk,
          roughness: 0.97,
          metalness: 0.0,
        });
      }
      const sidewalk = new THREE.Mesh(new THREE.BoxGeometry(width + 4.6, 0.28, height + 4.6), sidewalkMat);
      sidewalk.position.y = -0.15;
      sidewalk.receiveShadow = true;
      this.levelGroup.add(sidewalk);

      if (biomeId === 'rural') {
        const dirtLotTex = cloneTextureRepeat(this.dirtTex, width / 9.5, height / 9.5);
        const dirtLotBump = cloneTextureRepeat(this.dirtBumpTex, width / 9.5, height / 9.5);
        const dirtDeckMat = new THREE.MeshStandardMaterial({
          map: dirtLotTex,
          bumpMap: dirtLotBump,
          bumpScale: 0.095,
          color: 0xccb89a,
          roughness: 0.98,
          metalness: 0.0,
        });
        const dirtDeck = new THREE.Mesh(new THREE.PlaneGeometry(width, height), dirtDeckMat);
        dirtDeck.rotation.x = -Math.PI / 2;
        dirtDeck.position.y = 0.01;
        dirtDeck.receiveShadow = true;
        this.levelGroup.add(dirtDeck);
      } else if (level.surface !== 'concrete') {
        const lotAsphaltTex = cloneTextureRepeat(this.asphaltTex, width / 11.0, height / 11.0);
        const lotAsphaltBump = cloneTextureRepeat(this.asphaltBumpTex, width / 11.0, height / 11.0);
        const roadDeckMat = new THREE.MeshStandardMaterial({
          map: lotAsphaltTex,
          bumpMap: lotAsphaltBump,
          bumpScale: 0.11,
          roughness: this.currentTheme.asphaltRoughness ?? 0.97,
          metalness: 0.0,
        });
        const roadDeck = new THREE.Mesh(new THREE.PlaneGeometry(width, height), roadDeckMat);
        roadDeck.rotation.x = -Math.PI / 2;
        roadDeck.position.y = 0.01;
        roadDeck.receiveShadow = true;
        this.levelGroup.add(roadDeck);
      } else {
        const lotConcTex = cloneTextureRepeat(this.pouredConcreteTex, width / 10.0, height / 10.0);
        const lotConcBump = cloneTextureRepeat(this.pouredConcreteBumpTex, width / 10.0, height / 10.0);
        const lotDeckMat = new THREE.MeshStandardMaterial({
          map: lotConcTex,
          bumpMap: lotConcBump,
          bumpScale: 0.085,
          color: 0x67707b,
          roughness: this.currentTheme.asphaltRoughness ?? 0.96,
          metalness: 0.0,
        });
        const lotDeck = new THREE.Mesh(new THREE.PlaneGeometry(width, height), lotDeckMat);
        lotDeck.rotation.x = -Math.PI / 2;
        lotDeck.position.y = 0.01;
        lotDeck.receiveShadow = true;
        this.levelGroup.add(lotDeck);

        const wearTex = createLotConcreteWearTexture(width, height, `${level.id}_${biomeId}`, level.bays);
        const wearMat = new THREE.MeshBasicMaterial({
          map: wearTex,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        });
        const wearOverlay = new THREE.Mesh(new THREE.PlaneGeometry(width, height), wearMat);
        wearOverlay.rotation.x = -Math.PI / 2;
        wearOverlay.position.y = 0.014;
        this.levelGroup.add(wearOverlay);
      }

      const wallT = 0.6;
      const wallH = 0.48;
      const entrance = computeLotEntrance(level);
      const walls = [
        { x: 0, z: -(height * 0.5 + wallT * 0.5), w: width + wallT * 2, d: wallT },
        { x: (width * 0.5 + wallT * 0.5), z: 0, w: wallT, d: height },
      ];
      if (entrance && entrance.side === 'south') {
        const halfW = width * 0.5;
        const leftEnd = entrance.x - entrance.gateW * 0.5;
        const rightStart = entrance.x + entrance.gateW * 0.5;
        const minX = -(halfW + wallT);
        const maxX = halfW + wallT;
        if (leftEnd - minX > 0.4) {
          walls.push({ x: (minX + leftEnd) * 0.5, z: height * 0.5 + wallT * 0.5, w: leftEnd - minX, d: wallT });
        }
        if (maxX - rightStart > 0.4) {
          walls.push({ x: (rightStart + maxX) * 0.5, z: height * 0.5 + wallT * 0.5, w: maxX - rightStart, d: wallT });
        }
        walls.push({ x: -(width * 0.5 + wallT * 0.5), z: 0, w: wallT, d: height });
      } else if (entrance && entrance.side === 'west') {
        const halfH = height * 0.5;
        const topEnd = entrance.z - entrance.gateW * 0.5;
        const botStart = entrance.z + entrance.gateW * 0.5;
        if (topEnd - (-halfH) > 0.4) {
          walls.push({ x: -(width * 0.5 + wallT * 0.5), z: (-halfH + topEnd) * 0.5, w: wallT, d: topEnd - (-halfH) });
        }
        if (halfH - botStart > 0.4) {
          walls.push({ x: -(width * 0.5 + wallT * 0.5), z: (botStart + halfH) * 0.5, w: wallT, d: halfH - botStart });
        }
        walls.push({ x: 0, z: height * 0.5 + wallT * 0.5, w: width + wallT * 2, d: wallT });
      } else {
        walls.push(
          { x: 0, z: (height * 0.5 + wallT * 0.5), w: width + wallT * 2, d: wallT },
          { x: -(width * 0.5 + wallT * 0.5), z: 0, w: wallT, d: height }
        );
      }

      for (const wl of walls) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(wl.w, wallH, wl.d), curbMat);
        mesh.position.set(wl.x, wallH * 0.5, wl.z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.levelGroup.add(mesh);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(wl.w + 0.08, 0.09, wl.d + 0.08), curbCapMat);
        cap.position.set(wl.x, wallH + 0.045, wl.z);
        cap.castShadow = true;
        this.levelGroup.add(cap);
      }

      if (entrance) {
        let apronMat;
        if (biomeId === 'rural') {
          const dirtApronTex = cloneTextureRepeat(this.dirtTex, entrance.gateW / 9.5, 2.7 / 9.5);
          const dirtApronBump = cloneTextureRepeat(this.dirtBumpTex, entrance.gateW / 9.5, 2.7 / 9.5);
          apronMat = new THREE.MeshStandardMaterial({
            map: dirtApronTex,
            bumpMap: dirtApronBump,
            bumpScale: 0.09,
            color: 0xd6c3a4,
            roughness: 0.98,
            metalness: 0.0,
          });
        } else {
          const apronTex = cloneTextureRepeat(this.asphaltTex, entrance.gateW / 11.0, 2.7 / 11.0);
          const apronBump = cloneTextureRepeat(this.asphaltBumpTex, entrance.gateW / 11.0, 2.7 / 11.0);
          apronMat = new THREE.MeshStandardMaterial({
            map: apronTex,
            bumpMap: apronBump,
            bumpScale: 0.11,
            roughness: this.currentTheme.asphaltRoughness ?? 0.97,
            metalness: 0.0,
          });
        }
        const gateGroup = new THREE.Group();
        if (entrance.side === 'west') {
          gateGroup.position.set(-(width * 0.5 + wallT * 0.5), 0, entrance.z);
          gateGroup.rotation.y = -Math.PI / 2;
        } else {
          gateGroup.position.set(entrance.x, 0, height * 0.5 + wallT * 0.5);
        }

        const apron = new THREE.Mesh(new THREE.BoxGeometry(entrance.gateW, 0.16, 2.7), apronMat);
        apron.position.set(0, -0.072, 1.05);
        apron.receiveShadow = true;
        gateGroup.add(apron);

        const kioskMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.48, flatShading: true });
        const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.4, flatShading: true });
        const kiosk = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.24, 0.46), kioskMat);
        kiosk.position.set(entrance.gateW * 0.5 + 0.12, 0.62, 0);
        kiosk.castShadow = true;
        gateGroup.add(kiosk);

        const restPost = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.02, 0.24), postMat);
        restPost.position.set(-(entrance.gateW * 0.5 + 0.08), 0.51, 0);
        restPost.castShadow = true;
        gateGroup.add(restPost);

        const redArmMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45, flatShading: true });
        const whiteArmMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, flatShading: true });
        const armSpan = entrance.gateW - 0.1;
        const segCount = Math.max(6, Math.round(armSpan / 0.72));
        const segW = armSpan / segCount;
        for (let i = 0; i < segCount; i++) {
          const sx = -armSpan * 0.5 + segW * (i + 0.5);
          const seg = new THREE.Mesh(new THREE.BoxGeometry(segW + 0.005, 0.13, 0.08), i % 2 === 0 ? redArmMat : whiteArmMat);
          seg.position.set(sx, 0.96, 0);
          seg.castShadow = true;
          gateGroup.add(seg);
        }
        this.levelGroup.add(gateGroup);
      }
    }

    buildBiomeEnvironment(this.levelGroup, level, this.currentTheme, {
      asphaltTex: this.asphaltTex,
      asphaltBumpTex: this.asphaltBumpTex,
      concreteTex: this.concreteTex,
      concreteBumpTex: this.concreteBumpTex,
      pouredConcreteTex: this.pouredConcreteTex,
      pouredConcreteBumpTex: this.pouredConcreteBumpTex,
      grassTex: this.grassTex,
      grassBumpTex: this.grassBumpTex,
      dirtTex: this.dirtTex,
      dirtBumpTex: this.dirtBumpTex,
    });

    const lineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.92 });
    const streetTickMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9, transparent: true, opacity: 0.72 });
    const stopperMat = new THREE.MeshStandardMaterial({
      map: this.pouredConcreteTex,
      bumpMap: this.pouredConcreteBumpTex,
      bumpScale: 0.045,
      color: 0xdce2ea,
      roughness: 0.95,
      metalness: 0.0,
    });

    const baysList = level.bays || [];
    const bayMeta = baysList.map((bay) => {
      const bw = bay.width || 2.9;
      const bl = bay.length || 5.5;
      const rot = bay.rot || 0;
      const isParallel = Boolean(bay.parallel) || (bl >= 5.9 && bw <= 3.2);
      return {
        bay,
        bw,
        bl,
        rot,
        sinR: Math.sin(rot),
        cosR: Math.cos(rot),
        isParallel,
        leftNb: -1,
        leftDist: 0,
        leftStagger: 0,
        rightNb: -1,
        rightDist: 0,
        rightStagger: 0,
        backNb: -1,
        backDist: 0,
        endFrontNb: -1,
        endFrontDist: 0,
        endBackNb: -1,
        endBackDist: 0,
      };
    });

    for (let i = 0; i < bayMeta.length; i++) {
      const a = bayMeta[i];
      if (level.isFreeRoam && a.bay.parallel) continue;
      for (let j = 0; j < bayMeta.length; j++) {
        if (i === j) continue;
        const b = bayMeta[j];
        if (level.isFreeRoam && b.bay.parallel) continue;

        const dx = b.bay.x - a.bay.x;
        const dz = b.bay.z - a.bay.z;
        const localX = dx * a.cosR - dz * a.sinR;
        const localZ = dx * a.sinR + dz * a.cosR;
        const cosDiff = Math.cos(b.rot - a.rot);

        if (a.isParallel && b.isParallel && Math.abs(cosDiff) > 0.96) {
          const maxLenGap = (a.bl + b.bl) * 0.5 + 1.2;
          if (Math.abs(localX) < 0.7 && Math.abs(localZ) > 2.5 && Math.abs(localZ) <= maxLenGap) {
            if (localZ > 0 && (a.endFrontNb === -1 || localZ < a.endFrontDist)) {
              a.endFrontNb = j;
              a.endFrontDist = localZ;
            } else if (localZ < 0 && (a.endBackNb === -1 || Math.abs(localZ) < Math.abs(a.endBackDist))) {
              a.endBackNb = j;
              a.endBackDist = localZ;
            }
          }
          continue;
        }

        if (!a.isParallel && !b.isParallel) {
          if (cosDiff > 0.96) {
            const maxSideDist = (a.bw + b.bw) * 0.5 + 1.15;
            if (Math.abs(localX) > 1.4 && Math.abs(localX) <= maxSideDist && Math.abs(localZ) < a.bl * 0.65) {
              if (localX < 0 && (a.leftNb === -1 || Math.abs(localX) < Math.abs(a.leftDist))) {
                a.leftNb = j;
                a.leftDist = localX;
                a.leftStagger = localZ;
              } else if (localX > 0 && (a.rightNb === -1 || localX < a.rightDist)) {
                a.rightNb = j;
                a.rightDist = localX;
                a.rightStagger = localZ;
              }
            }
          } else if (cosDiff < -0.96) {
            const expectedBackDist = (a.bl + b.bl) * 0.5;
            if (Math.abs(localX) < 0.75 && localZ < -2.0 && Math.abs(Math.abs(localZ) - expectedBackDist) < 1.0) {
              a.backNb = j;
              a.backDist = Math.abs(localZ);
            }
          }
        }
      }
    }

    for (let i = 0; i < bayMeta.length; i++) {
      const m = bayMeta[i];
      const { bay, bw, bl, rot } = m;
      const bayGroup = new THREE.Group();
      bayGroup.position.set(bay.x, 0.02, bay.z);
      bayGroup.rotation.y = rot;

      if (level.isFreeRoam && bay.parallel) {
        const lineT = 0.11;
        const endGeo = new THREE.PlaneGeometry(bw * 0.86, lineT);
        endGeo.rotateX(-Math.PI / 2);
        const frontTick = new THREE.Mesh(endGeo, streetTickMat);
        frontTick.position.z = bl * 0.5;
        const backTick = new THREE.Mesh(endGeo, streetTickMat);
        backTick.position.z = -bl * 0.5;

        const cornerGeo = new THREE.PlaneGeometry(lineT, 0.85);
        cornerGeo.rotateX(-Math.PI / 2);
        for (const sx of [-bw * 0.43, bw * 0.43]) {
          for (const sz of [-(bl * 0.5 - 0.42), bl * 0.5 - 0.42]) {
            const cTick = new THREE.Mesh(cornerGeo, streetTickMat);
            cTick.position.set(sx, 0, sz);
            bayGroup.add(cTick);
          }
        }
        bayGroup.add(frontTick, backTick);
      } else if (m.isParallel) {
        const lineT = 0.12;
        const backZ =
          m.endBackNb !== -1
            ? m.endBackDist * 0.5
            : m.endFrontNb !== -1
              ? -m.endFrontDist * 0.5
              : -bl * 0.5;
        const frontZ =
          m.endFrontNb !== -1
            ? m.endFrontDist * 0.5
            : m.endBackNb !== -1
              ? -m.endBackDist * 0.5
              : bl * 0.5;
        const spanL = frontZ - backZ;
        const midZ = (frontZ + backZ) * 0.5;

        const sideGeo = new THREE.PlaneGeometry(lineT, spanL);
        sideGeo.rotateX(-Math.PI / 2);
        const leftL = new THREE.Mesh(sideGeo, lineMat);
        leftL.position.set(-bw * 0.5, 0, midZ);
        const rightL = new THREE.Mesh(sideGeo, lineMat);
        rightL.position.set(bw * 0.5, 0, midZ);
        bayGroup.add(leftL, rightL);

        const endGeo = new THREE.PlaneGeometry(bw + lineT, lineT);
        endGeo.rotateX(-Math.PI / 2);
        if (m.endBackNb === -1) {
          const backL = new THREE.Mesh(endGeo, lineMat);
          backL.position.z = backZ;
          bayGroup.add(backL);
        }
        const frontL = new THREE.Mesh(endGeo, lineMat);
        frontL.position.z = frontZ;
        bayGroup.add(frontL);
      } else {
        const lineT = 0.12;
        const leftX =
          m.leftNb !== -1
            ? m.leftDist * 0.5
            : m.rightNb !== -1
              ? -m.rightDist * 0.5
              : -bw * 0.5;
        const rightX =
          m.rightNb !== -1
            ? m.rightDist * 0.5
            : m.leftNb !== -1
              ? -m.leftDist * 0.5
              : bw * 0.5;

        const backZ = m.backNb !== -1 ? -m.backDist * 0.5 : -bl * 0.5;
        const frontZ = bl * 0.5;
        const sideLen = frontZ - backZ;
        const sideMidZ = (frontZ + backZ) * 0.5;

        if (m.leftNb === -1) {
          const leftGeo = new THREE.PlaneGeometry(lineT, sideLen);
          leftGeo.rotateX(-Math.PI / 2);
          const leftL = new THREE.Mesh(leftGeo, lineMat);
          leftL.position.set(leftX, 0, sideMidZ);
          bayGroup.add(leftL);
        }

        let rStartZ = backZ;
        let rEndZ = frontZ;
        if (m.rightNb !== -1 && Math.abs(m.rightStagger) > 0.25) {
          rStartZ = Math.min(backZ, m.rightStagger - bl * 0.5);
          rEndZ = Math.max(frontZ, m.rightStagger + bl * 0.5);
        }
        const rightGeo = new THREE.PlaneGeometry(lineT, rEndZ - rStartZ);
        rightGeo.rotateX(-Math.PI / 2);
        const rightL = new THREE.Mesh(rightGeo, lineMat);
        rightL.position.set(rightX, 0, (rStartZ + rEndZ) * 0.5);
        bayGroup.add(rightL);

        if (m.backNb === -1 || i < m.backNb) {
          const spanW = rightX - leftX + lineT;
          const backGeo = new THREE.PlaneGeometry(spanW, lineT);
          backGeo.rotateX(-Math.PI / 2);
          const backL = new THREE.Mesh(backGeo, lineMat);
          backL.position.set((leftX + rightX) * 0.5, 0, backZ);
          bayGroup.add(backL);
        }

        if (!bay.isTarget && bl < 5.9 && !bay.parallel) {
          const stop = new THREE.Mesh(createTaperedBox(bw * 0.62, bw * 0.54, 0.12, 0.2, 0.12), stopperMat);
          stop.position.set(0, 0.06, backZ + 0.58);
          stop.castShadow = true;
          stop.receiveShadow = true;
          bayGroup.add(stop);
        }
      }
      this.levelGroup.add(bayGroup);
    }

    if (!level.isFreeRoam) {
      const startMat = new THREE.MeshBasicMaterial({
        map: this.startTex,
        transparent: true,
        depthWrite: false,
      });
      const startW = this.isTruckMode ? 3.4 : 2.7;
      const startL = this.isTruckMode ? 6.0 : 5.1;
      const startPlane = new THREE.Mesh(new THREE.PlaneGeometry(startW, startL), startMat);
      startPlane.rotation.x = -Math.PI / 2;
      startPlane.rotation.z = level.start.heading;
      startPlane.position.set(level.start.x, 0.025, level.start.z);
      this.levelGroup.add(startPlane);
    }

    if (level.arrows) {
      const arrowMat = new THREE.MeshBasicMaterial({
        map: this.arrowTex,
        transparent: true,
        depthWrite: false,
      });
      for (const ar of level.arrows) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.5), arrowMat);
        m.rotation.x = -Math.PI / 2;
        m.rotation.z = ar.rot;
        m.position.set(ar.x, 0.024, ar.z);
        this.levelGroup.add(m);
      }
    }

    this.targetVisuals = null;
    this.freeRoamBayVisuals = [];
    if (level.isFreeRoam && level.freeRoamBays?.length) {
      for (const bay of level.freeRoamBays) {
        this.freeRoamBayVisuals.push(this._buildTargetBayVisuals(bay, true));
      }
    } else {
      this.targetVisuals = this._buildTargetBayVisuals(level.target, false);
    }

    const islandCurbMat = new THREE.MeshStandardMaterial({
      map: curbTex,
      bumpMap: curbBump,
      bumpScale: 0.05,
      color: biomePal.curb,
      roughness: 0.95,
      metalness: 0.0,
    });
    const islGrassTex = cloneTextureRepeat(this.grassTex, 1.2, 0.8);
    const islGrassBump = cloneTextureRepeat(this.grassBumpTex, 1.2, 0.8);
    const soilMat = new THREE.MeshStandardMaterial({
      map: islGrassTex,
      bumpMap: islGrassBump,
      bumpScale: 0.06,
      color: biomePal.turf,
      roughness: 0.97,
      metalness: 0.0,
    });
    for (let idx = 0; idx < level.islands.length; idx++) {
      const isl = level.islands[idx];
      const ig = new THREE.Group();
      ig.position.set(isl.x, 0, isl.z);
      ig.rotation.y = isl.rot || 0;

      const base = new THREE.Mesh(new THREE.BoxGeometry(isl.width, 0.28, isl.length), islandCurbMat);
      base.position.y = 0.14;
      base.castShadow = true;
      base.receiveShadow = true;
      ig.add(base);

      const turf = new THREE.Mesh(
        new THREE.BoxGeometry(Math.max(0.4, isl.width - 0.36), 0.08, Math.max(0.4, isl.length - 0.36)),
        soilMat
      );
      turf.position.y = 0.29;
      turf.receiveShadow = true;
      ig.add(turf);

      const treeCount = isl.trees || 0;
      for (let t = 0; t < treeCount; t++) {
        const tree = createTreeMesh(`${level.id}_isl_${idx}_${t}`);
        if (treeCount === 1) {
          tree.position.set(0, 0.3, 0);
        } else if (isl.width >= isl.length) {
          const span = isl.width * 0.56;
          const ox = -span * 0.5 + (span * t) / (treeCount - 1);
          const oz = (t % 2 === 0 ? 1 : -1) * Math.min(0.8, isl.length * 0.14);
          tree.position.set(ox, 0.3, oz);
        } else {
          const span = isl.length * 0.56;
          const oz = -span * 0.5 + (span * t) / (treeCount - 1);
          tree.position.set(0, 0.3, oz);
        }
        tree.scale.setScalar(0.86 + (t % 2) * 0.14);
        ig.add(tree);
      }

      this.levelGroup.add(ig);
    }

    const pilTex = cloneTextureRepeat(this.pouredConcreteTex, 0.45, 1.0);
    const pilBump = cloneTextureRepeat(this.pouredConcreteBumpTex, 0.45, 1.0);
    const concreteMat = new THREE.MeshStandardMaterial({
      map: pilTex,
      bumpMap: pilBump,
      bumpScale: 0.065,
      color: 0xbcc6d0,
      roughness: 0.96,
      metalness: 0.0,
    });
    const hazardMat = new THREE.MeshStandardMaterial({ map: this.hazardTex, roughness: 0.6 });
    for (const pil of level.pillars) {
      if (pil.isCraneLeg) continue;
      const s = pil.size || 0.9;
      const pg = new THREE.Group();
      pg.position.set(pil.x, 0, pil.z);

      const col = new THREE.Mesh(new THREE.BoxGeometry(s, 3.6, s), concreteMat);
      col.position.y = 1.8;
      col.castShadow = true;
      col.receiveShadow = true;
      pg.add(col);

      const band = new THREE.Mesh(new THREE.BoxGeometry(s + 0.04, 0.65, s + 0.04), hazardMat);
      band.position.y = 0.72;
      pg.add(band);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(s + 0.14, 0.16, s + 0.14), curbCapMat);
      cap.position.y = 3.64;
      pg.add(cap);

      this.levelGroup.add(pg);
    }

    const lampEntrance = !level.isFreeRoam ? computeLotEntrance(level) : null;
    const halfLotW = width * 0.5;
    const halfLotH = height * 0.5;
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.55, flatShading: true });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff7d6,
      emissive: 0xffe4a0,
      emissiveIntensity: this.currentTheme.lampGlow ?? 0.85,
    });
    for (const lp of level.lamps || []) {
      if (lampEntrance) {
        if (
          lampEntrance.side === 'south' &&
          Math.abs(lp.z - halfLotH) < 2.4 &&
          Math.abs(lp.x - lampEntrance.x) < lampEntrance.gateW * 0.5 + 1.1
        ) {
          continue;
        }
        if (
          lampEntrance.side === 'west' &&
          Math.abs(lp.x + halfLotW) < 2.4 &&
          Math.abs(lp.z - lampEntrance.z) < lampEntrance.gateW * 0.5 + 1.1
        ) {
          continue;
        }
      }
      const lg = new THREE.Group();
      lg.position.set(lp.x, 0, lp.z);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.45, 6), concreteMat);
      base.position.y = 0.22;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.09, 4.4, 6), poleMat);
      pole.position.y = 2.4;
      pole.castShadow = true;
      const head = new THREE.Mesh(createTaperedBox(0.62, 0.48, 0.14, 0.36, 0.24), poleMat);
      head.position.set(0, 4.62, 0);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.24), bulbMat);
      bulb.position.set(0, 4.53, 0);

      lg.add(base, pole, head, bulb);
      this.levelGroup.add(lg);
    }

    for (const pc of level.parkedCars) {
      const carObj =
        pc.type === 'trailer'
          ? createBoxTrailerMesh({
              color: 0xe2e8f0,
              stripeColor: pc.color,
              glassTex: this.glassTex,
              frontFasciaTex: this.frontFasciaTex,
              rearFasciaTex: this.rearFasciaTex,
              isPlayer: false,
            })
          : createVehicleMesh({
              type: pc.type,
              color: pc.color,
              glassTex: this.glassTex,
              frontFasciaTex: this.frontFasciaTex,
              rearFasciaTex: this.rearFasciaTex,
              isPlayer: false,
              reflectionSeed: `${level.id}_${pc.x.toFixed(1)}_${pc.z.toFixed(1)}_${pc.type}_${pc.color}`,
            });
      carObj.group.position.set(pc.x, 0, pc.z);
      carObj.group.rotation.y = pc.rot;
      if (pc.ownerTag) {
        const isTr = pc.type === 'trailer';
        const tag = createOwnerTagSprite(pc.ownerTag, isTr);
        tag.position.set(0, isTr ? 4.45 : 2.65, 0);
        carObj.group.add(tag);
      }
      this.levelGroup.add(carObj.group);
    }

    const coneOrange = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55, flatShading: true });
    const coneWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4, flatShading: true });
    const coneBaseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, flatShading: true });
    for (const c of level.cones || []) {
      const cg = new THREE.Group();
      cg.position.set(c.x, 0, c.z);

      const base = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.11, 0.84), coneBaseMat);
      base.position.y = 0.055;
      base.castShadow = true;
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.24, 10), coneOrange);
      body.position.y = 0.68;
      body.castShadow = true;
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.235, 0.26, 10), coneWhite);
      stripe.position.y = 0.82;

      cg.add(base, body, stripe);
      this.levelGroup.add(cg);
      this.coneMeshes.push(cg);
    }

    this.camFocus.set(level.start.x, 0.5, level.start.z);
    this.targetCamYaw = level.start.heading + Math.PI + 0.42;
    this.camYaw = this.targetCamYaw;
    this.targetCamPitch = this.isTruckMode ? 0.50 : 0.48;
    this.camPitch = this.targetCamPitch;
    this.targetCamDist = this.isTruckMode ? 48.0 : 34.0;
    this.camDist = this.targetCamDist;
  }

  _buildFreeRoamPortDetails(level, _biomePal) {
    const isNight = Boolean(this.currentTheme?.isNight);
    const halfW = level.lot.width * 0.5;
    const halfH = level.lot.height * 0.5;

    const yellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.88 });
    const whiteLineMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9, transparent: true, opacity: 0.78 });
    const hazardMat = new THREE.MeshStandardMaterial({ map: this.hazardTex, roughness: 0.6 });
    const steelDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.55, flatShading: true });
    const steelRailMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.42, metalness: 0.68 });
    const portConcTex = cloneTextureRepeat(this.pouredConcreteTex, 3.0, 1.6);
    const portConcBump = cloneTextureRepeat(this.pouredConcreteBumpTex, 3.0, 1.6);
    const concreteMat = new THREE.MeshStandardMaterial({
      map: portConcTex,
      bumpMap: portConcBump,
      bumpScale: 0.08,
      color: 0xaab4c0,
      roughness: 0.96,
      metalness: 0.0,
    });
    const portApronTex = cloneTextureRepeat(this.pouredConcreteTex, 3.4, 1.4);
    const portApronBump = cloneTextureRepeat(this.pouredConcreteBumpTex, 3.4, 1.4);
    const apronMat = new THREE.MeshStandardMaterial({
      map: portApronTex,
      bumpMap: portApronBump,
      bumpScale: 0.085,
      color: 0x8792a0,
      roughness: 0.96,
      metalness: 0.0,
    });
    const dockDoorMat = new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.58, metalness: 0.25 });
    const greenLightMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.4 });
    const redLightMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.4 });

    for (const wx of [-32, 32]) {
      const apron = new THREE.Mesh(new THREE.PlaneGeometry(38, 15.2), apronMat);
      apron.rotation.x = -Math.PI / 2;
      apron.position.set(wx, 0.015, 8.4);
      apron.receiveShadow = true;
      this.levelGroup.add(apron);

      const wearTex = createLotConcreteWearTexture(38, 15.2, `port_wh_apron_${wx}`);
      const wear = new THREE.Mesh(
        new THREE.PlaneGeometry(38, 15.2),
        new THREE.MeshBasicMaterial({ map: wearTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })
      );
      wear.rotation.x = -Math.PI / 2;
      wear.position.set(wx, 0.018, 8.4);
      this.levelGroup.add(wear);
    }

    const quayApronW = level.lot.width + 6;
    const quayApron = new THREE.Mesh(new THREE.PlaneGeometry(quayApronW, 13.5), apronMat);
    quayApron.rotation.x = -Math.PI / 2;
    quayApron.position.set(0, 0.015, -46.8);
    quayApron.receiveShadow = true;
    this.levelGroup.add(quayApron);

    const quayWearTex = createLotConcreteWearTexture(quayApronW, 13.5, 'port_quay_apron');
    const quayWear = new THREE.Mesh(
      new THREE.PlaneGeometry(quayApronW, 13.5),
      new THREE.MeshBasicMaterial({ map: quayWearTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })
    );
    quayWear.rotation.x = -Math.PI / 2;
    quayWear.position.set(0, 0.018, -46.8);
    this.levelGroup.add(quayWear);

    const quayStripe = new THREE.Mesh(new THREE.PlaneGeometry(level.lot.width + 4, 0.65), hazardMat);
    quayStripe.rotation.x = -Math.PI / 2;
    quayStripe.position.set(0, 0.024, -(halfH + 0.35));
    this.levelGroup.add(quayStripe);

    for (const rz of [-53.1, -41.8]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(level.lot.width + 8, 0.12, 0.24), steelRailMat);
      rail.position.set(0, 0.06, rz);
      this.levelGroup.add(rail);
    }

    const addYellowLine = (x1, z1, x2, z2, dbl = true) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 1) return;
      const cx = (x1 + x2) * 0.5;
      const cz = (z1 + z2) * 0.5;
      const ang = Math.atan2(x2 - x1, z2 - z1);
      const nx = Math.cos(ang);
      const nz = -Math.sin(ang);
      const geo = new THREE.PlaneGeometry(0.14, len);
      geo.rotateX(-Math.PI / 2);
      const offs = dbl ? [-0.18, 0.18] : [0];
      for (const s of offs) {
        const line = new THREE.Mesh(geo, yellowMat);
        line.position.set(cx + nx * s, 0.022, cz + nz * s);
        line.rotation.y = ang;
        this.levelGroup.add(line);
      }
    };

    addYellowLine(0,  51.8, 0,  43.2, true);
    addYellowLine(0,  33.8, 0,  -0.5, true);
    addYellowLine(0, -10.5, 0, -32.2, true);

    addYellowLine(-51.5, -5.5,  -8.0, -5.5, true);
    addYellowLine(  8.0, -5.5,  48.8, -5.5, true);

    addYellowLine(-51.5, -36.8, -8.0, -36.8, false);
    addYellowLine(  8.0, -36.8, 48.8, -36.8, false);

    addYellowLine(-51.5, 38.5,  -8.0, 38.5, false);
    addYellowLine(  8.0, 38.5,  48.8, 38.5, false);

    addYellowLine(-57.0, -32.2, -57.0, -10.5, false);
    addYellowLine(-57.0,  -0.5, -57.0,  33.8, false);
    addYellowLine( 53.6, -32.2,  53.6, -10.5, false);
    addYellowLine( 53.6,  -0.5,  53.6,  33.8, false);

    const stopBarGeo = new THREE.PlaneGeometry(5.2, 0.34);
    stopBarGeo.rotateX(-Math.PI / 2);
    for (const sb of [
      { x:  3.2, z:  43.2, rot: 0 },
      { x: -3.2, z:  33.8, rot: 0 },
      { x:  3.2, z:  -0.5, rot: 0 },
      { x: -3.2, z: -10.5, rot: 0 },
      { x: -8.0, z:  -2.8, rot: Math.PI / 2 },
      { x:  8.0, z:  -8.2, rot: Math.PI / 2 },
    ]) {
      const bar = new THREE.Mesh(stopBarGeo, whiteLineMat);
      bar.position.set(sb.x, 0.023, sb.z);
      bar.rotation.y = sb.rot;
      this.levelGroup.add(bar);
    }

    const divGeo = new THREE.PlaneGeometry(0.14, 13.5);
    divGeo.rotateX(-Math.PI / 2);
    for (const wx of [-32, 32]) {
      for (let d = 0; d <= 5; d++) {
        const lx = wx - 15.0 + d * 6.0;
        const m = new THREE.Mesh(divGeo, whiteLineMat);
        m.position.set(lx, 0.022, 9.0);
        this.levelGroup.add(m);
      }
    }

    for (const cr of level.stsCranes || []) {
      const cg = new THREE.Group();
      const cranePaint = new THREE.MeshStandardMaterial({ color: cr.color, roughness: 0.48, metalness: 0.35, flatShading: true });
      const midZ = (cr.railNorthZ + cr.railSouthZ) * 0.5;
      const spanZ = Math.abs(cr.railSouthZ - cr.railNorthZ);
      const halfSpanX = cr.legSpanX * 0.5;
      const portalH = 12.2;
      const topH = 22.5;

      for (const sx of [-halfSpanX, halfSpanX]) {
        for (const sz of [cr.railNorthZ, cr.railSouthZ]) {
          const bogie = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.4, 1.5), hazardMat);
          bogie.position.set(cr.x + sx, 0.7, sz);
          bogie.castShadow = true;
          cg.add(bogie);

          const leg = new THREE.Mesh(new THREE.BoxGeometry(1.15, topH - 1.4, 1.15), cranePaint);
          leg.position.set(cr.x + sx, 1.4 + (topH - 1.4) * 0.5, sz);
          leg.castShadow = true;
          cg.add(leg);
        }
        const sideBeam = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.3, spanZ + 1.2), cranePaint);
        sideBeam.position.set(cr.x + sx, portalH, midZ);
        sideBeam.castShadow = true;
        cg.add(sideBeam);
      }

      for (const sz of [cr.railNorthZ, cr.railSouthZ]) {
        const cross = new THREE.Mesh(new THREE.BoxGeometry(cr.legSpanX + 1.4, 1.5, 1.2), cranePaint);
        cross.position.set(cr.x, portalH, sz);
        cross.castShadow = true;
        cg.add(cross);
      }

      for (const sz of [cr.railNorthZ, cr.railSouthZ]) {
        const topCross = new THREE.Mesh(new THREE.BoxGeometry(cr.legSpanX + 1.4, 1.35, 1.1), cranePaint);
        topCross.position.set(cr.x, topH, sz);
        topCross.castShadow = true;
        cg.add(topCross);
      }
      for (const sx of [-halfSpanX, halfSpanX]) {
        const topSide = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.35, spanZ + 1.2), cranePaint);
        topSide.position.set(cr.x + sx, topH, midZ);
        topSide.castShadow = true;
        cg.add(topSide);
      }

      const boomLen = 46.0;
      const boomCenterZ = midZ - 11.5;
      for (const bxOff of [-1.75, 1.75]) {
        const girder = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.2, boomLen), cranePaint);
        girder.position.set(cr.x + bxOff, topH - 1.1, boomCenterZ);
        girder.castShadow = true;
        cg.add(girder);
      }
      for (const tieZ of [boomCenterZ - 21.5, boomCenterZ - 10.5, boomCenterZ + 10.5, boomCenterZ + 21.5]) {
        const tie = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.7, 0.65), cranePaint);
        tie.position.set(cr.x, topH - 0.85, tieZ);
        cg.add(tie);
      }

      const apexY = topH + 9.2;
      const apexBar = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.0, 1.1), cranePaint);
      apexBar.position.set(cr.x, apexY, midZ);
      apexBar.castShadow = true;
      cg.add(apexBar);

      const addStayBeam = (x1, y1, z1, x2, y2, z2, r, mat) => {
        const p1 = new THREE.Vector3(x1, y1, z1);
        const p2 = new THREE.Vector3(x2, y2, z2);
        const dist = p1.distanceTo(p2);
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, dist, 6), mat);
        mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.clone().sub(p1).normalize());
        mesh.castShadow = true;
        cg.add(mesh);
      };
      for (const sx of [-1.95, 1.95]) {
        addStayBeam(cr.x + sx, topH, cr.railNorthZ, cr.x + sx, apexY, midZ, 0.34, cranePaint);
        addStayBeam(cr.x + sx, topH, cr.railSouthZ, cr.x + sx, apexY, midZ, 0.34, cranePaint);
        addStayBeam(cr.x + sx, apexY, midZ, cr.x + sx, topH - 0.6, boomCenterZ - boomLen * 0.46, 0.11, steelDarkMat);
        addStayBeam(cr.x + sx, apexY, midZ, cr.x + sx, topH - 0.6, boomCenterZ - boomLen * 0.2, 0.1, steelDarkMat);
        addStayBeam(cr.x + sx, apexY, midZ, cr.x + sx, topH - 0.6, boomCenterZ + boomLen * 0.46, 0.11, steelDarkMat);
      }

      const machHouse = new THREE.Mesh(
        new THREE.BoxGeometry(4.4, 2.4, 5.2),
        new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.62, flatShading: true })
      );
      machHouse.position.set(cr.x, topH + 1.3, cr.railSouthZ + 1.6);
      machHouse.castShadow = true;
      cg.add(machHouse);

      const trolley = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.15, 2.4), steelDarkMat);
      trolley.position.set(cr.x, topH - 2.2, -47.2);
      const spreader = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.42, 2.3), hazardMat);
      spreader.position.set(cr.x, 10.6, -47.2);
      for (const cxOff of [-3.0, 3.0]) {
        const cableLen = topH - 2.4 - 10.6;
        const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, cableLen, 5), steelDarkMat);
        cable.position.set(cr.x + cxOff, 10.6 + cableLen * 0.5, -47.2);
        cg.add(cable);
      }
      cg.add(trolley, spreader);

      this.levelGroup.add(cg);
    }

    const roofMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.84, flatShading: true });
    const hvacMat = new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.65, flatShading: true });
    const skylightMat = new THREE.MeshStandardMaterial({
      color: isNight ? 0xfef08a : 0x93c5fd,
      emissive: isNight ? 0xfde047 : 0x000000,
      emissiveIntensity: isNight ? 0.55 : 0,
      roughness: 0.25,
    });

    for (const blk of level.cityBlocks || []) {
      const bg = new THREE.Group();
      bg.position.set(blk.x, 0, blk.z);

      if (blk.kind === 'container_yard') {
        const pad = new THREE.Mesh(new THREE.BoxGeometry(blk.width, 0.22, blk.length), concreteMat);
        pad.position.y = 0.11;
        pad.castShadow = true;
        pad.receiveShadow = true;
        bg.add(pad);

        for (const bx of [-blk.width * 0.5 + 0.5, blk.width * 0.5 - 0.5]) {
          for (const bz of [-blk.length * 0.5 + 0.5, blk.length * 0.5 - 0.5]) {
            const bol = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.95, 6), hazardMat);
            bol.position.set(bx, 0.68, bz);
            bol.castShadow = true;
            bg.add(bol);
          }
        }

        for (const st of blk.stacks || []) {
          const cMat = new THREE.MeshStandardMaterial({ color: st.color, roughness: 0.62, metalness: 0.25, flatShading: true });
          for (let lv = 0; lv < st.tiers; lv++) {
            const cont = new THREE.Mesh(new THREE.BoxGeometry(7.6, 2.6, 2.55), cMat);
            cont.position.set(st.ox, 0.22 + 1.3 + lv * 2.62, st.oz);
            cont.castShadow = true;
            cont.receiveShadow = true;
            bg.add(cont);
          }
        }

        if (blk.hasRTG) {
          const rtgMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5, metalness: 0.35, flatShading: true });
          const rtgX = blk.isReefer ? 4.2 : -3.8;
          const rtgH = 11.4;
          for (const lz of [-blk.length * 0.5 + 1.1, blk.length * 0.5 - 1.1]) {
            for (const lx of [-2.4, 2.4]) {
              const leg = new THREE.Mesh(new THREE.BoxGeometry(0.65, rtgH, 0.65), rtgMat);
              leg.position.set(rtgX + lx, 0.22 + rtgH * 0.5, lz);
              leg.castShadow = true;
              bg.add(leg);
            }
            const wheelBeam = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.85, 0.95), steelDarkMat);
            wheelBeam.position.set(rtgX, 0.65, lz);
            bg.add(wheelBeam);
          }
          for (const lx of [-2.4, 2.4]) {
            const girder = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.05, blk.length - 1.6), rtgMat);
            girder.position.set(rtgX + lx, 0.22 + rtgH, 0);
            girder.castShadow = true;
            bg.add(girder);
          }
          for (const lz of [-blk.length * 0.5 + 1.1, blk.length * 0.5 - 1.1]) {
            const tie = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.95, 0.75), rtgMat);
            tie.position.set(rtgX, 0.22 + rtgH, lz);
            tie.castShadow = true;
            bg.add(tie);
          }
          const rtgCab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 2.2), steelDarkMat);
          rtgCab.position.set(rtgX, 0.22 + rtgH - 0.65, 1.4);
          bg.add(rtgCab);
        }
      } else if (blk.kind === 'warehouse') {
        const w = blk.width;
        const d = blk.length;
        const h = blk.height || 8.2;
        const wallMat = new THREE.MeshStandardMaterial({ color: blk.wallColor, roughness: 0.76, flatShading: true });
        const trimMat = new THREE.MeshStandardMaterial({ color: blk.trimColor, roughness: 0.52, flatShading: true });
        const wRoofMat = new THREE.MeshStandardMaterial({ color: blk.roofColor, roughness: 0.78, flatShading: true });

        const plinth = new THREE.Mesh(new THREE.BoxGeometry(w, 0.95, d), concreteMat);
        plinth.position.y = 0.475;
        plinth.castShadow = true;
        plinth.receiveShadow = true;
        bg.add(plinth);

        const body = new THREE.Mesh(new THREE.BoxGeometry(w - 0.3, h - 0.95, d - 0.3), wallMat);
        body.position.y = 0.95 + (h - 0.95) * 0.5;
        body.castShadow = true;
        body.receiveShadow = true;
        bg.add(body);

        const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.75, d + 0.1), trimMat);
        band.position.y = h - 0.85;
        bg.add(band);

        const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.42, d + 0.8), wRoofMat);
        roof.position.y = h + 0.21;
        roof.castShadow = true;
        bg.add(roof);

        for (let sx = -w * 0.32; sx <= w * 0.32; sx += 7.5) {
          const sk = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.24, 2.2), skylightMat);
          sk.position.set(sx, h + 0.5, 0);
          bg.add(sk);
        }
        if (blk.isColdStorage) {
          for (const rx of [-11, -3.5, 3.5, 11]) {
            const unit = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.5, 3.8), hvacMat);
            unit.position.set(rx, h + 1.15, 3.6);
            unit.castShadow = true;
            bg.add(unit);
          }
        }

        const northZ = -d * 0.5;
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(w - 1.0, 0.24, 2.4), steelDarkMat);
        canopy.position.set(0, 4.9, northZ - 1.1);
        canopy.castShadow = true;
        bg.add(canopy);

        const doorCount = blk.dockDoors || 5;
        for (let i = 0; i < doorCount; i++) {
          const dx = -12.0 + i * 6.0;
          const isOpenBay = i === 2;
          const frame = new THREE.Mesh(new THREE.BoxGeometry(3.6, 3.5, 0.32), steelDarkMat);
          frame.position.set(dx, 0.95 + 1.75, northZ - 0.08);
          const door = new THREE.Mesh(
            new THREE.BoxGeometry(3.15, isOpenBay ? 0.65 : 3.15, 0.22),
            dockDoorMat
          );
          door.position.set(dx, isOpenBay ? 0.95 + 3.05 : 0.95 + 1.6, northZ - 0.14);
          if (isOpenBay) {
            const openVoid = new THREE.Mesh(new THREE.BoxGeometry(3.1, 2.7, 0.16), steelDarkMat);
            openVoid.position.set(dx, 0.95 + 1.35, northZ - 0.06);
            bg.add(openVoid);
          }
          const bumper = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.42, 0.32), hazardMat);
          bumper.position.set(dx, 0.85, northZ - 0.16);
          const statusLight = new THREE.Mesh(
            new THREE.BoxGeometry(0.28, 0.28, 0.16),
            isOpenBay ? greenLightMat : redLightMat
          );
          statusLight.position.set(dx + 2.05, 4.1, northZ - 0.2);
          bg.add(frame, door, bumper, statusLight);
        }
      }

      this.levelGroup.add(bg);
    }

    if (level.weighbridge) {
      const wb = level.weighbridge;
      const wg = new THREE.Group();
      wg.position.set(wb.x, 0, wb.z);

      const scaleDeck = new THREE.Mesh(new THREE.BoxGeometry(wb.length, 0.08, wb.width), steelRailMat);
      scaleDeck.position.y = 0.03;
      scaleDeck.receiveShadow = true;
      wg.add(scaleDeck);

      for (const sz of [-wb.width * 0.5 - 0.15, wb.width * 0.5 + 0.15]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(wb.length + 0.4, 0.16, 0.26), hazardMat);
        curb.position.set(0, 0.08, sz);
        wg.add(curb);
      }

      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.35, 2.8, 0.35), steelDarkMat);
      pylon.position.set(wb.length * 0.5 - 1.0, 1.4, wb.width * 0.5 + 1.3);
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.85, 0.22), steelDarkMat);
      board.position.set(wb.length * 0.5 - 1.0, 2.6, wb.width * 0.5 + 1.3);
      const led = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.45, 0.25), greenLightMat);
      led.position.set(wb.length * 0.5 - 1.0, 2.6, wb.width * 0.5 + 1.3);
      wg.add(pylon, board, led);

      this.levelGroup.add(wg);
    }
  }

  _buildFreeRoamCityDetails(level, biomePal) {
    const isNight = Boolean(this.currentTheme?.isNight);
    const isGolden = this.currentTheme?.id === 'golden';

    const yellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.86 });
    const cwMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9, transparent: true, opacity: 0.86 });

    const addDoubleYellow = (x1, z1, x2, z2) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 0.5) return;
      const cx = (x1 + x2) * 0.5;
      const cz = (z1 + z2) * 0.5;
      const ang = Math.atan2(x2 - x1, z2 - z1);
      const nx = Math.cos(ang);
      const nz = -Math.sin(ang);
      const geo = new THREE.PlaneGeometry(0.13, len);
      geo.rotateX(-Math.PI / 2);
      for (const side of [-0.16, 0.16]) {
        const line = new THREE.Mesh(geo, yellowMat);
        line.position.set(cx + nx * side, 0.022, cz + nz * side);
        line.rotation.y = ang;
        this.levelGroup.add(line);
      }
    };

    for (const ax of [-54, 0, 54]) {
      addDoubleYellow(ax, -32.4, ax, -9.6);
      addDoubleYellow(ax,   9.6, ax, 32.4);
    }
    for (const sz of [-42, 0, 42]) {
      addDoubleYellow(-44.4, sz, -10.6, sz);
      addDoubleYellow( 10.6, sz,  44.4, sz);
    }

    const stripeGeo = new THREE.PlaneGeometry(0.46, 2.3);
    stripeGeo.rotateX(-Math.PI / 2);
    for (const cw of level.crosswalks || []) {
      const cwW = cw.width || 11.6;
      const cg = new THREE.Group();
      cg.position.set(cw.x, 0.023, cw.z);
      cg.rotation.y = cw.rot || 0;
      const n = Math.max(7, Math.round(cwW / 1.15));
      for (let i = 0; i < n; i++) {
        const ox = -cwW * 0.46 + (cwW * 0.92 * i) / Math.max(1, n - 1);
        const s = new THREE.Mesh(stripeGeo, cwMat);
        s.position.x = ox;
        cg.add(s);
      }
      if (cw.stopBarOffset) {
        const barW = cwW * 0.46;
        const barGeo = new THREE.PlaneGeometry(barW, 0.34);
        barGeo.rotateX(-Math.PI / 2);
        const bar = new THREE.Mesh(barGeo, cwMat);
        const laneOff = cwW * 0.25;
        bar.position.set(cw.stopBarOffset > 0 ? laneOff : -laneOff, 0, cw.stopBarOffset);
        cg.add(bar);
      }
      this.levelGroup.add(cg);
    }

    const sigPoleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.6, flatShading: true });
    const sigBoxMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6, flatShading: true });
    const redGlow = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.2 });
    const ambGlow = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.5 });
    const grnGlow = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.2 });

    for (let si = 0; si < (level.trafficLights || []).length; si++) {
      const tl = level.trafficLights[si];
      const tg = new THREE.Group();
      tg.position.set(tl.x, 0.24, tl.z);
      tg.rotation.y = tl.rot || 0;

      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 5.4, 6), sigPoleMat);
      mast.position.y = 2.7;
      mast.castShadow = true;
      tg.add(mast);

      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.8, 6), sigPoleMat);
      arm.rotation.z = Math.PI / 2;
      arm.position.set(1.9, 5.15, 0);
      arm.castShadow = true;
      tg.add(arm);

      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.08, 0.36), sigBoxMat);
      housing.position.set(2.9, 4.9, 0);
      housing.castShadow = true;
      tg.add(housing);

      const nsGreen = si % 2 === 0;
      const lensGeo = new THREE.BoxGeometry(0.24, 0.22, 0.39);
      const lTop = new THREE.Mesh(lensGeo, nsGreen ? ambGlow : redGlow);
      lTop.position.set(2.9, 5.2, 0);
      const lMid = new THREE.Mesh(lensGeo, ambGlow);
      lMid.position.set(2.9, 4.9, 0);
      const lBot = new THREE.Mesh(lensGeo, nsGreen ? grnGlow : ambGlow);
      lBot.position.set(2.9, 4.6, 0);
      tg.add(lTop, lMid, lBot);

      this.levelGroup.add(tg);
    }

    const baseSwTex = createSidewalkTexture();
    const baseFacadeTex = createUrbanFacadeTexture(isNight, isGolden);
    const curbRimMat = new THREE.MeshStandardMaterial({ color: 0x9aa5b4, roughness: 0.84, flatShading: true });
    const cityParkGrassTex = cloneTextureRepeat(this.grassTex, 3.2, 2.4);
    const cityParkGrassBump = cloneTextureRepeat(this.grassBumpTex, 3.2, 2.4);
    const parkMat = new THREE.MeshStandardMaterial({
      map: cityParkGrassTex,
      bumpMap: cityParkGrassBump,
      bumpScale: 0.06,
      color: biomePal.turf,
      roughness: 0.97,
      metalness: 0.0,
    });
    const stonePathMat = new THREE.MeshStandardMaterial({ color: 0xd8d5cd, roughness: 0.86, flatShading: true });
    const fountainStoneMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.78, flatShading: true });
    const waterMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.18, metalness: 0.1 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.84, flatShading: true });
    const hvacMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.72, flatShading: true });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.82, flatShading: true });
    const metalDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.5, flatShading: true });
    const storefrontMat = new THREE.MeshStandardMaterial({
      color: isNight ? 0xfef08a : 0x243042,
      emissive: isNight ? 0xfde047 : 0x000000,
      emissiveIntensity: isNight ? 0.55 : 0,
      roughness: 0.22,
    });
    const hydrantMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45, flatShading: true });
    const planterMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85, flatShading: true });
    const patioMat = new THREE.MeshStandardMaterial({ color: 0xd6b89c, roughness: 0.86, flatShading: true });
    const glassShelterMat = new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.45,
      roughness: 0.15,
    });

    for (let bi = 0; bi < (level.cityBlocks || []).length; bi++) {
      const blk = level.cityBlocks[bi];
      const bg = new THREE.Group();
      bg.position.set(blk.x, 0, blk.z);

      const slabTex = cloneTextureRepeat(baseSwTex, Math.max(1, blk.width / 7.0), Math.max(1, blk.length / 7.0));
      const slabBump = cloneTextureRepeat(this.concreteBumpTex, Math.max(1, blk.width / 7.0), Math.max(1, blk.length / 7.0));
      const slabMat = new THREE.MeshStandardMaterial({
        map: slabTex,
        bumpMap: slabBump,
        bumpScale: 0.06,
        color: 0xe6ebf0,
        roughness: 0.95,
        metalness: 0.0,
      });

      const slab = new THREE.Mesh(new THREE.BoxGeometry(blk.width, 0.24, blk.length), slabMat);
      slab.position.y = 0.12;
      slab.castShadow = true;
      slab.receiveShadow = true;
      bg.add(slab);

      const curbRim = new THREE.Mesh(new THREE.BoxGeometry(blk.width + 0.18, 0.12, blk.length + 0.18), curbRimMat);
      curbRim.position.y = 0.06;
      curbRim.receiveShadow = true;
      bg.add(curbRim);

      if (blk.isPlanter || blk.isPlanterStrip) {
        const padX = blk.width > 5 ? 1.4 : 0.8;
        const padZ = blk.length > 5 ? 1.4 : 0.85;
        const bed = new THREE.Mesh(
          new THREE.BoxGeometry(Math.max(0.8, blk.width - padX), 0.12, Math.max(0.8, blk.length - padZ)),
          parkMat
        );
        bed.position.y = 0.28;
        bed.receiveShadow = true;
        bg.add(bed);
      }

      if (blk.parkingBooth) {
        const pb = blk.parkingBooth;
        const boothBase = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.0, 1.75), hvacMat);
        boothBase.position.set(pb.ox, 0.24 + 0.5, pb.oz);
        boothBase.castShadow = true;
        const boothGlass = new THREE.Mesh(new THREE.BoxGeometry(1.62, 1.15, 1.62), storefrontMat);
        boothGlass.position.set(pb.ox, 0.24 + 1.55, pb.oz);
        const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.22, 2.15), metalDarkMat);
        boothRoof.position.set(pb.ox, 0.24 + 2.22, pb.oz);
        boothRoof.castShadow = true;
        bg.add(boothBase, boothGlass, boothRoof);
      }

      if (blk.parkRect) {
        const pr = blk.parkRect;
        const lawn = new THREE.Mesh(new THREE.BoxGeometry(pr.w, 0.06, pr.d), parkMat);
        lawn.position.set(pr.ox, 0.27, pr.oz);
        lawn.receiveShadow = true;
        bg.add(lawn);

        const pathX = new THREE.Mesh(new THREE.BoxGeometry(pr.w + 0.4, 0.025, 2.2), stonePathMat);
        pathX.position.set(pr.ox, 0.305, pr.oz);
        pathX.receiveShadow = true;
        const pathZ = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.025, pr.d + 0.4), stonePathMat);
        pathZ.position.set(pr.ox, 0.305, pr.oz);
        pathZ.receiveShadow = true;
        bg.add(pathX, pathZ);

        if (pr.hasFountain) {
          const plaza = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.2, 0.05, 16), stonePathMat);
          plaza.position.set(pr.ox, 0.31, pr.oz);
          plaza.receiveShadow = true;
          const basinRim = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.9, 0.46, 12), fountainStoneMat);
          basinRim.position.set(pr.ox, 0.55, pr.oz);
          basinRim.castShadow = true;
          const waterPool = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.52, 0.4, 12), waterMat);
          waterPool.position.set(pr.ox, 0.59, pr.oz);
          const centerPed = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 1.25, 8), fountainStoneMat);
          centerPed.position.set(pr.ox, 0.96, pr.oz);
          centerPed.castShadow = true;
          const upperBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.45, 0.22, 10), fountainStoneMat);
          upperBowl.position.set(pr.ox, 1.48, pr.oz);
          upperBowl.castShadow = true;
          const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.55, 8), waterMat);
          spout.position.set(pr.ox, 1.78, pr.oz);
          bg.add(plaza, basinRim, waterPool, centerPed, upperBowl, spout);
        }
      }

      if (blk.cafePatio) {
        const cp = blk.cafePatio;
        const pad = new THREE.Mesh(new THREE.BoxGeometry(cp.w, 0.04, cp.d), patioMat);
        pad.position.set(cp.ox, 0.26, cp.oz);
        pad.receiveShadow = true;
        bg.add(pad);

        const umbColors = [0xdc2626, 0x0ea5e9, 0xf59e0b];
        const tables = [
          { dx: -1.0, dz: -1.4 },
          { dx:  0.9, dz: -0.2 },
          { dx: -0.8, dz:  1.4 },
        ];
        for (let ui = 0; ui < tables.length; ui++) {
          const tb = tables[ui];
          const tx = cp.ox + tb.dx;
          const tz = cp.oz + tb.dz;
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.05, 6), metalDarkMat);
          post.position.set(tx, 0.26 + 1.02, tz);
          const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.07, 8), fountainStoneMat);
          tableTop.position.set(tx, 0.26 + 0.78, tz);
          tableTop.castShadow = true;
          const umbMat = new THREE.MeshStandardMaterial({ color: umbColors[ui % umbColors.length], roughness: 0.65, flatShading: true });
          const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.02, 0.45, 7), umbMat);
          canopy.position.set(tx, 0.26 + 2.15, tz);
          canopy.castShadow = true;
          bg.add(post, tableTop, canopy);
        }
      }

      if (blk.loadingDock) {
        const ld = blk.loadingDock;
        const dockPlatform = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.92, ld.length), hvacMat);
        dockPlatform.position.set(ld.ox, 0.24 + 0.46, ld.oz);
        dockPlatform.castShadow = true;
        dockPlatform.receiveShadow = true;
        bg.add(dockPlatform);

        const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.22, ld.length + 0.4), metalDarkMat);
        canopy.position.set(ld.ox + 0.45, 0.24 + 4.35, ld.oz);
        canopy.castShadow = true;
        bg.add(canopy);

        const doorMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.6, metalness: 0.25 });
        const hazardMat = new THREE.MeshStandardMaterial({ map: this.hazardTex, roughness: 0.6 });
        const doorOffsets = ld.doors === 3 ? [-5.6, 0.0, 5.6] : [-3.2, 3.2];
        for (const dz of doorOffsets) {
          const frame = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.4, 3.6), metalDarkMat);
          frame.position.set(ld.ox - 0.35, 0.24 + 2.5, ld.oz + dz);
          const door = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.1, 3.2), doorMat);
          door.position.set(ld.ox - 0.26, 0.24 + 2.45, ld.oz + dz);
          const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.42, 3.5), hazardMat);
          bumper.position.set(ld.ox + 0.56, 0.24 + 0.72, ld.oz + dz);
          bg.add(frame, door, bumper);
        }
      }

      for (const b of blk.buildings || []) {
        const baseY = 0.24;
        const wallMat = new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.76, flatShading: true });
        const awnMat = new THREE.MeshStandardMaterial({ color: b.awning, roughness: 0.62, flatShading: true });

        const bTex = cloneTextureRepeat(
          baseFacadeTex,
          Math.max(1, Math.round(b.w / 6.2)),
          Math.max(1, Math.round(Math.max(3, b.h - 2.4) / 6.4))
        );
        const bWinMat = new THREE.MeshStandardMaterial({
          color: b.color,
          map: bTex,
          emissive: isNight ? 0xfef08a : 0x000000,
          emissiveMap: bTex,
          emissiveIntensity: isNight ? 0.5 : 0,
          roughness: b.modern ? 0.3 : 0.46,
        });
        const bodyMats = [bWinMat, bWinMat, roofMat, roofMat, bWinMat, bWinMat];

        const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), bodyMats);
        body.position.set(b.ox, baseY + b.h * 0.5, b.oz);
        body.castShadow = true;
        body.receiveShadow = true;
        bg.add(body);

        const podium = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.24, 2.4, b.d + 0.24), wallMat);
        podium.position.set(b.ox, baseY + 1.2, b.oz);
        podium.castShadow = true;
        podium.receiveShadow = true;
        bg.add(podium);

        const shopGlass = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.3, 1.48, b.d + 0.3), storefrontMat);
        shopGlass.position.set(b.ox, baseY + 1.04, b.oz);
        bg.add(shopGlass);

        const awning = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.72, 0.32, b.d + 0.72), awnMat);
        awning.position.set(b.ox, baseY + 2.44, b.oz);
        awning.castShadow = true;
        bg.add(awning);

        const roof = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.24, 0.28, b.d + 0.24), roofMat);
        roof.position.set(b.ox, baseY + b.h + 0.14, b.oz);
        roof.castShadow = true;
        bg.add(roof);

        let topY = baseY + b.h + 0.28;
        if (b.setback) {
          const sbH = 2.3;
          const sb = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.68, sbH, b.d * 0.68), bodyMats);
          sb.position.set(b.ox, topY + sbH * 0.5, b.oz);
          sb.castShadow = true;
          bg.add(sb);
          const sbRoof = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.7, 0.22, b.d * 0.7), roofMat);
          sbRoof.position.set(b.ox, topY + sbH + 0.11, b.oz);
          bg.add(sbRoof);
          topY += sbH + 0.22;
        }

        const hvac = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.34, 0.95, b.d * 0.34), hvacMat);
        hvac.position.set(b.ox + b.w * 0.12, topY + 0.47, b.oz - b.d * 0.1);
        hvac.castShadow = true;
        bg.add(hvac);

        if (b.waterTower) {
          const wx = b.ox - b.w * 0.16;
          const wz = b.oz + b.d * 0.14;
          for (const lx of [-0.45, 0.45]) {
            for (const lz of [-0.45, 0.45]) {
              const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.3, 5), metalDarkMat);
              leg.position.set(wx + lx, topY + 0.65, wz + lz);
              bg.add(leg);
            }
          }
          const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.92, 1.65, 10), woodMat);
          tank.position.set(wx, topY + 2.05, wz);
          tank.castShadow = true;
          const coneRoof = new THREE.Mesh(new THREE.ConeGeometry(1.02, 0.68, 10), roofMat);
          coneRoof.position.set(wx, topY + 3.2, wz);
          coneRoof.castShadow = true;
          bg.add(tank, coneRoof);
        }
      }

      for (const bn of blk.benches || []) {
        const bng = new THREE.Group();
        bng.position.set(bn.ox, 0.31, bn.oz);
        bng.rotation.y = bn.rot || 0;
        const seat = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.1, 0.48), woodMat);
        seat.position.y = 0.42;
        seat.castShadow = true;
        const back = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.38, 0.08), woodMat);
        back.position.set(0, 0.66, -0.2);
        back.castShadow = true;
        const legL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.44), metalDarkMat);
        legL.position.set(-0.68, 0.21, 0);
        const legR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.44), metalDarkMat);
        legR.position.set(0.68, 0.21, 0);
        bng.add(seat, back, legL, legR);
        bg.add(bng);
      }

      if (blk.busStop) {
        const bs = blk.busStop;
        const bsg = new THREE.Group();
        bsg.position.set(bs.ox, 0.24, bs.oz);
        bsg.rotation.y = bs.rot || 0;
        const roof = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 1.35), metalDarkMat);
        roof.position.set(0, 2.35, 0);
        roof.castShadow = true;
        const glassBack = new THREE.Mesh(new THREE.BoxGeometry(3.1, 2.1, 0.08), glassShelterMat);
        glassBack.position.set(0, 1.2, -0.52);
        const pL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.35, 0.1), metalDarkMat);
        pL.position.set(-1.55, 1.18, -0.52);
        const pR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.35, 0.1), metalDarkMat);
        pR.position.set(1.55, 1.18, -0.52);
        const bench = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.1, 0.42), woodMat);
        bench.position.set(0, 0.46, -0.15);
        bsg.add(roof, glassBack, pL, pR, bench);
        bg.add(bsg);
      }

      for (const hy of blk.hydrants || []) {
        const hBody = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.64, 6), hydrantMat);
        hBody.position.set(hy.ox, 0.24 + 0.32, hy.oz);
        hBody.castShadow = true;
        const hCap = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.1, 6), hydrantMat);
        hCap.position.set(hy.ox, 0.24 + 0.66, hy.oz);
        bg.add(hBody, hCap);
      }

      for (let ti = 0; ti < (blk.trees || []).length; ti++) {
        const tp = blk.trees[ti];
        if (!blk.isPlanter && !blk.isPlanterStrip && !blk.parkRect) {
          const planter = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.18, 1.3), planterMat);
          planter.position.set(tp.ox, 0.32, tp.oz);
          planter.castShadow = true;
          bg.add(planter);
        }
        const tree = createTreeMesh(`fr_blk_${bi}_t_${ti}`);
        tree.position.set(tp.ox, blk.parkRect ? 0.3 : 0.34, tp.oz);
        tree.scale.setScalar(0.92 + (ti % 2) * 0.16);
        bg.add(tree);
      }

      this.levelGroup.add(bg);
    }
  }

  _buildTargetBayVisuals(target, isFreeRoamBay = false) {
    const g = new THREE.Group();
    g.position.set(target.x, 0.03, target.z);
    g.rotation.y = target.rot;

    const fillMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: isFreeRoamBay ? 0.16 : 0.22,
      depthWrite: false,
    });
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(target.width - 0.16, target.length - 0.16), fillMat);
    fill.rotation.x = -Math.PI / 2;
    g.add(fill);

    const allowBoth = Boolean(target.parallel || target.anyDirection);
    const decalMat = new THREE.MeshBasicMaterial({
      map: this.targetTex,
      color: 0x7dd3fc,
      transparent: true,
      opacity: isFreeRoamBay ? 0.78 : 0.92,
      depthWrite: false,
    });
    const emblemSize = Math.min(target.width - 0.3, target.length - 0.5, 2.75);
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(emblemSize, emblemSize), decalMat);
    decal.rotation.x = -Math.PI / 2;
    decal.position.set(0, 0.01, !allowBoth && target.length < 7 ? -0.45 : 0);
    g.add(decal);

    let chevronMat = null;
    if (!allowBoth) {
      chevronMat = new THREE.MeshBasicMaterial({
        map: this.targetChevronTex,
        color: 0x7dd3fc,
        transparent: true,
        opacity: isFreeRoamBay ? 0.78 : 0.92,
        depthWrite: false,
      });
      const chevW = Math.min(target.width - 0.45, 2.4);
      const chevL = chevW * 0.5;
      const chevMesh = new THREE.Mesh(new THREE.PlaneGeometry(chevW, chevL), chevronMat);
      chevMesh.rotation.x = -Math.PI / 2;
      chevMesh.position.set(0, 0.01, target.length * 0.5 - chevL * 0.75 - 0.35);
      g.add(chevMesh);
    }

    const borderMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: isFreeRoamBay ? 0.85 : 0.95,
    });
    const hw = target.width * 0.5;
    const hl = target.length * 0.5;
    const t = 0.16;
    const bars = [
      { x: 0, z: -hl, w: target.width + t, d: t },
      { x: 0, z:  hl, w: target.width + t, d: t },
      { x: -hw, z: 0, w: t, d: target.length + t },
      { x:  hw, z: 0, w: t, d: target.length + t },
    ];
    for (const b of bars) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.05, b.d), borderMat);
      m.position.set(b.x, 0.025, b.z);
      g.add(m);
    }

    let beacon = null;
    let beaconMat = null;
    if (!isFreeRoamBay) {
      beaconMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.85,
        roughness: 0.2,
        transparent: true,
        opacity: 0.92,
      });
      beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), beaconMat);
      beacon.position.y = 2.6;
      beacon.scale.set(0.85, 1.35, 0.85);
      g.add(beacon);
    }

    this.levelGroup.add(g);
    return { id: target.id || 'target', group: g, fillMat, decalMat, chevronMat, borderMat, beacon, beaconMat };
  }

  spawnBumpFX(x, z, intensity = 0.6) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    this.shakeAmount = Math.max(this.shakeAmount, Math.min(0.6, 0.15 + intensity * 0.4));
    const count = 8;
    for (let i = 0; i < count; i++) {
      const p = this.particlePool[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particlePool.length;
      const angle = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 3.2;
      p.mesh.position.set(x, 0.45, z);
      p.mesh.rotation.set(0, 0, 0);
      p.mesh.visible = true;
      p.mat.opacity = 0.95;
      p.vx = Math.cos(angle) * spd;
      p.vy = 1.8 + Math.random() * 2.2;
      p.vz = Math.sin(angle) * spd;
      p.life = p.maxLife;
    }
  }

  addTireMark(x, z, heading, activeTurnSide) {
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(heading)) return;
    const sinH = Math.sin(heading);
    const cosH = Math.cos(heading);
    const rearOffset = -1.32;
    const trackHalf = 0.82;
    const color = activeTurnSide !== 0 ? 0x181b20 : 0x22262d;

    for (const side of [-1, 1]) {
      const tm = this.tirePool[this.tireCursor];
      this.tireCursor = (this.tireCursor + 1) % this.tirePool.length;
      const mx = x + sinH * rearOffset + cosH * (trackHalf * side);
      const mz = z + cosH * rearOffset - sinH * (trackHalf * side);
      tm.mesh.position.set(mx, 0.016, mz);
      tm.mesh.rotation.set(0, heading, 0);
      tm.mat.color.setHex(color);
      tm.mat.opacity = 0.32;
      tm.mesh.visible = true;
      tm.life = tm.maxLife;
    }
  }

  projectToScreen(x, y, z) {
    this._projVec.set(x, y, z);
    this._projVec.project(this.camera);
    return { x: this._projVec.x, y: this._projVec.y, z: this._projVec.z };
  }

  orbitBy(deltaYaw, deltaPitch) {
    this.targetCamYaw += deltaYaw;
    this.targetCamPitch = Math.max(0.03, Math.min(1.12, this.targetCamPitch + deltaPitch));
  }

  zoomBy(deltaDist) {
    const minD = this.freeExploreMode ? 11.5 : this.isTruckMode ? 18.0 : 13.5;
    const maxD = this.isTruckMode ? 92.0 : 72.0;
    this.targetCamDist = Math.max(minD, Math.min(maxD, this.targetCamDist + deltaDist));
  }

  resetCamera(carHeading) {
    this.targetCamYaw = carHeading + Math.PI;
    this.targetCamPitch = this.isTruckMode ? 0.50 : 0.48;
    this.targetCamDist = this.isTruckMode ? 48.0 : 34.0;
  }

  setFreeExploreMode(enabled, level = null) {
    this.freeExploreMode = Boolean(enabled);
    if (this.freeExploreMode && level) {
      this._exploreBounds = {
        hw: (level.lot?.width || 40) * 0.55,
        hh: (level.lot?.height || 32) * 0.55,
      };
      this.resetExploreCamera(level, true);
    }
  }

  resetExploreCamera(level = null, snap = false) {
    const lotW = level?.lot?.width || 42;
    const lotH = level?.lot?.height || 32;
    const fitDist = Math.max(lotW * 0.96, lotH * 1.18) * (this.isTruckMode ? 1.18 : 1.12);
    this.targetCamFocus.set(0, 0.5, 0);
    this.targetCamYaw = 0.56;
    this.targetCamPitch = 0.54;
    this.targetCamDist = Math.max(26, Math.min(82, fitDist));
    if (snap) {
      this.camFocus.copy(this.targetCamFocus);
      this.camYaw = this.targetCamYaw;
      this.camPitch = this.targetCamPitch;
      this.camDist = this.targetCamDist;
    }
  }

  setExplorePitch(pitch) {
    this.targetCamPitch = Math.max(0.03, Math.min(1.12, pitch));
  }

  panExploreBy(dxPx, dyPx) {
    if (!this.freeExploreMode) return;
    const scale = this.camDist * 0.0017;
    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    const moveX = (-dxPx * cosY - dyPx * sinY) * scale;
    const moveZ = (dxPx * sinY - dyPx * cosY) * scale;
    const hw = this._exploreBounds?.hw || 26;
    const hh = this._exploreBounds?.hh || 22;
    this.targetCamFocus.x = Math.max(-hw, Math.min(hw, this.targetCamFocus.x + moveX));
    this.targetCamFocus.z = Math.max(-hh, Math.min(hh, this.targetCamFocus.z + moveZ));
  }

  captureCurrentLevelOverview(level, carState, snapW = 640, snapH = 400) {
    if (this.contextLost || !this.renderer || !level) return null;
    try {
      const activeCab = this.isTruckMode ? this.playerTruckCab : this.playerCarVisual;
      activeCab.group.position.set(carState.x, 0, carState.z);
      activeCab.group.rotation.y = carState.heading;
      if (this.isTruckMode) {
        this.playerTrailer.group.position.set(carState.trailerX, 0, carState.trailerZ);
        this.playerTrailer.group.rotation.y = carState.trailerHeading;
      }
      this.ghostCar.cab.visible = false;
      this.ghostTruck.cab.visible = false;
      this.ghostTruck.trailer.visible = false;

      const prevPR = this.renderer.getPixelRatio();
      const prevSize = new THREE.Vector2();
      this.renderer.getSize(prevSize);
      const prevAspect = this.camera.aspect;
      const prevPos = this.camera.position.clone();
      const prevQuat = this.camera.quaternion.clone();
      const prevFogNear = this.scene.fog ? this.scene.fog.near : 40;
      const prevFogFar = this.scene.fog ? this.scene.fog.far : 100;

      const lotW = level.lot?.width || 40;
      const lotH = level.lot?.height || 30;
      const yaw = 0.56;
      const pitch = 0.56;
      const dist = Math.max(lotW * 0.94, lotH * 1.15) * (this.isTruckMode ? 1.14 : 1.12);
      const horiz = Math.sin(pitch) * dist;
      const vert = Math.cos(pitch) * dist;

      this.renderer.setPixelRatio(1);
      this.renderer.setSize(snapW, snapH, false);
      this.camera.aspect = snapW / snapH;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(Math.sin(yaw) * horiz, 0.5 + vert, Math.cos(yaw) * horiz);
      this.camera.lookAt(0, 0.5, 0);

      if (this.scene.fog) {
        this.scene.fog.near = dist + this.fogNearOffset + 8;
        this.scene.fog.far = dist + this.fogFarOffset + 22;
      }

      this.renderer.render(this.scene, this.camera);
      const dataUrl = this.renderer.domElement.toDataURL('image/jpeg', 0.88);

      this.renderer.setPixelRatio(prevPR);
      this.renderer.setSize(prevSize.x, prevSize.y, false);
      this.camera.aspect = prevAspect;
      this.camera.updateProjectionMatrix();
      this.camera.position.copy(prevPos);
      this.camera.quaternion.copy(prevQuat);
      if (this.scene.fog) {
        this.scene.fog.near = prevFogNear;
        this.scene.fog.far = prevFogFar;
      }

      return dataUrl;
    } catch {
      return null;
    }
  }

  update(dt, time, car, cones, parkEval, parkProgress, showcaseOrbit = false, ghostPose = null, freeRoamState = null) {
    const activeCab = this.isTruckMode ? this.playerTruckCab : this.playerCarVisual;
    activeCab.group.position.set(car.x, 0, car.z);
    activeCab.group.rotation.y = car.heading;

    if (this.headlightBeam.visible) {
      this.headlightBeam.position.set(car.x, 0, car.z);
      this.headlightBeam.rotation.y = car.heading;
    }

    if (ghostPose && !showcaseOrbit) {
      if (this.isTruckMode) {
        this.ghostCar.cab.visible = false;
        this.ghostTruck.cab.visible = true;
        this.ghostTruck.trailer.visible = true;
        this.ghostTruck.cab.position.set(ghostPose.x, 0, ghostPose.z);
        this.ghostTruck.cab.rotation.y = ghostPose.heading;
        const hx = ghostPose.x + Math.sin(ghostPose.heading) * TRUCK_SPEC.hitchOffset;
        const hz = ghostPose.z + Math.cos(ghostPose.heading) * TRUCK_SPEC.hitchOffset;
        const tx = hx - Math.sin(ghostPose.trailerHeading) * TRUCK_SPEC.kingpinFromCenter;
        const tz = hz - Math.cos(ghostPose.trailerHeading) * TRUCK_SPEC.kingpinFromCenter;
        this.ghostTruck.trailer.position.set(tx, 0, tz);
        this.ghostTruck.trailer.rotation.y = ghostPose.trailerHeading;
      } else {
        this.ghostTruck.cab.visible = false;
        this.ghostTruck.trailer.visible = false;
        this.ghostCar.cab.visible = true;
        this.ghostCar.cab.position.set(ghostPose.x, 0, ghostPose.z);
        this.ghostCar.cab.rotation.y = ghostPose.heading;
      }
    } else {
      this.ghostCar.cab.visible = false;
      this.ghostTruck.cab.visible = false;
      this.ghostTruck.trailer.visible = false;
    }

    for (const p of activeCab.frontPivots) {
      p.rotation.y = car.steerAngle;
    }
    for (const w of activeCab.wheelSpinners) {
      w.rotation.x = car.wheelSpin;
    }

    const brakeGlow = car.isBraking ? 2.4 : 0.35;
    const revGlow = car.isReversing ? 1.8 : 0.0;
    activeCab.brakeMat.emissiveIntensity = brakeGlow;
    activeCab.reverseMat.emissiveIntensity = revGlow;

    if (this.isTruckMode) {
      this.playerTrailer.group.position.set(car.trailerX, 0, car.trailerZ);
      this.playerTrailer.group.rotation.y = car.trailerHeading;
      for (const w of this.playerTrailer.wheelSpinners) {
        w.rotation.x = car.wheelSpin;
      }
      this.playerTrailer.brakeMat.emissiveIntensity = brakeGlow;
      this.playerTrailer.reverseMat.emissiveIntensity = revGlow;
    }

    if (showcaseOrbit) {
      this.targetCamYaw += dt * 0.14;
    }

    for (let i = 0; i < this.coneMeshes.length; i++) {
      const cm = this.coneMeshes[i];
      const c = cones[i];
      if (!c) continue;
      cm.position.set(c.x, 0, c.z);
      if (c.knocked) {
        cm.rotation.set(c.tiltAxisX * c.tilt, 0, c.tiltAxisZ * c.tilt);
      } else {
        cm.rotation.set(0, 0, 0);
      }
    }

    if (this.freeRoamBayVisuals?.length) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 3.4);
      const activeId = freeRoamState?.activeBayId || null;
      const doneSet = freeRoamState?.completedBayIds || null;
      for (const bv of this.freeRoamBayVisuals) {
        const isDone = doneSet ? doneSet.has(bv.id) : false;
        const isActive = bv.id === activeId;
        let hex = isDone ? 0x10b981 : 0x38bdf8;
        if (isActive) {
          if (parkEval.readyToPark || parkProgress > 0.05) hex = 0x10b981;
          else if (parkEval.allInside && parkEval.angleOk) hex = 0x34d399;
          else if (parkEval.nearBay && parkEval.insideCount > 0) hex = 0xf59e0b;
        }
        bv.fillMat.color.setHex(hex);
        bv.borderMat.color.setHex(hex);
        bv.decalMat.color.setHex(hex);
        if (bv.chevronMat) bv.chevronMat.color.setHex(hex);
        bv.fillMat.opacity = isActive && parkEval.allInside ? 0.34 : isDone ? 0.22 : 0.13 + pulse * 0.08;
      }
    } else if (this.targetVisuals) {
      const tv = this.targetVisuals;
      const pulse = 0.5 + 0.5 * Math.sin(time * 3.8);

      let hex = 0x38bdf8;
      if (parkEval.readyToPark || parkProgress > 0.05) {
        hex = 0x10b981;
      } else if (parkEval.allInside && parkEval.angleOk) {
        hex = 0x34d399;
      } else if (parkEval.nearBay && parkEval.insideCount > 0) {
        hex = 0xf59e0b;
      }

      tv.fillMat.color.setHex(hex);
      tv.borderMat.color.setHex(hex);
      tv.decalMat.color.setHex(hex);
      if (tv.chevronMat) tv.chevronMat.color.setHex(hex);
      if (tv.beaconMat && tv.beacon) {
        tv.beaconMat.color.setHex(hex);
        tv.beaconMat.emissive.setHex(hex);
        tv.beacon.position.y = 2.45 + Math.sin(time * 3.2) * 0.25;
        tv.beacon.rotation.y = time * 1.4;
        const targetOpacity = parkEval.nearBay && parkEval.insideCount >= 2 ? 0.0 : 0.9;
        tv.beaconMat.opacity += (targetOpacity - tv.beaconMat.opacity) * Math.min(1, dt * 8);
        tv.beacon.visible = tv.beaconMat.opacity > 0.04;
      }

      tv.fillMat.opacity = parkEval.allInside ? 0.34 : 0.16 + pulse * 0.12;
    }

    for (let i = 0; i < this.particlePool.length; i++) {
      const p = this.particlePool[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.life = 0;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= 9.5 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.06, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += 5 * dt;
      p.mesh.rotation.y += 4 * dt;
      p.mat.opacity = p.life / p.maxLife;
    }

    for (let i = 0; i < this.tirePool.length; i++) {
      const tm = this.tirePool[i];
      if (tm.life <= 0) continue;
      tm.life -= dt;
      if (tm.life <= 0) {
        tm.life = 0;
        tm.mesh.visible = false;
      } else {
        tm.mat.opacity = 0.32 * (tm.life / tm.maxLife);
      }
    }

    const smooth = 1 - Math.exp(-9.5 * dt);
    this.camYaw += (this.targetCamYaw - this.camYaw) * smooth;
    this.camPitch += (this.targetCamPitch - this.camPitch) * smooth;
    this.camDist += (this.targetCamDist - this.camDist) * smooth;

    if (this.scene.fog) {
      this.scene.fog.near = this.camDist + this.fogNearOffset;
      this.scene.fog.far = this.camDist + this.fogFarOffset;
    }

    const focusSmooth = 1 - Math.exp(-10.5 * dt);
    const focusX = this.freeExploreMode
      ? this.targetCamFocus.x
      : this.isTruckMode
        ? car.x * 0.55 + car.trailerX * 0.45
        : car.x;
    const focusZ = this.freeExploreMode
      ? this.targetCamFocus.z
      : this.isTruckMode
        ? car.z * 0.55 + car.trailerZ * 0.45
        : car.z;
    this.camFocus.x += (focusX - this.camFocus.x) * focusSmooth;
    this.camFocus.z += (focusZ - this.camFocus.z) * focusSmooth;

    if (this.isFreeRoam && this._sunBasePos) {
      const snapX = Math.round(this.camFocus.x * 0.5) * 2;
      const snapZ = Math.round(this.camFocus.z * 0.5) * 2;
      if (this.sunLight.target.position.x !== snapX || this.sunLight.target.position.z !== snapZ) {
        this.sunLight.target.position.set(snapX, 0, snapZ);
        this.sunLight.position.set(
          snapX + this._sunBasePos.x,
          this._sunBasePos.y,
          snapZ + this._sunBasePos.z
        );
      }
    }

    const horizDist = Math.sin(this.camPitch) * this.camDist;
    const vertDist = Math.cos(this.camPitch) * this.camDist;

    let shakeX = 0;
    let shakeZ = 0;
    if (this.shakeAmount > 0.005) {
      shakeX = (Math.random() - 0.5) * this.shakeAmount;
      shakeZ = (Math.random() - 0.5) * this.shakeAmount;
      this.shakeAmount *= Math.pow(0.015, dt);
    } else {
      this.shakeAmount = 0;
    }

    this.camera.position.set(
      this.camFocus.x + Math.sin(this.camYaw) * horizDist + shakeX,
      this.camFocus.y + vertDist,
      this.camFocus.z + Math.cos(this.camYaw) * horizDist + shakeZ
    );
    this.camera.lookAt(this.camFocus.x + shakeX * 0.4, this.camFocus.y, this.camFocus.z + shakeZ * 0.4);

    if (!this.contextLost) {
      this.renderer.render(this.scene, this.camera);
    }
  }
}

export function buildShopPreviewMesh(category, item, textures) {
  if (category === 'truck') {
    return createSemiCabMesh(item, { glassTex: textures.glassTex }).group;
  }
  if (category === 'trailer') {
    return createBoxTrailerMesh({
      model: item.model || 'box',
      color: item.boxColor,
      stripeColor: item.stripeColor,
      trimColor: item.trimColor,
      roughness: item.roughness,
      metalness: item.metalness,
      hazardTex: item.hazardPattern ? textures.hazardTex : null,
      glassTex: textures.glassTex,
      frontFasciaTex: textures.frontFasciaTex,
      rearFasciaTex: textures.rearFasciaTex,
      isPlayer: true,
    }).group;
  }
  return createVehicleMesh({
    isPlayer: true,
    skin: item,
    showShadow: true,
    glassTex: textures.glassTex,
    frontFasciaTex: textures.frontFasciaTex,
    rearFasciaTex: textures.rearFasciaTex,
  }).group;
}

export function createShopSharedTextures() {
  return {
    glassTex: createOnTheRunGlassTexture(),
    frontFasciaTex: createFrontFasciaTexture(),
    rearFasciaTex: createRearFasciaTexture(),
    hazardTex: createHazardTexture(),
  };
}
