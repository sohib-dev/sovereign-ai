import * as THREE from 'three';

export function createGlowTexture(stops: [number, string][], size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    stops.forEach(([offset, color]) => grad.addColorStop(offset, color));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createStarGlintTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size / 2;
    const halo = ctx.createRadialGradient(c, c, 0, c, c, c * 0.9);
    halo.addColorStop(0, 'rgba(255,255,255,1.0)');
    halo.addColorStop(0.18, 'rgba(255,255,255,0.75)');
    halo.addColorStop(0.45, 'rgba(255,255,255,0.16)');
    halo.addColorStop(1, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(c, c);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      const grad = ctx.createLinearGradient(0, 0, c * 0.95, 0);
      grad.addColorStop(0, 'rgba(255,255,255,0.95)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0.28)');
      grad.addColorStop(1, 'rgba(255,255,255,0.0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.022);
      ctx.lineTo(c * 0.95, 0);
      ctx.lineTo(0, size * 0.022);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralNebulaTexture(
  coreRgba: string,
  midRgba: string,
  outerRgba: string,
  size = 256
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const base = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.48);
    base.addColorStop(0, coreRgba);
    base.addColorStop(0.35, midRgba);
    base.addColorStop(0.7, outerRgba);
    base.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2 + i * 0.37;
      const dist = (0.1 + (i % 5) * 0.055) * size;
      const px = cx + Math.cos(ang) * dist;
      const py = cy + Math.sin(ang) * dist * 0.85;
      const r = size * (0.14 + (i % 3) * 0.06);
      const puff = ctx.createRadialGradient(px, py, 0, px, py, r);
      puff.addColorStop(0, i % 2 === 0 ? midRgba : coreRgba);
      puff.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = puff;
      ctx.fillRect(0, 0, size, size);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createShadedPlanet(radius: number, baseHex: string, rimHex: string): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uBaseColor: { value: new THREE.Color(baseHex) },
      uRimColor: { value: new THREE.Color(rimHex) },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vPos;
      void main() {
        vPos = position;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uBaseColor;
      uniform vec3 uRimColor;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vPos;
      void main() {
        vec3 lightDir = normalize(vec3(-0.75, 0.45, 0.55));
        float diff = max(dot(vNormal, lightDir), 0.0);
        float bands = 0.86 + 0.14 * sin(vPos.y * 26.0 + vPos.x * 5.0);
        float fresnel = pow(max(1.0 - max(dot(vNormal, vViewDir), 0.0), 0.0), 3.0);
        vec3 col = uBaseColor * bands * (diff * 0.92 + 0.06) + uRimColor * fresnel * (diff * 0.75 + 0.35);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 32), mat);
}

export function gaussianRandom(): number {
  const u1 = Math.max(1e-6, Math.random());
  const u2 = Math.random();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

export const GLSL_FBM = `
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 5; i++) {
      v += a * noise2(p);
      p = rot * p * 2.04;
      a *= 0.5;
    }
    return v;
  }
`;

export interface WelcomeSceneController {
  syncTheme: (dark: boolean) => void;
  update: (params: {
    delta: number;
    elapsed: number;
    p: number;
    camZ: number;
    speedFactor: number;
    isDark: boolean;
  }) => void;
}

export function createWelcomeAndFlightScene(opts: {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  pixelRatio: number;
  isMobile: boolean;
  track: <T extends { dispose: () => void }>(item: T) => T;
}): WelcomeSceneController {
  const { scene, camera, pixelRatio, isMobile, track } = opts;

  const coreLight = new THREE.PointLight(0xff9500, 3.2, 16);
  scene.add(coreLight);
  const rimLight1 = new THREE.DirectionalLight(0x00f0ff, 2.0);
  rimLight1.position.set(5, 4, 6);
  scene.add(rimLight1);

  const softDotTex = track(
    createGlowTexture([
      [0, 'rgba(255, 255, 255, 1.0)'],
      [0.28, 'rgba(255, 255, 255, 0.85)'],
      [0.62, 'rgba(255, 255, 255, 0.22)'],
      [1, 'rgba(255, 255, 255, 0.0)'],
    ])
  );
  const starGlintTex = track(createStarGlintTexture(128));

  // =========================================================================
  // 1. HERO PERIPHERAL DEEP-SPACE UNIVERSE (0% WELCOME SCREEN)
  // =========================================================================
  const spaceGroup = new THREE.Group();
  scene.add(spaceGroup);

  const createHeroSpiralGalaxy = (cfg: {
    x: number;
    y: number;
    z: number;
    radius: number;
    tiltX: number;
    tiltY: number;
    tiltZ: number;
    coreHex: string;
    midHex: string;
    outerHex: string;
  }) => {
    const group = new THREE.Group();
    group.position.set(cfg.x, cfg.y, cfg.z);
    group.rotation.set(cfg.tiltX, cfg.tiltY, cfg.tiltZ);

    const count = isMobile ? 1200 : 2800;
    const geo = track(new THREE.BufferGeometry());
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const cCore = new THREE.Color(cfg.coreHex);
    const cMid = new THREE.Color(cfg.midHex);
    const cOuter = new THREE.Color(cfg.outerHex);
    const tmp = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const r = Math.pow(Math.random(), 1.5) * cfg.radius;
      const arm = i % 3;
      const angle =
        (arm / 3) * Math.PI * 2 +
        Math.log(1 + r * 1.4) * 2.8 +
        gaussianRandom() * (0.22 + (r / cfg.radius) * 0.35);
      pos[i * 3] = Math.cos(angle) * r;
      pos[i * 3 + 1] = gaussianRandom() * (0.35 * Math.exp(-r * 0.45) + 0.08);
      pos[i * 3 + 2] = Math.sin(angle) * r;

      const t = r / cfg.radius;
      if (t < 0.3) tmp.copy(cCore).lerp(cMid, t / 0.3);
      else tmp.copy(cMid).lerp(cOuter, (t - 0.3) / 0.7);
      col[i * 3] = tmp.r;
      col[i * 3 + 1] = tmp.g;
      col[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));

    const ptsMat = track(
      new THREE.PointsMaterial({
        size: 0.16,
        map: softDotTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    group.add(new THREE.Points(geo, ptsMat));

    const glowTex = track(
      createProceduralNebulaTexture(
        `rgba(${Math.round(cCore.r * 255)}, ${Math.round(cCore.g * 255)}, ${Math.round(cCore.b * 255)}, 0.42)`,
        `rgba(${Math.round(cMid.r * 255)}, ${Math.round(cMid.g * 255)}, ${Math.round(cMid.b * 255)}, 0.22)`,
        `rgba(${Math.round(cOuter.r * 255)}, ${Math.round(cOuter.g * 255)}, ${Math.round(cOuter.b * 255)}, 0.05)`,
        256
      )
    );
    const glowMat = track(
      new THREE.MeshBasicMaterial({
        map: glowTex,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
    );
    const glowPlane = new THREE.Mesh(
      track(new THREE.PlaneGeometry(cfg.radius * 1.65, cfg.radius * 1.65)),
      glowMat
    );
    glowPlane.rotation.x = Math.PI / 2;
    group.add(glowPlane);

    spaceGroup.add(group);
    return { group, ptsMat, glowMat };
  };

  // Top-Left: Tilted 3D Purple/Violet Gargantua Black Hole + Purple-Pink Nebula
  const heroBHGroup = new THREE.Group();
  heroBHGroup.position.set(-10.8, 5.0, -16);
  spaceGroup.add(heroBHGroup);

  const heroBHSphereMat = track(
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 1 })
  );
  heroBHGroup.add(
    new THREE.Mesh(track(new THREE.SphereGeometry(1.15, 48, 48)), heroBHSphereMat)
  );

  const heroBHUniforms = { uTime: { value: 0 }, uOpacity: { value: 1 } };
  const heroBHMat = track(
    new THREE.ShaderMaterial({
      uniforms: heroBHUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          if (uOpacity <= 0.005) discard;
          vec2 p = (vUv - vec2(0.5)) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;
          float photon = exp(-pow((r - 0.305) * 62.0, 2.0)) * 1.55;
          float arch = exp(-pow((r - 0.37) * 14.0, 2.0)) * (0.3 + 0.7 * pow(abs(p.y) / max(r, 0.001), 1.4));
          float cut = smoothstep(0.288, 0.304, r);
          float outer = smoothstep(1.0, 0.55, r);
          vec3 col = vec3(0.97, 0.91, 1.0) * photon + vec3(0.76, 0.28, 0.94) * arch * 0.85;
          gl_FragColor = vec4(col * cut, clamp((photon + arch) * cut * outer * uOpacity, 0.0, 1.0));
        }
      `,
    })
  );
  const heroBHPlane = new THREE.Mesh(track(new THREE.PlaneGeometry(7.6, 7.6)), heroBHMat);
  heroBHGroup.add(heroBHPlane);

  const heroBHDiskUniforms = { uTime: { value: 0 }, uOpacity: { value: 1 } };
  const heroBHDiskMat = track(
    new THREE.ShaderMaterial({
      uniforms: heroBHDiskUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        varying vec3 vPos;
        ${GLSL_FBM}
        void main() {
          if (uOpacity <= 0.005) discard;
          float r = length(vPos.xy);
          float normR = clamp((r - 1.32) / 3.08, 0.0, 1.0);
          float ang = atan(vPos.y, vPos.x) + uTime * (0.95 - normR * 0.45) + 1.8 / (normR + 0.25);
          vec2 nc = vec2(cos(ang), sin(ang)) * (2.2 + normR * 3.2);
          float flow = smoothstep(0.2, 0.9, fbm(nc));
          float rim = exp(-normR * 14.0) * 1.25;
          float mask = smoothstep(0.0, 0.08, normR) * smoothstep(1.0, 0.26, normR);
          vec3 col = mix(vec3(0.97, 0.92, 1.0), vec3(0.92, 0.28, 0.65), smoothstep(0.0, 0.4, normR));
          col = mix(col, vec3(0.48, 0.14, 0.85), smoothstep(0.4, 1.0, normR));
          gl_FragColor = vec4(col * (0.8 + 0.5 * flow), clamp((flow + rim) * mask * uOpacity, 0.0, 1.0));
        }
      `,
    })
  );
  const heroBHDiskMesh = new THREE.Mesh(
    track(new THREE.RingGeometry(1.32, 4.4, 96, 6)),
    heroBHDiskMat
  );
  heroBHDiskMesh.rotation.set(1.18, -0.35, 0.25);
  heroBHGroup.add(heroBHDiskMesh);

  const heroBHNebulaMat = track(
    new THREE.MeshBasicMaterial({
      map: track(
        createProceduralNebulaTexture(
          'rgba(236, 72, 153, 0.36)',
          'rgba(139, 92, 246, 0.2)',
          'rgba(88, 28, 135, 0.04)',
          256
        )
      ),
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  const heroBHNebula = new THREE.Mesh(track(new THREE.PlaneGeometry(11.5, 8.8)), heroBHNebulaMat);
  heroBHNebula.position.set(-12.2, 2.5, -19);
  heroBHNebula.rotation.z = 0.22;
  spaceGroup.add(heroBHNebula);

  // Top-Right: Radiant White Hole Singularity (zero hard ring borders)
  const heroWHGroup = new THREE.Group();
  heroWHGroup.position.set(10.8, 5.2, -16);
  spaceGroup.add(heroWHGroup);

  const heroWHUniforms = { uTime: { value: 0 }, uOpacity: { value: 1 } };
  const heroWHMat = track(
    new THREE.ShaderMaterial({
      uniforms: heroWHUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          if (uOpacity <= 0.005) discard;
          vec2 p = (vUv - vec2(0.5)) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;
          float pulse = 0.92 + 0.08 * sin(uTime * 1.8);
          float core = exp(-r * 10.2) * 1.45 * pulse;
          float softGlow = exp(-r * 5.2) * 0.34;
          float hFlare = exp(-abs(p.y) * 34.0) * exp(-abs(p.x) * 3.1);
          float vFlare = exp(-abs(p.x) * 34.0) * exp(-abs(p.y) * 3.1);
          vec2 dp = vec2(p.x + p.y, p.x - p.y) * 0.7071;
          float dFlare = (exp(-abs(dp.y) * 42.0) * exp(-abs(dp.x) * 5.5) + exp(-abs(dp.x) * 42.0) * exp(-abs(dp.y) * 5.5)) * 0.42;
          float flares = (hFlare + vFlare + dFlare) * 0.75;
          float edgeFade = smoothstep(0.92, 0.34, r);
          vec3 col = vec3(0.98, 0.99, 1.0) * (core + flares * 0.78) + vec3(0.32, 0.88, 1.0) * (softGlow + flares * 0.34);
          gl_FragColor = vec4(col, clamp((core + softGlow + flares) * edgeFade * uOpacity, 0.0, 1.0));
        }
      `,
    })
  );
  heroWHGroup.add(new THREE.Mesh(track(new THREE.PlaneGeometry(7.8, 7.8)), heroWHMat));

  const heroWHStreamCount = isMobile ? 70 : 140;
  const heroWHGeo = track(new THREE.BufferGeometry());
  const heroWHPos = new Float32Array(heroWHStreamCount * 3);
  const heroWHCol = new Float32Array(heroWHStreamCount * 3);
  const heroWHDirs = new Float32Array(heroWHStreamCount * 3);
  const heroWHRadii = new Float32Array(heroWHStreamCount);

  for (let i = 0; i < heroWHStreamCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const zTilt = (Math.random() - 0.5) * 0.45;
    const len = Math.sqrt(1 - zTilt * zTilt);
    const dx = Math.cos(a) * len;
    const dy = Math.sin(a) * len;
    const r = 0.2 + Math.random() * 3.8;
    heroWHDirs[i * 3] = dx;
    heroWHDirs[i * 3 + 1] = dy;
    heroWHDirs[i * 3 + 2] = zTilt;
    heroWHRadii[i] = r;
    heroWHPos[i * 3] = dx * r;
    heroWHPos[i * 3 + 1] = dy * r;
    heroWHPos[i * 3 + 2] = zTilt * r;
    const c = i % 2 === 0 ? new THREE.Color('#ffffff') : new THREE.Color('#67e8f9');
    heroWHCol[i * 3] = c.r;
    heroWHCol[i * 3 + 1] = c.g;
    heroWHCol[i * 3 + 2] = c.b;
  }
  heroWHGeo.setAttribute('position', new THREE.BufferAttribute(heroWHPos, 3));
  heroWHGeo.setAttribute('color', new THREE.BufferAttribute(heroWHCol, 3));
  const heroWHStreamMat = track(
    new THREE.PointsMaterial({
      size: 0.14,
      map: softDotTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  heroWHGroup.add(new THREE.Points(heroWHGeo, heroWHStreamMat));

  // Mid-Left (Rose-Pink / Magenta) & Mid-Right (Fiery Crimson-Orange / Gold) 3D Supernova Remnants
  type HeroSupernovaPalette = {
    coreHex: string;
    innerHex: string;
    midHex: string;
    outerHex: string;
    shockHex: string;
    particleHexes: string[];
    rotDir: number;
  };

  const createHeroSupernova = (
    x: number,
    y: number,
    z: number,
    scale: number,
    palette: HeroSupernovaPalette
  ) => {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.scale.setScalar(scale);

    const cCore = new THREE.Color(palette.coreHex);
    const cInner = new THREE.Color(palette.innerHex);
    const cMid = new THREE.Color(palette.midHex);
    const cOuter = new THREE.Color(palette.outerHex);
    const cShock = new THREE.Color(palette.shockHex);

    // Layer A: Facing Radiant Core, Radial Ejecta Tendrils & Multi-Ray Starburst Diffraction Spikes
    const coreUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 1 },
      uCoreColor: { value: cCore },
      uInnerColor: { value: cInner },
      uMidColor: { value: cMid },
      uOuterColor: { value: cOuter },
    };
    const coreMat = track(
      new THREE.ShaderMaterial({
        uniforms: coreUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uOpacity;
          uniform vec3 uCoreColor;
          uniform vec3 uInnerColor;
          uniform vec3 uMidColor;
          uniform vec3 uOuterColor;
          varying vec2 vUv;
          ${GLSL_FBM}
          void main() {
            if (uOpacity <= 0.005) discard;
            vec2 p = (vUv - vec2(0.5)) * 2.0;
            float r = length(p);
            if (r > 1.0) discard;

            float ang = atan(p.y, p.x);
            float pulse = 0.94 + 0.06 * sin(uTime * 1.9);

            // Radial explosive tendrils & gaseous ejecta turbulence
            float nBlast = fbm(vec2(cos(ang) * 2.8 + sin(ang) * 1.3, r * 5.2 - uTime * 0.22));
            float nSwirl = fbm(p * 3.6 + vec2(uTime * 0.07, -uTime * 0.06));
            float blastRays = pow(clamp(nBlast * 0.72 + nSwirl * 0.36, 0.0, 1.0), 1.75) * exp(-r * 3.25);

            // Sharp 8-ray multi-length starburst diffraction spikes
            float hvSpike = exp(-abs(p.y) * 66.0) * exp(-abs(p.x) * 2.2)
                          + exp(-abs(p.x) * 66.0) * exp(-abs(p.y) * 2.2);
            vec2 dp = vec2(p.x + p.y, p.x - p.y) * 0.7071;
            float diagSpike = (exp(-abs(dp.y) * 76.0) * exp(-abs(dp.x) * 3.5)
                             + exp(-abs(dp.x) * 76.0) * exp(-abs(dp.y) * 3.5)) * 0.62;
            float subRays = pow(max(0.0, cos(ang * 4.0 + nSwirl * 0.85)), 18.0) * exp(-r * 3.4) * 0.58;
            float starburst = (hvSpike * 1.15 + diagSpike + subRays) * pulse;

            // Radiant nucleus & saturated coronal cloud (tight falloff to avoid white fog)
            float nucleus = exp(-r * 15.5) * 1.45 * pulse + exp(-r * 6.5) * 0.48;
            float corona = exp(-r * 4.8) * (0.28 + 0.52 * nSwirl);
            float edgeFade = smoothstep(0.92, 0.22, r);

            vec3 col = uCoreColor * (nucleus * 0.85 + starburst * 0.72)
                     + uInnerColor * (corona * 0.78 + starburst * 0.52)
                     + mix(uMidColor, uOuterColor, smoothstep(0.14, 0.68, r)) * (blastRays * 1.2 + corona * 0.7);

            float alpha = clamp((nucleus * 0.78 + starburst * 0.88 + blastRays * 0.76 + corona * 0.42) * edgeFade * uOpacity, 0.0, 1.0);
            gl_FragColor = vec4(col, alpha);
          }
        `,
      })
    );
    const billboardPlane = new THREE.Mesh(track(new THREE.PlaneGeometry(13.2, 13.2)), coreMat);
    group.add(billboardPlane);

    // Layer B: Two Orthogonal Tilted 3D Expanding Wispy Shockwave Shells
    const shellGroup = new THREE.Group();
    group.add(shellGroup);

    const makeShockShell = (
      tiltX: number,
      tiltY: number,
      tiltZ: number,
      phaseOffset: number,
      shellSize: number
    ) => {
      const uniforms = {
        uTime: { value: 0 },
        uOpacity: { value: 1 },
        uPhase: { value: phaseOffset },
        uShockColor: { value: cShock },
        uOuterColor: { value: cOuter },
      };
      const mat = track(
        new THREE.ShaderMaterial({
          uniforms,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          vertexShader: `
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            uniform float uTime;
            uniform float uOpacity;
            uniform float uPhase;
            uniform vec3 uShockColor;
            uniform vec3 uOuterColor;
            varying vec2 vUv;
            ${GLSL_FBM}
            void main() {
              if (uOpacity <= 0.005) discard;
              vec2 p = (vUv - vec2(0.5)) * 2.0;
              float r = length(p);
              if (r > 1.0) discard;

              float ang = atan(p.y, p.x);
              float turb = fbm(p * 3.8 + vec2(cos(ang) * 1.4, sin(ang) * 1.4) + uPhase * 3.1);
              float ridge = pow(clamp(1.0 - abs(turb * 2.0 - 1.0), 0.0, 1.0), 2.4);

              float waveA = fract(uTime * 0.14 + uPhase);
              float waveB = fract(uTime * 0.14 + uPhase + 0.5);
              float rA = 0.16 + waveA * 0.72 + (turb - 0.5) * 0.12;
              float rB = 0.16 + waveB * 0.72 + (turb - 0.5) * 0.12;

              float ringA = exp(-pow((r - rA) * 14.0, 2.0)) * (1.0 - waveA * 0.65);
              float ringB = exp(-pow((r - rB) * 13.0, 2.0)) * (1.0 - waveB * 0.65);

              // Shredded wispy outer rim so it never reads as a solid hard circle
              float angularClump = smoothstep(0.22, 0.85, fbm(vec2(cos(ang) * 2.5, sin(ang) * 2.5 + uTime * 0.06)));
              float wisp = (ringA + ringB) * (0.45 + 0.78 * ridge) * (0.42 + 0.62 * angularClump);
              float edgeFade = smoothstep(0.08, 0.24, r) * smoothstep(0.92, 0.54, r);

              vec3 col = mix(uShockColor, uOuterColor, smoothstep(0.22, 0.82, r));
              gl_FragColor = vec4(col * (0.76 + 0.48 * ridge), clamp(wisp * edgeFade * uOpacity, 0.0, 1.0));
            }
          `,
        })
      );
      const mesh = new THREE.Mesh(track(new THREE.PlaneGeometry(shellSize, shellSize)), mat);
      mesh.rotation.set(tiltX, tiltY, tiltZ);
      shellGroup.add(mesh);
      return uniforms;
    };

    const shellUniforms1 = makeShockShell(1.04, -0.42, 0.34, 0.0, 12.0);
    const shellUniforms2 = makeShockShell(-0.76, 0.62, -0.38, 0.28, 11.2);

    // Layer C: 3D Radiant Core Sphere & Volumetric Multi-Ray Starburst Spikes
    const coreSphereMat = track(
      new THREE.MeshBasicMaterial({
        color: cCore,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const coreSphere = new THREE.Mesh(track(new THREE.SphereGeometry(0.22, 20, 20)), coreSphereMat);
    group.add(coreSphere);

    const rayCount = isMobile ? 22 : 44;
    const rayGeo = track(new THREE.BufferGeometry());
    const rayPos = new Float32Array(rayCount * 2 * 3);
    const rayCol = new Float32Array(rayCount * 2 * 3);
    for (let i = 0; i < rayCount; i++) {
      let dx: number;
      let dy: number;
      let dz: number;
      let len: number;
      if (i < 6) {
        // Long cardinal & diagonal 3D diffraction beams
        const axis = i % 3;
        const sign = i < 3 ? 1 : -1;
        dx = axis === 0 ? sign : (Math.random() - 0.5) * 0.14;
        dy = axis === 1 ? sign : (Math.random() - 0.5) * 0.14;
        dz = axis === 2 ? sign : (Math.random() - 0.5) * 0.14;
        const mag = Math.hypot(dx, dy, dz) || 1;
        dx /= mag;
        dy /= mag;
        dz /= mag;
        len = 3.6 + Math.random() * 1.7;
      } else {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        dx = Math.sin(phi) * Math.cos(theta);
        dy = Math.sin(phi) * Math.sin(theta);
        dz = Math.cos(phi);
        len = 1.6 + Math.pow(Math.random(), 0.7) * 2.8;
      }

      rayPos[i * 6] = dx * 0.12;
      rayPos[i * 6 + 1] = dy * 0.12;
      rayPos[i * 6 + 2] = dz * 0.12;
      rayPos[i * 6 + 3] = dx * len;
      rayPos[i * 6 + 4] = dy * len;
      rayPos[i * 6 + 5] = dz * len;

      rayCol[i * 6] = cCore.r;
      rayCol[i * 6 + 1] = cCore.g;
      rayCol[i * 6 + 2] = cCore.b;
      rayCol[i * 6 + 3] = cOuter.r * 0.08;
      rayCol[i * 6 + 4] = cOuter.g * 0.08;
      rayCol[i * 6 + 5] = cOuter.b * 0.08;
    }
    rayGeo.setAttribute('position', new THREE.BufferAttribute(rayPos, 3));
    rayGeo.setAttribute('color', new THREE.BufferAttribute(rayCol, 3));
    const rayMat = track(
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const rayLines = new THREE.LineSegments(rayGeo, rayMat);
    group.add(rayLines);

    // Layer D: Outward-Scattered 3D Stardust & Shrapnel Halo
    const emberN = isMobile ? 130 : 280;
    const eGeo = track(new THREE.BufferGeometry());
    const ePos = new Float32Array(emberN * 3);
    const eCol = new Float32Array(emberN * 3);
    const eDirs = new Float32Array(emberN * 3);
    const eRadii = new Float32Array(emberN);
    const eSpeeds = new Float32Array(emberN);
    const ePal = palette.particleHexes.map((hex) => new THREE.Color(hex));

    for (let i = 0; i < emberN; i++) {
      const a = Math.random() * Math.PI * 2;
      const zt = (Math.random() - 0.5) * 1.15;
      const clampedZ = Math.max(-0.92, Math.min(0.92, zt));
      const xyLen = Math.sqrt(1 - clampedZ * clampedZ);
      const dx = Math.cos(a) * xyLen;
      const dy = Math.sin(a) * xyLen;
      const r = 0.45 + Math.pow(Math.random(), 0.75) * 7.2;
      eDirs[i * 3] = dx;
      eDirs[i * 3 + 1] = dy;
      eDirs[i * 3 + 2] = clampedZ;
      eRadii[i] = r;
      eSpeeds[i] = 0.65 + Math.random() * 1.25;
      ePos[i * 3] = dx * r;
      ePos[i * 3 + 1] = dy * r;
      ePos[i * 3 + 2] = clampedZ * r;
      const c = ePal[i % ePal.length];
      const bright = 0.6 + Math.random() * 0.4;
      eCol[i * 3] = c.r * bright;
      eCol[i * 3 + 1] = c.g * bright;
      eCol[i * 3 + 2] = c.b * bright;
    }
    eGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
    eGeo.setAttribute('color', new THREE.BufferAttribute(eCol, 3));
    const eMat = track(
      new THREE.PointsMaterial({
        size: 0.34,
        map: starGlintTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    group.add(new THREE.Points(eGeo, eMat));
    spaceGroup.add(group);

    return {
      group,
      billboardPlane,
      shellGroup,
      rayLines,
      coreSphere,
      coreSphereMat,
      rayMat,
      coreUniforms,
      shellUniforms1,
      shellUniforms2,
      eGeo,
      eMat,
      eDirs,
      eRadii,
      eSpeeds,
      emberN,
      rotDir: palette.rotDir,
    };
  };

  const heroSnLeft = createHeroSupernova(-11.4, -0.25, -16.5, 1.24, {
    coreHex: '#fff5fb',
    innerHex: '#ff4da6',
    midHex: '#e11d74',
    outerHex: '#9333ea',
    shockHex: '#f472b6',
    particleHexes: ['#fff5fb', '#f472b6', '#ec4899', '#d946ef', '#c084fc'],
    rotDir: 1,
  });

  const heroSnRight = createHeroSupernova(11.4, -0.25, -16.5, 1.2, {
    coreHex: '#fffbeb',
    innerHex: '#fb923c',
    midHex: '#ef4444',
    outerHex: '#b91c1c',
    shockHex: '#fbbf24',
    particleHexes: ['#fffbeb', '#fde047', '#fb923c', '#f97316', '#ef4444'],
    rotDir: -1,
  });

  // Bottom-Left: Golden-Amber Tilted 3D Spiral Galaxy
  const heroGoldGalaxy = createHeroSpiralGalaxy({
    x: -11.2,
    y: -4.6,
    z: -16,
    radius: 4.8,
    tiltX: 0.92,
    tiltY: 0.32,
    tiltZ: 0.35,
    coreHex: '#fffbeb',
    midHex: '#fbbf24',
    outerHex: '#f59e0b',
  });

  // Right: Balanced Sapphire-Blue Nebula + Dark Planetary Silhouette Dot
  const heroRightBlueUniforms = { uTime: { value: 0 }, uOpacity: { value: 0.62 } };
  const heroRightBlueMat = track(
    new THREE.ShaderMaterial({
      uniforms: heroRightBlueUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        varying vec2 vUv;
        ${GLSL_FBM}
        void main() {
          if (uOpacity <= 0.005) discard;
          vec2 p = (vUv - vec2(0.5)) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;
          float n1 = fbm(p * 2.1 + vec2(0.3, -0.4));
          float n2 = fbm(p * 4.2 - vec2(0.5, 0.3));
          float ridge = pow(clamp(1.0 - abs(n2 * 2.0 - 1.0), 0.0, 1.0), 2.6);
          float cloud = smoothstep(0.34, 0.9, n1 * 0.65 + n2 * 0.35);
          float edge = smoothstep(0.92, 0.35, r);
          vec3 col = vec3(0.05, 0.22, 0.88) * cloud * 0.68 + vec3(0.14, 0.56, 0.96) * ridge * 0.5;
          gl_FragColor = vec4(col, clamp((cloud * 0.52 + ridge * 0.42) * edge * uOpacity, 0.0, 1.0));
        }
      `,
    })
  );
  const heroRightBlueNebula = new THREE.Mesh(
    track(new THREE.PlaneGeometry(12.5, 11.0)),
    heroRightBlueMat
  );
  heroRightBlueNebula.position.set(12.2, 2.0, -19.0);
  heroRightBlueNebula.rotation.z = -0.35;
  spaceGroup.add(heroRightBlueNebula);

  const planetSilhouette = createShadedPlanet(0.34, '#050814', '#38bdf8');
  track(planetSilhouette.geometry);
  track(planetSilhouette.material as THREE.Material);
  planetSilhouette.position.set(8.6, 0.7, -13);
  spaceGroup.add(planetSilhouette);

  // Bottom-Right: Blue-Violet Spiral Galaxy
  const heroBlueGalaxy = createHeroSpiralGalaxy({
    x: 11.2,
    y: -4.7,
    z: -16,
    radius: 4.5,
    tiltX: 0.85,
    tiltY: -0.3,
    tiltZ: -0.3,
    coreHex: '#e0f2fe',
    midHex: '#38bdf8',
    outerHex: '#7c3aed',
  });

  // Infinite leapfrogging starfield chunks attached to camera.position.z
  const starPalette = [
    new THREE.Color('#ffffff'),
    new THREE.Color('#bae6fd'),
    new THREE.Color('#fde68a'),
    new THREE.Color('#f9a8d4'),
    new THREE.Color('#c4b5fd'),
  ];
  const starChunkSpan = 60;
  const createStarChunk = (countFine: number, countBright: number) => {
    const chunk = new THREE.Group();
    const buildLayer = (count: number, size: number, minBrightness: number) => {
      const geo = track(new THREE.BufferGeometry());
      const pos = new Float32Array(count * 3);
      const col = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 72;
        pos[i * 3 + 1] = (Math.random() - 0.5) * 44;
        pos[i * 3 + 2] = -Math.random() * starChunkSpan;
        const c = starPalette[Math.floor(Math.random() * starPalette.length)];
        const b = minBrightness + Math.random() * (1 - minBrightness);
        col[i * 3] = c.r * b;
        col[i * 3 + 1] = c.g * b;
        col[i * 3 + 2] = c.b * b;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const mat = track(
        new THREE.PointsMaterial({
          size,
          map: softDotTex,
          vertexColors: true,
          transparent: true,
          opacity: 0.94,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      return new THREE.Points(geo, mat);
    };
    const fine = buildLayer(countFine, 0.16, 0.45);
    const bright = buildLayer(countBright, 0.28, 0.7);
    chunk.add(fine, bright);
    spaceGroup.add(chunk);
    return { chunk, fine, bright };
  };
  const starChunkA = createStarChunk(isMobile ? 700 : 1800, isMobile ? 250 : 700);
  const starChunkB = createStarChunk(isMobile ? 700 : 1800, isMobile ? 250 : 700);

  // =========================================================================
  // 2. INTERMEDIATE 4D FLIGHT STAGES (0% -> 88%)
  // =========================================================================
  const flightGroup = new THREE.Group();
  scene.add(flightGroup);

  // Stage 2: Volumetric 3D Logarithmic Spiral Galaxy (z = -17.5)
  const spiralGalaxyGroup = new THREE.Group();
  spiralGalaxyGroup.position.set(-0.6, 0.0, -17.5);
  spiralGalaxyGroup.rotation.set(0.92, 0.22, 0.15);
  flightGroup.add(spiralGalaxyGroup);

  const cGalCore = new THREE.Color('#fff5d6');
  const cGalRose = new THREE.Color('#fb7185');
  const cGalViolet = new THREE.Color('#a855f7');
  const cGalSapphire = new THREE.Color('#38bdf8');
  const cGalDeepBlue = new THREE.Color('#1d4ed8');
  const tmpCol = new THREE.Color();
  const galRadius = 13.0;
  const galArms = 4;

  const gasCount = isMobile ? 1200 : 3400;
  const gasGeo = track(new THREE.BufferGeometry());
  const gasPos = new Float32Array(gasCount * 3);
  const gasCol = new Float32Array(gasCount * 3);
  const gasSizes = new Float32Array(gasCount);

  for (let i = 0; i < gasCount; i++) {
    const r = Math.pow(Math.random(), 1.25) * galRadius;
    const armIndex = i % galArms;
    const angle =
      (armIndex / galArms) * Math.PI * 2.0 +
      Math.log(1.0 + r * 1.35) * 3.1 +
      (0.18 + (r / galRadius) * 0.34) * gaussianRandom();
    gasPos[i * 3] = Math.cos(angle) * r;
    gasPos[i * 3 + 1] = gaussianRandom() * (0.72 * Math.exp(-r * 0.36) + 0.16);
    gasPos[i * 3 + 2] = Math.sin(angle) * r;
    const t = Math.min(1.0, r / galRadius);
    if (t < 0.2) tmpCol.copy(cGalCore).lerp(cGalRose, t / 0.2);
    else if (t < 0.48) tmpCol.copy(cGalRose).lerp(cGalViolet, (t - 0.2) / 0.28);
    else if (t < 0.8) tmpCol.copy(cGalViolet).lerp(cGalSapphire, (t - 0.48) / 0.32);
    else tmpCol.copy(cGalSapphire).lerp(cGalDeepBlue, (t - 0.8) / 0.2);
    const gi = 0.55 + (1.0 - t) * 0.25;
    gasCol[i * 3] = tmpCol.r * gi;
    gasCol[i * 3 + 1] = tmpCol.g * gi;
    gasCol[i * 3 + 2] = tmpCol.b * gi;
    gasSizes[i] = 1.65 + (1.0 - t * 0.4) * 1.45;
  }
  gasGeo.setAttribute('position', new THREE.BufferAttribute(gasPos, 3));
  gasGeo.setAttribute('color', new THREE.BufferAttribute(gasCol, 3));
  gasGeo.setAttribute('aSize', new THREE.BufferAttribute(gasSizes, 1));

  const galGasUniforms = { uOpacity: { value: 0 }, uPixelRatio: { value: pixelRatio } };
  const galGasMat = track(
    new THREE.ShaderMaterial({
      uniforms: galGasUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aSize;
        attribute vec3 color;
        varying vec3 vColor;
        uniform float uPixelRatio;
        void main() {
          vColor = color;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          float dist = max(-mvPos.z, 1.2);
          gl_PointSize = clamp(aSize * uPixelRatio * (340.0 / dist), 4.0, 140.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec3 vColor;
        void main() {
          if (uOpacity <= 0.005) discard;
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv) * 2.0;
          if (d > 1.0) discard;
          float cloud = exp(-d * d * 2.6) * (1.0 - smoothstep(0.65, 1.0, d));
          gl_FragColor = vec4(vColor, cloud * 0.055 * uOpacity);
        }
      `,
    })
  );
  spiralGalaxyGroup.add(new THREE.Points(gasGeo, galGasMat));

  const galaxyStarCount = isMobile ? 6000 : 19000;
  const galGeo = track(new THREE.BufferGeometry());
  const galPos = new Float32Array(galaxyStarCount * 3);
  const galCol = new Float32Array(galaxyStarCount * 3);
  const galSizes = new Float32Array(galaxyStarCount);
  const galPhases = new Float32Array(galaxyStarCount);

  for (let i = 0; i < galaxyStarCount; i++) {
    const isDustHalo = i % 10 === 0;
    const r = isDustHalo ? 1.5 + Math.random() * (galRadius * 1.15) : Math.pow(Math.random(), 1.45) * galRadius;
    const armIndex = i % galArms;
    const angle =
      (armIndex / galArms) * Math.PI * 2.0 +
      Math.log(1.0 + r * 1.35) * 3.1 +
      (0.14 + (r / galRadius) * 0.38) * gaussianRandom() +
      (isDustHalo ? Math.random() * 1.8 : 0);
    galPos[i * 3] = Math.cos(angle) * r;
    galPos[i * 3 + 1] = gaussianRandom() * (0.95 * Math.exp(-r * 0.34) + 0.14 + (isDustHalo ? 0.55 : 0.0));
    galPos[i * 3 + 2] = Math.sin(angle) * r;
    const t = Math.min(1.0, r / galRadius);
    if (t < 0.18) tmpCol.copy(cGalCore).lerp(cGalRose, t / 0.18);
    else if (t < 0.46) tmpCol.copy(cGalRose).lerp(cGalViolet, (t - 0.18) / 0.28);
    else if (t < 0.78) tmpCol.copy(cGalViolet).lerp(cGalSapphire, (t - 0.46) / 0.32);
    else tmpCol.copy(cGalSapphire).lerp(cGalDeepBlue, (t - 0.78) / 0.22);
    const bright = isDustHalo ? 0.6 : 0.72 + Math.random() * 0.32;
    galCol[i * 3] = tmpCol.r * bright;
    galCol[i * 3 + 1] = tmpCol.g * bright;
    galCol[i * 3 + 2] = tmpCol.b * bright;
    galSizes[i] = t < 0.15 ? 0.2 + Math.random() * 0.16 : isDustHalo ? 0.22 + Math.random() * 0.16 : 0.08 + Math.random() * 0.14;
    galPhases[i] = Math.random() * Math.PI * 2.0;
  }
  galGeo.setAttribute('position', new THREE.BufferAttribute(galPos, 3));
  galGeo.setAttribute('color', new THREE.BufferAttribute(galCol, 3));
  galGeo.setAttribute('aSize', new THREE.BufferAttribute(galSizes, 1));
  galGeo.setAttribute('aPhase', new THREE.BufferAttribute(galPhases, 1));

  const galUniforms = { uTime: { value: 0 }, uOpacity: { value: 0 }, uPixelRatio: { value: pixelRatio } };
  const galMat = track(
    new THREE.ShaderMaterial({
      uniforms: galUniforms,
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
          float dist = max(-mvPos.z, 0.55);
          gl_PointSize = clamp(aSize * uPixelRatio * (290.0 / dist), 1.5, 38.0);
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
          float glow = exp(-d * d * 5.4);
          float shimmer = 0.72 + 0.28 * sin(uTime * 2.6 + vPhase);
          gl_FragColor = vec4(vColor * shimmer, glow * uOpacity);
        }
      `,
    })
  );
  spiralGalaxyGroup.add(new THREE.Points(galGeo, galMat));

  const galCoreAuraMat = track(
    new THREE.SpriteMaterial({
      map: track(
        createGlowTexture([
          [0, 'rgba(255, 245, 214, 0.52)'],
          [0.32, 'rgba(251, 113, 133, 0.24)'],
          [0.68, 'rgba(168, 85, 247, 0.08)'],
          [1, 'rgba(0, 0, 0, 0.0)'],
        ])
      ),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const galCoreAura = new THREE.Sprite(galCoreAuraMat);
  galCoreAura.scale.set(9.5, 9.5, 1);
  spiralGalaxyGroup.add(galCoreAura);

  // Stage 3: Static Full-Screen Balanced Blue Nebula & Twinkling Star Cluster (z = -44.5)
  const blueClusterGroup = new THREE.Group();
  blueClusterGroup.position.set(0, 0, -44.5);
  flightGroup.add(blueClusterGroup);

  const blueShadowUniforms = { uOpacity: { value: 0 } };
  const blueShadowMat = track(
    new THREE.ShaderMaterial({
      uniforms: blueShadowUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec2 vUv;
        ${GLSL_FBM}
        void main() {
          if (uOpacity <= 0.005) discard;
          vec2 p = (vUv - vec2(0.5)) * 2.0;
          float pocket = fbm(p * 2.6 + vec2(1.3, -0.8));
          float darkMask = smoothstep(0.32, 0.78, pocket);
          vec3 col = mix(vec3(0.04, 0.07, 0.24), vec3(0.01, 0.02, 0.09), darkMask);
          gl_FragColor = vec4(col, darkMask * uOpacity * 0.88);
        }
      `,
    })
  );
  const blueShadowPlane = new THREE.Mesh(track(new THREE.PlaneGeometry(46, 32)), blueShadowMat);
  blueShadowPlane.position.set(0, 0, -5.0);
  blueClusterGroup.add(blueShadowPlane);

  const blueNebulaUniforms = { uTime: { value: 0 }, uOpacity: { value: 0 } };
  const blueNebulaMat = track(
    new THREE.ShaderMaterial({
      uniforms: blueNebulaUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        varying vec2 vUv;
        ${GLSL_FBM}
        void main() {
          if (uOpacity <= 0.005) discard;
          vec2 p = (vUv - vec2(0.5)) * 2.0;
          float n1 = fbm(p * 2.2 + vec2(0.4, -0.3));
          float n2 = fbm(p * 4.4 - vec2(0.7, 0.5));
          float darkPocket = smoothstep(0.24, 0.62, fbm(p * 2.6 + vec2(1.3, -0.8)));
          float ridgeBase = 1.0 - abs(n2 * 2.0 - 1.0);
          float softRidge = pow(clamp(ridgeBase, 0.0, 1.0), 3.0) * 0.42;
          float cloud = smoothstep(0.38, 0.9, n1 * 0.65 + n2 * 0.35) * (1.0 - darkPocket * 0.78);
          vec3 col = vec3(0.08, 0.24, 0.78) * cloud * 0.68
                   + vec3(0.14, 0.4, 0.88) * softRidge * 0.58
                   + vec3(0.32, 0.72, 0.95) * pow(softRidge, 1.8) * 0.45;
          gl_FragColor = vec4(col, clamp((cloud * 0.52 + softRidge * 0.42) * uOpacity, 0.0, 1.0));
        }
      `,
    })
  );
  const blueNebulaBackdrop = new THREE.Mesh(track(new THREE.PlaneGeometry(46, 32)), blueNebulaMat);
  blueNebulaBackdrop.position.set(0, 0, -4.0);
  blueClusterGroup.add(blueNebulaBackdrop);

  const clusterStarCount = isMobile ? 2200 : 5800;
  const clGeo = track(new THREE.BufferGeometry());
  const clPos = new Float32Array(clusterStarCount * 3);
  const clCol = new Float32Array(clusterStarCount * 3);
  const clSizes = new Float32Array(clusterStarCount);
  const clSpeeds = new Float32Array(clusterStarCount);
  const clPhases = new Float32Array(clusterStarCount);
  const clHero = new Float32Array(clusterStarCount);
  const blueStarPalette = [
    new THREE.Color('#ffffff'),
    new THREE.Color('#bae6fd'),
    new THREE.Color('#60a5fa'),
    new THREE.Color('#818cf8'),
    new THREE.Color('#38bdf8'),
  ];
  for (let i = 0; i < clusterStarCount; i++) {
    const isHero = i % 24 === 0;
    clPos[i * 3] = (Math.random() - 0.5) * 40.0;
    clPos[i * 3 + 1] = (Math.random() - 0.5) * 26.0;
    clPos[i * 3 + 2] = (Math.random() - 0.5) * 10.0;
    const c = isHero ? blueStarPalette[i % 2] : blueStarPalette[Math.floor(Math.random() * blueStarPalette.length)];
    clCol[i * 3] = c.r;
    clCol[i * 3 + 1] = c.g;
    clCol[i * 3 + 2] = c.b;
    clSizes[i] = isHero ? 0.56 + Math.random() * 0.38 : 0.11 + Math.random() * 0.2;
    clSpeeds[i] = 1.6 + Math.random() * 3.8;
    clPhases[i] = Math.random() * Math.PI * 2.0;
    clHero[i] = isHero ? 1.0 : 0.0;
  }
  clGeo.setAttribute('position', new THREE.BufferAttribute(clPos, 3));
  clGeo.setAttribute('color', new THREE.BufferAttribute(clCol, 3));
  clGeo.setAttribute('aSize', new THREE.BufferAttribute(clSizes, 1));
  clGeo.setAttribute('aSpeed', new THREE.BufferAttribute(clSpeeds, 1));
  clGeo.setAttribute('aPhase', new THREE.BufferAttribute(clPhases, 1));
  clGeo.setAttribute('aIsHero', new THREE.BufferAttribute(clHero, 1));

  const clUniforms = { uTime: { value: 0 }, uOpacity: { value: 0 }, uPixelRatio: { value: pixelRatio } };
  const clMat = track(
    new THREE.ShaderMaterial({
      uniforms: clUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aSize;
        attribute float aSpeed;
        attribute float aPhase;
        attribute float aIsHero;
        attribute vec3 color;
        varying vec3 vColor;
        varying float vSpeed;
        varying float vPhase;
        varying float vIsHero;
        uniform float uPixelRatio;
        void main() {
          vColor = color;
          vSpeed = aSpeed;
          vPhase = aPhase;
          vIsHero = aIsHero;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          float dist = max(-mvPos.z, 0.5);
          gl_PointSize = clamp(aSize * uPixelRatio * (340.0 / dist), 1.5, 58.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        varying vec3 vColor;
        varying float vSpeed;
        varying float vPhase;
        varying float vIsHero;
        void main() {
          if (uOpacity <= 0.005) discard;
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv) * 2.0;
          if (d > 1.0) discard;
          float twinkle = 0.58 + 0.42 * sin(uTime * vSpeed + vPhase);
          float coreGlow = exp(-d * d * 5.2);
          float flare = 0.0;
          if (vIsHero > 0.5) {
            float hSpike = exp(-abs(uv.y) * 26.0) * exp(-abs(uv.x) * 4.5);
            float vSpike = exp(-abs(uv.x) * 26.0) * exp(-abs(uv.y) * 4.5);
            flare = (hSpike + vSpike) * 0.85;
          }
          gl_FragColor = vec4(vColor * (0.9 + 0.35 * twinkle), (coreGlow + flare) * twinkle * uOpacity);
        }
      `,
    })
  );
  blueClusterGroup.add(new THREE.Points(clGeo, clMat));

  // Stage 4: Supernova Passage (z = -62)
  const supernovaGroup = new THREE.Group();
  supernovaGroup.position.set(0, 0, -62);
  flightGroup.add(supernovaGroup);

  const snCloudTex = track(
    createProceduralNebulaTexture(
      'rgba(255, 235, 200, 0.92)',
      'rgba(236, 72, 153, 0.65)',
      'rgba(251, 146, 60, 0.25)',
      256
    )
  );
  const snLayers = [
    { color: '#ec4899', size: 15, rx: 0.35, ry: 0.2, rz: 0.1, z: 0, baseOpacity: 0.72 },
    { color: '#fb923c', size: 13.5, rx: -0.42, ry: 0.48, rz: 0.7, z: -1.4, baseOpacity: 0.68 },
    { color: '#fde047', size: 11, rx: 0.55, ry: -0.35, rz: 1.3, z: 1.2, baseOpacity: 0.6 },
  ].map((cfg) => {
    const mat = track(
      new THREE.MeshBasicMaterial({
        map: snCloudTex,
        color: new THREE.Color(cfg.color),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
    );
    const mesh = new THREE.Mesh(track(new THREE.PlaneGeometry(cfg.size, cfg.size)), mat);
    mesh.rotation.set(cfg.rx, cfg.ry, cfg.rz);
    mesh.position.z = cfg.z;
    supernovaGroup.add(mesh);
    return { mesh, mat, baseOpacity: cfg.baseOpacity };
  });

  const shockwaveUniforms = { uTime: { value: 0 }, uOpacity: { value: 0 } };
  const shockwaveMat = track(
    new THREE.ShaderMaterial({
      uniforms: shockwaveUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        varying vec2 vUv;
        ${GLSL_FBM}
        void main() {
          if (uOpacity <= 0.005) discard;
          vec2 p = (vUv - vec2(0.5)) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;
          float n = fbm(p * 3.5 + vec2(uTime * 0.25, -uTime * 0.2));
          float wave1 = exp(-pow((r - fract(uTime * 0.32) * 0.9) * 12.0, 2.0));
          float wave2 = exp(-pow((r - fract(uTime * 0.32 + 0.5) * 0.9) * 10.0, 2.0));
          float coreGlow = exp(-r * 3.6) * (0.75 + 0.35 * n);
          float edgeFade = smoothstep(1.0, 0.7, r);
          vec3 col = mix(vec3(1.0, 0.28, 0.65), vec3(1.0, 0.82, 0.3), wave1 + coreGlow)
                   + vec3(1.0, 0.52, 0.15) * wave2;
          gl_FragColor = vec4(col, (wave1 * 0.85 + wave2 * 0.65 + coreGlow) * edgeFade * uOpacity);
        }
      `,
    })
  );
  supernovaGroup.add(new THREE.Mesh(track(new THREE.PlaneGeometry(18, 18)), shockwaveMat));

  const emberCount = isMobile ? 200 : 460;
  const emberGeo = track(new THREE.BufferGeometry());
  const emberPos = new Float32Array(emberCount * 3);
  const emberCol = new Float32Array(emberCount * 3);
  const emberDirs = new Float32Array(emberCount * 3);
  const emberRadii = new Float32Array(emberCount);
  const emberPalette = [new THREE.Color('#ec4899'), new THREE.Color('#fb923c'), new THREE.Color('#fde047')];
  for (let i = 0; i < emberCount; i++) {
    const phi = Math.acos(2 * Math.random() - 1);
    const theta = Math.random() * Math.PI * 2;
    const dx = Math.sin(phi) * Math.cos(theta);
    const dy = Math.sin(phi) * Math.sin(theta);
    const dz = Math.cos(phi);
    const r = 1.2 + Math.random() * 8.5;
    emberDirs[i * 3] = dx;
    emberDirs[i * 3 + 1] = dy;
    emberDirs[i * 3 + 2] = dz;
    emberRadii[i] = r;
    emberPos[i * 3] = dx * r;
    emberPos[i * 3 + 1] = dy * r;
    emberPos[i * 3 + 2] = dz * r;
    const c = emberPalette[i % emberPalette.length];
    emberCol[i * 3] = c.r;
    emberCol[i * 3 + 1] = c.g;
    emberCol[i * 3 + 2] = c.b;
  }
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  emberGeo.setAttribute('color', new THREE.BufferAttribute(emberCol, 3));
  const emberMat = track(
    new THREE.PointsMaterial({
      size: 0.22,
      map: softDotTex,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  supernovaGroup.add(new THREE.Points(emberGeo, emberMat));

  // Stage 5: Purple Gargantua Black Hole + Space-Bending & Devouring Effect (z = -84)
  const devourBHGroup = new THREE.Group();
  devourBHGroup.position.set(0.4, 0.1, -84);
  flightGroup.add(devourBHGroup);

  devourBHGroup.add(
    new THREE.Mesh(
      track(new THREE.SphereGeometry(1.75, 64, 64)),
      track(new THREE.MeshBasicMaterial({ color: 0x000000 }))
    )
  );

  const lensingHaloUniforms = { uTime: { value: 0 }, uOpacity: { value: 0 } };
  const lensingHaloMat = track(
    new THREE.ShaderMaterial({
      uniforms: lensingHaloUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        varying vec2 vUv;
        ${GLSL_FBM}
        void main() {
          if (uOpacity <= 0.005) discard;
          vec2 p = (vUv - vec2(0.5)) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;
          float photonR = 0.255;
          float photonRing = exp(-pow((r - photonR) * 62.0, 2.0)) * 1.75;
          float archMask = smoothstep(0.24, 0.29, r) * smoothstep(0.72, 0.34, r);
          float verticalBias = 0.35 + 0.65 * pow(abs(p.y) / max(r, 0.001), 1.45);
          float archNoise = 0.72 + 0.28 * fbm(vec2(atan(p.y, p.x) * 2.5, r * 6.0 - uTime * 0.55));
          float lensingArch = exp(-pow((r - 0.33) * 11.5, 2.0)) * archMask * verticalBias * archNoise;
          float angle = atan(p.y, p.x);
          float bend = 0.42 / max(r - 0.18, 0.06);
          vec2 bentCoord = vec2(cos(angle + bend) * r, sin(angle + bend) * r);
          float spaceRipples = fbm(bentCoord * 5.2 - vec2(uTime * 0.28, -uTime * 0.22));
          float warpedField = smoothstep(0.45, 0.92, spaceRipples) * smoothstep(0.26, 0.44, r) * smoothstep(1.0, 0.52, r);
          float starArc = pow(max(0.0, sin(angle * 14.0 + bend * 2.4 - uTime * 0.6)), 10.0)
                        * exp(-pow((r - 0.48) * 6.5, 2.0)) * 0.55;
          vec3 col = vec3(0.98, 0.93, 1.0) * (photonRing + starArc * 0.65)
                   + mix(vec3(0.93, 0.28, 0.62), vec3(0.55, 0.16, 0.88), 0.45) * lensingArch * 1.05
                   + mix(vec3(0.32, 0.08, 0.62), vec3(0.93, 0.28, 0.62), spaceRipples) * warpedField * 0.75;
          float innerCut = smoothstep(0.24, 0.256, r);
          float outerFade = smoothstep(1.0, 0.68, r);
          gl_FragColor = vec4(col * innerCut, clamp((photonRing + lensingArch + warpedField * 0.7 + starArc) * innerCut * outerFade * uOpacity, 0.0, 1.0));
        }
      `,
    })
  );
  const lensingHaloPlane = new THREE.Mesh(track(new THREE.PlaneGeometry(13.8, 13.8)), lensingHaloMat);
  devourBHGroup.add(lensingHaloPlane);

  const accretionDiskUniforms = { uTime: { value: 0 }, uOpacity: { value: 0 } };
  const accretionDiskMat = track(
    new THREE.ShaderMaterial({
      uniforms: accretionDiskUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        varying vec3 vPos;
        ${GLSL_FBM}
        void main() {
          if (uOpacity <= 0.005) discard;
          float r = length(vPos.xy);
          float normR = clamp((r - 2.05) / 7.85, 0.0, 1.0);
          float swirlAngle = atan(vPos.y, vPos.x) + uTime * (1.15 - normR * 0.6) + 2.1 / (normR + 0.25);
          vec2 noiseCoord = vec2(cos(swirlAngle), sin(swirlAngle)) * (2.3 + normR * 3.9);
          float plasma = fbm(noiseCoord + vec2(uTime * 0.16, -uTime * 0.12));
          float detail = fbm(noiseCoord * 2.2 - vec2(uTime * 0.24, normR * 2.6));
          float flow = smoothstep(0.16, 0.9, plasma * 0.65 + detail * 0.4);
          float innerRim = exp(-normR * 16.0) * 1.5;
          float radialMask = smoothstep(0.0, 0.08, normR) * smoothstep(1.0, 0.26, normR);
          vec3 col = mix(vec3(0.98, 0.93, 1.0), vec3(0.93, 0.28, 0.62), smoothstep(0.0, 0.36, normR));
          col = mix(col, vec3(0.55, 0.16, 0.88), smoothstep(0.36, 0.72, normR));
          col = mix(col, vec3(0.24, 0.05, 0.48), smoothstep(0.72, 1.0, normR));
          col += vec3(0.98, 0.93, 1.0) * innerRim * 0.7;
          gl_FragColor = vec4(col * (0.85 + 0.55 * flow), clamp((flow * 0.95 + innerRim) * radialMask * uOpacity, 0.0, 1.0));
        }
      `,
    })
  );
  const accretionDiskMesh = new THREE.Mesh(
    track(new THREE.RingGeometry(2.05, 9.9, 128, 8)),
    accretionDiskMat
  );
  accretionDiskMesh.rotation.set(1.26, -0.18, 0.12);
  devourBHGroup.add(accretionDiskMesh);

  const vortexCount = isMobile ? 220 : 460;
  const vortexGeo = track(new THREE.BufferGeometry());
  const vortexPos = new Float32Array(vortexCount * 3);
  const vortexCol = new Float32Array(vortexCount * 3);
  const vortexAngles = new Float32Array(vortexCount);
  const vortexRadii = new Float32Array(vortexCount);
  const vortexTilts = new Float32Array(vortexCount);
  const vortexSizes = new Float32Array(vortexCount);

  for (let i = 0; i < vortexCount; i++) {
    const ang = Math.random() * Math.PI * 2;
    const r = 1.85 + Math.random() * 8.4;
    const tilt = (Math.random() - 0.5) * 1.1;
    vortexAngles[i] = ang;
    vortexRadii[i] = r;
    vortexTilts[i] = tilt;
    vortexSizes[i] = 0.22 + Math.random() * 0.24;
    vortexPos[i * 3] = Math.cos(ang) * r;
    vortexPos[i * 3 + 1] = Math.sin(ang) * r * 0.36 + tilt * (r * 0.14);
    vortexPos[i * 3 + 2] = Math.sin(ang + 1.2) * tilt * 0.9;
    const c =
      i % 4 === 0
        ? new THREE.Color('#faf5ff')
        : i % 4 === 1
          ? new THREE.Color('#ec4899')
          : i % 4 === 2
            ? new THREE.Color('#a855f7')
            : new THREE.Color('#7e22ce');
    vortexCol[i * 3] = c.r;
    vortexCol[i * 3 + 1] = c.g;
    vortexCol[i * 3 + 2] = c.b;
  }
  vortexGeo.setAttribute('position', new THREE.BufferAttribute(vortexPos, 3));
  vortexGeo.setAttribute('color', new THREE.BufferAttribute(vortexCol, 3));
  vortexGeo.setAttribute('aSize', new THREE.BufferAttribute(vortexSizes, 1));
  vortexGeo.setAttribute('aAngle', new THREE.BufferAttribute(vortexAngles, 1));

  const vortexUniforms = { uOpacity: { value: 0 }, uPixelRatio: { value: pixelRatio } };
  const vortexMat = track(
    new THREE.ShaderMaterial({
      uniforms: vortexUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aSize;
        attribute float aAngle;
        attribute vec3 color;
        varying vec3 vColor;
        varying float vAngle;
        uniform float uPixelRatio;
        void main() {
          vColor = color;
          vAngle = aAngle;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          float dist = max(-mvPos.z, 0.8);
          gl_PointSize = clamp(aSize * uPixelRatio * (320.0 / dist), 2.0, 44.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec3 vColor;
        varying float vAngle;
        void main() {
          if (uOpacity <= 0.005) discard;
          vec2 uv = gl_PointCoord - vec2(0.5);
          float ca = cos(-vAngle + 1.1);
          float sa = sin(-vAngle + 1.1);
          vec2 ruv = vec2(uv.x * ca - uv.y * sa, uv.x * sa + uv.y * ca);
          ruv.x *= 0.42;
          ruv.y *= 1.65;
          float d = length(ruv) * 2.0;
          if (d > 1.0) discard;
          gl_FragColor = vec4(vColor * 1.15, exp(-d * d * 4.8) * uOpacity);
        }
      `,
    })
  );
  const vortexPoints = new THREE.Points(vortexGeo, vortexMat);
  vortexPoints.rotation.set(0.32, -0.18, 0.12);
  devourBHGroup.add(vortexPoints);

  // Stage 6: White Hole Burst (z = -98)
  const whiteHoleGroup = new THREE.Group();
  whiteHoleGroup.position.set(0, 0, -98);
  flightGroup.add(whiteHoleGroup);

  const whiteHoleUniforms = { uTime: { value: 0 }, uOpacity: { value: 0 }, uBurst: { value: 0 } };
  const whiteHoleMat = track(
    new THREE.ShaderMaterial({
      uniforms: whiteHoleUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        uniform float uBurst;
        varying vec2 vUv;
        void main() {
          if (uOpacity <= 0.005) discard;
          vec2 p = (vUv - vec2(0.5)) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;
          float angle = atan(p.y, p.x);
          float rays = 0.72 + 0.28 * sin(angle * 12.0 - uTime * 3.5) * cos(angle * 7.0 + uTime * 2.2);
          float core = exp(-r * (5.2 - uBurst * 2.2));
          float halo = exp(-r * 2.4) * rays;
          float edgeFade = smoothstep(1.0, 0.55, r);
          vec3 col = vec3(1.0, 0.99, 0.94) * core * (1.4 + uBurst * 0.9)
                   + vec3(1.0, 0.88, 0.55) * halo * 0.85
                   + vec3(0.45, 0.95, 1.0) * exp(-r * 3.2) * 0.35;
          gl_FragColor = vec4(col, clamp((core + halo * 0.8) * edgeFade * uOpacity, 0.0, 1.0));
        }
      `,
    })
  );
  whiteHoleGroup.add(new THREE.Mesh(track(new THREE.PlaneGeometry(18, 18)), whiteHoleMat));

  const whStreamCount = isMobile ? 200 : 420;
  const whGeo = track(new THREE.BufferGeometry());
  const whPos = new Float32Array(whStreamCount * 3);
  const whCol = new Float32Array(whStreamCount * 3);
  const whDirs = new Float32Array(whStreamCount * 3);
  const whRadii = new Float32Array(whStreamCount);
  for (let i = 0; i < whStreamCount; i++) {
    const phi = Math.acos(2 * Math.random() - 1);
    const theta = Math.random() * Math.PI * 2;
    const dx = Math.sin(phi) * Math.cos(theta);
    const dy = Math.sin(phi) * Math.sin(theta);
    const dz = Math.cos(phi);
    const r = 0.3 + Math.random() * 11.0;
    whDirs[i * 3] = dx;
    whDirs[i * 3 + 1] = dy;
    whDirs[i * 3 + 2] = dz;
    whRadii[i] = r;
    whPos[i * 3] = dx * r;
    whPos[i * 3 + 1] = dy * r;
    whPos[i * 3 + 2] = dz * r;
    const c = i % 3 === 0 ? new THREE.Color('#ffffff') : i % 3 === 1 ? new THREE.Color('#fde68a') : new THREE.Color('#67e8f9');
    whCol[i * 3] = c.r;
    whCol[i * 3 + 1] = c.g;
    whCol[i * 3 + 2] = c.b;
  }
  whGeo.setAttribute('position', new THREE.BufferAttribute(whPos, 3));
  whGeo.setAttribute('color', new THREE.BufferAttribute(whCol, 3));
  const whStreamMat = track(
    new THREE.PointsMaterial({
      size: 0.2,
      map: softDotTex,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  whiteHoleGroup.add(new THREE.Points(whGeo, whStreamMat));

  // Celestial Hyperspace Travel Tunnel
  const wormholeGeo = track(new THREE.CylinderGeometry(8.5, 8.5, 56, 64, 24, true));
  wormholeGeo.rotateX(Math.PI / 2);
  const wormholeUniforms = { uTime: { value: 0 }, uOpacity: { value: 0 }, uSpeed: { value: 0 } };
  const wormholeMat = track(
    new THREE.ShaderMaterial({
      uniforms: wormholeUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        uniform float uSpeed;
        varying vec2 vUv;
        ${GLSL_FBM}
        void main() {
          if (uOpacity <= 0.005) discard;
          float endFade = smoothstep(0.0, 0.26, vUv.y) * smoothstep(1.0, 0.62, vUv.y);
          float angle = vUv.x * 6.2831853;
          vec2 cylCoord = vec2(cos(angle) * 2.1, sin(angle) * 2.1) + vec2(0.0, vUv.y * 6.0 - uTime * (1.2 + uSpeed * 2.4));
          float neb1 = fbm(cylCoord);
          float neb2 = fbm(cylCoord * 1.9 + vec2(3.1, -uTime * 1.8));
          float cloud = smoothstep(0.28, 0.92, neb1 * 0.65 + neb2 * 0.35);
          float ribbon1 = exp(-pow(sin(angle * 3.0 + vUv.y * 14.0 - uTime * 3.2 + neb1 * 3.2) * 2.6, 2.0));
          float ribbon2 = exp(-pow(cos(angle * 4.0 - vUv.y * 10.0 + uTime * 2.6 + neb2 * 2.8) * 3.0, 2.0));
          float streakMask = pow(max(sin(angle * 22.0 + neb1 * 1.6), 0.0), 12.0);
          float streakPulse = 0.5 + 0.5 * sin(vUv.y * 36.0 - uTime * (10.0 + uSpeed * 12.0) + angle * 5.0);
          float streaks = streakMask * streakPulse * 1.35;
          vec3 pearlWhite = vec3(0.96, 0.98, 1.0);
          vec3 col = mix(vec3(0.66, 0.34, 0.98), vec3(0.98, 0.45, 0.56), neb2) * cloud * 0.72
                   + mix(pearlWhite, vec3(0.2, 0.85, 0.62), 0.5 + 0.5 * sin(vUv.y * 8.0 + uTime)) * ribbon1 * 0.75
                   + mix(vec3(0.66, 0.34, 0.98), pearlWhite, 0.45) * ribbon2 * 0.55
                   + pearlWhite * streaks;
          float intensity = (cloud * 0.55 + ribbon1 * 0.6 + ribbon2 * 0.45 + streaks) * endFade;
          gl_FragColor = vec4(col * endFade, clamp(intensity * uOpacity, 0.0, 1.0));
        }
      `,
    })
  );
  const wormholeMesh = new THREE.Mesh(wormholeGeo, wormholeMat);
  scene.add(wormholeMesh);

  // =========================================================================
  // 3. CENTRAL 3D PLASMA ORB (SLIGHTLY ABOVE CENTER)
  // =========================================================================
  const orbGroup = new THREE.Group();
  orbGroup.position.set(0, 0.72, 0);
  scene.add(orbGroup);

  const energyCoreUniforms = {
    uTime: { value: 0 },
    uCoreColor: { value: new THREE.Color('#ff9500') },
    uHotColor: { value: new THREE.Color('#fff7d6') },
    uRimColor: { value: new THREE.Color('#ffbe3b') },
  };
  const energyCoreMat = track(
    new THREE.ShaderMaterial({
      uniforms: energyCoreUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = position;
          vNormal = normalize(normalMatrix * normal);
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uCoreColor;
        uniform vec3 uHotColor;
        uniform vec3 uRimColor;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;
        void main() {
          float ndotv = max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
          float fresnel = pow(max(1.0 - ndotv, 0.0), 2.4);
          float innerHeat = pow(ndotv, 1.85);
          float plasma = 0.5 + 0.28 * sin(vLocalPos.x * 5.5 + uTime * 1.6) * cos(vLocalPos.y * 5.2 - uTime * 1.2)
                             + 0.22 * sin(vLocalPos.z * 7.5 + uTime * 2.1);
          vec3 col = mix(uCoreColor, uHotColor, clamp(innerHeat * 0.85 + plasma * 0.25, 0.0, 1.0));
          col += uRimColor * fresnel * (0.9 + 0.35 * plasma);
          gl_FragColor = vec4(col, clamp(0.62 * innerHeat + 0.78 * (1.0 - fresnel * 0.45), 0.15, 0.98));
        }
      `,
    })
  );
  const energyCore = new THREE.Mesh(track(new THREE.SphereGeometry(0.58, 64, 64)), energyCoreMat);
  orbGroup.add(energyCore);

  const auraMat = track(
    new THREE.SpriteMaterial({
      map: softDotTex,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const coreAura = new THREE.Sprite(auraMat);
  coreAura.scale.set(2.25, 2.25, 1);
  orbGroup.add(coreAura);

  const innerAuraMat = track(
    new THREE.SpriteMaterial({
      map: softDotTex,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const innerAura = new THREE.Sprite(innerAuraMat);
  innerAura.scale.set(1.45, 1.45, 1);
  orbGroup.add(innerAura);

  const innerCageMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x00f5ff,
      wireframe: true,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const innerCage = new THREE.Mesh(track(new THREE.IcosahedronGeometry(1.12, 2)), innerCageMat);
  orbGroup.add(innerCage);

  const outerCageMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x00f5ff,
      wireframe: true,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const outerCage = new THREE.Mesh(track(new THREE.IcosahedronGeometry(1.62, 3)), outerCageMat);
  orbGroup.add(outerCage);

  const shellCount = isMobile ? 900 : 2200;
  const shellGeo = track(new THREE.BufferGeometry());
  const shellPos = new Float32Array(shellCount * 3);
  const shellColors = new Float32Array(shellCount * 3);
  const shellSizes = new Float32Array(shellCount);
  const shellRadius = 1.65;
  for (let i = 0; i < shellCount; i++) {
    const phi = Math.acos(1 - (2 * (i + 0.5)) / shellCount);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    shellPos[i * 3] = shellRadius * Math.sin(phi) * Math.cos(theta);
    shellPos[i * 3 + 1] = shellRadius * Math.sin(phi) * Math.sin(theta);
    shellPos[i * 3 + 2] = shellRadius * Math.cos(phi);
    shellSizes[i] = i % 11 === 0 ? 0.14 : i % 3 === 0 ? 0.09 : 0.055;
  }
  shellGeo.setAttribute('position', new THREE.BufferAttribute(shellPos, 3));
  shellGeo.setAttribute('color', new THREE.BufferAttribute(shellColors, 3));
  shellGeo.setAttribute('aSize', new THREE.BufferAttribute(shellSizes, 1));

  const shellUniforms = { uMap: { value: softDotTex }, uPixelRatio: { value: pixelRatio } };
  const shellMat = track(
    new THREE.ShaderMaterial({
      uniforms: shellUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aSize;
        attribute vec3 color;
        varying vec3 vColor;
        uniform float uPixelRatio;
        void main() {
          vColor = color;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          float dist = max(-mvPosition.z, 0.5);
          gl_PointSize = clamp(aSize * uPixelRatio * (320.0 / dist), 1.5, 42.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying vec3 vColor;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          if (tex.a < 0.02) discard;
          gl_FragColor = vec4(vColor, tex.a * 0.96);
        }
      `,
    })
  );
  orbGroup.add(new THREE.Points(shellGeo, shellMat));

  const ring1Mat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffbe3b,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const ring1 = new THREE.Mesh(track(new THREE.TorusGeometry(1.84, 0.008, 12, 128)), ring1Mat);
  ring1.rotation.set(1.18, 0.38, 0.1);
  orbGroup.add(ring1);

  const ring2Mat = track(
    new THREE.MeshBasicMaterial({
      color: 0x00f5ff,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const ring2 = new THREE.Mesh(track(new THREE.TorusGeometry(1.98, 0.007, 12, 128)), ring2Mat);
  ring2.rotation.set(-0.98, 0.52, 0.35);
  orbGroup.add(ring2);

  const ring3Mat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const ring3 = new THREE.Mesh(track(new THREE.TorusGeometry(2.12, 0.006, 12, 128)), ring3Mat);
  ring3.rotation.set(0.45, -1.05, 0.25);
  orbGroup.add(ring3);

  const createRingSpark = (rgba: string, scale: number) => {
    const sprite = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: track(
            createGlowTexture([
              [0, 'rgba(255, 255, 255, 1.0)'],
              [0.22, rgba],
              [1, 'rgba(0, 0, 0, 0.0)'],
            ])
          ),
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      )
    );
    sprite.scale.set(scale, scale, 1);
    return sprite;
  };
  const spark1 = createRingSpark('rgba(255, 190, 59, 0.95)', 0.42);
  ring1.add(spark1);
  const spark2 = createRingSpark('rgba(0, 245, 255, 0.95)', 0.4);
  ring2.add(spark2);
  const spark3 = createRingSpark('rgba(167, 139, 250, 0.9)', 0.36);
  ring3.add(spark3);

  const tickPositions: number[] = [];
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const rOut = i % 4 === 0 ? 2.34 : 2.26;
    tickPositions.push(Math.cos(a) * 2.18, Math.sin(a) * 2.18, 0, Math.cos(a) * rOut, Math.sin(a) * rOut, 0);
  }
  const tickGeo = track(new THREE.BufferGeometry());
  tickGeo.setAttribute('position', new THREE.Float32BufferAttribute(tickPositions, 3));
  const tickMat = track(
    new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.28, depthWrite: false })
  );
  const hudTicks = new THREE.LineSegments(tickGeo, tickMat);
  orbGroup.add(hudTicks);

  let appliedDark: boolean | null = null;
  let targetRotY = 0;
  let wormholeOpacity = 0;

  const syncTheme = (dark: boolean) => {
    if (appliedDark === dark) return;
    appliedDark = dark;

    spaceGroup.visible = dark;
    flightGroup.visible = dark;

    const primary = new THREE.Color(dark ? '#ffbe3b' : '#e11d48');
    const secondary = new THREE.Color(dark ? '#00f5ff' : '#059669');
    const cageColor = new THREE.Color(dark ? '#00f0ff' : '#059669');
    const blendMode = dark ? THREE.AdditiveBlending : THREE.NormalBlending;

    energyCoreUniforms.uCoreColor.value.setHex(dark ? 0xff9500 : 0xe11d48);
    energyCoreUniforms.uHotColor.value.setHex(dark ? 0xfff7d6 : 0xffe4e6);
    energyCoreUniforms.uRimColor.value.setHex(dark ? 0xffbe3b : 0xfb7185);
    energyCoreMat.blending = blendMode;
    energyCoreMat.needsUpdate = true;

    coreLight.color.setHex(dark ? 0xff9500 : 0xe11d48);
    rimLight1.color.copy(cageColor);

    innerCageMat.color.copy(cageColor);
    innerCageMat.blending = blendMode;
    innerCageMat.opacity = dark ? 0.2 : 0.14;
    innerCageMat.needsUpdate = true;

    outerCageMat.color.copy(cageColor);
    outerCageMat.blending = blendMode;
    outerCageMat.opacity = dark ? 0.14 : 0.11;
    outerCageMat.needsUpdate = true;

    shellMat.blending = blendMode;
    shellMat.needsUpdate = true;

    ring1Mat.color.copy(primary);
    ring1Mat.blending = blendMode;
    ring1Mat.needsUpdate = true;

    ring2Mat.color.copy(secondary);
    ring2Mat.blending = blendMode;
    ring2Mat.needsUpdate = true;

    ring3Mat.color.setHex(dark ? 0x38bdf8 : 0x6366f1);
    ring3Mat.blending = blendMode;
    ring3Mat.needsUpdate = true;

    tickMat.color.copy(primary);

    auraMat.blending = blendMode;
    auraMat.opacity = dark ? 0.46 : 0.36;
    auraMat.map = track(
      createGlowTexture(
        dark
          ? [
              [0, 'rgba(255, 175, 45, 0.38)'],
              [0.35, 'rgba(255, 125, 0, 0.14)'],
              [0.7, 'rgba(255, 100, 0, 0.03)'],
              [1, 'rgba(255, 100, 0, 0.0)'],
            ]
          : [
              [0, 'rgba(225, 29, 72, 0.24)'],
              [0.4, 'rgba(251, 113, 133, 0.08)'],
              [1, 'rgba(225, 29, 72, 0.0)'],
            ]
      )
    );
    auraMat.needsUpdate = true;

    innerAuraMat.blending = blendMode;
    innerAuraMat.opacity = dark ? 0.52 : 0.35;
    innerAuraMat.map = track(
      createGlowTexture(
        dark
          ? [
              [0, 'rgba(255, 248, 220, 0.75)'],
              [0.4, 'rgba(255, 190, 59, 0.28)'],
              [1, 'rgba(255, 150, 0, 0.0)'],
            ]
          : [
              [0, 'rgba(255, 228, 230, 0.55)'],
              [0.4, 'rgba(251, 113, 133, 0.18)'],
              [1, 'rgba(225, 29, 72, 0.0)'],
            ]
      )
    );
    innerAuraMat.needsUpdate = true;

    const colAttr = shellGeo.getAttribute('color') as THREE.BufferAttribute;
    for (let i = 0; i < shellCount; i++) {
      const c = i % 5 === 0 ? primary : secondary;
      colAttr.setXYZ(i, c.r, c.g, c.b);
    }
    colAttr.needsUpdate = true;
  };

  const update: WelcomeSceneController['update'] = ({ delta, elapsed, p, camZ, speedFactor, isDark }) => {
    targetRotY += delta * 0.14;
    orbGroup.rotation.y += (targetRotY - orbGroup.rotation.y) * 0.08;

    energyCoreUniforms.uTime.value = elapsed;
    energyCore.rotation.y -= delta * 0.22;
    energyCore.rotation.x += delta * 0.1;
    innerCage.rotation.y += delta * 0.16;
    outerCage.rotation.y -= delta * 0.08;
    ring1.rotation.z += delta * 0.28;
    ring2.rotation.z -= delta * 0.22;
    ring3.rotation.z += delta * 0.18;
    hudTicks.rotation.z -= delta * 0.04;

    const a1 = elapsed * 1.4;
    spark1.position.set(Math.cos(a1) * 1.84, Math.sin(a1) * 1.84, 0);
    const a2 = -elapsed * 1.15 + 2.1;
    spark2.position.set(Math.cos(a2) * 1.98, Math.sin(a2) * 1.98, 0);
    const a3 = elapsed * 0.95 + 4.2;
    spark3.position.set(Math.cos(a3) * 2.12, Math.sin(a3) * 2.12, 0);
    energyCore.scale.setScalar(1 + Math.sin(elapsed * 2.2) * 0.035);

    let wormholeStageBoost = 0;

    if (isDark) {
      const backdropFade = 1 - THREE.MathUtils.smoothstep(p, 0.03, 0.14);
      const heroVisible = backdropFade > 0.005;

      heroBHGroup.visible = heroVisible;
      heroBHNebula.visible = heroVisible;
      if (heroVisible) {
        heroBHSphereMat.opacity = backdropFade;
        heroBHUniforms.uTime.value = elapsed;
        heroBHUniforms.uOpacity.value = backdropFade;
        heroBHDiskUniforms.uTime.value = elapsed;
        heroBHDiskUniforms.uOpacity.value = 0.88 * backdropFade;
        heroBHNebulaMat.opacity = 0.32 * backdropFade;
        heroBHPlane.quaternion.copy(camera.quaternion);
      }

      heroWHGroup.visible = heroVisible;
      if (heroVisible) {
        heroWHUniforms.uTime.value = elapsed;
        heroWHUniforms.uOpacity.value = 0.78 * backdropFade;
        heroWHStreamMat.opacity = 0.72 * backdropFade;
        const whAttr = heroWHGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < heroWHStreamCount; i++) {
          heroWHRadii[i] += delta * 2.2;
          if (heroWHRadii[i] > 4.0) heroWHRadii[i] = 0.2;
          const r = heroWHRadii[i];
          whAttr.setXYZ(i, heroWHDirs[i * 3] * r, heroWHDirs[i * 3 + 1] * r, heroWHDirs[i * 3 + 2] * r);
        }
        whAttr.needsUpdate = true;
      }

      [heroSnLeft, heroSnRight].forEach((sn, idx) => {
        sn.group.visible = heroVisible;
        if (!heroVisible) return;
        const localT = elapsed + idx * 1.9;
        sn.coreUniforms.uTime.value = localT;
        sn.coreUniforms.uOpacity.value = 0.38 * backdropFade;
        sn.shellUniforms1.uTime.value = localT;
        sn.shellUniforms1.uOpacity.value = 0.32 * backdropFade;
        sn.shellUniforms2.uTime.value = localT;
        sn.shellUniforms2.uOpacity.value = 0.28 * backdropFade;
        sn.coreSphereMat.opacity = 0.65 * backdropFade;
        sn.coreSphere.scale.setScalar(1 + Math.sin(localT * 2.2) * 0.08);
        sn.rayMat.opacity = 0.48 * backdropFade;
        sn.rayLines.rotation.z += delta * 0.045 * sn.rotDir;
        sn.rayLines.rotation.y += delta * 0.03 * sn.rotDir;
        sn.shellGroup.rotation.z += delta * 0.055 * sn.rotDir;
        sn.billboardPlane.quaternion.copy(camera.quaternion);
        sn.eMat.opacity = 0.58 * backdropFade;
        const attr = sn.eGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < sn.emberN; i++) {
          sn.eRadii[i] += delta * 1.1 * sn.eSpeeds[i];
          if (sn.eRadii[i] > 6.2) sn.eRadii[i] = 0.45;
          const r = sn.eRadii[i];
          attr.setXYZ(i, sn.eDirs[i * 3] * r, sn.eDirs[i * 3 + 1] * r, sn.eDirs[i * 3 + 2] * r);
        }
        attr.needsUpdate = true;
      });

      heroGoldGalaxy.group.visible = heroVisible;
      heroGoldGalaxy.ptsMat.opacity = 0.88 * backdropFade;
      heroGoldGalaxy.glowMat.opacity = 0.34 * backdropFade;
      heroGoldGalaxy.group.rotation.y += delta * 0.07;

      heroRightBlueNebula.visible = heroVisible;
      heroRightBlueUniforms.uTime.value = elapsed;
      heroRightBlueUniforms.uOpacity.value = 0.32 * backdropFade;

      heroBlueGalaxy.group.visible = heroVisible;
      heroBlueGalaxy.ptsMat.opacity = 0.86 * backdropFade;
      heroBlueGalaxy.glowMat.opacity = 0.32 * backdropFade;
      heroBlueGalaxy.group.rotation.y -= delta * 0.07;

      planetSilhouette.visible = heroVisible;
      planetSilhouette.rotation.y += delta * 0.2;

      // Stage 2: 3D Volumetric Spiral Galaxy
      const galReveal = THREE.MathUtils.smoothstep(p, 0.06, 0.16) * (1 - THREE.MathUtils.smoothstep(p, 0.31, 0.37));
      galGasUniforms.uOpacity.value = galReveal;
      galUniforms.uTime.value = elapsed;
      galUniforms.uOpacity.value = 0.96 * galReveal;
      galCoreAuraMat.opacity = 0.52 * galReveal;
      spiralGalaxyGroup.rotation.y += delta * 0.085;

      // Stage 3: Static High-Contrast Blue Nebula (ZERO rotation, wobble, or drift)
      const clReveal = THREE.MathUtils.smoothstep(p, 0.26, 0.36) * (1 - THREE.MathUtils.smoothstep(p, 0.5, 0.57));
      blueClusterGroup.scale.setScalar(1.0 + 0.65 * THREE.MathUtils.smoothstep(p, 0.34, 0.5));
      blueShadowUniforms.uOpacity.value = clReveal;
      blueNebulaUniforms.uTime.value = elapsed;
      blueNebulaUniforms.uOpacity.value = clReveal;
      clUniforms.uTime.value = elapsed;
      clUniforms.uOpacity.value = 0.98 * clReveal;

      // Stage 4: Supernova
      const snReveal = THREE.MathUtils.smoothstep(p, 0.44, 0.56) * (1 - THREE.MathUtils.smoothstep(p, 0.68, 0.76));
      snLayers.forEach((layer, idx) => {
        layer.mat.opacity = layer.baseOpacity * snReveal;
        layer.mesh.rotation.z += delta * (0.08 + idx * 0.04) * (idx % 2 === 0 ? 1 : -1);
      });
      shockwaveUniforms.uTime.value = elapsed;
      shockwaveUniforms.uOpacity.value = 0.92 * snReveal;
      emberMat.opacity = 0.95 * snReveal;
      if (snReveal > 0.01) {
        const emberAttr = emberGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < emberCount; i++) {
          emberRadii[i] += delta * 2.2;
          if (emberRadii[i] > 11.0) emberRadii[i] = 1.0;
          const r = emberRadii[i];
          emberAttr.setXYZ(i, emberDirs[i * 3] * r, emberDirs[i * 3 + 1] * r, emberDirs[i * 3 + 2] * r);
        }
        emberAttr.needsUpdate = true;
        const distSN = Math.abs(camZ - -62);
        if (distSN < 14) wormholeStageBoost = Math.max(wormholeStageBoost, (1 - distSN / 14) * 0.25);
      }

      // Stage 5: Purple Gargantua Black Hole
      const bhReveal = THREE.MathUtils.smoothstep(p, 0.6, 0.7) * (1 - THREE.MathUtils.smoothstep(p, 0.83, 0.89));
      devourBHGroup.visible = bhReveal > 0.005;
      if (bhReveal > 0.005) {
        const distBH = Math.abs(camZ - -84);
        devourBHGroup.scale.setScalar(0.88 + 1.42 * THREE.MathUtils.clamp(1 - distBH / 20, 0, 1));
        lensingHaloPlane.quaternion.copy(camera.quaternion);
        lensingHaloUniforms.uTime.value = elapsed;
        lensingHaloUniforms.uOpacity.value = bhReveal;
        accretionDiskUniforms.uTime.value = elapsed;
        accretionDiskUniforms.uOpacity.value = 0.96 * bhReveal;
        vortexUniforms.uOpacity.value = 0.94 * bhReveal;

        const vortexAttr = vortexGeo.getAttribute('position') as THREE.BufferAttribute;
        const angleAttr = vortexGeo.getAttribute('aAngle') as THREE.BufferAttribute;
        for (let i = 0; i < vortexCount; i++) {
          let r = vortexRadii[i];
          r -= delta * (2.3 + (1 - Math.min(1, r / 10.2)) * 4.4);
          if (r < 1.78) r = 10.2;
          vortexRadii[i] = r;
          vortexAngles[i] += delta * (1.5 + 4.0 / (r + 0.4));
          const a = vortexAngles[i];
          const tilt = vortexTilts[i];
          vortexAttr.setXYZ(i, Math.cos(a) * r, Math.sin(a) * r * 0.36 + tilt * (r * 0.14), Math.sin(a + 1.2) * tilt * 0.9);
          angleAttr.setX(i, a);
        }
        vortexAttr.needsUpdate = true;
        angleAttr.needsUpdate = true;
      }

      // Stage 6: White Hole Burst
      const whReveal = THREE.MathUtils.smoothstep(p, 0.76, 0.84) * (1 - THREE.MathUtils.smoothstep(p, 0.91, 0.96));
      const distWH = Math.abs(camZ - -98);
      const whBurst = THREE.MathUtils.clamp(1 - distWH / 12, 0, 1);
      whiteHoleUniforms.uTime.value = elapsed;
      whiteHoleUniforms.uOpacity.value = 0.98 * whReveal;
      whiteHoleUniforms.uBurst.value = whBurst;
      whStreamMat.opacity = 0.96 * whReveal;
      if (whReveal > 0.01) {
        const whAttr = whGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < whStreamCount; i++) {
          whRadii[i] += delta * 12.5;
          if (whRadii[i] > 12.0) whRadii[i] = 0.25;
          const r = whRadii[i];
          whAttr.setXYZ(i, whDirs[i * 3] * r, whDirs[i * 3 + 1] * r, whDirs[i * 3 + 2] * r);
        }
        whAttr.needsUpdate = true;
        wormholeStageBoost = Math.max(wormholeStageBoost, whBurst * 0.42);
      }

      // Leapfrogging infinite starfield chunks
      const chunkLeadZ = Math.ceil((camera.position.z + 10) / starChunkSpan) * starChunkSpan;
      starChunkA.chunk.position.z = chunkLeadZ;
      starChunkB.chunk.position.z = chunkLeadZ - starChunkSpan;
      starChunkA.fine.rotation.z += delta * 0.004;
      starChunkA.bright.rotation.z += delta * 0.006;
      starChunkB.fine.rotation.z += delta * 0.004;
      starChunkB.bright.rotation.z += delta * 0.006;
    }

    // Hyperspace Travel Tunnel
    const finaleFadeOut = 1 - THREE.MathUtils.smoothstep(p, 0.91, 0.98);
    const activeWormhole =
      speedFactor > 0.03 || wormholeStageBoost > 0.05
        ? Math.min(0.78, 0.24 + speedFactor * 0.42 + wormholeStageBoost)
        : 0;
    wormholeOpacity += (activeWormhole * finaleFadeOut - wormholeOpacity) * 0.12;
    wormholeUniforms.uTime.value = elapsed;
    wormholeUniforms.uSpeed.value = speedFactor;
    wormholeUniforms.uOpacity.value = isDark ? wormholeOpacity : wormholeOpacity * 0.35;
    wormholeMesh.position.set(camera.position.x, camera.position.y, camera.position.z - 14);
    wormholeMesh.rotation.z += delta * (0.18 + speedFactor * 0.35);
  };

  return { syncTheme, update };
}
