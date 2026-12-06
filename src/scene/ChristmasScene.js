import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  TREE_VERTEX_SHADER,
  TREE_FRAGMENT_SHADER,
  SNOW_VERTEX_SHADER,
  SNOW_FRAGMENT_SHADER,
  FIREWORK_VERTEX_SHADER,
  FIREWORK_FRAGMENT_SHADER,
} from './shaders.js';
import {
  createTreeParticleData,
  applyThemeToTreeGeometry,
  createSnowAndStarsGeometry,
} from './treeGeometry.js';

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uTopColor;
  uniform vec3 uBottomColor;
  uniform vec3 uAuraColor;
  varying vec3 vWorldDir;

  void main() {
    float h = clamp(vWorldDir.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 sky = mix(uBottomColor, uTopColor, smoothstep(0.18, 0.85, h));

    // Subtle luminous horizon aura behind the tree
    float horizonGlow = exp(-pow((vWorldDir.y + 0.04) * 3.8, 2.0)) * 0.24;
    sky += uAuraColor * horizonGlow;

    gl_FragColor = vec4(sky, 1.0);
  }
`;

class FireworkPool {
  constructor(maxParticles = 540) {
    this.max = maxParticles;
    this.positions = new Float32Array(maxParticles * 3);
    this.velocities = new Float32Array(maxParticles * 3);
    this.colors = new Float32Array(maxParticles * 3);
    this.sizes = new Float32Array(maxParticles);
    this.alphas = new Float32Array(maxParticles);
    this.ages = new Float32Array(maxParticles);
    this.lifetimes = new Float32Array(maxParticles);
    this.cursor = 0;
    this.activeCount = 0;

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    this.geometry.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
      },
      vertexShader: FIREWORK_VERTEX_SHADER,
      fragmentShader: FIREWORK_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
  }

  spawnBurst(origin, paletteColors, count = 140, speedScale = 1.0) {
    const colObjs = paletteColors.map((hex) => new THREE.Color(hex));
    for (let i = 0; i < count; i++) {
      const idx = this.cursor;
      this.cursor = (this.cursor + 1) % this.max;

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = (1.15 + Math.pow(Math.random(), 0.7) * 2.25) * speedScale;

      this.positions[idx * 3] = origin.x;
      this.positions[idx * 3 + 1] = origin.y;
      this.positions[idx * 3 + 2] = origin.z;

      this.velocities[idx * 3] = Math.sin(phi) * Math.cos(theta) * speed;
      this.velocities[idx * 3 + 1] = Math.cos(phi) * speed + 0.55;
      this.velocities[idx * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;

      const c = colObjs[i % colObjs.length];
      this.colors[idx * 3] = c.r;
      this.colors[idx * 3 + 1] = c.g;
      this.colors[idx * 3 + 2] = c.b;

      this.sizes[idx] = 0.2 + Math.random() * 0.2;
      this.alphas[idx] = 1.0;
      this.ages[idx] = 0.001;
      this.lifetimes[idx] = 1.9 + Math.random() * 1.15;
    }
    this.activeCount = this.max;
    this.geometry.getAttribute('aColor').needsUpdate = true;
    this.geometry.getAttribute('aSize').needsUpdate = true;
  }

  update(dt) {
    if (this.activeCount === 0) return;

    let anyAlive = false;
    const drag = Math.pow(0.32, dt);
    const gravity = 1.32 * dt;

    for (let i = 0; i < this.max; i++) {
      const life = this.lifetimes[i];
      if (life <= 0) continue;

      this.ages[i] += dt;
      if (this.ages[i] >= life) {
        this.lifetimes[i] = 0;
        this.alphas[i] = 0;
        continue;
      }

      anyAlive = true;
      const vx = this.velocities[i * 3] * drag;
      const vy = (this.velocities[i * 3 + 1] - gravity) * drag;
      const vz = this.velocities[i * 3 + 2] * drag;

      this.velocities[i * 3] = vx;
      this.velocities[i * 3 + 1] = vy;
      this.velocities[i * 3 + 2] = vz;

      this.positions[i * 3] += vx * dt;
      this.positions[i * 3 + 1] += vy * dt;
      this.positions[i * 3 + 2] += vz * dt;

      const progress = this.ages[i] / life;
      // Sharp fade near end with slight shimmer
      this.alphas[i] = Math.pow(1.0 - progress, 1.45) * (0.78 + 0.22 * Math.sin(this.ages[i] * 20.0 + i));
    }

    if (!anyAlive) {
      this.activeCount = 0;
    }

    this.geometry.getAttribute('position').needsUpdate = true;
    this.geometry.getAttribute('aAlpha').needsUpdate = true;
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}

export class ChristmasScene {
  constructor(canvas, initialTheme) {
    this.canvas = canvas;
    this.theme = initialTheme;
    this.disposed = false;
    this.rafId = null;

    this.state = {
      assembled: false,
      assembleProgress: 0.0, // 0 = Galaxy vortex, 1 = Christmas tree
      morphStart: 0.0,
      morphTarget: 0.0,
      morphElapsed: 0.0,
      morphDuration: 3.2,
      morphActive: false,
      waveProgress: -0.5,
      waveActive: false,
      mouseActive: 0.0,
      targetMouseActive: 0.0,
    };

    this.clock = new THREE.Clock();
    this.pointerNDC = new THREE.Vector2(99, 99);
    this.raycaster = new THREE.Raycaster();
    this.interactionPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this.mouseWorld = new THREE.Vector3(0, 0.5, 0);
    this._tmpCamDir = new THREE.Vector3();
    this._tmpHit = new THREE.Vector3();
    this._planeOrigin = new THREE.Vector3(0, 0.4, 0);
    this._fpsFrames = 0;
    this._fpsTime = 0;
    this._lowFpsAdjusted = false;
    this.currentFps = 60;
    this.onFpsSample = null;
    this.pendingTimers = [];
    this._assembleWaveTimer = null;

    this._initRenderer();
    this._initScene();
    this._initControls();
    this._bindEvents();
    this._updateResponsiveCamera();
    this._animate();
  }

  _initRenderer() {
    const area = window.innerWidth * window.innerHeight;
    const rawDpr = window.devicePixelRatio || 1;
    this.pixelRatio = area > 1900000 ? 1.0 : Math.min(rawDpr, 1.25);
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.24;

    this.scene = new THREE.Scene();

    const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
    this.camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 120);
    this.camera.position.set(0, 1.45, 14.5);
  }

  _initScene() {
    // 1. Velvet Night Sky Gradient Backdrop Sphere
    const skyGeo = new THREE.SphereGeometry(65, 32, 24);
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTopColor: { value: new THREE.Color(this.theme.bgTop) },
        uBottomColor: { value: new THREE.Color(this.theme.bgBottom) },
        uAuraColor: { value: new THREE.Color(this.theme.baseGlow) },
      },
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(this.skyMesh);

    // 2. Main Tree / Galaxy Morphing Particle System
    this.treeGeo = createTreeParticleData(this.theme);
    this.treeMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.pixelRatio },
        uAssemble: { value: 0 },
        uWaveProgress: { value: -0.5 },
        uMouse3D: { value: new THREE.Vector3(0, 0, 0) },
        uMouseActive: { value: 0 },
      },
      vertexShader: TREE_VERTEX_SHADER,
      fragmentShader: TREE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.treePoints = new THREE.Points(this.treeGeo, this.treeMat);
    this.treePoints.frustumCulled = false;
    this.scene.add(this.treePoints);

    // 3. Ambient Falling Snow & Distant Stars
    this.snowGeo = createSnowAndStarsGeometry(this.theme);
    this.snowMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.pixelRatio },
      },
      vertexShader: SNOW_VERTEX_SHADER,
      fragmentShader: SNOW_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.snowPoints = new THREE.Points(this.snowGeo, this.snowMat);
    this.snowPoints.frustumCulled = false;
    this.scene.add(this.snowPoints);

    // 4. Celebratory Wish Fireworks Pool
    this.fireworks = new FireworkPool(540);
    this.scene.add(this.fireworks.points);
  }

  _initControls() {
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.target.set(0, 0.58, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.enablePan = false;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.3;
    this.controls.minDistance = 6.2;
    this.controls.maxDistance = 21.0;
    this.controls.minPolarAngle = Math.PI * 0.16;
    this.controls.maxPolarAngle = Math.PI * 0.68;

    this._resumeRotateTimer = null;
    this._onControlsStart = () => {
      this.controls.autoRotate = false;
      if (this._resumeRotateTimer) clearTimeout(this._resumeRotateTimer);
    };
    this._onControlsEnd = () => {
      if (this._resumeRotateTimer) clearTimeout(this._resumeRotateTimer);
      this._resumeRotateTimer = setTimeout(() => {
        if (!this.disposed) this.controls.autoRotate = true;
      }, 2800);
    };
    this.controls.addEventListener('start', this._onControlsStart);
    this.controls.addEventListener('end', this._onControlsEnd);
  }

  _applyPixelRatio(pr) {
    this.pixelRatio = pr;
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h, false);
    this.treeMat.uniforms.uPixelRatio.value = this.pixelRatio;
    this.snowMat.uniforms.uPixelRatio.value = this.pixelRatio;
    this.fireworks.material.uniforms.uPixelRatio.value = this.pixelRatio;
  }

  _bindEvents() {
    this._onResize = () => {
      if (this.disposed) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const area = w * h;
      const maxPr = this._lowFpsAdjusted ? 1.0 : (area > 1900000 ? 1.0 : 1.25);
      const pr = Math.min(window.devicePixelRatio || 1, maxPr);

      this.camera.aspect = w / Math.max(h, 1);
      this.camera.updateProjectionMatrix();
      this._applyPixelRatio(pr);

      this._updateResponsiveCamera();
    };

    this._onPointerMove = (e) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      this.pointerNDC.x = (e.clientX / w) * 2 - 1;
      this.pointerNDC.y = -(e.clientY / h) * 2 + 1;
      this.state.targetMouseActive = 1.0;
    };

    this._onPointerLeave = () => {
      this.state.targetMouseActive = 0.0;
    };

    window.addEventListener('resize', this._onResize);
    this.canvas.addEventListener('pointermove', this._onPointerMove, { passive: true });
    this.canvas.addEventListener('pointerdown', this._onPointerMove, { passive: true });
    this.canvas.addEventListener('pointerleave', this._onPointerLeave);
  }

  _updateResponsiveCamera() {
    const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
    const targetDist = aspect < 0.72 ? 18.2 : aspect < 1.0 ? 16.2 : 14.4;
    const currentDir = this.camera.position.clone().sub(this.controls.target);
    const len = currentDir.length();
    if (len > 0.01 && Math.abs(len - targetDist) > 1.8) {
      currentDir.normalize().multiplyScalar(targetDist);
      this.camera.position.copy(this.controls.target).add(currentDir);
    }
    this.controls.target.set(0, aspect < 0.75 ? 0.3 : 0.58, 0);
  }

  setTheme(theme) {
    this.theme = theme;
    applyThemeToTreeGeometry(this.treeGeo, theme);
    this.skyMat.uniforms.uTopColor.value.set(theme.bgTop);
    this.skyMat.uniforms.uBottomColor.value.set(theme.bgBottom);
    this.skyMat.uniforms.uAuraColor.value.set(theme.baseGlow);

    // Update snowfall tint subtly
    const snowCol = new THREE.Color(theme.snowTint);
    const snowAttr = this.snowGeo.getAttribute('aColor');
    const depthAttr = this.snowGeo.getAttribute('aDepth');
    for (let i = 0; i < snowAttr.count; i++) {
      if (depthAttr.getX(i) >= 0.35) {
        snowAttr.setXYZ(
          i,
          THREE.MathUtils.lerp(snowCol.r, 1, 0.25),
          THREE.MathUtils.lerp(snowCol.g, 1, 0.25),
          THREE.MathUtils.lerp(snowCol.b, 1, 0.25)
        );
      }
    }
    snowAttr.needsUpdate = true;
  }

  assembleTree(assembled = true) {
    this.state.assembled = assembled;
    this.state.morphStart = this.state.assembleProgress;
    this.state.morphTarget = assembled ? 1.0 : 0.0;
    this.state.morphElapsed = 0.0;
    this.state.morphDuration = assembled ? 3.2 : 2.6;
    this.state.morphActive = true;
    if (this._assembleWaveTimer) {
      clearTimeout(this._assembleWaveTimer);
      this._assembleWaveTimer = null;
    }
    if (assembled) {
      this._assembleWaveTimer = setTimeout(() => {
        if (this.state.assembled && !this.disposed) this.triggerWishWave();
      }, 1850);
    }
  }

  toggleMorph() {
    this.assembleTree(!this.state.assembled);
    return this.state.assembled;
  }

  triggerWishWave() {
    this.state.waveActive = true;
    this.state.waveProgress = -0.22;
  }

  triggerWishFireworks() {
    this.triggerWishWave();
    const palette = [
      this.theme.ribbonA,
      this.theme.starCore,
      ...this.theme.ornaments.slice(0, 3),
    ];

    this.fireworks.spawnBurst(new THREE.Vector3(-2.6, 4.9, -1.2), palette, 105, 0.92);
    this._schedule(() => {
      if (!this.disposed) {
        this.fireworks.spawnBurst(new THREE.Vector3(2.8, 5.4, -0.8), palette, 115, 0.96);
      }
    }, 360);
    this._schedule(() => {
      if (!this.disposed) {
        this.fireworks.spawnBurst(new THREE.Vector3(0.15, 6.2, -1.8), palette, 130, 1.04);
      }
    }, 760);
  }

  _schedule(fn, delayMs) {
    const id = setTimeout(fn, delayMs);
    this.pendingTimers.push(id);
  }

  _updateInteractionPlane() {
    this.camera.getWorldDirection(this._tmpCamDir);
    this.interactionPlane.setFromNormalAndCoplanarPoint(this._tmpCamDir.negate(), this._planeOrigin);
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    if (this.raycaster.ray.intersectPlane(this.interactionPlane, this._tmpHit)) {
      this.mouseWorld.lerp(this._tmpHit, 0.22);
    }
  }

  _animate = () => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this._animate);

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;

    // Sample FPS every 0.8s & step down resolution automatically if FPS drops below 42
    this._fpsFrames += 1;
    this._fpsTime += dt;
    if (this._fpsTime >= 0.8) {
      const avgFps = this._fpsFrames / this._fpsTime;
      this.currentFps = Math.round(avgFps);
      if (this.onFpsSample) this.onFpsSample(this.currentFps, this.pixelRatio);
      if (!this._lowFpsAdjusted && avgFps < 42 && this.pixelRatio > 1.0) {
        this._lowFpsAdjusted = true;
        this._applyPixelRatio(1.0);
      } else if (avgFps < 28 && this.pixelRatio > 0.85) {
        this._lowFpsAdjusted = true;
        this._applyPixelRatio(0.85);
      }
      this._fpsFrames = 0;
      this._fpsTime = 0;
    }

    // Smooth time-based cubic ease-in-out morph interpolation
    if (this.state.morphActive) {
      this.state.morphElapsed += dt;
      const rawT = Math.min(1.0, this.state.morphElapsed / this.state.morphDuration);
      const ease =
        rawT < 0.5
          ? 4.0 * rawT * rawT * rawT
          : 1.0 - Math.pow(-2.0 * rawT + 2.0, 3.0) / 2.0;
      this.state.assembleProgress = THREE.MathUtils.lerp(
        this.state.morphStart,
        this.state.morphTarget,
        ease
      );
      if (rawT >= 1.0) {
        this.state.morphActive = false;
        this.state.assembleProgress = this.state.morphTarget;
      }
    }

    // Wish wave sweep
    if (this.state.waveActive) {
      this.state.waveProgress += dt * 0.42;
      if (this.state.waveProgress > 1.45) {
        this.state.waveActive = false;
        this.state.waveProgress = -0.5;
      }
    }

    // Mouse ripple damping
    this.state.mouseActive += (this.state.targetMouseActive - this.state.mouseActive) * Math.min(1, dt * 6.0);
    if (this.state.mouseActive > 0.01) {
      this._updateInteractionPlane();
    }

    this.treeMat.uniforms.uTime.value = elapsed;
    this.treeMat.uniforms.uAssemble.value = this.state.assembleProgress;
    this.treeMat.uniforms.uWaveProgress.value = this.state.waveProgress;
    this.treeMat.uniforms.uMouse3D.value.copy(this.mouseWorld);
    this.treeMat.uniforms.uMouseActive.value = this.state.mouseActive;

    this.snowMat.uniforms.uTime.value = elapsed;
    this.fireworks.update(dt);

    // Pass dt so autoRotate speed stays consistent on 120Hz/144Hz/240Hz displays
    this.controls.update(dt);
    this.renderer.render(this.scene, this.camera);
  };

  /**
   * Renders a fresh frame synchronously and composites a high-res keepsake postcard PNG.
   */
  capturePostcard(cardConfig) {
    this.renderer.render(this.scene, this.camera);
    const glCanvas = this.renderer.domElement;
    const width = glCanvas.width;
    const height = glCanvas.height;

    const out = document.createElement('canvas');
    out.width = width;
    out.height = height;
    const ctx = out.getContext('2d');

    ctx.drawImage(glCanvas, 0, 0, width, height);

    const minDim = Math.min(width, height);
    const pad = Math.round(minDim * 0.036);
    const corner = Math.round(minDim * 0.025);

    // Subtle bottom vignette for crisp postcard typography
    const grad = ctx.createLinearGradient(0, height * 0.58, 0, height);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(3,6,14,0.72)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, height * 0.58, width, height * 0.42);

    // Fine golden postcard inner frame
    ctx.strokeStyle = this.theme.uiBorder;
    ctx.lineWidth = Math.max(1.5, minDim * 0.0022);
    ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);

    // Corner accents
    ctx.strokeStyle = this.theme.uiAccent;
    ctx.lineWidth = Math.max(2, minDim * 0.0035);
    const corners = [
      [pad, pad + corner, pad, pad, pad + corner, pad],
      [width - pad - corner, pad, width - pad, pad, width - pad, pad + corner],
      [pad, height - pad - corner, pad, height - pad, pad + corner, height - pad],
      [width - pad - corner, height - pad, width - pad, height - pad, width - pad, height - pad - corner],
    ];
    for (const [x1, y1, x2, y2, x3, y3] of corners) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x3, y3);
      ctx.stroke();
    }

    // Header & Recipient / Sender inscription with responsive wrapping
    const textPad = pad + Math.round(minDim * 0.036);
    const maxTextWidth = Math.max(120, width - textPad * 2);
    const titleSize = Math.round(minDim * 0.036);
    const bodySize = Math.round(minDim * 0.022);
    const metaSize = Math.round(minDim * 0.018);

    const wrapLines = (text, maxWidth, maxLines) => {
      const paragraphs = (text || '').replace(/\r\n/g, '\n').split('\n');
      const lines = [];
      for (const para of paragraphs) {
        let current = '';
        for (const ch of para) {
          const next = current + ch;
          if (ctx.measureText(next).width > maxWidth && current) {
            lines.push(current);
            current = ch;
            if (lines.length >= maxLines) break;
          } else {
            current = next;
          }
        }
        if (lines.length >= maxLines) break;
        if (current) lines.push(current);
      }
      if (lines.length > maxLines) lines.length = maxLines;
      return lines;
    };

    ctx.textBaseline = 'top';
    ctx.fillStyle = this.theme.uiAccent;
    ctx.font = `600 ${metaSize}px "Songti SC", "Noto Serif SC", Georgia, serif`;
    ctx.fillText('MERRY CHRISTMAS · 2026', textPad, textPad, maxTextWidth);

    ctx.textBaseline = 'bottom';
    ctx.fillStyle = 'rgba(240,244,255,0.84)';
    ctx.font = `400 ${bodySize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    const msgLines = wrapLines(cardConfig.msg, maxTextWidth, 2);
    const lineGap = Math.round(bodySize * 1.45);
    const msgBlockHeight = msgLines.length * lineGap;
    const footerY = height - textPad;

    ctx.fillStyle = this.theme.uiAccent;
    ctx.font = `500 ${metaSize}px "Songti SC", "Noto Serif SC", Georgia, serif`;
    ctx.fillText(`From ${cardConfig.from}`, textPad, footerY, maxTextWidth);

    ctx.fillStyle = 'rgba(240,244,255,0.84)';
    ctx.font = `400 ${bodySize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    const msgBottomY = footerY - Math.round(metaSize * 1.65);
    for (let i = 0; i < msgLines.length; i++) {
      const y = msgBottomY - (msgLines.length - 1 - i) * lineGap;
      ctx.fillText(msgLines[i], textPad, y, maxTextWidth);
    }

    ctx.fillStyle = 'rgba(255,255,255,0.94)';
    ctx.font = `600 ${titleSize}px "Songti SC", "Noto Serif SC", Georgia, serif`;
    ctx.fillText(`To ${cardConfig.to}`, textPad, msgBottomY - msgBlockHeight - Math.round(bodySize * 0.45), maxTextWidth);

    return out.toDataURL('image/png');
  }

  dispose() {
    this.disposed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    for (const id of this.pendingTimers) clearTimeout(id);
    if (this._assembleWaveTimer) clearTimeout(this._assembleWaveTimer);
    if (this._resumeRotateTimer) clearTimeout(this._resumeRotateTimer);

    window.removeEventListener('resize', this._onResize);
    this.canvas.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerdown', this._onPointerMove);
    this.canvas.removeEventListener('pointerleave', this._onPointerLeave);

    this.controls.removeEventListener('start', this._onControlsStart);
    this.controls.removeEventListener('end', this._onControlsEnd);
    this.controls.dispose();

    this.treeGeo.dispose();
    this.treeMat.dispose();
    this.snowGeo.dispose();
    this.snowMat.dispose();
    this.skyMesh.geometry.dispose();
    this.skyMat.dispose();
    this.fireworks.dispose();
    this.renderer.dispose();
  }
}
