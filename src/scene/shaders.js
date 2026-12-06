export const TREE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uAssemble;
  uniform float uWaveProgress;
  uniform vec3 uMouse3D;
  uniform float uMouseActive;

  attribute vec3 aScatterPos;
  attribute vec3 aColor;
  attribute vec3 aScatterColor;
  attribute float aSize;
  attribute float aPhase;
  attribute float aKind;
  attribute float aOrder;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vKind;
  varying float vTwinkle;
  varying float vBoost;

  mat2 rot2(float a) {
    float c = cos(a);
    float s = sin(a);
    return mat2(c, -s, s, c);
  }

  void main() {
    vKind = aKind;

    // Staggered bottom-to-top assembly progression
    float t = clamp(uAssemble * 1.42 - aOrder * 0.42, 0.0, 1.0);
    float ease = t * t * (3.0 - 2.0 * t);

    // Swirling galaxy motion when scattered
    vec3 scatter = aScatterPos;
    float galaxySpin = uTime * (0.065 + (1.0 - aOrder) * 0.035);
    scatter.xz = rot2(galaxySpin) * scatter.xz;
    scatter.y += sin(uTime * 0.55 + aPhase) * 0.14;

    // Target tree position with subtle breathing & crown star rotation
    vec3 target = position;
    if (aKind > 2.5 && aKind < 3.5) {
      // Crown star spins serenely around apex
      vec3 starCenter = vec3(0.0, 4.92, 0.0);
      vec3 rel = target - starCenter;
      rel.xz = rot2(uTime * 0.26) * rel.xz;
      target = starCenter + rel;
    } else if (aKind < 3.5) {
      // Gentle winter breeze sway higher up the tree
      float heightFactor = clamp((target.y + 4.0) / 8.8, 0.0, 1.0);
      float swayX = sin(uTime * 0.58 + target.y * 0.65 + aPhase * 0.4) * 0.042 * heightFactor;
      float swayZ = cos(uTime * 0.5 + target.y * 0.55 + aPhase * 0.4) * 0.042 * heightFactor;
      target.x += swayX;
      target.z += swayZ;
    }

    // Helical transit arc while morphing between galaxy and tree
    float arc = sin(ease * 3.14159265);
    vec3 pos = mix(scatter, target, ease);
    pos.xz = rot2(arc * (1.15 - aOrder * 0.45)) * pos.xz;
    pos.y += arc * 0.45;

    // Wish wave sweeping upward from base to crown star
    float waveDist = abs(aOrder - uWaveProgress);
    float wave = exp(-waveDist * waveDist * 110.0) * ease;
    if (wave > 0.001) {
      vec2 radial = length(pos.xz) > 0.001 ? normalize(pos.xz) : vec2(0.0);
      pos.xz += radial * wave * 0.24;
      pos.y += wave * 0.12;
    }

    // Interactive cursor/touch stardust ripple
    float hoverGlow = 0.0;
    if (uMouseActive > 0.001) {
      vec3 diff = pos - uMouse3D;
      float dist = length(diff);
      float influence = (1.0 - smoothstep(0.0, 2.35, dist)) * uMouseActive;
      if (influence > 0.001) {
        vec3 pushDir = dist > 0.001 ? normalize(diff) : vec3(0.0, 1.0, 0.0);
        vec3 swirlDir = vec3(-pushDir.z, 0.35, pushDir.x);
        pos += (pushDir * 0.48 + swirlDir * 0.42) * influence;
        hoverGlow = influence;
      }
    }

    // Twinkle & light wave along ribbon/ornaments
    float speed = aKind > 1.5 ? 1.35 : (aKind > 0.5 ? 1.05 : 0.78);
    float twinkle = 0.5 + 0.5 * sin(uTime * speed + aPhase);
    if (aKind > 0.5 && aKind < 1.5) {
      // Traveling ribbon light pulse
      float ribbonPulse = 0.5 + 0.5 * sin(aOrder * 24.0 - uTime * 1.55);
      twinkle = mix(twinkle, 1.0, ribbonPulse * 0.68);
    }
    vTwinkle = twinkle;
    vBoost = clamp(wave * 1.15 + hoverGlow * 0.8, 0.0, 1.5);

    vec3 treeCol = aColor;
    vColor = mix(aScatterColor, treeCol, ease);
    vColor = mix(vColor, vec3(1.0, 0.96, 0.86), vBoost * 0.45);

    float baseAlpha = 0.78;
    if (aKind < 0.5) {
      baseAlpha = 0.62 + twinkle * 0.26;
    } else if (aKind < 1.5) {
      baseAlpha = 0.72 + twinkle * 0.28;
    } else if (aKind < 3.5) {
      baseAlpha = 0.85 + twinkle * 0.15;
    } else {
      // Soft ground pedestal mist
      baseAlpha = 0.34 + twinkle * 0.22;
    }
    vAlpha = clamp(baseAlpha + vBoost * 0.3, 0.0, 1.0);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float sizeScale = 1.0 + twinkle * (aKind > 1.5 ? 0.32 : 0.16) + vBoost * 0.55;
    float scatterBoost = mix(1.18, 1.0, ease);
    float projected = aSize * sizeScale * scatterBoost * uPixelRatio * (195.0 / max(-mvPosition.z, 1.6));
    gl_PointSize = clamp(projected, 1.35, 68.0);
  }
`;

export const TREE_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vKind;
  varying float vTwinkle;
  varying float vBoost;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv);
    if (r > 0.5) discard;

    // Soft circular core + atmospheric halo
    float core = exp(-r * r * 30.0);
    float halo = exp(-r * r * 8.5) * 0.52;
    float edge = 1.0 - smoothstep(0.06, 0.5, r);
    float intensity = (core + halo) * edge;

    // 4-point diffraction star flare for ornaments, garland sparkles, and crown star
    if (vKind >= 0.8 && vKind < 3.5) {
      float crossH = exp(-abs(uv.y) * 28.0) * exp(-abs(uv.x) * 6.0);
      float crossV = exp(-abs(uv.x) * 28.0) * exp(-abs(uv.y) * 6.0);
      float flareStrength = (vKind >= 1.8 ? 0.78 : 0.42) * (0.45 + 0.55 * vTwinkle + vBoost * 0.5);
      intensity += (crossH + crossV) * flareStrength * edge;
    } else if (vKind >= 3.5) {
      // Silky snow pedestal bokeh
      intensity = pow(1.0 - smoothstep(0.0, 0.5, r), 1.85) * 0.65;
    }

    vec3 finalCol = mix(vColor, vec3(1.0), clamp(core * 0.55 + vBoost * 0.25, 0.0, 0.72));
    float alpha = clamp(intensity * vAlpha, 0.0, 1.0);
    gl_FragColor = vec4(finalCol, alpha);
  }
`;

export const SNOW_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;

  attribute float aSize;
  attribute float aSpeed;
  attribute float aDrift;
  attribute float aPhase;
  attribute float aDepth;
  attribute vec3 aColor;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vDepth;

  void main() {
    vColor = aColor;
    vDepth = aDepth;

    vec3 pos = position;
    if (aDepth >= 0.35) {
      // Continuously wrap falling snow vertically
      float span = 19.0;
      pos.y = mod(pos.y - uTime * aSpeed + 5.2, span) - 5.2;
      pos.x += sin(uTime * 0.36 + aPhase) * aDrift;
      pos.z += cos(uTime * 0.31 + aPhase * 1.3) * aDrift;

      // Gentle vertical fade near top/bottom bounds
      float fadeTop = 1.0 - smoothstep(10.5, 13.8, pos.y);
      float fadeBot = smoothstep(-5.2, -3.2, pos.y);
      vAlpha = (0.38 + 0.45 * (0.5 + 0.5 * sin(uTime * 0.85 + aPhase))) * fadeTop * fadeBot;
    } else {
      // Distant background stars twinkle slowly
      vAlpha = 0.28 + 0.62 * (0.5 + 0.5 * sin(uTime * aSpeed * 0.6 + aPhase));
    }

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    float projected = aSize * uPixelRatio * (185.0 / max(-mvPosition.z, 2.0));
    gl_PointSize = clamp(projected, 1.1, 24.0);
  }
`;

export const SNOW_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vDepth;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv);
    if (r > 0.5) discard;

    float glow = vDepth < 0.35
      ? exp(-r * r * 24.0) * (1.0 - smoothstep(0.05, 0.5, r))
      : pow(1.0 - smoothstep(0.0, 0.5, r), 1.6);

    gl_FragColor = vec4(vColor, glow * vAlpha);
  }
`;

export const FIREWORK_VERTEX_SHADER = /* glsl */ `
  uniform float uPixelRatio;

  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = aColor;
    vAlpha = aAlpha;

    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    float projected = aSize * uPixelRatio * (210.0 / max(-mvPosition.z, 1.6));
    gl_PointSize = clamp(projected, 0.0, 42.0);
  }
`;

export const FIREWORK_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.005) discard;
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv);
    if (r > 0.5) discard;

    float core = exp(-r * r * 26.0);
    float edge = 1.0 - smoothstep(0.05, 0.5, r);
    float flare = (exp(-abs(uv.x) * 24.0) * exp(-abs(uv.y) * 7.0) + exp(-abs(uv.y) * 24.0) * exp(-abs(uv.x) * 7.0)) * 0.45;
    float intensity = (core + flare) * edge;

    vec3 col = mix(vColor, vec3(1.0), core * 0.5);
    gl_FragColor = vec4(col, clamp(intensity * vAlpha, 0.0, 1.0));
  }
`;
