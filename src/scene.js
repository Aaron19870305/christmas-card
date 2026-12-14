import * as THREE from '../vendor/three/three.module.min.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';

export const LIGHT_MODES = [
  { name: '经典金绿流光', id: 0 },
  { name: '星河极光律动', id: 1 },
  { name: '暖金烛光呼吸', id: 2 },
  { name: '节日缤纷闪烁', id: 3 }
];

const TREE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uAssemble;
  uniform float uBurst;
  uniform float uPixelRatio;
  uniform float uLightMode;

  attribute vec3 aNebulaPos;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;
  attribute float aLayer; // 0: foliage, 1: garland, 2: star, 3: ground

  varying vec3 vColor;
  varying float vAlpha;
  varying float vLayer;

  float easeOutCubic(float x) {
    float inv = 1.0 - clamp(x, 0.0, 1.0);
    return 1.0 - inv * inv * inv;
  }

  void main() {
    vLayer = aLayer;

    // Height-staggered assembly so the tree builds smoothly from base to star
    float normH = clamp((position.y + 3.0) / 7.2, 0.0, 1.0);
    float delay = normH * 0.36;
    float localProgress = clamp((uAssemble - delay) / (1.0 - 0.36), 0.0, 1.0);
    float t = easeOutCubic(localProgress);

    // Swirling helical transition from nebula to tree
    vec3 pos = mix(aNebulaPos, position, t);
    float swirlAngle = (1.0 - t) * (3.6 - normH * 1.4) + uTime * (1.0 - t) * 0.18;
    float cs = cos(swirlAngle);
    float sn = sin(swirlAngle);
    pos.xz = mat2(cs, -sn, sn, cs) * pos.xz;

    // Initial unwrap outward burst
    vec3 dir = normalize(pos + vec3(0.0001, 0.1, 0.0001));
    pos += dir * uBurst * (1.1 + sin(aPhase) * 0.45);

    // Gentle living sway when assembled
    float breeze = sin(uTime * 1.15 + position.y * 0.7 + aPhase * 0.25) * 0.032 * t * normH;
    pos.x += breeze;
    pos.z += cos(uTime * 0.95 + position.y * 0.6) * 0.024 * t * normH;

    // Subtle floating breath in cover nebula state
    pos.y += sin(uTime * 0.9 + aPhase) * 0.18 * (1.0 - t);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    // Twinkle & light mode modulation
    float twinkle = 0.74 + 0.26 * sin(uTime * (2.2 + mod(aPhase, 2.0)) + aPhase * 6.2831);
    vec3 color = aColor;

    if (aLayer > 0.5 && aLayer < 1.5) {
      // Garland traveling wave
      float wave = 0.5 + 0.5 * sin(position.y * 2.5 - uTime * 3.4 + aPhase);
      if (uLightMode < 0.5) {
        twinkle = 0.72 + 0.55 * wave;
      } else if (uLightMode < 1.5) {
        vec3 aurora = mix(vec3(0.32, 0.96, 0.84), vec3(1.0, 0.84, 0.44), wave);
        color = mix(color, aurora, 0.72);
        twinkle = 0.75 + 0.55 * wave;
      } else if (uLightMode < 2.5) {
        float breath = 0.65 + 0.45 * sin(uTime * 1.6 + normH * 2.0);
        color = mix(color, vec3(1.0, 0.82, 0.42), 0.75);
        twinkle = breath;
      } else {
        float party = 0.5 + 0.5 * sin(uTime * 6.0 + aPhase * 12.0);
        vec3 festive = mix(vec3(1.0, 0.36, 0.46), vec3(0.45, 0.98, 0.72), party);
        color = mix(color, festive, 0.55);
        twinkle = 0.65 + 0.65 * party;
      }
    } else if (aLayer > 1.5 && aLayer < 2.5) {
      // Tree-top star radiance
      twinkle = 0.92 + 0.24 * sin(uTime * 3.2 + aPhase);
    } else if (aLayer < 0.5) {
      // Foliage subtle mode tint
      if (uLightMode > 0.5 && uLightMode < 1.5) {
        float shimmer = 0.5 + 0.5 * sin(position.y * 1.8 - uTime * 2.1 + aPhase);
        color = mix(color, vec3(0.28, 0.88, 0.76), 0.25 * shimmer);
      } else if (uLightMode >= 1.5 && uLightMode < 2.5) {
        color = mix(color, vec3(0.95, 0.78, 0.42), 0.18);
      }
    }

    float sizeScale = aSize * twinkle * uPixelRatio;
    // Slightly soften particles during cover nebula state
    sizeScale *= mix(0.88, 1.0, t);

    gl_PointSize = clamp(sizeScale * (210.0 / max(-mvPosition.z, 1.0)), 1.5, 42.0);
    vColor = color * (0.9 + 0.25 * twinkle);
    vAlpha = mix(0.62, 0.96, t) * (aLayer > 2.5 ? 0.65 : 1.0);
  }
`;

const TREE_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vLayer;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float dist = length(uv) * 2.0;
    if (dist > 1.0) discard;

    float core = exp(-dist * dist * 5.2);
    float halo = pow(max(0.0, 1.0 - dist), 2.2) * 0.55;
    float alpha = (core + halo) * vAlpha;

    // Hot white-gold center on bright garland & star particles
    float hotCenter = (vLayer > 0.5 && vLayer < 2.5) ? exp(-dist * dist * 12.0) * 0.65 : exp(-dist * dist * 14.0) * 0.25;
    vec3 finalColor = vColor + vec3(1.0, 0.96, 0.86) * hotCenter;

    gl_FragColor = vec4(finalColor, alpha);
  }
`;

const SNOW_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  attribute float aSize;
  attribute float aSpeed;
  attribute float aPhase;
  varying float vAlpha;

  void main() {
    vec3 pos = position;
    float heightSpan = 16.0;
    pos.y = mod(pos.y - uTime * aSpeed + 8.0, heightSpan) - 8.0;
    pos.x += sin(uTime * 0.55 + aPhase) * 0.45;
    pos.z += cos(uTime * 0.45 + aPhase * 1.3) * 0.45;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = clamp(aSize * uPixelRatio * (180.0 / max(-mvPosition.z, 1.0)), 1.2, 20.0);

    float edgeFade = smoothstep(-8.0, -5.5, pos.y) * (1.0 - smoothstep(5.5, 8.0, pos.y));
    vAlpha = edgeFade * (0.42 + 0.35 * sin(uTime * 1.4 + aPhase));
  }
`;

const SNOW_FRAGMENT_SHADER = /* glsl */ `
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float dist = length(uv) * 2.0;
    if (dist > 1.0) discard;

    float glow = pow(1.0 - dist, 2.0);
    gl_FragColor = vec4(0.92, 0.96, 1.0, glow * vAlpha);
  }
`;

const FIREWORK_VERTEX_SHADER = /* glsl */ `
  uniform float uPixelRatio;
  attribute float aSize;
  attribute float aLife;
  attribute vec3 aColor;
  varying vec3 vColor;
  varying float vLife;

  void main() {
    vColor = aColor;
    vLife = aLife;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = clamp(aSize * max(aLife, 0.0) * uPixelRatio * (210.0 / max(-mvPosition.z, 1.0)), 0.0, 28.0);
  }
`;

const FIREWORK_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vLife;

  void main() {
    if (vLife <= 0.01) discard;
    vec2 uv = gl_PointCoord - vec2(0.5);
    float dist = length(uv) * 2.0;
    if (dist > 1.0) discard;

    float core = exp(-dist * dist * 5.0);
    vec3 col = vColor + vec3(1.0, 0.95, 0.85) * exp(-dist * dist * 12.0) * 0.6;
    gl_FragColor = vec4(col, core * vLife);
  }
`;

/**
 * Generates a 5-pointed 3D star coordinate cluster around (0, centerY, 0).
 */
function sampleStarPoint(centerY, outerR, innerR, thickness) {
  const pts = 5;
  const sector = Math.floor(Math.random() * pts * 2);
  const a0 = (sector * Math.PI) / pts - Math.PI / 2;
  const a1 = ((sector + 1) * Math.PI) / pts - Math.PI / 2;
  const r0 = sector % 2 === 0 ? outerR : innerR;
  const r1 = sector % 2 === 0 ? innerR : outerR;

  const u = Math.random();
  const v = Math.random();
  // Sample inside triangle (origin, p0, p1) with bias toward edges for crisp silhouette
  const edgeBias = Math.pow(u, 0.55);
  const px0 = Math.cos(a0) * r0;
  const py0 = Math.sin(a0) * r0;
  const px1 = Math.cos(a1) * r1;
  const py1 = Math.sin(a1) * r1;

  const x = (px0 * (1 - v) + px1 * v) * edgeBias;
  const y = centerY + (py0 * (1 - v) + py1 * v) * edgeBias;
  const z = (Math.random() - 0.5) * thickness * (1 - edgeBias * 0.6);
  return [x, y, z];
}

export class ChristmasScene {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.isMobile = window.innerWidth < 768;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    this.state = 'cover'; // 'cover' | 'assembling' | 'tree'
    this.assembleStartTime = 0;
    this.assembleDuration = 2.4;
    this.lightModeIndex = 0;

    this.clock = new THREE.Clock();
    this.raycaster = new THREE.Raycaster();
    this.pointerNDC = new THREE.Vector2();

    this.fireworks = [];
    this.maxFireworkParticles = 720;

    this._rafId = null;
    this._disposed = false;

    this._initRenderer();
    this._initScene();
    this._buildTreeParticles();
    this._buildSnowParticles();
    this._buildFireworkSystem();
    this._buildStarHitTarget();
    this._initControls();
    this._updateResponsiveCamera();

    this._onResize = this._handleResize.bind(this);
    window.addEventListener('resize', this._onResize);

    this._animate();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !this.isMobile,
      alpha: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.setClearColor(0x000000, 0);
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      this.isMobile ? 48 : 42,
      window.innerWidth / window.innerHeight,
      0.1,
      80
    );
  }

  _initControls() {
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.enablePan = false;
    this.controls.minDistance = 6.2;
    this.controls.maxDistance = 19.5;
    this.controls.minPolarAngle = 0.35;
    this.controls.maxPolarAngle = Math.PI * 0.56;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.45;
    this.controls.enabled = false; // Enabled once unwrapped
  }

  _updateResponsiveCamera() {
    const aspect = window.innerWidth / window.innerHeight;
    this.isMobile = window.innerWidth < 768;
    this.camera.fov = aspect < 0.75 ? 50 : aspect < 1.1 ? 45 : 42;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    if (aspect < 0.75) {
      // Portrait mobile: keep tree centered comfortably above bottom greeting dock
      this.controls.target.set(0, 0.35, 0);
      if (this.state === 'cover') {
        this.camera.position.set(0, 1.3, 12.8);
      }
    } else if (aspect < 1.1) {
      // Square / tablet viewport: give extra top margin for the topper star
      this.controls.target.set(0, 0.5, 0);
      if (this.state === 'cover') {
        this.camera.position.set(0, 1.35, 11.6);
      }
    } else {
      this.controls.target.set(0, 0.58, 0);
      if (this.state === 'cover') {
        this.camera.position.set(0, 1.4, 10.6);
      }
    }
    this.controls.update();
  }

  _buildTreeParticles() {
    const foliageCount = this.isMobile ? 3400 : 5200;
    const garlandCount = this.isMobile ? 950 : 1400;
    const starCount = this.isMobile ? 280 : 420;
    const groundCount = this.isMobile ? 420 : 650;
    const total = foliageCount + garlandCount + starCount + groundCount;

    const positions = new Float32Array(total * 3);
    const nebulaPositions = new Float32Array(total * 3);
    const colors = new Float32Array(total * 3);
    const sizes = new Float32Array(total);
    const phases = new Float32Array(total);
    const layers = new Float32Array(total);

    const colDeepEmerald = new THREE.Color('#0f6d46');
    const colBrightJade = new THREE.Color('#22a66b');
    const colMintSpark = new THREE.Color('#6fe6a8');
    const colWarmGold = new THREE.Color('#ffd978');
    const colChampagne = new THREE.Color('#fff1c9');
    const colRuby = new THREE.Color('#ff5c6c');
    const colTmp = new THREE.Color();

    const treeBottomY = -2.75;
    const treeHeight = 6.2;
    const maxRadius = 2.45;
    const tiers = 6;

    let idx = 0;

    const assignNebula = (i, rBias = 1) => {
      const angle = Math.random() * Math.PI * 2;
      const dist = (2.2 + Math.pow(Math.random(), 0.7) * 5.8) * rBias;
      nebulaPositions[i * 3] = Math.cos(angle) * dist;
      nebulaPositions[i * 3 + 1] = (Math.random() - 0.45) * 6.5;
      nebulaPositions[i * 3 + 2] = Math.sin(angle) * dist;
    };

    // 1. Pine Foliage with scalloped branch tiers
    for (let k = 0; k < foliageCount; k++) {
      const h = Math.pow(Math.random(), 0.76); // Denser near lower/mid boughs
      const y = treeBottomY + h * treeHeight;

      // Scalloped tier silhouette
      const tierPhase = (h * tiers) % 1;
      const tierFlare = 0.78 + 0.34 * (1.0 - tierPhase);
      const coneR = maxRadius * Math.pow(1.0 - h, 0.88) * tierFlare;

      // Bias particles toward outer bough surface for crisp silhouette + soft inner volume
      const radialBias = Math.random() < 0.72
        ? 0.72 + Math.random() * 0.28
        : Math.pow(Math.random(), 0.6) * 0.72;
      const r = coneR * radialBias;
      const theta = Math.random() * Math.PI * 2;

      positions[idx * 3] = Math.cos(theta) * r;
      positions[idx * 3 + 1] = y + (Math.random() - 0.5) * 0.14;
      positions[idx * 3 + 2] = Math.sin(theta) * r;

      assignNebula(idx);

      // Rich emerald-to-gold gradient near outer tips
      const tipMix = Math.max(0, (radialBias - 0.82) / 0.18);
      if (Math.random() < 0.12 + tipMix * 0.18) {
        colTmp.copy(colWarmGold).lerp(colMintSpark, Math.random() * 0.45);
      } else {
        colTmp.copy(colDeepEmerald).lerp(colBrightJade, Math.random() * 0.85);
        if (tipMix > 0.4) {
          colTmp.lerp(colMintSpark, 0.35);
        }
      }

      colors[idx * 3] = colTmp.r;
      colors[idx * 3 + 1] = colTmp.g;
      colors[idx * 3 + 2] = colTmp.b;

      sizes[idx] = 0.65 + Math.random() * 0.85 + tipMix * 0.25;
      phases[idx] = Math.random() * Math.PI * 2;
      layers[idx] = 0;
      idx++;
    }

    // 2. Double Spiral Fairy Light Garlands & Ornaments
    for (let k = 0; k < garlandCount; k++) {
      const progress = k / garlandCount;
      const strand = k % 2;
      const turns = 5.2;
      const angle = progress * Math.PI * 2 * turns + strand * Math.PI;
      const y = treeBottomY + 0.12 + progress * (treeHeight - 0.25);

      const tierPhase = (progress * tiers) % 1;
      const tierFlare = 0.8 + 0.32 * (1.0 - tierPhase);
      const r = maxRadius * Math.pow(1.0 - progress, 0.88) * tierFlare + 0.08 + (Math.random() - 0.5) * 0.08;

      positions[idx * 3] = Math.cos(angle) * r;
      positions[idx * 3 + 1] = y + (Math.random() - 0.5) * 0.07;
      positions[idx * 3 + 2] = Math.sin(angle) * r;

      assignNebula(idx, 0.9);

      const roll = Math.random();
      if (roll < 0.58) {
        colTmp.copy(colWarmGold);
      } else if (roll < 0.84) {
        colTmp.copy(colChampagne);
      } else if (roll < 0.95) {
        colTmp.copy(colRuby);
      } else {
        colTmp.copy(colMintSpark);
      }

      colors[idx * 3] = colTmp.r;
      colors[idx * 3 + 1] = colTmp.g;
      colors[idx * 3 + 2] = colTmp.b;

      sizes[idx] = 1.05 + Math.random() * 1.1;
      phases[idx] = progress * 10.0 + Math.random() * 1.2;
      layers[idx] = 1;
      idx++;
    }

    // 3. Tree-Top Star Crown
    const starCenterY = treeBottomY + treeHeight + 0.42;
    this.starCenterY = starCenterY;
    for (let k = 0; k < starCount; k++) {
      const [sx, sy, sz] = sampleStarPoint(starCenterY, 0.52, 0.21, 0.16);
      positions[idx * 3] = sx;
      positions[idx * 3 + 1] = sy;
      positions[idx * 3 + 2] = sz;

      assignNebula(idx, 0.55);

      colTmp.copy(colChampagne).lerp(colWarmGold, Math.random() * 0.65);
      colors[idx * 3] = colTmp.r;
      colors[idx * 3 + 1] = colTmp.g;
      colors[idx * 3 + 2] = colTmp.b;

      sizes[idx] = 1.15 + Math.random() * 1.1;
      phases[idx] = Math.random() * Math.PI * 2;
      layers[idx] = 2;
      idx++;
    }

    // 4. Ground Starlight Pool
    for (let k = 0; k < groundCount; k++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 0.35 + Math.pow(Math.random(), 0.7) * 3.1;
      positions[idx * 3] = Math.cos(angle) * radius;
      positions[idx * 3 + 1] = treeBottomY - 0.12 + (Math.random() - 0.5) * 0.08;
      positions[idx * 3 + 2] = Math.sin(angle) * radius;

      assignNebula(idx, 1.1);

      colTmp.copy(colWarmGold).lerp(colDeepEmerald, Math.random() * 0.45);
      colors[idx * 3] = colTmp.r;
      colors[idx * 3 + 1] = colTmp.g;
      colors[idx * 3 + 2] = colTmp.b;

      sizes[idx] = 0.65 + Math.random() * 0.8;
      phases[idx] = Math.random() * Math.PI * 2;
      layers[idx] = 3;
      idx++;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aNebulaPos', new THREE.BufferAttribute(nebulaPositions, 3));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geometry.setAttribute('aLayer', new THREE.BufferAttribute(layers, 1));

    this.treeUniforms = {
      uTime: { value: 0 },
      uAssemble: { value: 0 },
      uBurst: { value: 0 },
      uPixelRatio: { value: this.pixelRatio },
      uLightMode: { value: 0 }
    };

    const material = new THREE.ShaderMaterial({
      uniforms: this.treeUniforms,
      vertexShader: TREE_VERTEX_SHADER,
      fragmentShader: TREE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    this.treePoints = new THREE.Points(geometry, material);
    this.scene.add(this.treePoints);
  }

  _buildSnowParticles() {
    const snowCount = this.isMobile ? 750 : 1200;
    const positions = new Float32Array(snowCount * 3);
    const sizes = new Float32Array(snowCount);
    const speeds = new Float32Array(snowCount);
    const phases = new Float32Array(snowCount);

    for (let i = 0; i < snowCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 22;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 16;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 22;
      sizes[i] = 0.5 + Math.random() * 1.1;
      speeds[i] = 0.55 + Math.random() * 0.95;
      phases[i] = Math.random() * Math.PI * 2;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.snowUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: this.pixelRatio }
    };

    const material = new THREE.ShaderMaterial({
      uniforms: this.snowUniforms,
      vertexShader: SNOW_VERTEX_SHADER,
      fragmentShader: SNOW_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    this.snowPoints = new THREE.Points(geometry, material);
    this.scene.add(this.snowPoints);
  }

  _buildFireworkSystem() {
    const n = this.maxFireworkParticles;
    this.fwPositions = new Float32Array(n * 3);
    this.fwVelocities = new Float32Array(n * 3);
    this.fwColors = new Float32Array(n * 3);
    this.fwSizes = new Float32Array(n);
    this.fwLives = new Float32Array(n);
    this.fwCursor = 0;

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.fwPositions, 3));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(this.fwColors, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(this.fwSizes, 1));
    geometry.setAttribute('aLife', new THREE.BufferAttribute(this.fwLives, 1));

    this.fwUniforms = {
      uPixelRatio: { value: this.pixelRatio }
    };

    const material = new THREE.ShaderMaterial({
      uniforms: this.fwUniforms,
      vertexShader: FIREWORK_VERTEX_SHADER,
      fragmentShader: FIREWORK_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    this.fireworkPoints = new THREE.Points(geometry, material);
    this.fireworkPoints.frustumCulled = false;
    this.scene.add(this.fireworkPoints);
  }

  _buildStarHitTarget() {
    const hitGeo = new THREE.SphereGeometry(0.9, 12, 12);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.starHitMesh = new THREE.Mesh(hitGeo, hitMat);
    this.starHitMesh.position.set(0, this.starCenterY, 0);
    this.scene.add(this.starHitMesh);
  }

  triggerUnwrap() {
    if (this.state !== 'cover') return;
    this.state = 'assembling';
    this.assembleStartTime = this.clock.getElapsedTime();
    this.controls.enabled = true;
    this.controls.autoRotateSpeed = 0.65;

    // Launch two celebratory stardust bursts around the tree crown
    this.spawnFireworkAtWorld(new THREE.Vector3(-1.3, 2.2, 0.4));
    this.spawnFireworkAtWorld(new THREE.Vector3(1.3, 2.5, -0.3));
  }

  cycleLightMode() {
    this.lightModeIndex = (this.lightModeIndex + 1) % LIGHT_MODES.length;
    this.treeUniforms.uLightMode.value = this.lightModeIndex;
    this.spawnFireworkAtWorld(new THREE.Vector3(0, this.starCenterY, 0));
    return LIGHT_MODES[this.lightModeIndex];
  }

  handleTap(clientX, clientY) {
    if (this.state === 'cover') return null;

    const rect = this.canvas.getBoundingClientRect();
    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const starHits = this.raycaster.intersectObject(this.starHitMesh, false);
    if (starHits.length > 0) {
      const mode = this.cycleLightMode();
      return { type: 'star', mode };
    }

    // Spawn firework in 3D space along ray at comfortable viewing plane
    const ray = this.raycaster.ray;
    const distance = this.isMobile ? 10.5 : 8.8;
    const targetPoint = new THREE.Vector3()
      .copy(ray.origin)
      .addScaledVector(ray.direction, distance);
    this.spawnFireworkAtWorld(targetPoint);
    return { type: 'firework' };
  }

  spawnFireworkAtWorld(origin) {
    const burstCount = 96;
    const palette = [
      new THREE.Color('#ffd978'),
      new THREE.Color('#fff2cc'),
      new THREE.Color('#ff8e9e'),
      new THREE.Color('#70f2b8')
    ];

    for (let i = 0; i < burstCount; i++) {
      const idx = this.fwCursor;
      this.fwCursor = (this.fwCursor + 1) % this.maxFireworkParticles;

      this.fwPositions[idx * 3] = origin.x;
      this.fwPositions[idx * 3 + 1] = origin.y;
      this.fwPositions[idx * 3 + 2] = origin.z;

      // Uniform spherical shell velocity
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const speed = 1.6 + Math.random() * 2.8;

      this.fwVelocities[idx * 3] = Math.sin(phi) * Math.cos(theta) * speed;
      this.fwVelocities[idx * 3 + 1] = Math.cos(phi) * speed + 0.55;
      this.fwVelocities[idx * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;

      const c = palette[Math.floor(Math.random() * palette.length)];
      this.fwColors[idx * 3] = c.r;
      this.fwColors[idx * 3 + 1] = c.g;
      this.fwColors[idx * 3 + 2] = c.b;

      this.fwSizes[idx] = 1.0 + Math.random() * 1.45;
      this.fwLives[idx] = 0.85 + Math.random() * 0.35;
    }

    const geo = this.fireworkPoints.geometry;
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aColor.needsUpdate = true;
    geo.attributes.aSize.needsUpdate = true;
    geo.attributes.aLife.needsUpdate = true;
  }

  _updateFireworks(dt) {
    let active = false;
    const drag = Math.pow(0.24, dt);

    for (let i = 0; i < this.maxFireworkParticles; i++) {
      if (this.fwLives[i] <= 0) continue;
      active = true;

      this.fwVelocities[i * 3] *= drag;
      this.fwVelocities[i * 3 + 1] = this.fwVelocities[i * 3 + 1] * drag - 1.55 * dt;
      this.fwVelocities[i * 3 + 2] *= drag;

      this.fwPositions[i * 3] += this.fwVelocities[i * 3] * dt;
      this.fwPositions[i * 3 + 1] += this.fwVelocities[i * 3 + 1] * dt;
      this.fwPositions[i * 3 + 2] += this.fwVelocities[i * 3 + 2] * dt;

      this.fwLives[i] = Math.max(0, this.fwLives[i] - dt * 0.72);
    }

    if (active) {
      const geo = this.fireworkPoints.geometry;
      geo.attributes.position.needsUpdate = true;
      geo.attributes.aLife.needsUpdate = true;
    }
  }

  _animate() {
    if (this._disposed) return;
    this._rafId = requestAnimationFrame(() => this._animate());

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.getElapsedTime();

    this.treeUniforms.uTime.value = elapsed;
    this.snowUniforms.uTime.value = elapsed;

    if (this.state === 'assembling') {
      const p = Math.min((elapsed - this.assembleStartTime) / this.assembleDuration, 1);
      this.treeUniforms.uAssemble.value = p;
      // Smooth burst peak early in unwrap then decay to 0
      this.treeUniforms.uBurst.value = Math.sin(Math.min(p * 2.2, 1) * Math.PI) * (1 - p);

      if (p >= 1) {
        this.state = 'tree';
        this.treeUniforms.uAssemble.value = 1;
        this.treeUniforms.uBurst.value = 0;
        if (this.callbacks.onAssembled) {
          this.callbacks.onAssembled();
        }
      }
    }

    this._updateFireworks(dt);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  _handleResize() {
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.treeUniforms.uPixelRatio.value = this.pixelRatio;
    this.snowUniforms.uPixelRatio.value = this.pixelRatio;
    this.fwUniforms.uPixelRatio.value = this.pixelRatio;
    this._updateResponsiveCamera();
  }

  dispose() {
    this._disposed = true;
    if (this._rafId) cancelAnimationFrame(this._rafId);
    window.removeEventListener('resize', this._onResize);
    this.controls.dispose();
    this.renderer.dispose();
  }
}
