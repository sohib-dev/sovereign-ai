'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface HolographicBrainProps {
  isDarkMode?: boolean;
  scrollProgress?: number;
  scrollVelocity?: number;
  scrollProgressRef?: React.MutableRefObject<number>;
  scrollVelocityRef?: React.MutableRefObject<number>;
}

function createGlowTexture(stops: [number, string][], size = 128): THREE.CanvasTexture {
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

function createProceduralNebulaTexture(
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

function createShadedPlanet(radius: number, baseHex: string, rimHex: string): THREE.Mesh {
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

function gaussianRandom(): number {
  const u1 = Math.max(1e-6, Math.random());
  const u2 = Math.random();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

const GLSL_FBM = `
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

export default function HolographicBrain({
  isDarkMode = true,
  scrollProgress = 0,
  scrollVelocity = 0,
  scrollProgressRef,
  scrollVelocityRef,
}: HolographicBrainProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const darkModeRef = useRef<boolean>(isDarkMode);
  const propProgressRef = useRef<number>(scrollProgress);
  const propVelocityRef = useRef<number>(scrollVelocity);
  const externalProgressRef = useRef<React.MutableRefObject<number> | undefined>(scrollProgressRef);
  const externalVelocityRef = useRef<React.MutableRefObject<number> | undefined>(scrollVelocityRef);

  useEffect(() => {
    darkModeRef.current = isDarkMode;
  }, [isDarkMode]);

  useEffect(() => {
    propProgressRef.current = scrollProgress;
  }, [scrollProgress]);

  useEffect(() => {
    propVelocityRef.current = scrollVelocity;
  }, [scrollVelocity]);

  useEffect(() => {
    externalProgressRef.current = scrollProgressRef;
  }, [scrollProgressRef]);

  useEffect(() => {
    externalVelocityRef.current = scrollVelocityRef;
  }, [scrollVelocityRef]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setSize(width, height);
    renderer.setPixelRatio(pixelRatio);
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 220);
    camera.position.set(0, 0, 4.5);
    camera.rotation.order = 'YXZ';

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.9);
    scene.add(ambientLight);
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

    // =========================================================================
    // 1. PERIPHERAL DEEP-SPACE UNIVERSE (0% HERO 4-CORNER SYMMETRY, PROCEDURAL)
    // =========================================================================
    const spaceGroup = new THREE.Group();
    scene.add(spaceGroup);

    // Helper: Procedural Hero Spiral Galaxy (Bottom-Left Gold & Bottom-Right Blue-Violet)
    const createHeroSpiralGalaxy = (options: {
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
      group.position.set(options.x, options.y, options.z);
      group.rotation.set(options.tiltX, options.tiltY, options.tiltZ);

      const count = 2800;
      const geo = track(new THREE.BufferGeometry());
      const pos = new Float32Array(count * 3);
      const col = new Float32Array(count * 3);
      const cCore = new THREE.Color(options.coreHex);
      const cMid = new THREE.Color(options.midHex);
      const cOuter = new THREE.Color(options.outerHex);
      const tmp = new THREE.Color();

      for (let i = 0; i < count; i++) {
        const r = Math.pow(Math.random(), 1.5) * options.radius;
        const arm = i % 3;
        const angle = (arm / 3) * Math.PI * 2 + Math.log(1 + r * 1.4) * 2.8 + gaussianRandom() * (0.22 + (r / options.radius) * 0.35);
        pos[i * 3] = Math.cos(angle) * r;
        pos[i * 3 + 1] = gaussianRandom() * (0.35 * Math.exp(-r * 0.45) + 0.08);
        pos[i * 3 + 2] = Math.sin(angle) * r;

        const t = r / options.radius;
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
      const pts = new THREE.Points(geo, ptsMat);
      group.add(pts);

      const glowTex = track(
        createProceduralNebulaTexture(
          `rgba(${Math.round(cCore.r * 255)}, ${Math.round(cCore.g * 255)}, ${Math.round(cCore.b * 255)}, 0.75)`,
          `rgba(${Math.round(cMid.r * 255)}, ${Math.round(cMid.g * 255)}, ${Math.round(cMid.b * 255)}, 0.42)`,
          `rgba(${Math.round(cOuter.r * 255)}, ${Math.round(cOuter.g * 255)}, ${Math.round(cOuter.b * 255)}, 0.12)`,
          256
        )
      );
      const glowMat = track(
        new THREE.MeshBasicMaterial({
          map: glowTex,
          transparent: true,
          opacity: 0.62,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        })
      );
      const glowPlane = new THREE.Mesh(
        track(new THREE.PlaneGeometry(options.radius * 2.3, options.radius * 2.3)),
        glowMat
      );
      glowPlane.rotation.x = Math.PI / 2;
      group.add(glowPlane);

      spaceGroup.add(group);
      return { group, ptsMat, glowMat };
    };

    // 1. Top-Left Hero: Diagonally Tilted 3D Gargantua Purple Black Hole + Soft Nebula Underneath
    const heroBHGroup = new THREE.Group();
    heroBHGroup.position.set(-10.8, 5.0, -16);
    spaceGroup.add(heroBHGroup);

    const heroBHSphereMat = track(
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 1 })
    );
    const heroBHSphere = new THREE.Mesh(
      track(new THREE.SphereGeometry(1.15, 48, 48)),
      heroBHSphereMat
    );
    heroBHGroup.add(heroBHSphere);

    // Crisp lavender-white photon ring (no thick flat circle)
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
          ${GLSL_FBM}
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

    // Sweeping diagonally tilted 3D violet/magenta accretion disk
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

    // Soft glowing purple-pink nebula cloud spreading underneath the top-left black hole
    const heroBHNebulaTex = track(
      createProceduralNebulaTexture(
        'rgba(236, 72, 153, 0.55)',
        'rgba(139, 92, 246, 0.34)',
        'rgba(88, 28, 135, 0.08)',
        256
      )
    );
    const heroBHNebulaMat = track(
      new THREE.MeshBasicMaterial({
        map: heroBHNebulaTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
    );
    const heroBHNebula = new THREE.Mesh(
      track(new THREE.PlaneGeometry(16, 12)),
      heroBHNebulaMat
    );
    heroBHNebula.position.set(-12.4, 2.2, -19);
    heroBHNebula.rotation.z = 0.22;
    spaceGroup.add(heroBHNebula);

    // 2. Top-Right Hero: Delicate Soft-Edged Radiant White-Cyan Starlight Singularity (White Hole, ZERO ring borders)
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
            float core = exp(-r * 8.5) * 1.65 * pulse;
            float softGlow = exp(-r * 3.4) * 0.6;

            // Delicate soft starlight diffraction flares (no harsh rings)
            float hFlare = exp(-abs(p.y) * 30.0) * exp(-abs(p.x) * 2.8);
            float vFlare = exp(-abs(p.x) * 30.0) * exp(-abs(p.y) * 2.8);
            vec2 dp = vec2(p.x + p.y, p.x - p.y) * 0.7071;
            float dFlare = (exp(-abs(dp.y) * 38.0) * exp(-abs(dp.x) * 5.0) + exp(-abs(dp.x) * 38.0) * exp(-abs(dp.y) * 5.0)) * 0.45;
            float flares = (hFlare + vFlare + dFlare) * 0.85;

            float edgeFade = smoothstep(1.0, 0.42, r);
            vec3 pearlWhite = vec3(0.98, 0.99, 1.0);
            vec3 iceCyan = vec3(0.45, 0.94, 1.0);
            vec3 col = pearlWhite * (core + flares * 0.85) + iceCyan * (softGlow + flares * 0.3);

            gl_FragColor = vec4(col, clamp((core + softGlow + flares) * edgeFade * uOpacity, 0.0, 1.0));
          }
        `,
      })
    );
    const heroWHPlane = new THREE.Mesh(track(new THREE.PlaneGeometry(7.8, 7.8)), heroWHMat);
    heroWHGroup.add(heroWHPlane);

    const heroWHStreamCount = 140;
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
      const dz = zTilt;
      const r = 0.2 + Math.random() * 3.8;
      heroWHDirs[i * 3] = dx;
      heroWHDirs[i * 3 + 1] = dy;
      heroWHDirs[i * 3 + 2] = dz;
      heroWHRadii[i] = r;
      heroWHPos[i * 3] = dx * r;
      heroWHPos[i * 3 + 1] = dy * r;
      heroWHPos[i * 3 + 2] = dz * r;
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
    const heroWHStreamPts = new THREE.Points(heroWHGeo, heroWHStreamMat);
    heroWHGroup.add(heroWHStreamPts);

    // 3. Bottom-Left Hero: Diagonally Tilted Densely Glowing Golden Spiral Galaxy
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

    // 4. Mid-to-Upper Right Sweeping Blue Nebula + Dark Planetary Silhouette Dot
    const heroRightBlueUniforms = { uTime: { value: 0 }, uOpacity: { value: 0.82 } };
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
            float ridge = pow(clamp(1.0 - abs(n2 * 2.0 - 1.0), 0.0, 1.0), 2.2);
            float cloud = smoothstep(0.28, 0.88, n1 * 0.65 + n2 * 0.35);
            float edge = smoothstep(1.0, 0.45, r);
            vec3 sapphire = vec3(0.09, 0.32, 0.92);
            vec3 electricCyan = vec3(0.24, 0.78, 1.0);
            vec3 col = sapphire * cloud * 0.85 + electricCyan * ridge * 0.9;
            gl_FragColor = vec4(col, clamp((cloud * 0.72 + ridge * 0.65) * edge * uOpacity, 0.0, 1.0));
          }
        `,
      })
    );
    const heroRightBlueNebula = new THREE.Mesh(
      track(new THREE.PlaneGeometry(18, 16)),
      heroRightBlueMat
    );
    heroRightBlueNebula.position.set(11.8, 1.4, -18);
    heroRightBlueNebula.rotation.z = -0.35;
    spaceGroup.add(heroRightBlueNebula);

    // Small dark planetary silhouette dot embedded in the right-side blue glow
    const planetSilhouette = createShadedPlanet(0.34, '#050814', '#38bdf8');
    track(planetSilhouette.geometry);
    track(planetSilhouette.material as THREE.Material);
    planetSilhouette.position.set(8.6, 0.7, -13);
    spaceGroup.add(planetSilhouette);

    // 5. Bottom-Right Hero: Blue-Violet Spiral Galaxy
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

    const planetAmber = createShadedPlanet(0.24, '#b45309', '#fde68a');
    track(planetAmber.geometry);
    track(planetAmber.material as THREE.Material);
    planetAmber.position.set(-8.8, 0.3, -14);
    spaceGroup.add(planetAmber);

    // 6. Hero Mid-Left & Mid-Right Celestial Supernovas (Pinkish-Rose, Crimson-Red & Fiery-Orange)
    const createHeroSupernova = (x: number, y: number, z: number, scale: number) => {
      const group = new THREE.Group();
      group.position.set(x, y, z);
      group.scale.setScalar(scale);

      const uniforms = {
        uTime: { value: 0 },
        uOpacity: { value: 1 },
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
            varying vec2 vUv;
            ${GLSL_FBM}
            void main() {
              if (uOpacity <= 0.005) discard;
              vec2 p = (vUv - vec2(0.5)) * 2.0;
              float r = length(p);
              if (r > 1.0) discard;

              float n1 = fbm(p * 2.6 + vec2(uTime * 0.08, -uTime * 0.06));
              float n2 = fbm(p * 4.8 - vec2(uTime * 0.12, uTime * 0.09));
              float gas = smoothstep(0.2, 0.92, n1 * 0.65 + n2 * 0.35);

              // Intensely bright white-pink/gold core
              float core = exp(-r * 7.8) * 1.45;
              float innerGlow = exp(-r * 3.0) * (0.55 + 0.45 * gas);

              // Expanding concentric nebula shockwave rings
              float sw1 = exp(-pow((r - fract(uTime * 0.24) * 0.88) * 14.0, 2.0)) * smoothstep(0.1, 0.25, r);
              float sw2 = exp(-pow((r - fract(uTime * 0.24 + 0.5) * 0.88) * 12.0, 2.0)) * smoothstep(0.1, 0.25, r);
              float rings = (sw1 * 0.72 + sw2 * 0.55) * (0.65 + 0.35 * n2);

              float edgeFade = smoothstep(1.0, 0.42, r);
              vec3 whitePinkGold = vec3(1.0, 0.92, 0.88);
              vec3 rosePink = vec3(0.98, 0.44, 0.58);
              vec3 crimsonRed = vec3(0.88, 0.12, 0.32);
              vec3 fieryOrange = vec3(0.98, 0.56, 0.22);

              vec3 col = whitePinkGold * core
                       + mix(crimsonRed, rosePink, gas) * innerGlow * 0.9
                       + mix(fieryOrange, rosePink, n1) * rings;

              float alpha = clamp((core + innerGlow * 0.75 + rings * 0.8) * edgeFade * uOpacity, 0.0, 1.0);
              gl_FragColor = vec4(col, alpha);
            }
          `,
        })
      );
      const plane = new THREE.Mesh(track(new THREE.PlaneGeometry(11.5, 11.5)), mat);
      group.add(plane);

      const emberN = 120;
      const eGeo = track(new THREE.BufferGeometry());
      const ePos = new Float32Array(emberN * 3);
      const eCol = new Float32Array(emberN * 3);
      const eDirs = new Float32Array(emberN * 3);
      const eRadii = new Float32Array(emberN);
      const ePal = [
        new THREE.Color('#fff1f2'),
        new THREE.Color('#fb7185'),
        new THREE.Color('#e11d48'),
        new THREE.Color('#fb923c'),
      ];
      for (let i = 0; i < emberN; i++) {
        const a = Math.random() * Math.PI * 2;
        const zt = (Math.random() - 0.5) * 0.6;
        const len = Math.sqrt(1 - zt * zt);
        const dx = Math.cos(a) * len;
        const dy = Math.sin(a) * len;
        const r = 0.35 + Math.random() * 4.8;
        eDirs[i * 3] = dx;
        eDirs[i * 3 + 1] = dy;
        eDirs[i * 3 + 2] = zt;
        eRadii[i] = r;
        ePos[i * 3] = dx * r;
        ePos[i * 3 + 1] = dy * r;
        ePos[i * 3 + 2] = zt * r;
        const c = ePal[i % ePal.length];
        eCol[i * 3] = c.r;
        eCol[i * 3 + 1] = c.g;
        eCol[i * 3 + 2] = c.b;
      }
      eGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
      eGeo.setAttribute('color', new THREE.BufferAttribute(eCol, 3));
      const eMat = track(
        new THREE.PointsMaterial({
          size: 0.16,
          map: softDotTex,
          vertexColors: true,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      const embers = new THREE.Points(eGeo, eMat);
      group.add(embers);
      spaceGroup.add(group);
      return { group, uniforms, eGeo, eMat, eDirs, eRadii, emberN };
    };

    const heroSnLeft = createHeroSupernova(-12.2, 0.2, -17, 1.05);
    const heroSnRight = createHeroSupernova(12.2, 0.2, -17, 1.0);

    // Infinite leapfrogging starfield chunks attached to camera.position.z
    const palette = [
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
          const c = palette[Math.floor(Math.random() * palette.length)];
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
            opacity: 0.96,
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
    const starChunkA = createStarChunk(1800, 700);
    const starChunkB = createStarChunk(1800, 700);

    // =========================================================================
    // 1B. 4D SPACE FLIGHT STAGES (100% PROCEDURAL GLSL & 3D VOLUMETRIC PARTICLES)
    // =========================================================================
    const flightGroup = new THREE.Group();
    scene.add(flightGroup);

    // ─── UPGRADE 2: DIVINE, CELESTIAL GLOWING 3D SPIRAL GALAXY (z = -17.5) ──
    const spiralGalaxyGroup = new THREE.Group();
    spiralGalaxyGroup.position.set(-0.6, 0.0, -17.5);
    spiralGalaxyGroup.rotation.set(0.92, 0.22, 0.15);
    flightGroup.add(spiralGalaxyGroup);

    const cGalCore = new THREE.Color('#fff5d6'); // Radiant pearl-gold core
    const cGalRose = new THREE.Color('#fb7185'); // Luminous rose-pink
    const cGalViolet = new THREE.Color('#a855f7'); // Ethereal violet
    const cGalSapphire = new THREE.Color('#38bdf8'); // Celestial sapphire-cyan
    const cGalDeepBlue = new THREE.Color('#1d4ed8');
    const tmpCol = new THREE.Color();

    const galRadius = 13.0;
    const galArms = 4;

    // 2a. Volumetric Nebula Gas Cloud Puffs along the 4 Spiral Arms (smooth ethereal glow)
    const gasCount = 3400;
    const gasGeo = track(new THREE.BufferGeometry());
    const gasPos = new Float32Array(gasCount * 3);
    const gasCol = new Float32Array(gasCount * 3);
    const gasSizes = new Float32Array(gasCount);

    for (let i = 0; i < gasCount; i++) {
      const r = Math.pow(Math.random(), 1.25) * galRadius;
      const armIndex = i % galArms;
      const armOffset = (armIndex / galArms) * Math.PI * 2.0;
      const logSpiral = Math.log(1.0 + r * 1.35) * 3.1;
      const spread = (0.18 + (r / galRadius) * 0.34) * gaussianRandom();
      const angle = armOffset + logSpiral + spread;

      const verticalSigma = 0.72 * Math.exp(-r * 0.36) + 0.16;
      gasPos[i * 3] = Math.cos(angle) * r;
      gasPos[i * 3 + 1] = gaussianRandom() * verticalSigma;
      gasPos[i * 3 + 2] = Math.sin(angle) * r;

      const t = Math.min(1.0, r / galRadius);
      if (t < 0.2) tmpCol.copy(cGalCore).lerp(cGalRose, t / 0.2);
      else if (t < 0.48) tmpCol.copy(cGalRose).lerp(cGalViolet, (t - 0.2) / 0.28);
      else if (t < 0.8) tmpCol.copy(cGalViolet).lerp(cGalSapphire, (t - 0.48) / 0.32);
      else tmpCol.copy(cGalSapphire).lerp(cGalDeepBlue, (t - 0.8) / 0.2);

      // Gentle luminance so additive gas clouds never blow out to pure white
      const gasIntensity = 0.55 + (1.0 - t) * 0.25;
      gasCol[i * 3] = tmpCol.r * gasIntensity;
      gasCol[i * 3 + 1] = tmpCol.g * gasIntensity;
      gasCol[i * 3 + 2] = tmpCol.b * gasIntensity;
      gasSizes[i] = 1.65 + (1.0 - t * 0.4) * 1.45;
    }
    gasGeo.setAttribute('position', new THREE.BufferAttribute(gasPos, 3));
    gasGeo.setAttribute('color', new THREE.BufferAttribute(gasCol, 3));
    gasGeo.setAttribute('aSize', new THREE.BufferAttribute(gasSizes, 1));

    const galGasUniforms = {
      uOpacity: { value: 0 },
      uPixelRatio: { value: pixelRatio },
    };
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

    // 2b. Multi-Sized Sparkling Stars along the Spiral Arms + Dust Halo
    const galaxyStarCount = 19000;
    const galGeo = track(new THREE.BufferGeometry());
    const galPos = new Float32Array(galaxyStarCount * 3);
    const galCol = new Float32Array(galaxyStarCount * 3);
    const galSizes = new Float32Array(galaxyStarCount);
    const galPhases = new Float32Array(galaxyStarCount);

    for (let i = 0; i < galaxyStarCount; i++) {
      const isDustHalo = i % 10 === 0;
      const r = isDustHalo
        ? 1.5 + Math.random() * (galRadius * 1.15)
        : Math.pow(Math.random(), 1.45) * galRadius;

      const armIndex = i % galArms;
      const armOffset = (armIndex / galArms) * Math.PI * 2.0;
      const logSpiral = Math.log(1.0 + r * 1.35) * 3.1;
      const angularSpread = (0.14 + (r / galRadius) * 0.38) * gaussianRandom();
      const angle = armOffset + logSpiral + angularSpread + (isDustHalo ? Math.random() * 1.8 : 0);

      const verticalSigma = 0.95 * Math.exp(-r * 0.34) + 0.14 + (isDustHalo ? 0.55 : 0.0);
      galPos[i * 3] = Math.cos(angle) * r;
      galPos[i * 3 + 1] = gaussianRandom() * verticalSigma;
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

    const galUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uPixelRatio: { value: pixelRatio },
    };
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

    // Soft cosmic core bloom sprite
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

    // ─── UPGRADE 3: SHINY, HIGH-CONTRAST BLUE NEBULA BACKGROUND (z = -44.5) ──
    // Strictly ZERO rotation, ZERO wobble, ZERO position drift!
    const blueClusterGroup = new THREE.Group();
    blueClusterGroup.position.set(0, 0, -44.5);
    flightGroup.add(blueClusterGroup);

    // 3a. Abyssal midnight-navy & dark indigo shadow pockets (NormalBlending)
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
            vec3 midnightNavy = vec3(0.01, 0.02, 0.09);
            vec3 darkIndigo = vec3(0.04, 0.07, 0.24);
            vec3 col = mix(darkIndigo, midnightNavy, darkMask);
            gl_FragColor = vec4(col, darkMask * uOpacity * 0.88);
          }
        `,
      })
    );
    const blueShadowPlane = new THREE.Mesh(
      track(new THREE.PlaneGeometry(46, 32)),
      blueShadowMat
    );
    blueShadowPlane.position.set(0, 0, -5.0);
    blueClusterGroup.add(blueShadowPlane);

    // 3b. Bright, shiny electric-blue, vibrant cobalt & ice-cyan nebula ridges (AdditiveBlending)
    const blueNebulaUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    };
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

            // Calm, deep-space royal blue & gentle cyan nebula clouds (40% toned down so stars pop)
            float ridgeBase = 1.0 - abs(n2 * 2.0 - 1.0);
            float softRidge = pow(clamp(ridgeBase, 0.0, 1.0), 3.0) * 0.42;
            float cloud = smoothstep(0.38, 0.9, n1 * 0.65 + n2 * 0.35) * (1.0 - darkPocket * 0.78);

            vec3 deepRoyalBlue = vec3(0.08, 0.24, 0.78);
            vec3 softCobalt = vec3(0.14, 0.4, 0.88);
            vec3 gentleCyan = vec3(0.32, 0.72, 0.95);

            vec3 col = deepRoyalBlue * cloud * 0.68
                     + softCobalt * softRidge * 0.58
                     + gentleCyan * pow(softRidge, 1.8) * 0.45;
            float alpha = clamp((cloud * 0.52 + softRidge * 0.42) * uOpacity, 0.0, 1.0);
            gl_FragColor = vec4(col, alpha);
          }
        `,
      })
    );
    const blueNebulaBackdrop = new THREE.Mesh(
      track(new THREE.PlaneGeometry(46, 32)),
      blueNebulaMat
    );
    blueNebulaBackdrop.position.set(0, 0, -4.0);
    blueClusterGroup.add(blueNebulaBackdrop);

    const clusterStarCount = 5800;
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

      const c = isHero
        ? blueStarPalette[i % 2]
        : blueStarPalette[Math.floor(Math.random() * blueStarPalette.length)];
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

    const clUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uPixelRatio: { value: pixelRatio },
    };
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
            float intensity = (coreGlow + flare) * twinkle;
            gl_FragColor = vec4(vColor * (0.9 + 0.35 * twinkle), intensity * uOpacity);
          }
        `,
      })
    );
    const blueClusterPoints = new THREE.Points(clGeo, clMat);
    blueClusterGroup.add(blueClusterPoints);

    // ─── Stage 4 (52% -> 68%): Procedural 3D Supernova Remnant (z = -62) ──────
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
    const snLayerConfigs = [
      { color: '#ec4899', size: 15, rx: 0.35, ry: 0.2, rz: 0.1, z: 0, baseOpacity: 0.72 },
      { color: '#fb923c', size: 13.5, rx: -0.42, ry: 0.48, rz: 0.7, z: -1.4, baseOpacity: 0.68 },
      { color: '#fde047', size: 11, rx: 0.55, ry: -0.35, rz: 1.3, z: 1.2, baseOpacity: 0.6 },
    ];
    const snLayers = snLayerConfigs.map((cfg) => {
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

    const shockwaveUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    };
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
            float alpha = (wave1 * 0.85 + wave2 * 0.65 + coreGlow) * edgeFade * uOpacity;
            gl_FragColor = vec4(col, alpha);
          }
        `,
      })
    );
    const snShockwave = new THREE.Mesh(track(new THREE.PlaneGeometry(18, 18)), shockwaveMat);
    supernovaGroup.add(snShockwave);

    const emberCount = 460;
    const emberGeo = track(new THREE.BufferGeometry());
    const emberPos = new Float32Array(emberCount * 3);
    const emberCol = new Float32Array(emberCount * 3);
    const emberDirs = new Float32Array(emberCount * 3);
    const emberRadii = new Float32Array(emberCount);
    const emberPalette = [
      new THREE.Color('#ec4899'),
      new THREE.Color('#fb923c'),
      new THREE.Color('#fde047'),
    ];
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
    const snEmbers = new THREE.Points(emberGeo, emberMat);
    supernovaGroup.add(snEmbers);

    // ─── UPGRADE 4: PURPLE GARGANTUA BLACK HOLE + SPACE-BENDING & DEVOURING ─
    const devourBHGroup = new THREE.Group();
    devourBHGroup.position.set(0.4, 0.1, -84);
    flightGroup.add(devourBHGroup);

    // 1. Razor-sharp pitch-black central Event Horizon sphere (#000000)
    const eventHorizonMat = track(new THREE.MeshBasicMaterial({ color: 0x000000 }));
    const eventHorizonSphere = new THREE.Mesh(
      track(new THREE.SphereGeometry(1.75, 64, 64)),
      eventHorizonMat
    );
    devourBHGroup.add(eventHorizonSphere);

    // 2. Lavender-white photon ring + purple-magenta lensing arches + gravitational space-bending fabric
    const lensingHaloUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    };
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

            // Thin crisp lavender-white photon ring right outside the #000000 Event Horizon
            float photonR = 0.255;
            float photonRing = exp(-pow((r - photonR) * 62.0, 2.0)) * 1.75;

            // Vertical gravitational lensing arches in luminous magenta-pink & royal purple
            float archMask = smoothstep(0.24, 0.29, r) * smoothstep(0.72, 0.34, r);
            float verticalBias = 0.35 + 0.65 * pow(abs(p.y) / max(r, 0.001), 1.45);
            float archNoise = 0.72 + 0.28 * fbm(vec2(atan(p.y, p.x) * 2.5, r * 6.0 - uTime * 0.55));
            float lensingArch = exp(-pow((r - 0.33) * 11.5, 2.0)) * archMask * verticalBias * archNoise;

            // Outer gravitational space-bending & Einstein-ring starlight warping
            float angle = atan(p.y, p.x);
            float bend = 0.42 / max(r - 0.18, 0.06);
            vec2 bentCoord = vec2(cos(angle + bend) * r, sin(angle + bend) * r);
            float spaceRipples = fbm(bentCoord * 5.2 - vec2(uTime * 0.28, -uTime * 0.22));
            float warpedField = smoothstep(0.45, 0.92, spaceRipples) * smoothstep(0.26, 0.44, r) * smoothstep(1.0, 0.52, r);

            // Tangentially stretched lensed star arcs around the outer halo
            float starArc = pow(max(0.0, sin(angle * 14.0 + bend * 2.4 - uTime * 0.6)), 10.0)
                          * exp(-pow((r - 0.48) * 6.5, 2.0)) * 0.55;

            vec3 lavenderWhite = vec3(0.98, 0.93, 1.0);
            vec3 magentaPink = vec3(0.93, 0.28, 0.62);
            vec3 royalPurple = vec3(0.55, 0.16, 0.88);
            vec3 deepViolet = vec3(0.32, 0.08, 0.62);

            vec3 col = lavenderWhite * (photonRing + starArc * 0.65)
                     + mix(magentaPink, royalPurple, 0.45) * lensingArch * 1.05
                     + mix(deepViolet, magentaPink, spaceRipples) * warpedField * 0.75;

            float innerCut = smoothstep(0.24, 0.256, r);
            float outerFade = smoothstep(1.0, 0.68, r);
            float alpha = clamp((photonRing + lensingArch + warpedField * 0.7 + starArc) * innerCut * outerFade * uOpacity, 0.0, 1.0);
            gl_FragColor = vec4(col * innerCut, alpha);
          }
        `,
      })
    );
    const lensingHaloPlane = new THREE.Mesh(
      track(new THREE.PlaneGeometry(13.8, 13.8)),
      lensingHaloMat
    );
    devourBHGroup.add(lensingHaloPlane);

    // 3. Wide, tilted volumetric accretion disk in royal purple, deep violet, magenta-pink & lavender-white
    const accretionDiskUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    };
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

            vec3 lavenderWhite = vec3(0.98, 0.93, 1.0);
            vec3 magentaPink = vec3(0.93, 0.28, 0.62);
            vec3 royalPurple = vec3(0.55, 0.16, 0.88);
            vec3 deepViolet = vec3(0.24, 0.05, 0.48);

            vec3 col = mix(lavenderWhite, magentaPink, smoothstep(0.0, 0.36, normR));
            col = mix(col, royalPurple, smoothstep(0.36, 0.72, normR));
            col = mix(col, deepViolet, smoothstep(0.72, 1.0, normR));
            col += lavenderWhite * innerRim * 0.7;

            float alpha = clamp((flow * 0.95 + innerRim) * radialMask * uOpacity, 0.0, 1.0);
            gl_FragColor = vec4(col * (0.85 + 0.55 * flow), alpha);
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

    // 4. Devouring purple-magenta energy streams & stretched starlight particles spiraling into the horizon
    const vortexCount = 460;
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

    const vortexUniforms = {
      uOpacity: { value: 0 },
      uPixelRatio: { value: pixelRatio },
    };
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
            // Stretch starlight particles tangentially along their inward spiral trajectory
            float ca = cos(-vAngle + 1.1);
            float sa = sin(-vAngle + 1.1);
            vec2 ruv = vec2(uv.x * ca - uv.y * sa, uv.x * sa + uv.y * ca);
            ruv.x *= 0.42;
            ruv.y *= 1.65;
            float d = length(ruv) * 2.0;
            if (d > 1.0) discard;
            float streak = exp(-d * d * 4.8);
            gl_FragColor = vec4(vColor * 1.15, streak * uOpacity);
          }
        `,
      })
    );
    const vortexPoints = new THREE.Points(vortexGeo, vortexMat);
    vortexPoints.rotation.set(0.32, -0.18, 0.12);
    devourBHGroup.add(vortexPoints);

    // ─── Stage 6 (82% -> 91%): White Hole Burst (z = -98) ────────────────────
    const whiteHoleGroup = new THREE.Group();
    whiteHoleGroup.position.set(0, 0, -98);
    flightGroup.add(whiteHoleGroup);

    const whiteHoleUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uBurst: { value: 0 },
    };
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
            float alpha = clamp((core + halo * 0.8) * edgeFade * uOpacity, 0.0, 1.0);
            gl_FragColor = vec4(col, alpha);
          }
        `,
      })
    );
    const whiteHoleMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(18, 18)), whiteHoleMat);
    whiteHoleGroup.add(whiteHoleMesh);

    const whStreamCount = 420;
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
      const c =
        i % 3 === 0
          ? new THREE.Color('#ffffff')
          : i % 3 === 1
            ? new THREE.Color('#fde68a')
            : new THREE.Color('#67e8f9');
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
    const whStreamPoints = new THREE.Points(whGeo, whStreamMat);
    whiteHoleGroup.add(whStreamPoints);

    // ─── UPGRADE 3: 360° GLORIOUS COSMIC WEB FINALE (Centered around z = -110) ─
    const cosmicWebGroup = new THREE.Group();
    cosmicWebGroup.position.set(0, 0.2, -110);
    flightGroup.add(cosmicWebGroup);

    // 360° Blazing Starburst Junction Hubs (Fibonacci sphere surrounding camera)
    const webNodeCount = 54;
    const webNodes: THREE.Vector3[] = [];
    const webPalette = [
      new THREE.Color('#ec4899'), // Magenta-Pink
      new THREE.Color('#8b5cf6'), // Royal Violet
      new THREE.Color('#10b981'), // Emerald-Green
      new THREE.Color('#fde68a'), // Warm Pearl-Gold
    ];

    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < webNodeCount; i++) {
      const yUnit = 1 - (i / (webNodeCount - 1)) * 2;
      const rUnit = Math.sqrt(Math.max(0, 1 - yUnit * yUnit));
      const theta = goldenAngle * i;
      const radius = 15.5 + ((i * 1.6180339) % 1) * 10.5;
      webNodes.push(
        new THREE.Vector3(
          Math.cos(theta) * rUnit * radius,
          yUnit * radius * 0.9,
          Math.sin(theta) * rUnit * radius
        )
      );
    }

    // Starburst Hubs + Surrounding Star-Cluster Sparkles (single 360° camera-facing Points shader)
    const clusterPerNode = 12;
    const totalWebStars = webNodeCount * clusterPerNode;
    const webStarGeo = track(new THREE.BufferGeometry());
    const webStarPos = new Float32Array(totalWebStars * 3);
    const webStarCol = new Float32Array(totalWebStars * 3);
    const webStarSize = new Float32Array(totalWebStars);
    const webStarPhase = new Float32Array(totalWebStars);
    const webStarIsHub = new Float32Array(totalWebStars);

    for (let n = 0; n < webNodeCount; n++) {
      const node = webNodes[n];
      const baseCol = webPalette[n % webPalette.length];
      for (let k = 0; k < clusterPerNode; k++) {
        const idx = n * clusterPerNode + k;
        const isHub = k === 0;
        const spread = isHub ? 0 : 0.4 + Math.random() * 1.5;
        const a = Math.random() * Math.PI * 2;
        const b = Math.acos(2 * Math.random() - 1);
        webStarPos[idx * 3] = node.x + Math.sin(b) * Math.cos(a) * spread;
        webStarPos[idx * 3 + 1] = node.y + Math.sin(b) * Math.sin(a) * spread;
        webStarPos[idx * 3 + 2] = node.z + Math.cos(b) * spread;

        const c = isHub
          ? new THREE.Color('#fffbeb').lerp(new THREE.Color('#f5d0fe'), 0.35)
          : baseCol;
        webStarCol[idx * 3] = c.r;
        webStarCol[idx * 3 + 1] = c.g;
        webStarCol[idx * 3 + 2] = c.b;
        webStarSize[idx] = isHub ? 3.8 : 0.32 + Math.random() * 0.42;
        webStarPhase[idx] = Math.random() * Math.PI * 2.0;
        webStarIsHub[idx] = isHub ? 1.0 : 0.0;
      }
    }
    webStarGeo.setAttribute('position', new THREE.BufferAttribute(webStarPos, 3));
    webStarGeo.setAttribute('color', new THREE.BufferAttribute(webStarCol, 3));
    webStarGeo.setAttribute('aSize', new THREE.BufferAttribute(webStarSize, 1));
    webStarGeo.setAttribute('aPhase', new THREE.BufferAttribute(webStarPhase, 1));
    webStarGeo.setAttribute('aIsHub', new THREE.BufferAttribute(webStarIsHub, 1));

    const webNodeUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uPixelRatio: { value: pixelRatio },
    };
    const webNodeMat = track(
      new THREE.ShaderMaterial({
        uniforms: webNodeUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `
          attribute float aSize;
          attribute float aPhase;
          attribute float aIsHub;
          attribute vec3 color;
          varying vec3 vColor;
          varying float vPhase;
          varying float vIsHub;
          uniform float uPixelRatio;
          void main() {
            vColor = color;
            vPhase = aPhase;
            vIsHub = aIsHub;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            float dist = max(-mvPos.z, 1.0);
            gl_PointSize = clamp(aSize * uPixelRatio * (380.0 / dist), 2.0, 128.0);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uOpacity;
          varying vec3 vColor;
          varying float vPhase;
          varying float vIsHub;
          void main() {
            if (uOpacity <= 0.005) discard;
            vec2 uv = gl_PointCoord - vec2(0.5);
            float d = length(uv) * 2.0;
            if (d > 1.0) discard;
            float pulse = 0.82 + 0.18 * sin(uTime * 2.2 + vPhase);

            if (vIsHub > 0.5) {
              // Blazing white-gold starburst core + 6-ray optical diffraction spikes + magenta-violet halo
              float core = exp(-d * d * 26.0) * 1.45;
              float halo = exp(-d * d * 3.8) * 0.72;
              float hRay = exp(-abs(uv.y) * 34.0) * exp(-abs(uv.x) * 3.8);
              float vRay = exp(-abs(uv.x) * 34.0) * exp(-abs(uv.y) * 3.8);
              vec2 r1 = vec2(uv.x * 0.5 - uv.y * 0.866, uv.x * 0.866 + uv.y * 0.5);
              vec2 r2 = vec2(uv.x * 0.5 + uv.y * 0.866, -uv.x * 0.866 + uv.y * 0.5);
              float dRay1 = exp(-abs(r1.y) * 40.0) * exp(-abs(r1.x) * 5.2);
              float dRay2 = exp(-abs(r2.y) * 40.0) * exp(-abs(r2.x) * 5.2);
              float spikes = (hRay + vRay + (dRay1 + dRay2) * 0.75) * 0.95;

              vec3 whiteGold = vec3(1.0, 0.97, 0.88);
              vec3 magViolet = vec3(0.86, 0.28, 0.88);
              vec3 col = whiteGold * (core + spikes * 0.9) + magViolet * halo * pulse;
              float alpha = clamp((core + halo + spikes) * (1.0 - smoothstep(0.75, 1.0, d)) * uOpacity, 0.0, 1.0);
              gl_FragColor = vec4(col, alpha);
            } else {
              float glow = exp(-d * d * 5.0);
              gl_FragColor = vec4(vColor * pulse, glow * uOpacity);
            }
          }
        `,
      })
    );
    const cosmicWebNodes = new THREE.Points(webStarGeo, webNodeMat);
    cosmicWebGroup.add(cosmicWebNodes);

    // Wavy Multi-Colored CatmullRomCurve3 Filament Bundles + Flowing Energy Particle Streams
    const filamentCurves: Array<{ curve: THREE.CatmullRomCurve3; cA: THREE.Color; cB: THREE.Color }> = [];
    for (let i = 0; i < webNodeCount; i++) {
      for (let j = i + 1; j < webNodeCount; j++) {
        const dist = webNodes[i].distanceTo(webNodes[j]);
        if (dist < 13.5) {
          const pA = webNodes[i];
          const pB = webNodes[j];
          const bundleCount = (i + j) % 2 === 0 ? 3 : 2;
          const baseDir = pB.clone().sub(pA).normalize();
          const upVec = Math.abs(baseDir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
          const ortho1 = new THREE.Vector3().crossVectors(baseDir, upVec).normalize();
          const ortho2 = new THREE.Vector3().crossVectors(baseDir, ortho1).normalize();

          for (let b = 0; b < bundleCount; b++) {
            const ang = (b / bundleCount) * Math.PI * 2 + (i * 0.7 + j * 0.3);
            const waveAmp = 0.8 + ((i + b) % 3) * 0.55;
            const offset1 = ortho1.clone().multiplyScalar(Math.cos(ang) * waveAmp).add(ortho2.clone().multiplyScalar(Math.sin(ang) * waveAmp));
            const offset2 = ortho1.clone().multiplyScalar(Math.cos(ang + 1.4) * waveAmp * 0.9).add(ortho2.clone().multiplyScalar(Math.sin(ang + 1.4) * waveAmp * 0.9));

            const m1 = pA.clone().lerp(pB, 0.33).add(offset1);
            const m2 = pA.clone().lerp(pB, 0.67).add(offset2);
            const curve = new THREE.CatmullRomCurve3([pA, m1, m2, pB]);
            filamentCurves.push({
              curve,
              cA: webPalette[(i + b) % webPalette.length],
              cB: webPalette[(j + b + 1) % webPalette.length],
            });
          }
        }
      }
    }

    const segsPerCurve = 14;
    const totalRibbonSegs = filamentCurves.length * segsPerCurve;
    const beamVerts = new Float32Array(totalRibbonSegs * 4 * 3);
    const beamOtherVerts = new Float32Array(totalRibbonSegs * 4 * 3);
    const beamSide = new Float32Array(totalRibbonSegs * 4);
    const beamAlong = new Float32Array(totalRibbonSegs * 4);
    const beamIsEnd = new Float32Array(totalRibbonSegs * 4);
    const beamColorA = new Float32Array(totalRibbonSegs * 4 * 3);
    const beamColorB = new Float32Array(totalRibbonSegs * 4 * 3);
    const beamPhase = new Float32Array(totalRibbonSegs * 4);
    const beamIndices: number[] = [];

    let segCursor = 0;
    for (let cIdx = 0; cIdx < filamentCurves.length; cIdx++) {
      const { curve, cA, cB } = filamentCurves[cIdx];
      const pts = curve.getPoints(segsPerCurve);
      const phase = (cIdx * 0.29) % 1.0;

      for (let s = 0; s < segsPerCurve; s++) {
        const pA = pts[s];
        const pB = pts[s + 1];
        const t0 = s / segsPerCurve;
        const t1 = (s + 1) / segsPerCurve;
        const col0 = cA.clone().lerp(cB, t0);
        const col1 = cA.clone().lerp(cB, t1);

        const corners: Array<[THREE.Vector3, THREE.Vector3, number, number, number, THREE.Color]> = [
          [pA, pB, -1.0, t0, 0.0, col0],
          [pA, pB, 1.0, t0, 0.0, col0],
          [pB, pA, -1.0, t1, 1.0, col1],
          [pB, pA, 1.0, t1, 1.0, col1],
        ];

        for (let k = 0; k < 4; k++) {
          const vi = segCursor * 4 + k;
          const [selfP, otherP, sideVal, alongVal, isEndVal, colVal] = corners[k];
          beamVerts[vi * 3] = selfP.x;
          beamVerts[vi * 3 + 1] = selfP.y;
          beamVerts[vi * 3 + 2] = selfP.z;

          beamOtherVerts[vi * 3] = otherP.x;
          beamOtherVerts[vi * 3 + 1] = otherP.y;
          beamOtherVerts[vi * 3 + 2] = otherP.z;

          beamSide[vi] = sideVal;
          beamAlong[vi] = alongVal;
          beamIsEnd[vi] = isEndVal;
          beamPhase[vi] = phase;

          beamColorA[vi * 3] = colVal.r;
          beamColorA[vi * 3 + 1] = colVal.g;
          beamColorA[vi * 3 + 2] = colVal.b;

          beamColorB[vi * 3] = colVal.r;
          beamColorB[vi * 3 + 1] = colVal.g;
          beamColorB[vi * 3 + 2] = colVal.b;
        }

        const base = segCursor * 4;
        beamIndices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
        segCursor++;
      }
    }

    const filamentGeo = track(new THREE.BufferGeometry());
    filamentGeo.setAttribute('position', new THREE.BufferAttribute(beamVerts, 3));
    filamentGeo.setAttribute('aOther', new THREE.BufferAttribute(beamOtherVerts, 3));
    filamentGeo.setAttribute('aSide', new THREE.BufferAttribute(beamSide, 1));
    filamentGeo.setAttribute('aAlong', new THREE.BufferAttribute(beamAlong, 1));
    filamentGeo.setAttribute('aIsEnd', new THREE.BufferAttribute(beamIsEnd, 1));
    filamentGeo.setAttribute('aColorA', new THREE.BufferAttribute(beamColorA, 3));
    filamentGeo.setAttribute('aColorB', new THREE.BufferAttribute(beamColorB, 3));
    filamentGeo.setAttribute('aPhase', new THREE.BufferAttribute(beamPhase, 1));
    filamentGeo.setIndex(beamIndices);

    const filamentUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    };
    const filamentMat = track(
      new THREE.ShaderMaterial({
        uniforms: filamentUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        vertexShader: `
          attribute vec3 aOther;
          attribute float aSide;
          attribute float aAlong;
          attribute float aIsEnd;
          attribute vec3 aColorA;
          attribute vec3 aColorB;
          attribute float aPhase;
          varying float vSide;
          varying float vAlong;
          varying vec3 vColor;
          varying float vPhase;
          void main() {
            vSide = aSide;
            vAlong = aAlong;
            vPhase = aPhase;
            vColor = mix(aColorA, aColorB, 0.5);

            vec4 worldSelf = modelMatrix * vec4(position, 1.0);
            vec4 worldOther = modelMatrix * vec4(aOther, 1.0);
            vec3 dirRaw = aIsEnd < 0.5 ? (worldOther.xyz - worldSelf.xyz) : (worldSelf.xyz - worldOther.xyz);
            float dirLen = length(dirRaw);
            vec3 dir = dirLen > 0.0001 ? dirRaw / dirLen : vec3(1.0, 0.0, 0.0);

            vec3 toCamRaw = cameraPosition - worldSelf.xyz;
            float camLen = length(toCamRaw);
            vec3 toCam = camLen > 0.0001 ? toCamRaw / camLen : vec3(0.0, 0.0, 1.0);

            vec3 perpRaw = cross(dir, toCam);
            float perpLen = length(perpRaw);
            vec3 perp = perpLen > 0.0001 ? perpRaw / perpLen : vec3(0.0, 1.0, 0.0);

            vec3 offsetPos = worldSelf.xyz + perp * (aSide * 0.28);
            gl_Position = projectionMatrix * viewMatrix * vec4(offsetPos, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uOpacity;
          varying float vSide;
          varying float vAlong;
          varying vec3 vColor;
          varying float vPhase;
          void main() {
            if (uOpacity <= 0.005) discard;
            float d = abs(vSide);
            float core = exp(-d * d * 24.0);
            float halo = exp(-d * d * 3.8) * 0.42;

            float pPos = fract(vAlong - uTime * 0.38 + vPhase);
            float pulse = exp(-pow((pPos - 0.5) * 8.5, 2.0)) * 1.6;
            float endSoft = smoothstep(0.0, 0.05, vAlong) * smoothstep(1.0, 0.95, vAlong);

            vec3 col = vColor * (halo + core * 0.9) + vec3(1.0, 0.98, 0.92) * (core * 0.4 + pulse * core);
            float alpha = (halo + core * 0.8 + pulse * exp(-d * d * 8.0)) * endSoft * uOpacity;
            gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
          }
        `,
      })
    );
    const cosmicWebFilaments = new THREE.Mesh(filamentGeo, filamentMat);
    cosmicWebGroup.add(cosmicWebFilaments);

    // Flowing Energy Particle Streams traveling along the wavy CatmullRomCurve3 strands
    const streamCount = Math.min(900, Math.max(240, filamentCurves.length * 4));
    const streamGeo = track(new THREE.BufferGeometry());
    const streamPos = new Float32Array(streamCount * 3);
    const streamCol = new Float32Array(streamCount * 3);
    const streamCurveIdx = new Uint16Array(streamCount);
    const streamT = new Float32Array(streamCount);
    const streamSpeed = new Float32Array(streamCount);

    for (let i = 0; i < streamCount; i++) {
      const ci = filamentCurves.length > 0 ? i % filamentCurves.length : 0;
      streamCurveIdx[i] = ci;
      const t = Math.random();
      streamT[i] = t;
      streamSpeed[i] = 0.14 + Math.random() * 0.22;
      if (filamentCurves.length > 0) {
        const pt = filamentCurves[ci].curve.getPoint(t);
        streamPos[i * 3] = pt.x;
        streamPos[i * 3 + 1] = pt.y;
        streamPos[i * 3 + 2] = pt.z;
        const c = filamentCurves[ci].cA.clone().lerp(filamentCurves[ci].cB, t);
        streamCol[i * 3] = c.r;
        streamCol[i * 3 + 1] = c.g;
        streamCol[i * 3 + 2] = c.b;
      }
    }
    streamGeo.setAttribute('position', new THREE.BufferAttribute(streamPos, 3));
    streamGeo.setAttribute('color', new THREE.BufferAttribute(streamCol, 3));
    const streamMat = track(
      new THREE.PointsMaterial({
        size: 0.28,
        map: softDotTex,
        vertexColors: true,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const cosmicWebStreams = new THREE.Points(streamGeo, streamMat);
    cosmicWebGroup.add(cosmicWebStreams);

    // Embedded Miniature 3D Spiral Galaxies + Subtle Cosmic Dust Clouds across the 360° sphere
    const miniGalaxies: Array<{ group: THREE.Group; mat: THREE.PointsMaterial }> = [];
    for (let g = 0; g < 14; g++) {
      const phi = Math.acos(1 - (2 * (g + 0.5)) / 14);
      const theta = goldenAngle * g * 2.1 + 0.6;
      const rad = 18.0 + (g % 3) * 3.5;

      const mgGroup = new THREE.Group();
      mgGroup.position.set(
        Math.sin(phi) * Math.cos(theta) * rad,
        Math.cos(phi) * rad * 0.85,
        Math.sin(phi) * Math.sin(theta) * rad
      );
      mgGroup.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);

      const mgCount = 240;
      const mgGeo = track(new THREE.BufferGeometry());
      const mgPos = new Float32Array(mgCount * 3);
      const mgCol = new Float32Array(mgCount * 3);
      const isGold = g % 2 === 0;
      const cIn = new THREE.Color(isGold ? '#fffbeb' : '#e0f2fe');
      const cOut = new THREE.Color(isGold ? '#f59e0b' : '#38bdf8');
      const mRadius = 2.2 + (g % 3) * 0.45;

      for (let i = 0; i < mgCount; i++) {
        const r = Math.pow(Math.random(), 1.5) * mRadius;
        const arm = i % 2;
        const ang = arm * Math.PI + Math.log(1 + r * 1.6) * 3.0 + gaussianRandom() * 0.25;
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

    // Subtle 360° Cosmic Dust Clouds in dark gaps
    const webDustClouds: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = [];
    const webDustColors: Array<[string, string, string]> = [
      ['rgba(168, 85, 247, 0.35)', 'rgba(236, 72, 153, 0.18)', 'rgba(0,0,0,0)'],
      ['rgba(16, 185, 129, 0.28)', 'rgba(56, 189, 248, 0.16)', 'rgba(0,0,0,0)'],
    ];
    const webDustTex0 = track(createProceduralNebulaTexture(...webDustColors[0], 128));
    const webDustTex1 = track(createProceduralNebulaTexture(...webDustColors[1], 128));
    for (let d = 0; d < 16; d++) {
      const phi = Math.acos(1 - (2 * (d + 0.5)) / 16);
      const theta = goldenAngle * d * 1.7 + 1.2;
      const rad = 22.0;
      const mat = track(
        new THREE.MeshBasicMaterial({
          map: d % 2 === 0 ? webDustTex0 : webDustTex1,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        })
      );
      const mesh = new THREE.Mesh(track(new THREE.PlaneGeometry(14, 14)), mat);
      mesh.position.set(
        Math.sin(phi) * Math.cos(theta) * rad,
        Math.cos(phi) * rad * 0.85,
        Math.sin(phi) * Math.sin(theta) * rad
      );
      mesh.lookAt(0, 0, 0);
      cosmicWebGroup.add(mesh);
      webDustClouds.push({ mesh, mat });
    }

    // Foreground Depth-of-Field Bokeh Orbs (magenta, violet, emerald, gold)
    const bokehCount = 48;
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

    const bokehUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uPixelRatio: { value: pixelRatio },
    };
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
            gl_FragColor = vec4(vColor * shimmer, disc * 0.28 * uOpacity);
          }
        `,
      })
    );
    const cosmicWebBokeh = new THREE.Points(bokehGeo, bokehMat);
    cosmicWebGroup.add(cosmicWebBokeh);

    // ─── OVERHAUL 4: CELESTIAL / DIVINE HYPERSPACE TRAVEL TUNNEL ─────────────
    const wormholeGeo = track(new THREE.CylinderGeometry(8.5, 8.5, 56, 64, 24, true));
    wormholeGeo.rotateX(Math.PI / 2);
    const wormholeUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uSpeed: { value: 0 },
    };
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

            // Keep center/far ends clear so destination objects remain crisp
            float endFade = smoothstep(0.0, 0.26, vUv.y) * smoothstep(1.0, 0.62, vUv.y);
            float angle = vUv.x * 6.2831853;

            // Seam-free cylindrical coordinates for volumetric nebula clouds
            vec2 cylCoord = vec2(cos(angle) * 2.1, sin(angle) * 2.1) + vec2(0.0, vUv.y * 6.0 - uTime * (1.2 + uSpeed * 2.4));
            float neb1 = fbm(cylCoord);
            float neb2 = fbm(cylCoord * 1.9 + vec2(3.1, -uTime * 1.8));
            float cloud = smoothstep(0.28, 0.92, neb1 * 0.65 + neb2 * 0.35);

            // Luminous iridescent celestial energy ribbons (pearl-white, violet, rose, emerald)
            float ribbonWave1 = sin(angle * 3.0 + vUv.y * 14.0 - uTime * 3.2 + neb1 * 3.2);
            float ribbon1 = exp(-pow(ribbonWave1 * 2.6, 2.0));
            float ribbonWave2 = cos(angle * 4.0 - vUv.y * 10.0 + uTime * 2.6 + neb2 * 2.8);
            float ribbon2 = exp(-pow(ribbonWave2 * 3.0, 2.0));

            // High-speed 3D starlight streaks rushing toward the camera
            float streakAngle = sin(angle * 22.0 + neb1 * 1.6);
            float streakMask = pow(max(streakAngle, 0.0), 12.0);
            float streakPulse = 0.5 + 0.5 * sin(vUv.y * 36.0 - uTime * (10.0 + uSpeed * 12.0) + angle * 5.0);
            float streaks = streakMask * streakPulse * 1.35;

            vec3 pearlWhite = vec3(0.96, 0.98, 1.0);
            vec3 violet = vec3(0.66, 0.34, 0.98);
            vec3 rose = vec3(0.98, 0.45, 0.56);
            vec3 emerald = vec3(0.2, 0.85, 0.62);

            vec3 col = mix(violet, rose, neb2) * cloud * 0.72
                     + mix(pearlWhite, emerald, 0.5 + 0.5 * sin(vUv.y * 8.0 + uTime)) * ribbon1 * 0.75
                     + mix(violet, pearlWhite, 0.45) * ribbon2 * 0.55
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
    // 2. FOREGROUND 3D HOLOGRAPHIC ORB (0% INITIAL PLASMA CORE & GYRO RINGS)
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
            float plasma =
              0.5 +
              0.28 * sin(vLocalPos.x * 5.5 + uTime * 1.6) * cos(vLocalPos.y * 5.2 - uTime * 1.2) +
              0.22 * sin(vLocalPos.z * 7.5 + uTime * 2.1);
            vec3 col = mix(uCoreColor, uHotColor, clamp(innerHeat * 0.85 + plasma * 0.25, 0.0, 1.0));
            col += uRimColor * fresnel * (0.9 + 0.35 * plasma);
            float alpha = clamp(0.62 * innerHeat + 0.78 * (1.0 - fresnel * 0.45), 0.15, 0.98);
            gl_FragColor = vec4(col, alpha);
          }
        `,
      })
    );
    const energyCore = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.58, 64, 64)),
      energyCoreMat
    );
    orbGroup.add(energyCore);

    const auraMat = track(
      new THREE.SpriteMaterial({
        map: track(
          createGlowTexture([
            [0, 'rgba(255, 175, 45, 0.58)'],
            [0.35, 'rgba(255, 125, 0, 0.22)'],
            [0.7, 'rgba(255, 100, 0, 0.06)'],
            [1, 'rgba(255, 100, 0, 0.0)'],
          ])
        ),
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const coreAura = new THREE.Sprite(auraMat);
    coreAura.scale.set(2.85, 2.85, 1);
    orbGroup.add(coreAura);

    const innerAuraMat = track(
      new THREE.SpriteMaterial({
        map: track(
          createGlowTexture([
            [0, 'rgba(255, 248, 220, 0.75)'],
            [0.4, 'rgba(255, 190, 59, 0.28)'],
            [1, 'rgba(255, 150, 0, 0.0)'],
          ])
        ),
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const innerAura = new THREE.Sprite(innerAuraMat);
    innerAura.scale.set(1.75, 1.75, 1);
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
    const innerCage = new THREE.Mesh(
      track(new THREE.IcosahedronGeometry(1.12, 2)),
      innerCageMat
    );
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
    const outerCage = new THREE.Mesh(
      track(new THREE.IcosahedronGeometry(1.62, 3)),
      outerCageMat
    );
    orbGroup.add(outerCage);

    const shellCount = 2200;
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

    const shellUniforms = {
      uMap: { value: softDotTex },
      uPixelRatio: { value: pixelRatio },
    };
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
    const particleShell = new THREE.Points(shellGeo, shellMat);
    orbGroup.add(particleShell);

    const ring1Mat = track(
      new THREE.MeshBasicMaterial({
        color: 0xffbe3b,
        transparent: true,
        opacity: 0.68,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const ring1 = new THREE.Mesh(
      track(new THREE.TorusGeometry(1.84, 0.008, 12, 128)),
      ring1Mat
    );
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
    const ring2 = new THREE.Mesh(
      track(new THREE.TorusGeometry(1.98, 0.007, 12, 128)),
      ring2Mat
    );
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
    const ring3 = new THREE.Mesh(
      track(new THREE.TorusGeometry(2.12, 0.006, 12, 128)),
      ring3Mat
    );
    ring3.rotation.set(0.45, -1.05, 0.25);
    orbGroup.add(ring3);

    const createRingSpark = (rgba: string, scale: number) => {
      const tex = track(
        createGlowTexture([
          [0, 'rgba(255, 255, 255, 1.0)'],
          [0.22, rgba],
          [1, 'rgba(0, 0, 0, 0.0)'],
        ])
      );
      const mat = track(
        new THREE.SpriteMaterial({
          map: tex,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      const sprite = new THREE.Sprite(mat);
      sprite.scale.set(scale, scale, 1);
      return sprite;
    };

    const spark1 = createRingSpark('rgba(255, 190, 59, 0.95)', 0.42);
    ring1.add(spark1);
    const spark2 = createRingSpark('rgba(0, 245, 255, 0.95)', 0.4);
    ring2.add(spark2);
    const spark3 = createRingSpark('rgba(167, 139, 250, 0.9)', 0.36);
    ring3.add(spark3);

    const tickCount = 64;
    const tickPositions: number[] = [];
    for (let i = 0; i < tickCount; i++) {
      const a = (i / tickCount) * Math.PI * 2;
      const rIn = 2.18;
      const rOut = i % 4 === 0 ? 2.34 : 2.26;
      tickPositions.push(Math.cos(a) * rIn, Math.sin(a) * rIn, 0);
      tickPositions.push(Math.cos(a) * rOut, Math.sin(a) * rOut, 0);
    }
    const tickGeo = track(new THREE.BufferGeometry());
    tickGeo.setAttribute('position', new THREE.Float32BufferAttribute(tickPositions, 3));
    const tickMat = track(
      new THREE.LineBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      })
    );
    const hudTicks = new THREE.LineSegments(tickGeo, tickMat);
    orbGroup.add(hudTicks);

    // Theme Color & Blending Sync (Dark: Gold+Cyan | Light: Rose+Emerald)
    let appliedDark: boolean | null = null;
    const syncThemeColors = (dark: boolean) => {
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
      if (auraMat.map) auraMat.map.dispose();
      auraMat.map = track(
        createGlowTexture(
          dark
            ? [
                [0, 'rgba(255, 175, 45, 0.58)'],
                [0.35, 'rgba(255, 125, 0, 0.22)'],
                [0.7, 'rgba(255, 100, 0, 0.06)'],
                [1, 'rgba(255, 100, 0, 0.0)'],
              ]
            : [
                [0, 'rgba(225, 29, 72, 0.36)'],
                [0.4, 'rgba(251, 113, 133, 0.14)'],
                [1, 'rgba(225, 29, 72, 0.0)'],
              ]
        )
      );
      auraMat.needsUpdate = true;

      innerAuraMat.blending = blendMode;
      if (innerAuraMat.map) innerAuraMat.map.dispose();
      innerAuraMat.map = track(
        createGlowTexture(
          dark
            ? [
                [0, 'rgba(255, 248, 220, 0.75)'],
                [0.4, 'rgba(255, 190, 59, 0.28)'],
                [1, 'rgba(255, 150, 0, 0.0)'],
              ]
            : [
                [0, 'rgba(255, 228, 230, 0.7)'],
                [0.4, 'rgba(251, 113, 133, 0.24)'],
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

    syncThemeColors(darkModeRef.current);

    let targetRotY = 0;
    let targetLookYaw = 0;
    let targetLookPitch = 0;
    let currentLookYaw = 0;
    let currentLookPitch = 0;
    let isFinaleDragging = false;
    let prevDragX = 0;
    let prevDragY = 0;
    let finaleDragYaw = 0;
    let finaleDragPitch = 0;
    let finaleVelYaw = 0;
    let finaleVelPitch = 0;
    let currentFov = 60;
    let wormholeOpacity = 0;

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button, a')) return;
      isFinaleDragging = true;
      prevDragX = e.clientX;
      prevDragY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      targetLookYaw = -nx * 0.14;
      targetLookPitch = -ny * 0.09;

      if (!isFinaleDragging) return;
      const dx = e.clientX - prevDragX;
      const dy = e.clientY - prevDragY;
      prevDragX = e.clientX;
      prevDragY = e.clientY;
      finaleVelYaw = dx * 0.0055;
      finaleVelPitch = dy * 0.0045;
      finaleDragYaw += finaleVelYaw;
      finaleDragPitch = THREE.MathUtils.clamp(finaleDragPitch + finaleVelPitch, -1.48, 1.48);
    };

    const onPointerUp = () => {
      isFinaleDragging = false;
    };

    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    let frameId = 0;

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      syncThemeColors(darkModeRef.current);

      // Foreground Orb Smooth Autonomous Rotation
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

      const pulse = 1 + Math.sin(elapsed * 2.2) * 0.035;
      energyCore.scale.setScalar(pulse);

      // ─── First-Person Human Eye POV Camera Rig & 4D Flight Path ────────────
      const extP = externalProgressRef.current;
      const extV = externalVelocityRef.current;
      const p = THREE.MathUtils.clamp(
        extP ? extP.current : propProgressRef.current,
        0,
        1
      );
      const rawVel = extV ? extV.current : propVelocityRef.current;
      const speedFactor = THREE.MathUtils.clamp(Math.abs(rawVel) * 2.6, 0, 1);

      const targetFov = 60 + speedFactor * 18;
      currentFov += (targetFov - currentFov) * 0.1;
      if (Math.abs(camera.fov - currentFov) > 0.02) {
        camera.fov = currentFov;
        camera.updateProjectionMatrix();
      }

      const breathX = Math.cos(elapsed * 0.55) * 0.025;
      const breathY = Math.sin(elapsed * 1.1) * 0.035;

      let camX = 0;
      let camY = 0;
      let camZ = 4.5;
      let flightYaw = 0;
      let flightPitch = 0;
      let flightRoll = 0;

      if (p <= 0.16) {
        // Stage 1: Dive cleanly underneath the Plasma Orb
        const t1 = THREE.MathUtils.smoothstep(p, 0, 0.16);
        camZ = 4.5 - t1 * 6.5; // 4.5 -> -2.0
        camY = -1.35 * t1;
        flightPitch = Math.sin(t1 * Math.PI) * 0.14;
      } else if (p <= 0.34) {
        // Stage 2: Fly directly into and through the 3D Volumetric Spiral Galaxy (z = -17.5)
        const t2 = THREE.MathUtils.smoothstep(p, 0.16, 0.34);
        camZ = -2.0 - t2 * 26.0; // -2.0 -> -28.0
        camX = -1.2 * Math.sin(t2 * Math.PI);
        camY = -1.35 * (1 - t2) + Math.sin(t2 * Math.PI) * 0.45;
        flightYaw = Math.sin(t2 * Math.PI) * 0.1;
        flightRoll = Math.sin(t2 * Math.PI) * 0.05;
      } else if (p <= 0.52) {
        // Stage 3: Smoothly zoom into the Static Full-Screen Shining Blue Star Cluster (z = -44.5)
        const t3 = THREE.MathUtils.smoothstep(p, 0.34, 0.52);
        camZ = -28.0 - t3 * 12.0; // -28.0 -> -40.0 (cluster fills 100% of viewport edge-to-edge)
        camX = 0;
        camY = 0;
      } else if (p <= 0.68) {
        // Stage 4: Supernova Remnant passage (z = -62)
        const t4 = THREE.MathUtils.smoothstep(p, 0.52, 0.68);
        camZ = -40.0 - t4 * 29.0; // -40.0 -> -69.0
        camX = Math.sin(t4 * Math.PI) * 0.55;
        camY = Math.cos(t4 * Math.PI) * 0.22;
        flightRoll = Math.sin(t4 * Math.PI) * 0.04;
      } else if (p <= 0.82) {
        // Stage 5: Gargantua Black Hole plunge (z = -84)
        const t5 = THREE.MathUtils.smoothstep(p, 0.68, 0.82);
        camZ = -69.0 - t5 * 19.0; // -69.0 -> -88.0
        camX = 0.4 * Math.sin(t5 * Math.PI);
        camY = 0.15 * Math.sin(t5 * Math.PI);
        flightYaw = -Math.sin(t5 * Math.PI) * 0.07;
        flightRoll = Math.sin(t5 * Math.PI) * 0.06;
      } else if (p <= 0.91) {
        // Stage 6: White Hole Burst (z = -98)
        const t6 = THREE.MathUtils.smoothstep(p, 0.82, 0.91);
        camZ = -88.0 - t6 * 14.0; // -88.0 -> -102.0
        camX = -0.25 * Math.sin(t6 * Math.PI);
      } else {
        // Stage 7: Grand Finale 3D Cosmic Web halt (z = -110 facing -119)
        const t7 = THREE.MathUtils.smoothstep(p, 0.91, 1.0);
        camZ = -102.0 - t7 * 8.0; // -102.0 -> -110.0
        camY = 0.2 * t7;
      }

      const idleParallaxWeight = 1 - THREE.MathUtils.smoothstep(p, 0, 0.05);
      const idleDriftX = darkModeRef.current ? Math.sin(elapsed * 0.35) * 0.25 * idleParallaxWeight : 0;
      const idleDriftY = darkModeRef.current ? Math.cos(elapsed * 0.25) * 0.15 * idleParallaxWeight : 0;

      camera.position.set(camX + breathX + idleDriftX, camY + breathY + idleDriftY, camZ);

      currentLookYaw += (targetLookYaw - currentLookYaw) * 0.08;
      currentLookPitch += (targetLookPitch - currentLookPitch) * 0.08;

      const finaleControlWeight = THREE.MathUtils.smoothstep(p, 0.88, 0.96);
      if (finaleControlWeight > 0.01) {
        if (!isFinaleDragging) {
          finaleDragYaw += finaleVelYaw + delta * 0.045;
          finaleDragPitch = THREE.MathUtils.clamp(finaleDragPitch + finaleVelPitch, -1.48, 1.48);
          finaleVelYaw *= 0.92;
          finaleVelPitch *= 0.92;
        }
      } else {
        finaleDragYaw *= 0.9;
        finaleDragPitch *= 0.9;
        finaleVelYaw = 0;
        finaleVelPitch = 0;
      }

      camera.rotation.y = flightYaw + currentLookYaw * (1 - finaleControlWeight * 0.5) + finaleDragYaw * finaleControlWeight;
      camera.rotation.x = THREE.MathUtils.clamp(
        flightPitch + currentLookPitch * (1 - finaleControlWeight * 0.5) + finaleDragPitch * finaleControlWeight,
        -1.48,
        1.48
      );
      camera.rotation.z = flightRoll;

      let wormholeStageBoost = 0;

      if (darkModeRef.current) {
        // Upgrade 1: 4 Hero Corner Objects (smoothly fade/recede as user scrolls into 4D journey)
        const backdropFade = 1 - THREE.MathUtils.smoothstep(p, 0.03, 0.14);
        const heroVisible = backdropFade > 0.005;

        heroBHGroup.visible = heroVisible;
        heroBHNebula.visible = heroVisible;
        if (heroVisible) {
          heroBHSphereMat.opacity = backdropFade;
          heroBHUniforms.uTime.value = elapsed;
          heroBHUniforms.uOpacity.value = backdropFade;
          heroBHDiskUniforms.uTime.value = elapsed;
          heroBHDiskUniforms.uOpacity.value = 0.94 * backdropFade;
          heroBHNebulaMat.opacity = 0.72 * backdropFade;
          heroBHPlane.quaternion.copy(camera.quaternion);
        }

        heroWHGroup.visible = heroVisible;
        if (heroVisible) {
          heroWHUniforms.uTime.value = elapsed;
          heroWHUniforms.uOpacity.value = backdropFade;
          heroWHStreamMat.opacity = 0.85 * backdropFade;
          const whAttr = heroWHGeo.getAttribute('position') as THREE.BufferAttribute;
          for (let i = 0; i < heroWHStreamCount; i++) {
            heroWHRadii[i] += delta * 2.2;
            if (heroWHRadii[i] > 4.0) heroWHRadii[i] = 0.2;
            const r = heroWHRadii[i];
            whAttr.setXYZ(
              i,
              heroWHDirs[i * 3] * r,
              heroWHDirs[i * 3 + 1] * r,
              heroWHDirs[i * 3 + 2] * r
            );
          }
          whAttr.needsUpdate = true;
        }

        heroGoldGalaxy.group.visible = heroVisible;
        heroGoldGalaxy.ptsMat.opacity = 0.92 * backdropFade;
        heroGoldGalaxy.glowMat.opacity = 0.65 * backdropFade;
        heroGoldGalaxy.group.rotation.y += delta * 0.07;

        heroRightBlueNebula.visible = heroVisible;
        heroRightBlueUniforms.uTime.value = elapsed;
        heroRightBlueUniforms.uOpacity.value = 0.82 * backdropFade;

        heroBlueGalaxy.group.visible = heroVisible;
        heroBlueGalaxy.ptsMat.opacity = 0.9 * backdropFade;
        heroBlueGalaxy.glowMat.opacity = 0.62 * backdropFade;
        heroBlueGalaxy.group.rotation.y -= delta * 0.07;

        planetSilhouette.visible = heroVisible;
        planetAmber.visible = heroVisible;
        planetSilhouette.rotation.y += delta * 0.2;
        planetAmber.rotation.y -= delta * 0.26;

        // Hero Mid-Left & Mid-Right Pinkish-Rose/Crimson/Orange Supernovas
        [heroSnLeft, heroSnRight].forEach((sn, idx) => {
          sn.group.visible = heroVisible;
          if (!heroVisible) return;
          sn.uniforms.uTime.value = elapsed + idx * 1.7;
          sn.uniforms.uOpacity.value = 0.88 * backdropFade;
          sn.eMat.opacity = 0.85 * backdropFade;
          const attr = sn.eGeo.getAttribute('position') as THREE.BufferAttribute;
          for (let i = 0; i < sn.emberN; i++) {
            sn.eRadii[i] += delta * 1.15;
            if (sn.eRadii[i] > 5.2) sn.eRadii[i] = 0.35;
            const r = sn.eRadii[i];
            attr.setXYZ(i, sn.eDirs[i * 3] * r, sn.eDirs[i * 3 + 1] * r, sn.eDirs[i * 3 + 2] * r);
          }
          attr.needsUpdate = true;
        });

        // Upgrade 2: Divine, Celestial Glowing 3D Spiral Galaxy (z = -17.5)
        const galReveal =
          THREE.MathUtils.smoothstep(p, 0.06, 0.16) *
          (1 - THREE.MathUtils.smoothstep(p, 0.31, 0.37));
        galGasUniforms.uOpacity.value = galReveal;
        galUniforms.uTime.value = elapsed;
        galUniforms.uOpacity.value = 0.96 * galReveal;
        galCoreAuraMat.opacity = 0.52 * galReveal;
        spiralGalaxyGroup.rotation.y += delta * 0.085;

        // Upgrade 3: Shiny, High-Contrast Blue Nebula & Twinkling Star Cluster (z = -44.5)
        // Strictly ZERO rotation, ZERO wobble, ZERO position drift!
        const clReveal =
          THREE.MathUtils.smoothstep(p, 0.26, 0.36) *
          (1 - THREE.MathUtils.smoothstep(p, 0.5, 0.57));
        const clZoomProximity = THREE.MathUtils.smoothstep(p, 0.34, 0.5);
        const clScale = 1.0 + 0.65 * clZoomProximity;
        blueClusterGroup.scale.setScalar(clScale);
        blueShadowUniforms.uOpacity.value = clReveal;
        blueNebulaUniforms.uTime.value = elapsed;
        blueNebulaUniforms.uOpacity.value = clReveal;
        clUniforms.uTime.value = elapsed;
        clUniforms.uOpacity.value = 0.98 * clReveal;

        // Stage 4: Procedural 3D Supernova Remnant (z = -62)
        const snReveal =
          THREE.MathUtils.smoothstep(p, 0.44, 0.56) *
          (1 - THREE.MathUtils.smoothstep(p, 0.68, 0.76));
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
            emberAttr.setXYZ(
              i,
              emberDirs[i * 3] * r,
              emberDirs[i * 3 + 1] * r,
              emberDirs[i * 3 + 2] * r
            );
          }
          emberAttr.needsUpdate = true;
          const distSN = Math.abs(camZ - -62);
          if (distSN < 14) {
            wormholeStageBoost = Math.max(wormholeStageBoost, (1 - distSN / 14) * 0.25);
          }
        }

        // Upgrade 4: Purple Gargantua Black Hole + Space-Bending & Devouring Effect (z = -84)
        const bhReveal =
          THREE.MathUtils.smoothstep(p, 0.6, 0.7) *
          (1 - THREE.MathUtils.smoothstep(p, 0.83, 0.89));
        devourBHGroup.visible = bhReveal > 0.005;
        if (bhReveal > 0.005) {
          const distBH = Math.abs(camZ - -84);
          const bhScale = 0.88 + 1.42 * THREE.MathUtils.clamp(1 - distBH / 20, 0, 1);
          devourBHGroup.scale.setScalar(bhScale);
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
            vortexAttr.setXYZ(
              i,
              Math.cos(a) * r,
              Math.sin(a) * r * 0.36 + tilt * (r * 0.14),
              Math.sin(a + 1.2) * tilt * 0.9
            );
            angleAttr.setX(i, a);
          }
          vortexAttr.needsUpdate = true;
          angleAttr.needsUpdate = true;
        }

        // Stage 6: White Hole Burst (z = -98)
        const whReveal =
          THREE.MathUtils.smoothstep(p, 0.76, 0.84) *
          (1 - THREE.MathUtils.smoothstep(p, 0.91, 0.96));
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
            whAttr.setXYZ(
              i,
              whDirs[i * 3] * r,
              whDirs[i * 3 + 1] * r,
              whDirs[i * 3 + 2] * r
            );
          }
          whAttr.needsUpdate = true;
          wormholeStageBoost = Math.max(wormholeStageBoost, whBurst * 0.42);
        }

        // Upgrade 3 (Round 2): 360° Glorious Cosmic Web Finale (centered at z = -110)
        const webReveal = THREE.MathUtils.smoothstep(p, 0.85, 0.96);
        cosmicWebGroup.visible = webReveal > 0.005;
        webNodeUniforms.uTime.value = elapsed;
        webNodeUniforms.uOpacity.value = webReveal;
        filamentUniforms.uTime.value = elapsed;
        filamentUniforms.uOpacity.value = webReveal;
        streamMat.opacity = 0.95 * webReveal;
        bokehUniforms.uTime.value = elapsed;
        bokehUniforms.uOpacity.value = webReveal;
        miniGalaxies.forEach((mg, idx) => {
          mg.mat.opacity = 0.88 * webReveal;
          mg.group.rotation.y += delta * (idx % 2 === 0 ? 0.14 : -0.14);
        });
        webDustClouds.forEach((dc) => {
          dc.mat.opacity = 0.22 * webReveal;
        });
        if (webReveal > 0.01 && filamentCurves.length > 0) {
          const sAttr = streamGeo.getAttribute('position') as THREE.BufferAttribute;
          for (let i = 0; i < streamCount; i++) {
            let t = streamT[i] + delta * streamSpeed[i];
            if (t > 1) t -= 1;
            streamT[i] = t;
            const pt = filamentCurves[streamCurveIdx[i]].curve.getPoint(t);
            sAttr.setXYZ(i, pt.x, pt.y, pt.z);
          }
          sAttr.needsUpdate = true;
        }

        // Infinite leapfrogging starfield chunks attached to camera.position.z
        const chunkLeadZ = Math.ceil((camera.position.z + 10) / starChunkSpan) * starChunkSpan;
        starChunkA.chunk.position.z = chunkLeadZ;
        starChunkB.chunk.position.z = chunkLeadZ - starChunkSpan;
        starChunkA.fine.rotation.z += delta * 0.004;
        starChunkA.bright.rotation.z += delta * 0.006;
        starChunkB.fine.rotation.z += delta * 0.004;
        starChunkB.bright.rotation.z += delta * 0.006;
      }

      // Overhaul 4: Celestial / Divine Hyperspace Travel Tunnel
      const finaleFadeOut = 1 - THREE.MathUtils.smoothstep(p, 0.91, 0.98);
      const activeWormhole =
        speedFactor > 0.03 || wormholeStageBoost > 0.05
          ? Math.min(0.78, 0.24 + speedFactor * 0.42 + wormholeStageBoost)
          : 0;
      const targetWormholeOpacity = activeWormhole * finaleFadeOut;
      wormholeOpacity += (targetWormholeOpacity - wormholeOpacity) * 0.12;
      wormholeUniforms.uTime.value = elapsed;
      wormholeUniforms.uSpeed.value = speedFactor;
      wormholeUniforms.uOpacity.value = darkModeRef.current ? wormholeOpacity : wormholeOpacity * 0.4;
      wormholeMesh.position.set(camera.position.x, camera.position.y, camera.position.z - 14);
      wormholeMesh.rotation.z += delta * (0.18 + speedFactor * 0.35);

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <>
      <div
        ref={mountRef}
        className="fixed inset-0 w-screen h-screen pointer-events-none z-0"
      />
      {/* Subtle First-Person Peripheral Eye-Visor Vignette Overlay */}
      <div
        aria-hidden="true"
        className="fixed inset-0 w-screen h-screen pointer-events-none z-[1]"
        style={{
          background: isDarkMode
            ? 'radial-gradient(ellipse at center, transparent 54%, rgba(2, 6, 23, 0.42) 82%, rgba(0, 0, 0, 0.78) 100%)'
            : 'radial-gradient(ellipse at center, transparent 60%, rgba(15, 23, 42, 0.08) 88%, rgba(15, 23, 42, 0.22) 100%)',
        }}
      />
    </>
  );
}
