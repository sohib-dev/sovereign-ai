import * as THREE from 'three';
import { createGlowTexture, gaussianRandom } from './WelcomeSceneV2';

export interface CosmicWebController {
  update: (params: { delta: number; elapsed: number; p: number; isDark: boolean }) => void;
}

export function createCosmicWebV2(opts: {
  scene: THREE.Scene;
  pixelRatio: number;
  isMobile: boolean;
  track: <T extends { dispose: () => void }>(item: T) => T;
}): CosmicWebController {
  const { scene, pixelRatio, isMobile, track } = opts;

  const cosmicWebGroup = new THREE.Group();
  cosmicWebGroup.position.set(0, 0.2, -110);
  scene.add(cosmicWebGroup);

  const softDotTex = track(
    createGlowTexture([
      [0, 'rgba(255, 255, 255, 1.0)'],
      [0.3, 'rgba(255, 255, 255, 0.8)'],
      [0.65, 'rgba(255, 255, 255, 0.2)'],
      [1, 'rgba(255, 255, 255, 0.0)'],
    ])
  );

  // 1. 12 Bright Hub Nodes across full 360° spherical volume surrounding the camera
  const hubCount = 12;
  const hubs: THREE.Vector3[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const webPalette = [
    new THREE.Color('#7e22ce'), // Royal Purple
    new THREE.Color('#ec4899'), // Magenta-Pink
    new THREE.Color('#10b981'), // Emerald-Green
    new THREE.Color('#fde68a'), // Pearl-Gold
  ];

  for (let i = 0; i < hubCount; i++) {
    const yUnit = 1 - (i / (hubCount - 1)) * 2;
    const rUnit = Math.sqrt(Math.max(0, 1 - yUnit * yUnit));
    const theta = goldenAngle * i;
    const radius = 16.0 + ((i * 1.6180339) % 1) * 8.0;
    hubs.push(
      new THREE.Vector3(
        Math.cos(theta) * rUnit * radius,
        yUnit * radius * 0.9,
        Math.sin(theta) * rUnit * radius
      )
    );
  }

  // Hub Starburst Cores (white-gold core + multi-ray starburst/lens-flare + soft iridescent halo)
  const hubGeo = track(new THREE.BufferGeometry());
  const hubPos = new Float32Array(hubCount * 3);
  const hubCol = new Float32Array(hubCount * 3);
  const hubSize = new Float32Array(hubCount);
  const hubPhase = new Float32Array(hubCount);

  for (let i = 0; i < hubCount; i++) {
    hubPos[i * 3] = hubs[i].x;
    hubPos[i * 3 + 1] = hubs[i].y;
    hubPos[i * 3 + 2] = hubs[i].z;
    const c = webPalette[i % webPalette.length];
    hubCol[i * 3] = c.r;
    hubCol[i * 3 + 1] = c.g;
    hubCol[i * 3 + 2] = c.b;
    hubSize[i] = 4.6;
    hubPhase[i] = i * 0.85;
  }
  hubGeo.setAttribute('position', new THREE.BufferAttribute(hubPos, 3));
  hubGeo.setAttribute('color', new THREE.BufferAttribute(hubCol, 3));
  hubGeo.setAttribute('aSize', new THREE.BufferAttribute(hubSize, 1));
  hubGeo.setAttribute('aPhase', new THREE.BufferAttribute(hubPhase, 1));

  const hubUniforms = { uTime: { value: 0 }, uOpacity: { value: 0 }, uPixelRatio: { value: pixelRatio } };
  const hubMat = track(
    new THREE.ShaderMaterial({
      uniforms: hubUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aSize;
        attribute float aPhase;
        attribute vec3 color;
        varying vec3 vColor;
        varying float vPhase;
        uniform float uPixelRatio;
        void main() {
          vColor = color;
          vPhase = aPhase;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          float dist = max(-mvPos.z, 1.0);
          gl_PointSize = clamp(aSize * uPixelRatio * (420.0 / dist), 6.0, 148.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        varying vec3 vColor;
        varying float vPhase;
        void main() {
          if (uOpacity <= 0.005) discard;
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv) * 2.0;
          if (d > 1.0) discard;
          float pulse = 0.8 + 0.2 * sin(uTime * 1.9 + vPhase);
          float core = exp(-d * d * 28.0) * 1.65;
          float halo = exp(-d * d * 3.6) * 0.65;
          float hRay = exp(-abs(uv.y) * 38.0) * exp(-abs(uv.x) * 3.6);
          float vRay = exp(-abs(uv.x) * 38.0) * exp(-abs(uv.y) * 3.6);
          vec2 r1 = vec2(uv.x * 0.5 - uv.y * 0.866, uv.x * 0.866 + uv.y * 0.5);
          vec2 r2 = vec2(uv.x * 0.5 + uv.y * 0.866, -uv.x * 0.866 + uv.y * 0.5);
          float dRay = (exp(-abs(r1.y) * 44.0) * exp(-abs(r1.x) * 5.2) + exp(-abs(r2.y) * 44.0) * exp(-abs(r2.x) * 5.2)) * 0.72;
          float spikes = (hRay + vRay + dRay) * 0.95;
          vec3 col = vec3(1.0, 0.97, 0.88) * (core + spikes * 0.88) + mix(vColor, vec3(0.92, 0.3, 0.78), 0.45) * halo * pulse;
          gl_FragColor = vec4(col, clamp((core + halo + spikes) * (1.0 - smoothstep(0.75, 1.0, d)) * uOpacity, 0.0, 1.0));
        }
      `,
    })
  );
  cosmicWebGroup.add(new THREE.Points(hubGeo, hubMat));

  // 2. Fractal Organic Branching CatmullRomCurve3 Filaments (<= 1px LineSegments)
  // Each hub spawns 24-32 primary filaments + fractal sub-branches
  interface CurveData {
    p0: THREE.Vector3;
    p1: THREE.Vector3;
    p2: THREE.Vector3;
    p3: THREE.Vector3;
    cA: THREE.Color;
    cB: THREE.Color;
  }
  const curves: CurveData[] = [];
  const linePositions: number[] = [];
  const lineColors: number[] = [];

  const addFractalCurve = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    cA: THREE.Color,
    cB: THREE.Color,
    waveScale: number,
    seed: number,
    steps: number
  ) => {
    const dir = b.clone().sub(a);
    const len = dir.length();
    if (len < 0.1) return;
    dir.normalize();
    const up = Math.abs(dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const o1 = new THREE.Vector3().crossVectors(dir, up).normalize();
    const o2 = new THREE.Vector3().crossVectors(dir, o1).normalize();

    const ang1 = seed * 2.37;
    const ang2 = seed * 4.13 + 1.4;
    const amp = waveScale * (0.6 + (seed % 1) * 0.8);
    const p1 = a
      .clone()
      .lerp(b, 0.33)
      .addScaledVector(o1, Math.cos(ang1) * amp)
      .addScaledVector(o2, Math.sin(ang1) * amp);
    const p2 = a
      .clone()
      .lerp(b, 0.67)
      .addScaledVector(o1, Math.cos(ang2) * amp * 0.9)
      .addScaledVector(o2, Math.sin(ang2) * amp * 0.9);

    curves.push({ p0: a, p1, p2, p3: b, cA, cB });
    const catmull = new THREE.CatmullRomCurve3([a, p1, p2, b]);
    const pts = catmull.getPoints(steps);
    const colTmp = new THREE.Color();

    for (let s = 0; s < steps; s++) {
      const t0 = s / steps;
      const t1 = (s + 1) / steps;
      linePositions.push(pts[s].x, pts[s].y, pts[s].z, pts[s + 1].x, pts[s + 1].y, pts[s + 1].z);
      colTmp.copy(cA).lerp(cB, t0);
      lineColors.push(colTmp.r, colTmp.g, colTmp.b);
      colTmp.copy(cA).lerp(cB, t1);
      lineColors.push(colTmp.r, colTmp.g, colTmp.b);
    }
    return pts;
  };

  const filamentsPerHub = isMobile ? 16 : 26;
  for (let i = 0; i < hubCount; i++) {
    const hubA = hubs[i];
    // Connect to 4 nearest hubs + generate organic branching sub-filaments
    const sorted = hubs
      .map((h, idx) => ({ idx, d: hubA.distanceTo(h) }))
      .filter((x) => x.idx !== i)
      .sort((a, b) => a.d - b.d);

    for (let f = 0; f < filamentsPerHub; f++) {
      const targetIdx = sorted[f % 5].idx;
      const hubB = hubs[targetIdx];
      const cA = webPalette[(i + f) % webPalette.length];
      const cB = webPalette[(targetIdx + f + 1) % webPalette.length];
      const pts = addFractalCurve(hubA, hubB, cA, cB, 2.6, i * 17 + f * 3.1, 14);

      // Split into smaller fractal sub-branches mid-filament
      if (pts && f % 2 === 0) {
        const branchStart = pts[5 + (f % 4)];
        const branchEnd = branchStart
          .clone()
          .add(new THREE.Vector3(gaussianRandom() * 4.5, gaussianRandom() * 4.5, gaussianRandom() * 4.5));
        addFractalCurve(branchStart, branchEnd, cA, webPalette[(f + 2) % webPalette.length], 1.1, f * 7.3, 8);
      }
    }
  }

  const lineGeo = track(new THREE.BufferGeometry());
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
  lineGeo.setAttribute('color', new THREE.Float32BufferAttribute(lineColors, 3));

  const lineMat = track(
    new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  cosmicWebGroup.add(new THREE.LineSegments(lineGeo, lineMat));

  // 3. 20,000+ Tiny Glowing Pulse Particles Traveling Along the Filaments (GPU CatmullRom/Cubic)
  const pulseCount = isMobile ? 6500 : 22000;
  const pGeo = track(new THREE.BufferGeometry());
  const pDummyPos = new Float32Array(pulseCount * 3);
  const pP0 = new Float32Array(pulseCount * 3);
  const pP1 = new Float32Array(pulseCount * 3);
  const pP2 = new Float32Array(pulseCount * 3);
  const pP3 = new Float32Array(pulseCount * 3);
  const pCol = new Float32Array(pulseCount * 3);
  const pPhase = new Float32Array(pulseCount);
  const pSpeed = new Float32Array(pulseCount);
  const pSize = new Float32Array(pulseCount);

  for (let i = 0; i < pulseCount; i++) {
    const cv = curves[i % curves.length];
    pDummyPos[i * 3] = cv.p0.x;
    pDummyPos[i * 3 + 1] = cv.p0.y;
    pDummyPos[i * 3 + 2] = cv.p0.z;
    pP0[i * 3] = cv.p0.x; pP0[i * 3 + 1] = cv.p0.y; pP0[i * 3 + 2] = cv.p0.z;
    pP1[i * 3] = cv.p1.x; pP1[i * 3 + 1] = cv.p1.y; pP1[i * 3 + 2] = cv.p1.z;
    pP2[i * 3] = cv.p2.x; pP2[i * 3 + 1] = cv.p2.y; pP2[i * 3 + 2] = cv.p2.z;
    pP3[i * 3] = cv.p3.x; pP3[i * 3 + 1] = cv.p3.y; pP3[i * 3 + 2] = cv.p3.z;

    const c = cv.cA.clone().lerp(cv.cB, Math.random());
    const bright = 0.65 + Math.random() * 0.45;
    pCol[i * 3] = c.r * bright;
    pCol[i * 3 + 1] = c.g * bright;
    pCol[i * 3 + 2] = c.b * bright;

    pPhase[i] = Math.random();
    pSpeed[i] = 0.06 + Math.random() * 0.16;
    pSize[i] = i % 14 === 0 ? 0.36 + Math.random() * 0.22 : 0.12 + Math.random() * 0.16;
  }

  pGeo.setAttribute('position', new THREE.BufferAttribute(pDummyPos, 3));
  pGeo.setAttribute('aP0', new THREE.BufferAttribute(pP0, 3));
  pGeo.setAttribute('aP1', new THREE.BufferAttribute(pP1, 3));
  pGeo.setAttribute('aP2', new THREE.BufferAttribute(pP2, 3));
  pGeo.setAttribute('aP3', new THREE.BufferAttribute(pP3, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  pGeo.setAttribute('aPhase', new THREE.BufferAttribute(pPhase, 1));
  pGeo.setAttribute('aSpeed', new THREE.BufferAttribute(pSpeed, 1));
  pGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));

  const pulseUniforms = { uTime: { value: 0 }, uOpacity: { value: 0 }, uPixelRatio: { value: pixelRatio } };
  const pulseMat = track(
    new THREE.ShaderMaterial({
      uniforms: pulseUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 aP0;
        attribute vec3 aP1;
        attribute vec3 aP2;
        attribute vec3 aP3;
        attribute float aPhase;
        attribute float aSpeed;
        attribute float aSize;
        attribute vec3 color;
        varying vec3 vColor;
        varying float vFade;
        uniform float uTime;
        uniform float uPixelRatio;
        void main() {
          float t = fract(uTime * aSpeed + aPhase);
          float it = 1.0 - t;
          vec3 curvePos = it * it * it * aP0
                        + 3.0 * it * it * t * aP1
                        + 3.0 * it * t * t * aP2
                        + t * t * t * aP3;
          vColor = color;
          vFade = smoothstep(0.0, 0.1, t) * smoothstep(1.0, 0.9, t);
          vec4 mvPos = modelViewMatrix * vec4(curvePos, 1.0);
          float dist = max(-mvPos.z, 1.0);
          gl_PointSize = clamp(aSize * uPixelRatio * (320.0 / dist), 1.5, 36.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec3 vColor;
        varying float vFade;
        void main() {
          if (uOpacity <= 0.005) discard;
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv) * 2.0;
          if (d > 1.0) discard;
          float glow = exp(-d * d * 5.0);
          gl_FragColor = vec4(vColor * 1.15, glow * vFade * uOpacity);
        }
      `,
    })
  );
  const pulsePoints = new THREE.Points(pGeo, pulseMat);
  pulsePoints.frustumCulled = false;
  cosmicWebGroup.add(pulsePoints);

  // 4. Dense 360° Twinkling Starfield (5,500+ stars on desktop)
  const webStarCount = isMobile ? 2200 : 5600;
  const wsGeo = track(new THREE.BufferGeometry());
  const wsPos = new Float32Array(webStarCount * 3);
  const wsCol = new Float32Array(webStarCount * 3);
  const wsSize = new Float32Array(webStarCount);
  const wsPhase = new Float32Array(webStarCount);
  const starPal = [new THREE.Color('#ffffff'), new THREE.Color('#bae6fd'), new THREE.Color('#fde68a'), new THREE.Color('#f5d0fe')];

  for (let i = 0; i < webStarCount; i++) {
    const phi = Math.acos(2 * Math.random() - 1);
    const theta = Math.random() * Math.PI * 2;
    const rad = 14.0 + Math.random() * 24.0;
    wsPos[i * 3] = Math.sin(phi) * Math.cos(theta) * rad;
    wsPos[i * 3 + 1] = Math.cos(phi) * rad;
    wsPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * rad;
    const c = starPal[i % starPal.length];
    wsCol[i * 3] = c.r;
    wsCol[i * 3 + 1] = c.g;
    wsCol[i * 3 + 2] = c.b;
    wsSize[i] = 0.14 + Math.random() * 0.24;
    wsPhase[i] = Math.random() * Math.PI * 2.0;
  }
  wsGeo.setAttribute('position', new THREE.BufferAttribute(wsPos, 3));
  wsGeo.setAttribute('color', new THREE.BufferAttribute(wsCol, 3));
  wsGeo.setAttribute('aSize', new THREE.BufferAttribute(wsSize, 1));
  wsGeo.setAttribute('aPhase', new THREE.BufferAttribute(wsPhase, 1));

  const wsUniforms = { uTime: { value: 0 }, uOpacity: { value: 0 }, uPixelRatio: { value: pixelRatio } };
  const wsMat = track(
    new THREE.ShaderMaterial({
      uniforms: wsUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aSize;
        attribute float aPhase;
        attribute vec3 color;
        varying vec3 vColor;
        varying float vPhase;
        uniform float uPixelRatio;
        void main() {
          vColor = color;
          vPhase = aPhase;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          float dist = max(-mvPos.z, 1.0);
          gl_PointSize = clamp(aSize * uPixelRatio * (300.0 / dist), 1.0, 24.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        varying vec3 vColor;
        varying float vPhase;
        void main() {
          if (uOpacity <= 0.005) discard;
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv) * 2.0;
          if (d > 1.0) discard;
          float tw = 0.55 + 0.45 * sin(uTime * 2.4 + vPhase);
          gl_FragColor = vec4(vColor, exp(-d * d * 4.8) * tw * uOpacity);
        }
      `,
    })
  );
  cosmicWebGroup.add(new THREE.Points(wsGeo, wsMat));

  // 5. Embedded Miniature 3D Spiral Galaxies in Dark Pockets (14 across 360°)
  const miniGalaxies: Array<{ group: THREE.Group; mat: THREE.PointsMaterial }> = [];
  for (let g = 0; g < 14; g++) {
    const phi = Math.acos(1 - (2 * (g + 0.5)) / 14);
    const theta = goldenAngle * g * 2.1 + 0.6;
    const rad = 18.0 + (g % 3) * 3.5;

    const mgGroup = new THREE.Group();
    mgGroup.position.set(Math.sin(phi) * Math.cos(theta) * rad, Math.cos(phi) * rad * 0.85, Math.sin(phi) * Math.sin(theta) * rad);
    mgGroup.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);

    const mgCount = isMobile ? 120 : 240;
    const mgGeo = track(new THREE.BufferGeometry());
    const mgPos = new Float32Array(mgCount * 3);
    const mgCol = new Float32Array(mgCount * 3);
    const isGold = g % 2 === 0;
    const cIn = new THREE.Color(isGold ? '#fffbeb' : '#e0f2fe');
    const cOut = new THREE.Color(isGold ? '#f59e0b' : '#38bdf8');
    const mRadius = 2.2 + (g % 3) * 0.45;

    for (let i = 0; i < mgCount; i++) {
      const r = Math.pow(Math.random(), 1.5) * mRadius;
      const ang = (i % 2) * Math.PI + Math.log(1 + r * 1.6) * 3.0 + gaussianRandom() * 0.25;
      mgPos[i * 3] = Math.cos(ang) * r;
      mgPos[i * 3 + 1] = gaussianRandom() * (0.18 * Math.exp(-r * 0.6) + 0.04);
      mgPos[i * 3 + 2] = Math.sin(ang) * r;
      const c = cIn.clone().lerp(cOut, r / mRadius);
      mgCol[i * 3] = c.r;
      mgCol[i * 3 + 1] = c.g;
      mgCol[i * 3 + 2] = c.b;
    }
    mgGeo.setAttribute('position', new THREE.BufferAttribute(mgPos, 3));
    mgGeo.setAttribute('color', new THREE.BufferAttribute(mgCol, 3));
    const mgMat = track(
      new THREE.PointsMaterial({
        size: 0.16,
        map: softDotTex,
        vertexColors: true,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    mgGroup.add(new THREE.Points(mgGeo, mgMat));
    cosmicWebGroup.add(mgGroup);
    miniGalaxies.push({ group: mgGroup, mat: mgMat });
  }

  // 6. Foreground Out-of-Focus Bokeh Orbs
  const bokehCount = isMobile ? 20 : 44;
  const bokehGeo = track(new THREE.BufferGeometry());
  const bokehPos = new Float32Array(bokehCount * 3);
  const bokehCol = new Float32Array(bokehCount * 3);
  const bokehSizes = new Float32Array(bokehCount);
  const bokehPhases = new Float32Array(bokehCount);

  for (let i = 0; i < bokehCount; i++) {
    const a = (i / bokehCount) * Math.PI * 2 + Math.random() * 0.4;
    const b = Math.acos(2 * Math.random() - 1);
    const rad = 7.5 + Math.random() * 6.0;
    bokehPos[i * 3] = Math.sin(b) * Math.cos(a) * rad;
    bokehPos[i * 3 + 1] = Math.cos(b) * rad * 0.85;
    bokehPos[i * 3 + 2] = Math.sin(b) * Math.sin(a) * rad;
    const c = webPalette[i % webPalette.length];
    bokehCol[i * 3] = c.r;
    bokehCol[i * 3 + 1] = c.g;
    bokehCol[i * 3 + 2] = c.b;
    bokehSizes[i] = 2.4 + Math.random() * 2.2;
    bokehPhases[i] = Math.random() * Math.PI * 2.0;
  }
  bokehGeo.setAttribute('position', new THREE.BufferAttribute(bokehPos, 3));
  bokehGeo.setAttribute('color', new THREE.BufferAttribute(bokehCol, 3));
  bokehGeo.setAttribute('aSize', new THREE.BufferAttribute(bokehSizes, 1));
  bokehGeo.setAttribute('aPhase', new THREE.BufferAttribute(bokehPhases, 1));

  const bokehUniforms = { uTime: { value: 0 }, uOpacity: { value: 0 }, uPixelRatio: { value: pixelRatio } };
  const bokehMat = track(
    new THREE.ShaderMaterial({
      uniforms: bokehUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aSize;
        attribute float aPhase;
        attribute vec3 color;
        varying vec3 vColor;
        varying float vPhase;
        uniform float uPixelRatio;
        void main() {
          vColor = color;
          vPhase = aPhase;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          float dist = max(-mvPos.z, 1.5);
          gl_PointSize = clamp(aSize * uPixelRatio * (340.0 / dist), 8.0, 150.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        varying vec3 vColor;
        varying float vPhase;
        void main() {
          if (uOpacity <= 0.005) discard;
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv) * 2.0;
          if (d > 1.0) discard;
          float disc = (1.0 - smoothstep(0.58, 1.0, d)) * (0.45 + 0.55 * smoothstep(0.35, 0.82, d));
          float shimmer = 0.8 + 0.2 * sin(uTime * 1.1 + vPhase);
          gl_FragColor = vec4(vColor * shimmer, disc * 0.26 * uOpacity);
        }
      `,
    })
  );
  cosmicWebGroup.add(new THREE.Points(bokehGeo, bokehMat));

  const update: CosmicWebController['update'] = ({ delta, elapsed, p, isDark }) => {
    const webReveal = THREE.MathUtils.smoothstep(p, 0.85, 0.96);
    const active = isDark && webReveal > 0.005;
    cosmicWebGroup.visible = active;
    if (!active) return;

    hubUniforms.uTime.value = elapsed;
    hubUniforms.uOpacity.value = webReveal;
    lineMat.opacity = 0.58 * webReveal;
    pulseUniforms.uTime.value = elapsed;
    pulseUniforms.uOpacity.value = webReveal;
    wsUniforms.uTime.value = elapsed;
    wsUniforms.uOpacity.value = webReveal;
    bokehUniforms.uTime.value = elapsed;
    bokehUniforms.uOpacity.value = webReveal;

    miniGalaxies.forEach((mg, idx) => {
      mg.mat.opacity = 0.88 * webReveal;
      mg.group.rotation.y += delta * (idx % 2 === 0 ? 0.14 : -0.14);
    });
  };

  return { update };
}
