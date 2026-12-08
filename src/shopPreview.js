import * as THREE from 'three';
import { buildShopPreviewMesh, createShopSharedTextures } from './scene.js';
import { getContactShadowTex } from './lowpoly.js';

function buildLowPolyCoinMesh() {
  const group = new THREE.Group();

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    roughness: 0.24,
    metalness: 0.56,
    flatShading: true,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    roughness: 0.2,
    metalness: 0.62,
    flatShading: true,
  });
  const recessMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.34,
    metalness: 0.48,
    flatShading: true,
  });
  const crestMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    roughness: 0.16,
    metalness: 0.68,
    flatShading: true,
  });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.24, 10), goldMat);
  body.rotation.x = Math.PI / 2;
  group.add(body);

  const frontRecess = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.26, 10), recessMat);
  frontRecess.rotation.x = Math.PI / 2;
  group.add(frontRecess);

  const rimGeo = new THREE.TorusGeometry(0.76, 0.115, 5, 10);
  const frontRim = new THREE.Mesh(rimGeo, rimMat);
  frontRim.position.z = 0.085;
  group.add(frontRim);

  const backRim = new THREE.Mesh(rimGeo, rimMat);
  backRim.position.z = -0.085;
  group.add(backRim);

  const crestOuter = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), crestMat);
  crestOuter.scale.set(0.85, 1.15, 0.38);
  crestOuter.position.z = 0.13;
  group.add(crestOuter);

  const crestBack = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), crestMat);
  crestBack.scale.set(0.85, 1.15, 0.38);
  crestBack.position.z = -0.13;
  group.add(crestBack);

  group.rotation.set(-0.18, 0.44, -0.1);
  return group;
}

export class ShopPreviewStage {
  constructor(container) {
    this.container = container;
    this.running = false;
    this.rafId = null;
    this.yaw = 0.65;
    this.targetYaw = 0.65;
    this.dragging = false;
    this.lastX = 0;
    this.lastFrame = 0;
    this.activeMesh = null;
    this.activeKey = null;
    this.meshCache = new Map();
    this.thumbCache = new Map();
    this.thumbQueue = [];
    this.thumbRafId = null;
    this.coinIconUrl = null;
    this._lastW = 0;
    this._lastH = 0;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x131b2b);

    const w = Math.max(260, container.clientWidth || 540);
    const h = Math.max(160, container.clientHeight || 200);
    this._lastW = w;
    this._lastH = h;
    this.camera = new THREE.PerspectiveCamera(36, w / h, 0.2, 80);
    this.camera.position.set(0, 2.35, 6.2);
    this.camera.lookAt(0, 0.72, 0);

    const isMobile =
      (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) ||
      window.innerWidth <= 820;
    this._isMobile = isMobile;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      precision: 'highp',
      powerPreference: isMobile ? 'default' : 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    container.appendChild(this.renderer.domElement);

    this.textures = createShopSharedTextures();
    this._sharedTextures = new Set([
      this.textures.glassTex,
      this.textures.frontFasciaTex,
      this.textures.rearFasciaTex,
      this.textures.hazardTex,
      getContactShadowTex(),
    ]);

    const hemi = new THREE.HemisphereLight(0xf0f7ff, 0x263147, 0.95);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff5e4, 2.1);
    key.position.set(6, 10, 7);
    key.castShadow = true;
    key.shadow.mapSize.width = 512;
    key.shadow.mapSize.height = 512;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 28;
    key.shadow.camera.left = -6.2;
    key.shadow.camera.right = 6.2;
    key.shadow.camera.top = 6.2;
    key.shadow.camera.bottom = -6.2;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.04;
    key.shadow.radius = 2.5;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x60a5fa, 0.9);
    rim.position.set(-7, 5, -6);
    this.scene.add(rim);

    this.turntable = new THREE.Group();
    this.scene.add(this.turntable);

    const discMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.45,
      metalness: 0.35,
    });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.4, 0.16, 36), discMat);
    disc.position.y = -0.08;
    disc.receiveShadow = true;
    this.turntable.add(disc);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.95, 5.12, 48), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.005;
    this.turntable.add(ring);

    this.modelSlot = new THREE.Group();
    this.turntable.add(this.modelSlot);

    const el = this.renderer.domElement;
    el.style.cursor = 'grab';
    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.dragging = true;
      this.lastX = e.clientX;
      el.style.cursor = 'grabbing';
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
      }
    });
    el.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      e.stopPropagation();
      const dx = e.clientX - this.lastX;
      this.lastX = e.clientX;
      this.targetYaw += dx * 0.014;
    });
    const endDrag = () => {
      this.dragging = false;
      el.style.cursor = 'grab';
    };
    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);
    el.addEventListener('lostpointercapture', endDrag);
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
      m.dispose();
    }
  }

  _getOrBuildMesh(category, item) {
    const key = `${category}:${item.id}`;
    let mesh = this.meshCache.get(key);
    if (!mesh) {
      mesh = buildShopPreviewMesh(category, item, this.textures);
      mesh.visible = false;
      this.meshCache.set(key, mesh);
      this.modelSlot.add(mesh);
    }
    return mesh;
  }

  showItem(category, item) {
    const key = `${category}:${item.id}`;
    if (this.activeKey === key && this.activeMesh) {
      return;
    }

    if (this.activeMesh) {
      this.activeMesh.visible = false;
    }

    const mesh = this._getOrBuildMesh(category, item);
    if (mesh.parent !== this.modelSlot) {
      this.modelSlot.add(mesh);
    }
    mesh.visible = true;
    this.activeMesh = mesh;
    this.activeKey = key;

    if (category === 'trailer') {
      this.camera.position.set(0, 3.6, 11.4);
      this.camera.lookAt(0, 1.45, 0);
      this.turntable.scale.setScalar(1.0);
    } else if (category === 'truck') {
      this.camera.position.set(0, 3.0, 8.4);
      this.camera.lookAt(0, 1.35, 0);
      this.turntable.scale.setScalar(1.0);
    } else {
      this.camera.position.set(0, 2.05, 5.75);
      this.camera.lookAt(0, 0.68, 0);
      this.turntable.scale.setScalar(1.0);
    }

    this.yaw = 0.68;
    this.targetYaw = 0.68;
    this.turntable.rotation.y = this.yaw;

    if (!this.running) {
      this.resize();
      this.renderer.render(this.scene, this.camera);
    }
  }

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    if (w === this._lastW && h === this._lastH) return;
    this._lastW = w;
    this._lastH = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  start() {
    if (this.running) {
      this.resize();
      return;
    }
    this.running = true;
    this.lastFrame = performance.now();
    this.resize();
    const tick = (now) => {
      if (!this.running) return;
      this.rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) / 1000));
      this.lastFrame = now;
      if (!this.dragging) {
        this.targetYaw += dt * 0.62;
      }
      this.yaw += (this.targetYaw - this.yaw) * Math.min(1, dt * 10);
      this.turntable.rotation.y = this.yaw;
      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  _ensureThumbScene() {
    if (this._thumbStage) return this._thumbStage;
    const scene = new THREE.Scene();
    scene.background = null;
    const camera = new THREE.PerspectiveCamera(34, 240 / 140, 0.2, 80);

    const hemi = new THREE.HemisphereLight(0xf4f9ff, 0x263147, 1.15);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff6e8, 2.2);
    key.position.set(6, 10, 8);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x60a5fa, 0.95);
    rim.position.set(-7, 5, -6);
    scene.add(rim);

    const slot = new THREE.Group();
    slot.rotation.y = 0.72;
    scene.add(slot);

    this._thumbStage = { scene, camera, slot };
    return this._thumbStage;
  }

  getCoinIconUrl() {
    if (this.coinIconUrl) return this.coinIconUrl;

    const scene = new THREE.Scene();
    scene.background = null;
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
    camera.position.set(0, 0.18, 3.35);
    camera.lookAt(0, 0, 0);

    const hemi = new THREE.HemisphereLight(0xfffbeb, 0x78350f, 1.25);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff7d6, 2.45);
    key.position.set(4, 6, 6);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xfde68a, 1.1);
    rim.position.set(-5, -2, 4);
    scene.add(rim);

    const coin = buildLowPolyCoinMesh();
    scene.add(coin);

    const prevSize = new THREE.Vector2();
    this.renderer.getSize(prevSize);
    const prevPR = this.renderer.getPixelRatio();
    const prevExposure = this.renderer.toneMappingExposure;
    const prevShadows = this.renderer.shadowMap.enabled;

    let dataUrl = '';
    try {
      this.renderer.shadowMap.enabled = false;
      this.renderer.toneMappingExposure = 1.2;
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(96, 96, false);
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.clear(true, true, true);
      this.renderer.render(scene, camera);
      dataUrl = this.renderer.domElement.toDataURL('image/png');
    } finally {
      this._disposeObjectTree(coin);
      this.renderer.shadowMap.enabled = prevShadows;
      this.renderer.toneMappingExposure = prevExposure;
      this.renderer.setPixelRatio(prevPR);
      this.renderer.setSize(
        Math.max(1, Math.round(prevSize.x || this._lastW || 540)),
        Math.max(1, Math.round(prevSize.y || this._lastH || 200)),
        false
      );
      if (this.activeMesh) {
        this.renderer.render(this.scene, this.camera);
      }
    }

    if (dataUrl) this.coinIconUrl = dataUrl;
    return this.coinIconUrl || '';
  }

  _captureThumbnailNow(category, item) {
    const key = `${category}:${item.id}`;
    if (this.thumbCache.has(key)) return this.thumbCache.get(key);

    const st = this._ensureThumbScene();
    const mesh = this._getOrBuildMesh(category, item);
    const wasVisible = mesh.visible;
    mesh.visible = true;
    st.slot.add(mesh);

    if (category === 'trailer') {
      st.camera.position.set(0, 3.1, 10.2);
      st.camera.lookAt(0, 1.38, 0);
    } else if (category === 'truck') {
      st.camera.position.set(0, 2.55, 7.5);
      st.camera.lookAt(0, 1.22, 0);
    } else {
      st.camera.position.set(0, 1.75, 4.95);
      st.camera.lookAt(0, 0.58, 0);
    }

    const prevSize = new THREE.Vector2();
    this.renderer.getSize(prevSize);
    const prevPR = this.renderer.getPixelRatio();
    const prevExposure = this.renderer.toneMappingExposure;
    const prevShadows = this.renderer.shadowMap.enabled;

    let dataUrl = '';
    try {
      this.renderer.shadowMap.enabled = false;
      this.renderer.toneMappingExposure = 1.18;
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(240, 140, false);
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.clear(true, true, true);
      this.renderer.render(st.scene, st.camera);
      dataUrl = this.renderer.domElement.toDataURL('image/png');
    } finally {
      this.modelSlot.add(mesh);
      mesh.visible = wasVisible;
      this.renderer.shadowMap.enabled = prevShadows;
      this.renderer.toneMappingExposure = prevExposure;
      this.renderer.setPixelRatio(prevPR);
      this.renderer.setSize(
        Math.max(1, Math.round(prevSize.x || this._lastW || 540)),
        Math.max(1, Math.round(prevSize.y || this._lastH || 200)),
        false
      );
      if (this.activeMesh) {
        this.renderer.render(this.scene, this.camera);
      }
    }

    if (dataUrl) this.thumbCache.set(key, dataUrl);
    return dataUrl;
  }

  _pumpThumbQueue() {
    this.thumbRafId = null;
    if (this.thumbQueue.length === 0) return;

    const batch = this.thumbQueue.splice(0, 2);
    for (const job of batch) {
      const url = this._captureThumbnailNow(job.category, job.item);
      if (url && typeof job.onReady === 'function') {
        job.onReady(url);
      }
    }

    if (this.thumbQueue.length > 0) {
      this.thumbRafId = requestAnimationFrame(() => this._pumpThumbQueue());
    }
  }

  requestThumbnail(category, item, onReady) {
    const key = `${category}:${item.id}`;
    if (this.thumbCache.has(key)) {
      if (typeof onReady === 'function') onReady(this.thumbCache.get(key));
      return;
    }
    this.thumbQueue.push({ category, item, onReady });
    if (!this.thumbRafId) {
      this.thumbRafId = requestAnimationFrame(() => this._pumpThumbQueue());
    }
  }

  getCachedThumbnail(category, item) {
    return this.thumbCache.get(`${category}:${item.id}`) || this._captureThumbnailNow(category, item);
  }

  clearThumbQueue() {
    this.thumbQueue.length = 0;
    if (this.thumbRafId) {
      cancelAnimationFrame(this.thumbRafId);
      this.thumbRafId = null;
    }
  }

  stop() {
    this.running = false;
    this.clearThumbQueue();
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
