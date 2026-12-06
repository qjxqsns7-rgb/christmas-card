import * as THREE from 'three';

const GOLDEN_ANGLE = 2.399963229728653;

// Deterministic fast PRNG so tree layout looks balanced & repeatable every load
function createRng(seed = 20261225) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function getTreeEnvelopeRadius(h) {
  return (1.0 - h * 0.945) * 3.05;
}

export function createTreeParticleData(theme) {
  const rand = createRng(20261225);

  const foliageCount = 9600;
  const trunkCount = 420;
  const ribbonCount = 1900;
  const ornamentCount = 200;
  const ornamentHaloCount = ornamentCount * 2;
  const starCount = 620;
  const groundCount = 1400;
  const auraCount = 24;

  const total =
    foliageCount +
    trunkCount +
    ribbonCount +
    ornamentCount +
    ornamentHaloCount +
    starCount +
    groundCount +
    auraCount;

  const positions = new Float32Array(total * 3);
  const scatterPositions = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  const scatterColors = new Float32Array(total * 3);
  const sizes = new Float32Array(total);
  const phases = new Float32Array(total);
  const kinds = new Float32Array(total);
  const orders = new Float32Array(total);

  // Compact metadata for instant live re-theming without rebuilding vertex buffers
  const roleTag = new Uint8Array(total); // 0:innerPine, 1:outerPine, 2:frostTip, 3:trunk, 4:ribbon, 5:ornament, 6:starCore, 7:starRim, 8:groundGlow, 9:groundGold
  const roleAux = new Float32Array(total); // blend ratio or ornament color index

  let idx = 0;

  function assignScatter(i, orderNorm, kind) {
    // 3-arm tilted spiral galaxy distribution
    const arm = i % 3;
    const armAngle = (arm * Math.PI * 2) / 3;
    const dist = 0.65 + Math.pow(rand(), 0.72) * 8.6;
    const spiralAngle = armAngle + dist * 0.62 + (rand() - 0.5) * (0.95 + dist * 0.08);

    const thickness = Math.max(0.28, 1.35 * Math.exp(-dist * 0.28));
    let sx = Math.cos(spiralAngle) * dist;
    let sy = (rand() - 0.5) * 2.0 * thickness + Math.sin(dist * 0.5) * 0.25;
    let sz = Math.sin(spiralAngle) * dist;

    if (kind === 3) {
      // Star particles form bright luminous core of the galaxy
      sx *= 0.25;
      sy *= 0.35;
      sz *= 0.25;
    }

    // Tilt galaxy plane ~22 deg for cinematic 3D depth
    const tilt = 0.38;
    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);
    const ty = sy * cosT - sz * sinT;
    const tz = sy * sinT + sz * cosT;

    scatterPositions[i * 3] = sx;
    scatterPositions[i * 3 + 1] = ty + 0.45;
    scatterPositions[i * 3 + 2] = tz;
  }

  function pushParticle({
    x,
    y,
    z,
    size,
    kind,
    order,
    tag,
    aux = 0,
  }) {
    const i = idx++;
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    sizes[i] = size;
    phases[i] = rand() * Math.PI * 2;
    kinds[i] = kind;
    orders[i] = THREE.MathUtils.clamp(order, 0, 1);
    roleTag[i] = tag;
    roleAux[i] = aux;

    assignScatter(i, orders[i], kind);
  }

  // 1. Sculpted Pine Boughs & Foliage Needles
  const numTiers = 8.0;
  for (let i = 0; i < foliageCount; i++) {
    // Lower tree gets slightly more samples to match conical surface area
    const h = 1.0 - Math.pow(rand(), 0.72);
    const tierPos = h * numTiers;
    const tierIdx = Math.floor(tierPos);
    const tierLocal = tierPos - tierIdx; // 0 = bottom flare of tier, 1 = upper tuck

    const theta = i * GOLDEN_ANGLE + (rand() - 0.5) * 0.48;
    const branches = Math.max(5, Math.round(11 - h * 6));
    const armWave = Math.cos(theta * branches + tierIdx * 0.95);
    const tierFlare = 0.74 + 0.34 * Math.pow(1.0 - tierLocal, 0.75);
    const armMod = 0.85 + 0.19 * armWave;

    const maxR = getTreeEnvelopeRadius(h) * tierFlare * armMod;
    const radialFrac = 0.2 + 0.8 * Math.pow(rand(), 0.52);
    const r = maxR * radialFrac + (rand() - 0.5) * 0.08;

    const baseHeight = -3.35 + h * 7.95;
    const droop = radialFrac * 0.28 * (1.0 - h * 0.55);
    const y = baseHeight - droop + (rand() - 0.5) * 0.14;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;

    let tag = 0;
    let aux = radialFrac;
    if (radialFrac > 0.86 && rand() < 0.24) {
      tag = 2; // Frost-kissed needle tip
      aux = rand();
    } else if (radialFrac > 0.58) {
      tag = 1; // Outer lush foliage
      aux = (radialFrac - 0.58) / 0.42;
    } else {
      tag = 0; // Inner shadow foliage
      aux = radialFrac / 0.58;
    }

    const size = tag === 2 ? 0.17 + rand() * 0.14 : 0.14 + rand() * 0.13;
    pushParticle({
      x,
      y,
      z,
      size,
      kind: 0,
      order: 0.06 + h * 0.84,
      tag,
      aux,
    });
  }

  // 2. Warm Glowing Trunk Base
  for (let i = 0; i < trunkCount; i++) {
    const t = rand();
    const y = -4.12 + t * 1.15;
    const r = (0.34 - t * 0.08) * (0.55 + 0.45 * Math.sqrt(rand()));
    const theta = rand() * Math.PI * 2;
    pushParticle({
      x: Math.cos(theta) * r,
      y,
      z: Math.sin(theta) * r,
      size: 0.14 + rand() * 0.09,
      kind: 0,
      order: 0.02 + t * 0.08,
      tag: 3,
      aux: rand(),
    });
  }

  // 3. Double Helical Golden Garland Ribbons + Trailing Stardust
  const turns = 5.4;
  for (let i = 0; i < ribbonCount; i++) {
    const strand = i % 2;
    const progress = (i / ribbonCount);
    const h = 0.03 + progress * 0.91;
    const theta = progress * turns * Math.PI * 2 + strand * Math.PI;

    const envR = getTreeEnvelopeRadius(h) * 1.03 + 0.14;
    const isDust = rand() < 0.34;
    const jitterR = isDust ? (rand() - 0.3) * 0.26 : (rand() - 0.5) * 0.06;
    const jitterY = isDust ? -rand() * 0.24 : (rand() - 0.5) * 0.07;

    const r = envR + jitterR;
    const y = -3.32 + h * 7.86 + jitterY;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;

    pushParticle({
      x,
      y,
      z,
      size: isDust ? 0.14 + rand() * 0.12 : 0.24 + rand() * 0.14,
      kind: 1,
      order: 0.08 + h * 0.85,
      tag: 4,
      aux: rand(),
    });
  }

  // 4. Hero Jewel Ornaments & Micro Halo Sparks
  for (let i = 0; i < ornamentCount; i++) {
    const h = 0.06 + (i / ornamentCount) * 0.84;
    const theta = i * GOLDEN_ANGLE * 1.618 + rand() * 0.35;
    const envR = getTreeEnvelopeRadius(h) * (0.94 + rand() * 0.14);
    const y = -3.28 + h * 7.82 - 0.12;
    const x = Math.cos(theta) * envR;
    const z = Math.sin(theta) * envR;

    const colorSlot = i % 5;
    pushParticle({
      x,
      y,
      z,
      size: 0.54 + rand() * 0.2,
      kind: 2,
      order: 0.1 + h * 0.84,
      tag: 5,
      aux: colorSlot,
    });

    // Subtle 2-dot twinkle halo around each bauble
    for (let k = 0; k < 2; k++) {
      const a = k * Math.PI + rand() * 0.9;
      const d = 0.08 + rand() * 0.07;
      pushParticle({
        x: x + Math.cos(a) * d,
        y: y + (rand() - 0.5) * 0.1,
        z: z + Math.sin(a) * d,
        size: 0.18 + rand() * 0.09,
        kind: 1,
        order: 0.1 + h * 0.84,
        tag: 5,
        aux: colorSlot,
      });
    }
  }

  // 5. 3D Sculpted Crown Star at Apex (y = 4.92)
  const starCenterY = 4.92;
  const starPoints = [];
  const outerR = 0.62;
  const innerR = 0.25;
  for (let p = 0; p < 10; p++) {
    const angle = Math.PI / 2 + (p * Math.PI) / 5;
    const radius = p % 2 === 0 ? outerR : innerR;
    starPoints.push(new THREE.Vector3(Math.cos(angle) * radius, starCenterY + Math.sin(angle) * radius, 0));
  }
  const frontApex = new THREE.Vector3(0, starCenterY, 0.19);
  const backApex = new THREE.Vector3(0, starCenterY, -0.19);

  const starEdges = [];
  for (let p = 0; p < 10; p++) {
    const curr = starPoints[p];
    const next = starPoints[(p + 1) % 10];
    starEdges.push([curr, next]);
    starEdges.push([curr, frontApex]);
    starEdges.push([curr, backApex]);
  }

  for (let i = 0; i < starCount; i++) {
    if (i < starCount * 0.68) {
      // Sample along 3D star ridge edges
      const edge = starEdges[i % starEdges.length];
      const u = rand();
      const jitter = (rand() - 0.5) * 0.025;
      pushParticle({
        x: THREE.MathUtils.lerp(edge[0].x, edge[1].x, u) + jitter,
        y: THREE.MathUtils.lerp(edge[0].y, edge[1].y, u) + jitter,
        z: THREE.MathUtils.lerp(edge[0].z, edge[1].z, u) + (rand() - 0.5) * 0.02,
        size: 0.18 + rand() * 0.14,
        kind: 3,
        order: 0.94 + rand() * 0.06,
        tag: rand() < 0.45 ? 6 : 7,
        aux: rand(),
      });
    } else if (i < starCount * 0.88) {
      // Radiant star core cluster
      const r = Math.pow(rand(), 1.4) * 0.26;
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      pushParticle({
        x: r * Math.sin(phi) * Math.cos(theta),
        y: starCenterY + r * Math.cos(phi),
        z: r * Math.sin(phi) * Math.sin(theta),
        size: 0.24 + rand() * 0.18,
        kind: 3,
        order: 0.96 + rand() * 0.04,
        tag: 6,
        aux: rand(),
      });
    } else {
      // Tilted miniature stardust halo ring circling the star
      const angle = rand() * Math.PI * 2;
      const ringR = 0.72 + (rand() - 0.5) * 0.08;
      const rx = Math.cos(angle) * ringR;
      const rz = Math.sin(angle) * ringR;
      const ry = Math.sin(angle * 2) * 0.12;
      pushParticle({
        x: rx,
        y: starCenterY + ry,
        z: rz,
        size: 0.13 + rand() * 0.09,
        kind: 3,
        order: 0.95 + rand() * 0.05,
        tag: 7,
        aux: rand(),
      });
    }
  }

  // 6. Luminous Snow Pedestal & Reflective Floor Ripples
  for (let i = 0; i < groundCount; i++) {
    const ringBias = rand();
    let r;
    if (ringBias < 0.55) {
      // Concentric glowing ripple rings beneath the tree
      const ringIdx = Math.floor(rand() * 5);
      r = 0.95 + ringIdx * 0.92 + (rand() - 0.5) * 0.24;
    } else {
      // Soft radial snow mist pool
      r = 0.35 + Math.pow(rand(), 0.7) * 5.2;
    }
    const theta = rand() * Math.PI * 2;
    const y = -4.16 + (rand() - 0.5) * 0.12;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;

    pushParticle({
      x,
      y,
      z,
      size: 0.2 + rand() * 0.22,
      kind: 4,
      order: 0.01 + Math.min(r / 5.5, 1.0) * 0.08,
      tag: rand() < 0.42 ? 9 : 8,
      aux: rand(),
    });
  }

  // 7. Lightweight Volumetric Inner Spine & Star Crown Glow Aura (24 soft points, zero multi-pass bloom needed)
  for (let i = 0; i < auraCount; i++) {
    const isStarAura = i >= auraCount - 4;
    const h = isStarAura ? 1.0 : i / (auraCount - 5);
    const y = isStarAura ? starCenterY : -3.1 + h * 7.4;
    const auraSize = isStarAura ? 2.8 + rand() * 1.1 : (2.6 - h * 1.45);
    pushParticle({
      x: (rand() - 0.5) * 0.18,
      y,
      z: (rand() - 0.5) * 0.18,
      size: auraSize,
      kind: 5,
      order: isStarAura ? 0.96 : 0.1 + h * 0.82,
      tag: isStarAura ? 7 : (i % 2 === 0 ? 8 : 9),
      aux: rand(),
    });
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aScatterPos', new THREE.BufferAttribute(scatterPositions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aScatterColor', new THREE.BufferAttribute(scatterColors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));
  geometry.setAttribute('aOrder', new THREE.BufferAttribute(orders, 1));

  geometry.userData = { roleTag, roleAux, total };
  applyThemeToTreeGeometry(geometry, theme);

  return geometry;
}

export function applyThemeToTreeGeometry(geometry, theme) {
  const { roleTag, roleAux, total } = geometry.userData;
  const colorAttr = geometry.getAttribute('aColor');
  const scatterAttr = geometry.getAttribute('aScatterColor');

  const cInner = new THREE.Color(theme.treeInner);
  const cMid = new THREE.Color(theme.treeMid);
  const cOuter = new THREE.Color(theme.treeOuter);
  const cFrost = new THREE.Color(theme.treeFrost);
  const cTrunk = new THREE.Color(theme.trunk);
  const cRibA = new THREE.Color(theme.ribbonA);
  const cRibB = new THREE.Color(theme.ribbonB);
  const cStarCore = new THREE.Color(theme.starCore);
  const cStarRim = new THREE.Color(theme.starRim);
  const cBaseGlow = new THREE.Color(theme.baseGlow);
  const cBaseGold = new THREE.Color(theme.baseGold);
  const ornamentCols = theme.ornaments.map((hex) => new THREE.Color(hex));

  const tmp = new THREE.Color();
  const sTmp = new THREE.Color();

  for (let i = 0; i < total; i++) {
    const tag = roleTag[i];
    const aux = roleAux[i];

    switch (tag) {
      case 0: // Inner pine
        tmp.copy(cInner).lerp(cMid, aux);
        sTmp.copy(cMid).lerp(cOuter, aux * 0.7);
        break;
      case 1: // Outer pine
        tmp.copy(cMid).lerp(cOuter, aux);
        sTmp.copy(cOuter).lerp(cRibA, aux * 0.35);
        break;
      case 2: // Frost tips
        tmp.copy(cOuter).lerp(cFrost, 0.55 + aux * 0.45);
        sTmp.copy(cFrost);
        break;
      case 3: // Trunk
        tmp.copy(cTrunk).offsetHSL(0, 0, (aux - 0.5) * 0.08);
        sTmp.copy(cRibA);
        break;
      case 4: // Garland ribbon
        tmp.copy(cRibA).lerp(cRibB, aux);
        sTmp.copy(cRibB);
        break;
      case 5: { // Ornaments
        const oc = ornamentCols[Math.round(aux) % ornamentCols.length];
        tmp.copy(oc);
        sTmp.copy(oc).lerp(cFrost, 0.25);
        break;
      }
      case 6: // Star core
        tmp.copy(cStarCore);
        sTmp.copy(cStarCore);
        break;
      case 7: // Star rim
        tmp.copy(cStarRim).lerp(cStarCore, aux * 0.5);
        sTmp.copy(cStarRim);
        break;
      case 8: // Ground glow
        tmp.copy(cBaseGlow).lerp(cFrost, aux * 0.3);
        sTmp.copy(cBaseGlow);
        break;
      case 9: // Ground gold
      default:
        tmp.copy(cBaseGold).lerp(cFrost, aux * 0.35);
        sTmp.copy(cBaseGold);
        break;
    }

    colorAttr.setXYZ(i, tmp.r, tmp.g, tmp.b);
    scatterAttr.setXYZ(i, sTmp.r, sTmp.g, sTmp.b);
  }

  colorAttr.needsUpdate = true;
  scatterAttr.needsUpdate = true;
}

export function createSnowAndStarsGeometry(theme) {
  const rand = createRng(12252026);
  const starCount = 520;
  const snowCount = 780;
  const total = starCount + snowCount;

  const positions = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  const sizes = new Float32Array(total);
  const speeds = new Float32Array(total);
  const drifts = new Float32Array(total);
  const phases = new Float32Array(total);
  const depths = new Float32Array(total);

  const snowCol = new THREE.Color(theme.snowTint);
  const starWarm = new THREE.Color('#fff1d4');
  const starCool = new THREE.Color('#cbe7ff');
  const tmp = new THREE.Color();

  let i = 0;

  // Distant spherical sky stars
  for (let s = 0; s < starCount; s++, i++) {
    const r = 22 + rand() * 24;
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);

    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi) + 2.0;
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    tmp.copy(rand() < 0.5 ? starWarm : starCool).lerp(new THREE.Color('#ffffff'), rand() * 0.5);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;

    sizes[i] = 0.22 + rand() * 0.35;
    speeds[i] = 0.8 + rand() * 1.8; // twinkle speed
    drifts[i] = 0;
    phases[i] = rand() * Math.PI * 2;
    depths[i] = 0.1;
  }

  // Falling snowflakes in cylindrical volume around tree
  for (let f = 0; f < snowCount; f++, i++) {
    const r = 1.2 + Math.pow(rand(), 0.6) * 14.5;
    const theta = rand() * Math.PI * 2;
    positions[i * 3] = Math.cos(theta) * r;
    positions[i * 3 + 1] = -5.2 + rand() * 19.0;
    positions[i * 3 + 2] = Math.sin(theta) * r;

    tmp.copy(snowCol).lerp(new THREE.Color('#ffffff'), rand() * 0.45);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;

    sizes[i] = 0.14 + Math.pow(rand(), 1.6) * 0.28;
    speeds[i] = 0.24 + rand() * 0.42;
    drifts[i] = 0.18 + rand() * 0.42;
    phases[i] = rand() * Math.PI * 2;
    depths[i] = 0.85;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geometry.setAttribute('aDrift', new THREE.BufferAttribute(drifts, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aDepth', new THREE.BufferAttribute(depths, 1));

  return geometry;
}
