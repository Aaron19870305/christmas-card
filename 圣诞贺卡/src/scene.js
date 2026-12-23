import * as THREE from '../vendor/three/three.module.min.js';
import { EffectComposer } from '../vendor/three/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/three/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/three/jsm/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from '../vendor/three/jsm/environments/RoomEnvironment.js';

export class LuxuryTreeScene {
  constructor(canvasHost, callbacks = {}) {
    this.host = canvasHost;
    this.callbacks = callbacks;

    this.isMobile =
      (window.matchMedia &&
        (window.matchMedia('(max-width: 760px)').matches ||
          window.matchMedia('(hover: none) and (pointer: coarse)').matches)) ||
      /Android|iPhone|iPad|iPod|HarmonyOS|Mobile/i.test(navigator.userAgent);

    this.config = {
      treeCount: this.isMobile ? 760 : 1450,
      dustCount: this.isMobile ? 950 : 2200,
      treeHeight: 24,
      treeRadius: 8.2,
      snowCount: this.isMobile ? 550 : 1300,
      snowRange: 68,
      snowSpeed: 3.4,
      snowSizeBase: 0.12,
      snowSizeVar: 0.1,
      rotationSpeed: 1.35,
      cameraZ: this.isMobile ? 58 : 50
    };

    // Start in SCATTER nebula during envelope cover, assemble to TREE upon unwrap
    this.state = {
      mode: 'SCATTER',
      prevModeBeforeFocus: 'TREE',
      unwrapped: false,
      focusTarget: null,
      focusType: 0,
      rotation: { x: 0.08, y: 0 },
      velocity: { x: 0, y: 0 },
      manualRotate: { x: 0, y: 0 },
      hand: { detected: false, x: 0, y: 0 }
    };

    this.particles = [];
    this.photoGroup = new THREE.Group();
    this.ornamentGroup = new THREE.Group();
    this.snowMesh = null;
    this.snowData = [];
    this.snowDummy = new THREE.Object3D();
    this.topStarMesh = null;
    this.topHaloMesh = null;

    this.clock = new THREE.Clock();
    this.raycaster = new THREE.Raycaster();
    this.pointerNDC = new THREE.Vector2();

    this._rafId = null;
    this._disposed = false;
    this._hasCustomPhotos = false;

    this._initThree();
    this._setupEnvironmentAndLights();
    this._setupPostProcessing();
    this._createCaneTexture();
    this._createOrnamentsAndTree();
    this._createDust();
    this._createSnow();
    this._createDefaultPhotos();
    this._bindInteractions();
    this._updateResponsiveLayout();

    this._onResize = this._handleResize.bind(this);
    window.addEventListener('resize', this._onResize);

    this._animate();
  }

  _initThree() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x04070b);
    this.scene.fog = new THREE.FogExp2(0x04070b, 0.0095);

    this.camera = new THREE.PerspectiveCamera(
      42,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    );
    this.camera.position.set(0, 1.8, this.config.cameraZ);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isMobile,
      alpha: false,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.6 : 2));
    this.renderer.toneMapping = THREE.ReinhardToneMapping;
    this.renderer.toneMappingExposure = 2.05;

    this.host.appendChild(this.renderer.domElement);

    this.mainGroup = new THREE.Group();
    this.mainGroup.position.y = -1.2;
    this.mainGroup.add(this.ornamentGroup);
    this.mainGroup.add(this.photoGroup);
    this.scene.add(this.mainGroup);
  }

  _setupEnvironmentAndLights() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.58));

    const coreLight = new THREE.PointLight(0xffb84d, 2.4, 24);
    coreLight.position.set(0, 4, 0);
    this.mainGroup.add(coreLight);

    const keySpot = new THREE.SpotLight(0xffd27d, 1150);
    keySpot.position.set(28, 38, 40);
    keySpot.angle = 0.55;
    keySpot.penumbra = 0.5;
    this.scene.add(keySpot);

    const rimSpot = new THREE.SpotLight(0x5b8cff, 580);
    rimSpot.position.set(-30, 20, -30);
    this.scene.add(rimSpot);

    const fillDir = new THREE.DirectionalLight(0xffeebb, 0.78);
    fillDir.position.set(0, 4, 48);
    this.scene.add(fillDir);
  }

  _setupPostProcessing() {
    const renderPass = new RenderPass(this.scene, this.camera);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      this.isMobile ? 0.42 : 0.54,
      this.isMobile ? 0.3 : 0.38,
      0.86
    );
    this.bloomPass = bloomPass;
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(renderPass);
    this.composer.addPass(bloomPass);
  }

  _createCaneTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#990011';
    ctx.beginPath();
    for (let i = -128; i < 256; i += 32) {
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 32, 128);
      ctx.lineTo(i + 16, 128);
      ctx.lineTo(i - 16, 0);
    }
    ctx.fill();
    this.caneTexture = new THREE.CanvasTexture(c);
    this.caneTexture.colorSpace = THREE.SRGBColorSpace;
    this.caneTexture.wrapS = this.caneTexture.wrapT = THREE.RepeatWrapping;
    this.caneTexture.repeat.set(3, 3);
  }

  _computeParticlePositions(isDust = false, index = 0, total = 1) {
    const h = this.config.treeHeight;
    const t = Math.pow(Math.random(), 0.82);
    const y = t * h - h / 2;
    const maxR = Math.max(0.45, this.config.treeRadius * (1.0 - t));
    const angle = t * 48 * Math.PI + Math.random() * Math.PI;
    const r = maxR * (0.76 + Math.random() * 0.42);

    const posTree = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);

    // Scatter nebula spherical shell
    const rs = isDust ? 11 + Math.random() * 21 : 8.5 + Math.random() * 13.5;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const posScatter = new THREE.Vector3(
      rs * Math.sin(phi) * Math.cos(theta),
      rs * Math.sin(phi) * Math.sin(theta),
      rs * Math.cos(phi)
    );

    if (isDust) {
      const dustR = maxR * (1.05 + Math.random() * 0.35);
      const dustA = (index / Math.max(total, 1)) * Math.PI * 18 + Math.random();
      posTree.set(Math.cos(dustA) * dustR, y, Math.sin(dustA) * dustR);
    }

    return { posTree, posScatter };
  }

  _registerParticle(mesh, type, isDust = false, index = 0, total = 1) {
    const { posTree, posScatter } = this._computeParticlePositions(isDust, index, total);
    const spinBase = type === 'PHOTO' ? 0.28 : 1.9;
    const entry = {
      mesh,
      type,
      isDust,
      photoId: null,
      posTree,
      posScatter,
      baseScale: mesh.scale.x,
      spinSpeed: new THREE.Vector3(
        (Math.random() - 0.5) * spinBase,
        (Math.random() - 0.5) * spinBase,
        (Math.random() - 0.5) * spinBase
      )
    };
    // Initialize at scatter position before unwrap
    mesh.position.copy(this.state.mode === 'TREE' ? posTree : posScatter);
    this.particles.push(entry);
    return entry;
  }

  _createOrnamentsAndTree() {
    const sphereGeo = new THREE.SphereGeometry(0.5, 24, 24);
    const boxGeo = new THREE.BoxGeometry(0.54, 0.54, 0.54);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.5, 0),
      new THREE.Vector3(0, 0.3, 0),
      new THREE.Vector3(0.1, 0.5, 0),
      new THREE.Vector3(0.3, 0.4, 0)
    ]);
    const caneGeo = new THREE.TubeGeometry(curve, 14, 0.08, 8, false);

    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd966,
      metalness: 1.0,
      roughness: 0.12,
      envMapIntensity: 2.0,
      emissive: 0x443300,
      emissiveIntensity: 0.32
    });
    const greenMat = new THREE.MeshStandardMaterial({
      color: 0x052814,
      metalness: 0.22,
      roughness: 0.75,
      emissive: 0x022914,
      emissiveIntensity: 0.28
    });
    const redMat = new THREE.MeshPhysicalMaterial({
      color: 0xa30816,
      metalness: 0.3,
      roughness: 0.18,
      clearcoat: 1.0,
      emissive: 0x330005
    });
    const caneMat = new THREE.MeshStandardMaterial({
      map: this.caneTexture,
      roughness: 0.38
    });

    for (let i = 0; i < this.config.treeCount; i++) {
      const r = Math.random();
      let mesh;
      let type;
      if (r < 0.38) {
        mesh = new THREE.Mesh(boxGeo, greenMat);
        type = 'GREEN_BOX';
      } else if (r < 0.68) {
        mesh = new THREE.Mesh(boxGeo, goldMat);
        type = 'GOLD_BOX';
      } else if (r < 0.91) {
        mesh = new THREE.Mesh(sphereGeo, goldMat);
        type = 'GOLD_SPHERE';
      } else if (r < 0.965) {
        mesh = new THREE.Mesh(sphereGeo, redMat);
        type = 'RED';
      } else {
        mesh = new THREE.Mesh(caneGeo, caneMat);
        type = 'CANE';
      }
      const s = 0.38 + Math.random() * 0.52;
      mesh.scale.setScalar(s);
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      this.ornamentGroup.add(mesh);
      this._registerParticle(mesh, type, false, i, this.config.treeCount);
    }

    // Tree-Top Glowing Diamond Star
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xffe49a,
      emissive: 0xffb300,
      emissiveIntensity: 1.25,
      metalness: 1.0,
      roughness: 0.05
    });
    this.topStarMesh = new THREE.Mesh(new THREE.OctahedronGeometry(1.18, 0), starMat);
    this.topStarMesh.position.set(0, this.config.treeHeight / 2 + 1.2, 0);
    this.topStarMesh.userData.isStar = true;
    this.ornamentGroup.add(this.topStarMesh);

    const haloGeo = new THREE.TorusGeometry(1.55, 0.04, 10, 40);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xffe8a3,
      transparent: true,
      opacity: 0.65
    });
    this.topHaloMesh = new THREE.Mesh(haloGeo, haloMat);
    this.topHaloMesh.position.copy(this.topStarMesh.position);
    this.ornamentGroup.add(this.topHaloMesh);
  }

  _createDust() {
    const geo = new THREE.TetrahedronGeometry(0.085, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffeebb,
      transparent: true,
      opacity: 0.85
    });
    for (let i = 0; i < this.config.dustCount; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.scale.setScalar(0.5 + Math.random());
      this.ornamentGroup.add(m);
      this._registerParticle(m, 'DUST', true, i, this.config.dustCount);
    }
  }

  _createSnow() {
    if (this.snowMesh) {
      this.scene.remove(this.snowMesh);
      this.snowMesh.geometry.dispose();
      this.snowMesh.material.dispose();
      this.snowMesh = null;
      this.snowData = [];
    }
    if (this.config.snowCount <= 0) return;

    const geo = new THREE.IcosahedronGeometry(this.config.snowSizeBase, 0);
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0,
      roughness: 0.16,
      transmission: 0.82,
      thickness: 0.4,
      envMapIntensity: 1.4,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
      ior: 1.33
    });

    this.snowMesh = new THREE.InstancedMesh(geo, mat, this.config.snowCount);
    this.snowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < this.config.snowCount; i++) {
      this.snowDummy.position.set(
        (Math.random() - 0.5) * this.config.snowRange,
        Math.random() * this.config.snowRange - this.config.snowRange * 0.4,
        (Math.random() - 0.5) * this.config.snowRange
      );
      this.snowDummy.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );
      const s = 0.5 + Math.random() * this.config.snowSizeVar;
      this.snowDummy.scale.setScalar(s);
      this.snowDummy.updateMatrix();
      this.snowMesh.setMatrixAt(i, this.snowDummy.matrix);
      this.snowData.push({
        vy: Math.random() * 0.5 + 0.78,
        rx: (Math.random() - 0.5) * 2,
        ry: (Math.random() - 0.5) * 2,
        rz: (Math.random() - 0.5) * 2
      });
    }
    this.scene.add(this.snowMesh);
  }

  _createDefaultPhotos() {
    const cards = [
      { title: 'JOYEUX NOËL', sub: '2026 · WINTER STARLIGHT', bg1: '#0a1f18', bg2: '#050c0f' },
      { title: 'WARM WISHES', sub: '平安喜乐 · 万事胜意', bg1: '#231317', bg2: '#09070b' },
      { title: 'LUCKY 2026', sub: '心之所向 · 皆为星光', bg1: '#161b29', bg2: '#070a10' }
    ];

    cards.forEach((item, idx) => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 600;
      const ctx = c.getContext('2d');

      const grad = ctx.createLinearGradient(0, 0, 0, 600);
      grad.addColorStop(0, item.bg1);
      grad.addColorStop(1, item.bg2);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 600);

      // Gold border
      ctx.strokeStyle = '#e5be67';
      ctx.lineWidth = 10;
      ctx.strokeRect(24, 24, 464, 552);
      ctx.strokeStyle = 'rgba(229, 190, 103, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(40, 40, 432, 520);

      // Subtle decorative star
      ctx.fillStyle = '#ffe599';
      ctx.font = '48px serif';
      ctx.textAlign = 'center';
      ctx.fillText('✦', 256, 175);

      ctx.font = '600 42px Georgia, serif';
      ctx.fillStyle = '#fceea7';
      ctx.fillText(item.title, 256, 295);

      ctx.font = '24px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = 'rgba(255, 242, 204, 0.82)';
      ctx.fillText(item.sub, 256, 365);

      ctx.font = 'italic 20px Georgia, serif';
      ctx.fillStyle = 'rgba(229, 190, 103, 0.65)';
      ctx.fillText('Tap to collect memory', 256, 485);

      this.addPhotoFromDataUrl(c.toDataURL('image/png'), `default_${idx}`, true);
    });
  }

  /**
   * Decodes image through sRGB Canvas resampling to avoid washed-out/shifted colors under bloom/ACES/Reinhard.
   */
  addPhotoFromDataUrl(dataUrl, id, isDefault = false) {
    if (!isDefault && !this._hasCustomPhotos) {
      this._hasCustomPhotos = true;
      this.clearPhotosByPredicate((p) => String(p.photoId).startsWith('default_'));
    }

    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      try {
        const MAX = 1024;
        const ow = img.naturalWidth || img.width || 1;
        const oh = img.naturalHeight || img.height || 1;
        const scale = Math.min(1, MAX / Math.max(ow, oh));
        const w = Math.max(2, Math.round(ow * scale));
        const h = Math.max(2, Math.round(oh * scale));

        const cv = document.createElement('canvas');
        cv.width = w;
        cv.height = h;
        const cx = cv.getContext('2d', {
          colorSpace: 'srgb',
          alpha: false,
          imageSmoothingQuality: 'high'
        });
        cx.fillStyle = '#000';
        cx.fillRect(0, 0, w, h);
        cx.drawImage(img, 0, 0, w, h);

        const tex = new THREE.CanvasTexture(cv);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.generateMipmaps = true;
        tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
        tex.needsUpdate = true;

        this._mountPhotoMesh(tex, id, w / h);
      } catch (err) {
        console.warn('Photo resampling failed:', err);
      }
    };
    img.src = dataUrl;
  }

  _mountPhotoMesh(texture, id, aspect) {
    let w = 1.35;
    let h = 1.35;
    if (aspect > 1) {
      h = w / aspect;
    } else {
      w = h * aspect;
    }

    const frameGeo = new THREE.BoxGeometry(w + 0.22, h + 0.22, 0.06);
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0xc9a86a,
      metalness: 0.45,
      roughness: 0.48,
      envMapIntensity: 0.45,
      toneMapped: true
    });
    const frameMesh = new THREE.Mesh(frameGeo, frameMat);

    const photoGeo = new THREE.PlaneGeometry(w, h);
    // Keep photo colors faithful without bloom blow-out
    const photoMat = new THREE.MeshBasicMaterial({
      map: texture,
      toneMapped: false
    });
    photoMat.color.setRGB(0.86, 0.86, 0.86);

    const photoMesh = new THREE.Mesh(photoGeo, photoMat);
    photoMesh.position.z = 0.04;

    const group = new THREE.Group();
    group.add(frameMesh);
    group.add(photoMesh);
    group.scale.setScalar(0.9);
    group.userData.photoId = id;
    frameMesh.userData.photoGroup = group;
    photoMesh.userData.photoGroup = group;

    this.photoGroup.add(group);
    const entry = this._registerParticle(group, 'PHOTO', false);
    entry.photoId = id;
    entry.texture = texture;
  }

  clearPhotosByPredicate(predicate) {
    const keep = [];
    this.particles.forEach((p) => {
      if (p.type === 'PHOTO' && predicate(p)) {
        this.photoGroup.remove(p.mesh);
        if (this.state.focusTarget === p.mesh) {
          this.state.focusTarget = null;
          if (this.state.mode === 'FOCUS') {
            this.state.mode = this.state.prevModeBeforeFocus || 'TREE';
          }
        }
      } else {
        keep.push(p);
      }
    });
    this.particles = keep;
  }

  removePhotoById(id) {
    this.clearPhotosByPredicate((p) => p.photoId === id);
    const remainingPhotos = this.particles.filter((p) => p.type === 'PHOTO');
    if (remainingPhotos.length === 0) {
      this._hasCustomPhotos = false;
      this._createDefaultPhotos();
    }
  }

  resetToDefaultPhotos() {
    this._hasCustomPhotos = false;
    this.clearPhotosByPredicate(() => true);
    this._createDefaultPhotos();
  }

  unwrapToTree() {
    this.state.unwrapped = true;
    this.setMode('TREE');
  }

  setMode(mode) {
    if (mode !== 'FOCUS') {
      this.state.prevModeBeforeFocus = mode;
      this.state.focusTarget = null;
    }
    this.state.mode = mode;
    if (this.callbacks.onModeChange) {
      this.callbacks.onModeChange(mode);
    }
  }

  focusPhotoMesh(mesh) {
    if (!mesh) return;
    if (this.state.mode !== 'FOCUS') {
      this.state.prevModeBeforeFocus = this.state.mode;
    }
    this.state.focusType = Math.floor(Math.random() * 4);
    this.state.focusTarget = mesh;
    this.setMode('FOCUS');
  }

  triggerPhotoGrab() {
    const photos = this.particles.filter((p) => p.type === 'PHOTO');
    if (!photos.length) return;

    // Prefer a photo near the center of the screen; otherwise pick random next
    let best = null;
    let bestDist = Infinity;
    const pos = new THREE.Vector3();

    photos.forEach((p) => {
      p.mesh.updateMatrixWorld();
      p.mesh.getWorldPosition(pos);
      const projected = pos.project(this.camera);
      const d = Math.hypot(projected.x, projected.y);
      if (projected.z < 1 && d < 0.45 && d < bestDist && p.mesh !== this.state.focusTarget) {
        bestDist = d;
        best = p.mesh;
      }
    });

    if (!best) {
      const candidates = photos.filter((p) => p.mesh !== this.state.focusTarget);
      const pick = candidates.length
        ? candidates[Math.floor(Math.random() * candidates.length)]
        : photos[0];
      best = pick.mesh;
    }

    this.focusPhotoMesh(best);
  }

  cycleFocusedPhoto(step = 1) {
    const photos = this.particles.filter((p) => p.type === 'PHOTO');
    if (!photos.length) return;
    const curIdx = photos.findIndex((p) => p.mesh === this.state.focusTarget);
    const nextIdx = (curIdx + step + photos.length) % photos.length;
    this.focusPhotoMesh(photos[nextIdx].mesh);
  }

  exitFocus() {
    if (this.state.mode !== 'FOCUS') return;
    this.setMode(this.state.prevModeBeforeFocus || 'TREE');
  }

  applyParticleCounts({ treeCount, dustCount, snowCount, snowSize, snowSpeed, rotationSpeed }) {
    let rebuildTree = false;
    if (typeof treeCount === 'number' && treeCount !== this.config.treeCount) {
      this.config.treeCount = treeCount;
      rebuildTree = true;
    }
    if (typeof dustCount === 'number' && dustCount !== this.config.dustCount) {
      this.config.dustCount = dustCount;
      rebuildTree = true;
    }
    if (rebuildTree) {
      const savedPhotos = this.particles.filter((p) => p.type === 'PHOTO');
      while (this.ornamentGroup.children.length > 0) {
        this.ornamentGroup.remove(this.ornamentGroup.children[0]);
      }
      this.particles = [...savedPhotos];
      this._createOrnamentsAndTree();
      this._createDust();
    }

    let rebuildSnow = false;
    if (typeof snowCount === 'number' && snowCount !== this.config.snowCount) {
      this.config.snowCount = snowCount;
      rebuildSnow = true;
    }
    if (typeof snowSize === 'number' && snowSize !== this.config.snowSizeBase) {
      this.config.snowSizeBase = snowSize;
      rebuildSnow = true;
    }
    if (rebuildSnow) {
      this._createSnow();
    }
    if (typeof snowSpeed === 'number') {
      this.config.snowSpeed = snowSpeed;
    }
    if (typeof rotationSpeed === 'number') {
      this.config.rotationSpeed = rotationSpeed;
    }
  }

  setManualRotate(dx, dy) {
    this.state.manualRotate.x = dx;
    this.state.manualRotate.y = dy;
  }

  setHandInput(hand) {
    this.state.hand.detected = Boolean(hand && hand.detected);
    this.state.hand.x = hand ? hand.x || 0 : 0;
    this.state.hand.y = hand ? hand.y || 0 : 0;
  }

  resetCameraAndRotation() {
    this.state.rotation = { x: 0.08, y: 0 };
    this.state.velocity = { x: 0, y: 0 };
    this._updateResponsiveLayout();
    this.setMode('TREE');
  }

  _bindInteractions() {
    const surface = this.renderer.domElement;
    surface.style.touchAction = 'none';

    const ptrs = new Map();
    let pinchDist = 0;
    let downX = 0;
    let downY = 0;
    let downTime = 0;
    let moved = false;

    surface.addEventListener('pointerdown', (e) => {
      if (!this.state.unwrapped) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        surface.setPointerCapture(e.pointerId);
      } catch (_) {}

      if (ptrs.size === 1) {
        downX = e.clientX;
        downY = e.clientY;
        downTime = performance.now();
        moved = false;
      }
      if (this.callbacks.onInteract) {
        this.callbacks.onInteract();
      }
    });

    surface.addEventListener('pointermove', (e) => {
      const p = ptrs.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;

      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 8) {
        moved = true;
      }

      if (ptrs.size === 1) {
        const vx = dy * 0.0045;
        const vy = dx * 0.0065;
        this.state.rotation.y += vy;
        this.state.rotation.x = Math.max(-0.95, Math.min(0.95, this.state.rotation.x + vx));
        this.state.velocity.x = vx * 0.55;
        this.state.velocity.y = vy * 0.55;
      } else if (ptrs.size === 2) {
        const pts = [...ptrs.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (pinchDist > 0) {
          this.camera.position.z = Math.max(
            26,
            Math.min(82, this.camera.position.z - (dist - pinchDist) * 0.22)
          );
        }
        pinchDist = dist;
        moved = true;
      }
    });

    const release = (e) => {
      const wasSingle = ptrs.size === 1 && ptrs.has(e.pointerId);
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinchDist = 0;

      if (
        wasSingle &&
        !moved &&
        this.state.unwrapped &&
        performance.now() - downTime < 320
      ) {
        this._handleCanvasTap(e.clientX, e.clientY);
      }
    };

    ['pointerup', 'pointercancel'].forEach((evt) => {
      surface.addEventListener(evt, release);
    });

    surface.addEventListener(
      'wheel',
      (e) => {
        if (!this.state.unwrapped) return;
        e.preventDefault();
        this.camera.position.z = Math.max(
          26,
          Math.min(82, this.camera.position.z + e.deltaY * 0.035)
        );
      },
      { passive: false }
    );
  }

  _handleCanvasTap(clientX, clientY) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);

    // 1. Check photo frames
    const photoHits = this.raycaster.intersectObjects(this.photoGroup.children, true);
    if (photoHits.length > 0) {
      let obj = photoHits[0].object;
      while (obj && !obj.userData.photoId && obj.parent) {
        obj = obj.parent;
      }
      if (obj && obj.userData.photoId) {
        this.focusPhotoMesh(obj);
        if (this.callbacks.onPhotoFocus) this.callbacks.onPhotoFocus();
        return;
      }
    }

    // 2. If currently focusing a photo and user taps background -> return
    if (this.state.mode === 'FOCUS') {
      this.exitFocus();
      return;
    }

    // 3. Check top star tap -> toggle TREE <-> SCATTER
    if (this.topStarMesh) {
      const starHits = this.raycaster.intersectObject(this.topStarMesh, false);
      if (starHits.length > 0) {
        this.setMode(this.state.mode === 'TREE' ? 'SCATTER' : 'TREE');
        if (this.callbacks.onStarTap) this.callbacks.onStarTap();
      }
    }
  }

  _updateResponsiveLayout() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const aspect = w / Math.max(h, 1);

    this.isMobile =
      (window.matchMedia &&
        (window.matchMedia('(max-width: 760px)').matches ||
          window.matchMedia('(hover: none) and (pointer: coarse)').matches)) ||
      /Android|iPhone|iPad|iPod|HarmonyOS|Mobile/i.test(navigator.userAgent);

    this.camera.aspect = aspect;
    this.camera.fov = aspect < 0.72 ? 46 : 42;
    this.camera.updateProjectionMatrix();

    if (aspect < 0.72) {
      this.camera.position.z = 59;
      this.mainGroup.position.y = -1.6;
    } else if (aspect < 1.05) {
      this.camera.position.z = 54;
      this.mainGroup.position.y = -1.4;
    } else {
      this.camera.position.z = 48;
      this.mainGroup.position.y = -1.1;
    }
  }

  _handleResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.6 : 2));
    this.composer.setSize(w, h);
    this._updateResponsiveLayout();
  }

  _animate() {
    if (this._disposed) return;
    this._rafId = requestAnimationFrame(() => this._animate());

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const et = this.clock.getElapsedTime();

    // Update snow
    if (this.snowMesh) {
      const range = this.config.snowRange;
      for (let i = 0; i < this.config.snowCount; i++) {
        this.snowMesh.getMatrixAt(i, this.snowDummy.matrix);
        this.snowDummy.matrix.decompose(
          this.snowDummy.position,
          this.snowDummy.quaternion,
          this.snowDummy.scale
        );
        const d = this.snowData[i];
        this.snowDummy.position.y -= d.vy * this.config.snowSpeed * dt;
        this.snowDummy.position.x += Math.sin(et * 0.5 + i) * 1.9 * dt;
        this.snowDummy.position.z += Math.cos(et * 0.35 + i) * 1.3 * dt;
        this.snowDummy.rotation.x += d.rx * dt;
        this.snowDummy.rotation.y += d.ry * dt;
        this.snowDummy.rotation.z += d.rz * dt;

        if (this.snowDummy.position.y < -range * 0.45) {
          this.snowDummy.position.y = range * 0.55;
          this.snowDummy.position.x = (Math.random() - 0.5) * range;
          this.snowDummy.position.z = (Math.random() - 0.5) * range;
        }
        this.snowDummy.updateMatrix();
        this.snowMesh.setMatrixAt(i, this.snowDummy.matrix);
      }
      this.snowMesh.instanceMatrix.needsUpdate = true;
    }

    // Rotation & inertia
    if (this.state.manualRotate.x !== 0 || this.state.manualRotate.y !== 0) {
      const s = this.config.rotationSpeed * 2.0;
      this.state.rotation.x += this.state.manualRotate.x * s * dt;
      this.state.rotation.y += this.state.manualRotate.y * s * dt;
    } else if (this.state.mode === 'SCATTER' && this.state.hand.detected) {
      const th = 0.28;
      const s = this.config.rotationSpeed * 1.1;
      if (Math.abs(this.state.hand.x) > th) {
        const sign = this.state.hand.x > 0 ? 1 : -1;
        this.state.rotation.y += sign * s * dt * (Math.abs(this.state.hand.x) - th);
      }
      if (Math.abs(this.state.hand.y) > th) {
        const sign = this.state.hand.y > 0 ? 1 : -1;
        this.state.rotation.x = Math.max(
          -0.95,
          Math.min(0.95, this.state.rotation.x + sign * s * 0.7 * dt * (Math.abs(this.state.hand.y) - th))
        );
      }
    } else {
      this.state.rotation.x = Math.max(
        -0.95,
        Math.min(0.95, this.state.rotation.x + this.state.velocity.x)
      );
      this.state.rotation.y += this.state.velocity.y;
      this.state.velocity.x *= Math.pow(0.06, dt);
      this.state.velocity.y *= Math.pow(0.06, dt);

      if (this.state.mode === 'TREE') {
        this.state.rotation.y += 0.28 * dt;
        this.state.rotation.x += (0.06 - this.state.rotation.x) * 1.8 * dt;
      } else if (this.state.mode === 'SCATTER') {
        this.state.rotation.y += 0.14 * this.config.rotationSpeed * dt;
      }
    }

    this.mainGroup.rotation.y = this.state.rotation.y;
    this.mainGroup.rotation.x = this.state.rotation.x;

    // Top star & halo gentle spin
    if (this.topStarMesh) {
      this.topStarMesh.rotation.y = et * 0.85;
      const starPulse = this.state.mode === 'SCATTER' ? 0.8 : 1.0 + 0.08 * Math.sin(et * 2.6);
      this.topStarMesh.scale.lerp(new THREE.Vector3(starPulse, starPulse, starPulse), 6 * dt);
    }
    if (this.topHaloMesh) {
      this.topHaloMesh.rotation.x = Math.PI / 2 + Math.sin(et * 0.9) * 0.35;
      this.topHaloMesh.rotation.y = et * 0.7;
      const haloScale = this.state.mode === 'TREE' ? 1.0 : 0.01;
      this.topHaloMesh.scale.lerp(new THREE.Vector3(haloScale, haloScale, haloScale), 6 * dt);
    }

    // Update ornaments, dust, and photo particles
    const mode = this.state.mode;
    const focusTarget = this.state.focusTarget;
    const focusScale = this.isMobile ? 2.55 : 3.2;
    const invMain = new THREE.Matrix4().copy(this.mainGroup.matrixWorld).invert();
    const targetVec = new THREE.Vector3();
    const scaleVec = new THREE.Vector3();

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      let target = p.posTree;

      if (mode === 'SCATTER') {
        target = p.posScatter;
      } else if (mode === 'FOCUS') {
        if (p.mesh === focusTarget) {
          const offset = new THREE.Vector3(0, 0.3, this.camera.position.z - 15.5);
          if (this.state.focusType === 1) offset.set(-1.5, 0.6, this.camera.position.z - 16.5);
          else if (this.state.focusType === 2) offset.set(1.4, 0.1, this.camera.position.z - 16.2);
          target = targetVec.copy(offset).applyMatrix4(invMain);
        } else {
          target = p.posScatter;
        }
      }

      const lerpSpeed = mode === 'FOCUS' && p.mesh === focusTarget ? 7.5 : 3.8;
      p.mesh.position.lerp(target, lerpSpeed * dt);

      if (mode === 'SCATTER') {
        p.mesh.rotation.x += p.spinSpeed.x * dt;
        p.mesh.rotation.y += p.spinSpeed.y * dt;
        p.mesh.rotation.z += p.spinSpeed.z * dt;
      } else if (mode === 'TREE') {
        p.mesh.rotation.x = THREE.MathUtils.lerp(p.mesh.rotation.x, 0, 2.5 * dt);
        p.mesh.rotation.z = THREE.MathUtils.lerp(p.mesh.rotation.z, 0, 2.5 * dt);
        if (p.type === 'PHOTO') {
          p.mesh.lookAt(
            p.mesh.position.x * 2,
            p.mesh.position.y,
            p.mesh.position.z * 2
          );
        } else {
          p.mesh.rotation.y += 0.45 * dt;
        }
      }

      if (mode === 'FOCUS' && p.mesh === focusTarget) {
        p.mesh.lookAt(this.camera.position);
        if (this.state.focusType === 1) p.mesh.rotateZ(0.1);
        else if (this.state.focusType === 2) p.mesh.rotateZ(-0.08);
      }

      let s = p.baseScale;
      if (p.isDust) {
        const pulse = 0.78 + 0.38 * Math.sin(et * 3.6 + p.mesh.id);
        s = mode === 'TREE' ? p.baseScale * 0.48 * pulse : p.baseScale * pulse;
      } else if (mode === 'SCATTER' && p.type === 'PHOTO') {
        s = p.baseScale * 1.95;
      } else if (mode === 'FOCUS') {
        s = p.mesh === focusTarget ? focusScale : p.baseScale * 0.72;
      }
      scaleVec.set(s, s, s);
      p.mesh.scale.lerp(scaleVec, 6 * dt);
    }

    this.composer.render();
  }

  dispose() {
    this._disposed = true;
    if (this._rafId) cancelAnimationFrame(this._rafId);
    window.removeEventListener('resize', this._onResize);
    this.renderer.dispose();
  }
}
