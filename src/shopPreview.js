// Interactive 3D Showroom Turntable Preview for the ParkIt Garage Shop.
// Renders the exact gameplay 3D model for any hovered/selected car, truck cab, or trailer
// with auto-rotation, drag-to-spin 360°, and clean GPU disposal.

import * as THREE from 'three';
import { buildShopPreviewMesh, createShopSharedTextures } from './scene.js';
import { getContactShadowTex } from './lowpoly.js';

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
    this._thumbQueue = [];
    this._thumbQueuedKeys = new Set();
    this._thumbScheduled = false;
    this._thumbStudio = null;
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

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    container.appendChild(this.renderer.domElement);

    // Showroom textures (never disposed between preview swaps)
    this.textures = createShopSharedTextures();
    this._sharedTextures = new Set([
      this.textures.glassTex,
      this.textures.frontFasciaTex,
      this.textures.rearFasciaTex,
      this.textures.hazardTex,
      getContactShadowTex(),
    ]);

    // Studio 3-point arcade showroom lighting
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

    // Showroom turntable pedestal + glowing outer accent ring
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

    // Drag-to-rotate 360°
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
        // ignore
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

  showItem(category, item) {
    const key = `${category}:${item.id}`;
    if (this.activeKey === key && this.activeMesh) {
      return;
    }

    if (this.activeMesh) {
      this.activeMesh.visible = false;
    }

    let mesh = this.meshCache.get(key);
    if (!mesh) {
      mesh = buildShopPreviewMesh(category, item, this.textures);
      this.meshCache.set(key, mesh);
      this.modelSlot.add(mesh);
    }
    mesh.visible = true;
    this.activeMesh = mesh;
    this.activeKey = key;

    // Frame camera ideally for Cars, Truck Cabs, and Long Trailers!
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

    // Nice 3/4 hero front-angle start whenever switching items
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

  _ensureThumbStudio() {
    if (this._thumbStudio) return this._thumbStudio;
    const w = 240;
    const h = 140;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, w / h, 0.2, 80);
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;

    const hemi = new THREE.HemisphereLight(0xf4f9ff, 0x263147, 1.1);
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

    const textures = createShopSharedTextures();
    const sharedTextures = new Set([
      textures.glassTex,
      textures.frontFasciaTex,
      textures.rearFasciaTex,
      textures.hazardTex,
      getContactShadowTex(),
    ]);

    this._thumbStudio = { scene, camera, renderer, slot, textures, sharedTextures };
    return this._thumbStudio;
  }

  _disposeThumbTree(root, sharedTextures) {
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
      if (m.map && !sharedTextures.has(m.map)) m.map.dispose();
      m.dispose();
    }
  }

  _captureThumbnailNow(category, item) {
    const key = `${category}:${item.id}`;
    if (this.thumbCache.has(key)) return this.thumbCache.get(key);

    const st = this._ensureThumbStudio();
    const mesh = buildShopPreviewMesh(category, item, st.textures);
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

    st.renderer.render(st.scene, st.camera);
    const dataUrl = st.renderer.domElement.toDataURL('image/png');

    st.slot.remove(mesh);
    this._disposeThumbTree(mesh, st.sharedTextures);

    this.thumbCache.set(key, dataUrl);
    return dataUrl;
  }

  /**
   * Request a crisp 3D-rendered PNG thumbnail of the actual vehicle/trailer model.
   * Cached thumbnails return immediately; uncached ones capture 1-per-frame to keep UI stutter-free!
   */
  requestThumbnail(category, item, onReady) {
    const key = `${category}:${item.id}`;
    const cached = this.thumbCache.get(key);
    if (cached) {
      onReady(cached);
      return;
    }
    this._thumbQueue.push({ key, category, item, onReady });
    if (!this._thumbScheduled) {
      this._thumbScheduled = true;
      const pump = () => {
        if (this._thumbQueue.length === 0) {
          this._thumbScheduled = false;
          return;
        }
        const job = this._thumbQueue.shift();
        const url = this._captureThumbnailNow(job.category, job.item);
        job.onReady(url);
        if (this._thumbQueue.length > 0) {
          requestAnimationFrame(pump);
        } else {
          this._thumbScheduled = false;
        }
      };
      requestAnimationFrame(pump);
    }
  }

  stop() {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
