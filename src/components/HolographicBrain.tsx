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
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  stops.forEach(([offset, color]) => grad.addColorStop(offset, color));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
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
        float fresnel = pow(1.0 - max(dot(vNormal, vViewDir), 0.0), 3.0);
        vec3 col = uBaseColor * bands * (diff * 0.92 + 0.06) + uRimColor * fresnel * (diff * 0.75 + 0.35);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 32), mat);
}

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
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 180);
    camera.position.set(0, 0, 4.5);
    camera.rotation.order = 'YXZ';

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.9);
    scene.add(ambientLight);

    const coreLight = new THREE.PointLight(0xff9500, 3.2, 16);
    scene.add(coreLight);

    const rimLight1 = new THREE.DirectionalLight(0x00f0ff, 2.0);
    rimLight1.position.set(5, 4, 6);
    scene.add(rimLight1);

    const softDotTex = createGlowTexture([
      [0, 'rgba(255, 255, 255, 1.0)'],
      [0.3, 'rgba(255, 255, 255, 0.85)'],
      [0.65, 'rgba(255, 255, 255, 0.22)'],
      [1, 'rgba(255, 255, 255, 0.0)'],
    ]);

    // =========================================================================
    // 1. PERIPHERAL DEEP-SPACE UNIVERSE (DARK MODE ONLY, 100% TOUCH-IMMUNE)
    // =========================================================================
    const spaceGroup = new THREE.Group();
    scene.add(spaceGroup);

    const textureLoader = new THREE.TextureLoader();
    // Pure white center -> pure black edge alphaMap
    const radialAlphaCanvas = document.createElement('canvas');
    radialAlphaCanvas.width = 256;
    radialAlphaCanvas.height = 256;
    const alphaCtx = radialAlphaCanvas.getContext('2d')!;
    const alphaGrad = alphaCtx.createRadialGradient(128, 128, 0, 128, 128, 128);
    alphaGrad.addColorStop(0, '#ffffff');
    alphaGrad.addColorStop(0.45, '#d4d4d4');
    alphaGrad.addColorStop(0.75, '#4a4a4a');
    alphaGrad.addColorStop(1, '#000000');
    alphaCtx.fillStyle = alphaGrad;
    alphaCtx.fillRect(0, 0, 256, 256);
    const spaceAlphaMap = new THREE.CanvasTexture(radialAlphaCanvas);
    spaceAlphaMap.needsUpdate = true;

    const createSpaceObject = (options: {
      url: string;
      w: number;
      h: number;
      x: number;
      y: number;
      z: number;
      opacity: number;
      tiltX?: number;
      tiltY?: number;
      tiltZ?: number;
      accretionDustCount?: number;
    }) => {
      const group = new THREE.Group();
      group.position.set(options.x, options.y, options.z);
      group.rotation.set(options.tiltX || 0, options.tiltY || 0, options.tiltZ || 0);

      const tex = textureLoader.load(options.url);
      tex.colorSpace = THREE.SRGBColorSpace;

      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        alphaMap: spaceAlphaMap,
        transparent: true,
        opacity: options.opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });

      const plane = new THREE.Mesh(new THREE.PlaneGeometry(options.w, options.h), mat);
      group.add(plane);

      let dustRing: THREE.Points | null = null;
      if (options.accretionDustCount && options.accretionDustCount > 0) {
        const dustCount = options.accretionDustCount;
        const dustGeo = new THREE.BufferGeometry();
        const dustPos = new Float32Array(dustCount * 3);
        const dustCol = new Float32Array(dustCount * 3);
        const c1 = new THREE.Color('#fde68a');
        const c2 = new THREE.Color('#f59e0b');
        const minR = options.w * 0.16;
        const maxR = options.w * 0.42;

        for (let i = 0; i < dustCount; i++) {
          const ang = Math.random() * Math.PI * 2;
          const r = minR + Math.random() * (maxR - minR);
          dustPos[i * 3] = Math.cos(ang) * r;
          dustPos[i * 3 + 1] = Math.sin(ang) * r * 0.36;
          dustPos[i * 3 + 2] = (Math.random() - 0.5) * 0.4;

          const mixed = c1.clone().lerp(c2, Math.random());
          dustCol[i * 3] = mixed.r;
          dustCol[i * 3 + 1] = mixed.g;
          dustCol[i * 3 + 2] = mixed.b;
        }
        dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
        dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));

        dustRing = new THREE.Points(
          dustGeo,
          new THREE.PointsMaterial({
            size: 0.14,
            map: softDotTex,
            vertexColors: true,
            transparent: true,
            opacity: 0.92,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          })
        );
        group.add(dustRing);
      }

      spaceGroup.add(group);
      return { group, plane, dustRing };
    };

    // Infinite Starfield Groups (two leapfrogging 60-unit chunks attached to camera Z)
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
        const geo = new THREE.BufferGeometry();
        const pos = new Float32Array(count * 3);
        const col = new Float32Array(count * 3);

        for (let i = 0; i < count; i++) {
          pos[i * 3] = (Math.random() - 0.5) * 68;
          pos[i * 3 + 1] = (Math.random() - 0.5) * 42;
          pos[i * 3 + 2] = -Math.random() * starChunkSpan;

          const c = palette[Math.floor(Math.random() * palette.length)];
          const brightness = minBrightness + Math.random() * (1 - minBrightness);
          col[i * 3] = c.r * brightness;
          col[i * 3 + 1] = c.g * brightness;
          col[i * 3 + 2] = c.b * brightness;
        }
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3));

        return new THREE.Points(
          geo,
          new THREE.PointsMaterial({
            size,
            map: softDotTex,
            vertexColors: true,
            transparent: true,
            opacity: 0.98,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          })
        );
      };

      const fine = buildLayer(countFine, 0.16, 0.45);
      const bright = buildLayer(countBright, 0.28, 0.7);
      chunk.add(fine);
      chunk.add(bright);
      spaceGroup.add(chunk);
      return { chunk, fine, bright };
    };

    const starChunkA = createStarChunk(1800, 700);
    const starChunkB = createStarChunk(1800, 700);

    // Top-Left (z = -18): Large Crisp Black Hole + 300 Golden Accretion-Disk Particles
    const blackHoleObj = createSpaceObject({
      url: '/space/blackhole.jpg',
      w: 13,
      h: 13,
      x: -13.5,
      y: 6.2,
      z: -18,
      opacity: 0.96,
      tiltZ: -0.22,
      accretionDustCount: 300,
    });
    const blackHoleBaseY = blackHoleObj.group.position.y;

    // Mid-Left (z = -24): Wide Atmospheric Pink Nebula
    const nebulaPinkObj = createSpaceObject({
      url: '/space/nebula-pink.jpg',
      w: 22,
      h: 16,
      x: -16.5,
      y: 0.2,
      z: -24,
      opacity: 0.72,
      tiltZ: 0.12,
    });

    // Bottom-Left (z = -17): Large 3D-Tilted Golden Spiral Galaxy
    const galaxyGoldObj = createSpaceObject({
      url: '/space/galaxy-gold.jpg',
      w: 12,
      h: 12,
      x: -12.6,
      y: -5.8,
      z: -17,
      opacity: 0.92,
      tiltX: 0.65,
      tiltY: 0.25,
    });

    // Far-Right (z = -22): Massive Angled Cosmic Blue Milky Way Band
    const milkywayBlueObj = createSpaceObject({
      url: '/space/milkyway-blue.jpg',
      w: 22,
      h: 24,
      x: 16.5,
      y: 0.4,
      z: -22,
      opacity: 0.88,
      tiltZ: -0.28,
    });

    // Bottom-Right (z = -19): Medium-Large 3D-Tilted Purple Galaxy
    const galaxyPurpleObj = createSpaceObject({
      url: '/space/galaxy-purpul.jpg',
      w: 9.5,
      h: 9.5,
      x: 12.6,
      y: -5.4,
      z: -19,
      opacity: 0.9,
      tiltX: 0.6,
      tiltY: -0.3,
    });

    // Realistic Shaded 3D Planets (Right Side Corners)
    const planetBlue = createShadedPlanet(0.46, '#475569', '#7dd3fc');
    planetBlue.position.set(9.8, 0.8, -13);
    spaceGroup.add(planetBlue);

    const planetAmber = createShadedPlanet(0.28, '#b45309', '#fde68a');
    planetAmber.position.set(7.8, 4.2, -15);
    spaceGroup.add(planetAmber);

    // =========================================================================
    // 1B. 4D SPACE FLIGHT GALAXIES (PART 1: 0% -> 50%) & WORMHOLE TUNNEL
    // =========================================================================
    const flightGroup = new THREE.Group();
    scene.add(flightGroup);

    const createFlightGalaxy = (options: {
      url: string;
      size: number;
      x: number;
      y: number;
      z: number;
      tiltX: number;
      tiltY: number;
      tiltZ: number;
      dustColor1: string;
      dustColor2: string;
    }) => {
      const group = new THREE.Group();
      group.position.set(options.x, options.y, options.z);
      group.rotation.set(options.tiltX, options.tiltY, options.tiltZ);

      const tex = textureLoader.load(options.url);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        alphaMap: spaceAlphaMap,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(options.size, options.size), mat);
      group.add(plane);

      const dustCount = 320;
      const dustGeo = new THREE.BufferGeometry();
      const dustPos = new Float32Array(dustCount * 3);
      const dustCol = new Float32Array(dustCount * 3);
      const c1 = new THREE.Color(options.dustColor1);
      const c2 = new THREE.Color(options.dustColor2);
      const minR = options.size * 0.14;
      const maxR = options.size * 0.48;

      for (let i = 0; i < dustCount; i++) {
        const ang = Math.random() * Math.PI * 2;
        const r = minR + Math.random() * (maxR - minR);
        dustPos[i * 3] = Math.cos(ang) * r;
        dustPos[i * 3 + 1] = Math.sin(ang) * r;
        dustPos[i * 3 + 2] = (Math.random() - 0.5) * 0.7;

        const mixed = c1.clone().lerp(c2, Math.random());
        dustCol[i * 3] = mixed.r;
        dustCol[i * 3 + 1] = mixed.g;
        dustCol[i * 3 + 2] = mixed.b;
      }
      dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
      dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));

      const dustMat = new THREE.PointsMaterial({
        size: 0.14,
        map: softDotTex,
        vertexColors: true,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const dust = new THREE.Points(dustGeo, dustMat);
      group.add(dust);

      flightGroup.add(group);
      return { group, plane, mat, dust, dustMat };
    };

    // Stage 2 (16% -> 34%): Golden Spiral Galaxy on the left at z = -18 (fixed in world space)
    const flightGoldGalaxy = createFlightGalaxy({
      url: '/space/galaxy-gold.jpg',
      size: 7.8,
      x: -5.2,
      y: 0.2,
      z: -18,
      tiltX: 0.85,
      tiltY: 0.28,
      tiltZ: 0.2,
      dustColor1: '#fef08a',
      dustColor2: '#f59e0b',
    });

    // Stage 3 (34% -> 52%): Blue Spiral Galaxy on the right at z = -36 (fixed in world space)
    const flightBlueGalaxy = createFlightGalaxy({
      url: '/space/milkyway-blue.jpg',
      size: 8.6,
      x: 5.4,
      y: -0.1,
      z: -36,
      tiltX: 0.82,
      tiltY: -0.32,
      tiltZ: -0.25,
      dustColor1: '#bae6fd',
      dustColor2: '#38bdf8',
    });

    // 4D Wormhole Tunnel (open-ended cylinder along Z-axis around the camera)
    const wormholeGeo = new THREE.CylinderGeometry(7.5, 7.5, 48, 48, 24, true);
    wormholeGeo.rotateX(Math.PI / 2);
    const wormholeUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uColorCyan: { value: new THREE.Color('#00f5ff') },
      uColorViolet: { value: new THREE.Color('#8b5cf6') },
    };
    const wormholeMat = new THREE.ShaderMaterial({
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
        uniform vec3 uColorCyan;
        uniform vec3 uColorViolet;
        varying vec2 vUv;

        void main() {
          if (uOpacity <= 0.005) discard;

          // Keep center/far ends clear so galaxies remain sharp
          float endFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.65, vUv.y);

          // Flowing warped energy rings along Z (vUv.y)
          float ringWave = sin(vUv.y * 42.0 - uTime * 9.0 + sin(vUv.x * 18.8495) * 1.5);
          float rings = smoothstep(0.45, 0.98, ringWave) * 0.7;

          // High-speed longitudinal light streaks
          float streakAngle = vUv.x * 62.8318;
          float streaks = pow(max(0.0, sin(streakAngle + sin(vUv.y * 12.0 - uTime * 4.0) * 2.0)), 6.0);
          float streakFlow = 0.55 + 0.45 * sin(vUv.y * 28.0 - uTime * 14.0 + vUv.x * 12.0);

          vec3 col = mix(uColorViolet, uColorCyan, 0.5 + 0.5 * sin(vUv.y * 10.0 - uTime * 3.0));
          float intensity = (rings + streaks * streakFlow * 1.15) * endFade;

          gl_FragColor = vec4(col * intensity, intensity * uOpacity);
        }
      `,
    });
    const wormholeMesh = new THREE.Mesh(wormholeGeo, wormholeMat);
    scene.add(wormholeMesh);

    // =========================================================================
    // 2. FOREGROUND 3D HOLOGRAPHIC ORB (SMOOTH VOLUMETRIC ENERGY CORE)
    // =========================================================================
    const orbGroup = new THREE.Group();
    orbGroup.position.set(0, 0.55, 0);
    scene.add(orbGroup);

    // Smooth Volumetric Energy Core (High-segment Sphere + GLSL Fresnel & Plasma Shader)
    const energyCoreUniforms = {
      uTime: { value: 0 },
      uCoreColor: { value: new THREE.Color('#ff9500') },
      uHotColor: { value: new THREE.Color('#fff7d6') },
      uRimColor: { value: new THREE.Color('#ffbe3b') },
    };
    const energyCoreMat = new THREE.ShaderMaterial({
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
          float fresnel = pow(1.0 - ndotv, 2.4);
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
    });
    const energyCore = new THREE.Mesh(new THREE.SphereGeometry(0.58, 64, 64), energyCoreMat);
    orbGroup.add(energyCore);

    // Multi-Layered Soft Additive Glow Halo
    const auraMat = new THREE.SpriteMaterial({
      map: createGlowTexture([
        [0, 'rgba(255, 175, 45, 0.58)'],
        [0.35, 'rgba(255, 125, 0, 0.22)'],
        [0.7, 'rgba(255, 100, 0, 0.06)'],
        [1, 'rgba(255, 100, 0, 0.0)'],
      ]),
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const coreAura = new THREE.Sprite(auraMat);
    coreAura.scale.set(2.85, 2.85, 1);
    orbGroup.add(coreAura);

    const innerAuraMat = new THREE.SpriteMaterial({
      map: createGlowTexture([
        [0, 'rgba(255, 248, 220, 0.75)'],
        [0.4, 'rgba(255, 190, 59, 0.28)'],
        [1, 'rgba(255, 150, 0, 0.0)'],
      ]),
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const innerAura = new THREE.Sprite(innerAuraMat);
    innerAura.scale.set(1.75, 1.75, 1);
    orbGroup.add(innerAura);

    // Ultra-Thin Laser Hologram Neural Lattice
    const innerCageMat = new THREE.MeshBasicMaterial({
      color: 0x00f5ff,
      wireframe: true,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const innerCage = new THREE.Mesh(new THREE.IcosahedronGeometry(1.12, 2), innerCageMat);
    orbGroup.add(innerCage);

    const outerCageMat = new THREE.MeshBasicMaterial({
      color: 0x00f5ff,
      wireframe: true,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerCage = new THREE.Mesh(new THREE.IcosahedronGeometry(1.62, 3), outerCageMat);
    orbGroup.add(outerCage);

    // Varying-Size Glowing Fibonacci Energy Nodes
    const shellCount = 2200;
    const shellGeo = new THREE.BufferGeometry();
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
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
    };
    const shellMat = new THREE.ShaderMaterial({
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
          gl_PointSize = aSize * uPixelRatio * (320.0 / -mvPosition.z);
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
    });
    const particleShell = new THREE.Points(shellGeo, shellMat);
    orbGroup.add(particleShell);

    // 3 Sleek, Angled Luminous Gyroscope Light Rings + Orbiting Sparks
    const ring1Mat = new THREE.MeshBasicMaterial({
      color: 0xffbe3b,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.84, 0.008, 12, 128), ring1Mat);
    ring1.rotation.set(1.18, 0.38, 0.1);
    orbGroup.add(ring1);

    const ring2Mat = new THREE.MeshBasicMaterial({
      color: 0x00f5ff,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.98, 0.007, 12, 128), ring2Mat);
    ring2.rotation.set(-0.98, 0.52, 0.35);
    orbGroup.add(ring2);

    const ring3Mat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring3 = new THREE.Mesh(new THREE.TorusGeometry(2.12, 0.006, 12, 128), ring3Mat);
    ring3.rotation.set(0.45, -1.05, 0.25);
    orbGroup.add(ring3);

    const createRingSpark = (rgba: string, scale: number) => {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: createGlowTexture([
            [0, 'rgba(255, 255, 255, 1.0)'],
            [0.22, rgba],
            [1, 'rgba(0, 0, 0, 0.0)'],
          ]),
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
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

    // Outer HUD Radar Ticks Ring (Sci-Fi Ring Around Orb)
    const tickCount = 64;
    const tickPositions: number[] = [];
    for (let i = 0; i < tickCount; i++) {
      const a = (i / tickCount) * Math.PI * 2;
      const rIn = 2.18;
      const rOut = i % 4 === 0 ? 2.34 : 2.26;
      tickPositions.push(Math.cos(a) * rIn, Math.sin(a) * rIn, 0);
      tickPositions.push(Math.cos(a) * rOut, Math.sin(a) * rOut, 0);
    }
    const tickGeo = new THREE.BufferGeometry();
    tickGeo.setAttribute('position', new THREE.Float32BufferAttribute(tickPositions, 3));
    const tickMat = new THREE.LineBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const hudTicks = new THREE.LineSegments(tickGeo, tickMat);
    orbGroup.add(hudTicks);

    // Theme Color & Blending Sync (Dark: Gold+Cyan | Light: Rose+Emerald)
    let appliedDark: boolean | null = null;
    const syncThemeColors = (dark: boolean) => {
      if (appliedDark === dark) return;
      appliedDark = dark;

      spaceGroup.visible = dark;

      const primary = new THREE.Color(dark ? '#ffbe3b' : '#e11d48');
      const secondary = new THREE.Color(dark ? '#00f5ff' : '#059669');
      const cageColor = new THREE.Color(dark ? '#00f5ff' : '#059669');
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
      auraMat.map = createGlowTexture(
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
      );
      auraMat.needsUpdate = true;

      innerAuraMat.blending = blendMode;
      innerAuraMat.map = createGlowTexture(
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

    // Interactive Drag for Foreground Orb + Human Eye Look-Around (without locking scroll)
    let isDragging = false;
    let prevX = 0;
    let prevY = 0;
    let targetRotX = 0;
    let targetRotY = 0;
    let targetLookYaw = 0;
    let targetLookPitch = 0;
    let currentLookYaw = 0;
    let currentLookPitch = 0;
    let currentFov = 60;
    let wormholeOpacity = 0;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      prevX = e.clientX;
      prevY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      targetLookYaw = -nx * 0.14;
      targetLookPitch = -ny * 0.09;

      if (!isDragging) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      prevX = e.clientX;
      prevY = e.clientY;
      targetRotY += dx * 0.0055;
      targetRotX += dy * 0.0055;
    };
    const onPointerUp = () => {
      isDragging = false;
    };

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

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

      // Foreground Orb Smooth Autonomous + Drag Rotation
      targetRotY += delta * 0.14;
      orbGroup.rotation.y += (targetRotY - orbGroup.rotation.y) * 0.08;
      orbGroup.rotation.x += (targetRotX - orbGroup.rotation.x) * 0.08;

      energyCoreUniforms.uTime.value = elapsed;
      energyCore.rotation.y -= delta * 0.22;
      energyCore.rotation.x += delta * 0.1;
      innerCage.rotation.y += delta * 0.16;
      outerCage.rotation.y -= delta * 0.08;
      ring1.rotation.z += delta * 0.28;
      ring2.rotation.z -= delta * 0.22;
      ring3.rotation.z += delta * 0.18;
      hudTicks.rotation.z -= delta * 0.04;

      // Orbiting sparks along the 3 gyroscope rings
      const a1 = elapsed * 1.4;
      spark1.position.set(Math.cos(a1) * 1.84, Math.sin(a1) * 1.84, 0);
      const a2 = -elapsed * 1.15 + 2.1;
      spark2.position.set(Math.cos(a2) * 1.98, Math.sin(a2) * 1.98, 0);
      const a3 = elapsed * 0.95 + 4.2;
      spark3.position.set(Math.cos(a3) * 2.12, Math.sin(a3) * 2.12, 0);

      const pulse = 1 + Math.sin(elapsed * 2.2) * 0.035;
      energyCore.scale.setScalar(pulse);

      // ─── First-Person Human Eye POV Camera Rig & 0%->50% 3D Flight Path ───
      const p = THREE.MathUtils.clamp(
        scrollProgressRef ? scrollProgressRef.current : propProgressRef.current,
        0,
        1
      );
      const rawVel = scrollVelocityRef ? scrollVelocityRef.current : propVelocityRef.current;
      const speedFactor = THREE.MathUtils.clamp(Math.abs(rawVel) * 2.6, 0, 1);

      // Dynamic Speed FOV (60 stationary -> up to 78 at hyper-speed)
      const targetFov = 60 + speedFactor * 18;
      currentFov += (targetFov - currentFov) * 0.1;
      if (Math.abs(camera.fov - currentFov) > 0.02) {
        camera.fov = currentFov;
        camera.updateProjectionMatrix();
      }

      // Idle human breathing sway
      const breathX = Math.cos(elapsed * 0.55) * 0.025;
      const breathY = Math.sin(elapsed * 1.1) * 0.035;

      // 3D Flight Path: Stage 1 (0->16% dive under orb), Stage 2 (16->34% Golden Galaxy), Stage 3 (34->52% Blue Galaxy), 52->100% Deep Space
      let camX = 0;
      let camY = 0;
      let camZ = 4.5;
      let flightYaw = 0;
      let flightPitch = 0;
      let flightRoll = 0;

      if (p <= 0.16) {
        const t1 = THREE.MathUtils.smoothstep(p, 0, 0.16);
        camZ = 4.5 - t1 * 6.5; // 4.5 -> -2.0 (cleanly dives underneath orb at z=0)
        camY = -1.35 * t1; // 0 -> -1.35
        flightPitch = Math.sin(t1 * Math.PI) * 0.14; // Subtle upward glance as orb passes overhead
      } else if (p <= 0.34) {
        const t2 = THREE.MathUtils.smoothstep(p, 0.16, 0.34);
        camZ = -2.0 - t2 * 20.0; // -2.0 -> -22.0
        camX = -2.4 * Math.sin(t2 * Math.PI); // Banks left toward Golden Galaxy (z = -18)
        camY = -1.35 * (1 - t2); // Smoothly levels back from -1.35 to 0
        flightYaw = Math.sin(t2 * Math.PI) * 0.16;
        flightRoll = Math.sin(t2 * Math.PI) * 0.055;
      } else if (p <= 0.52) {
        const t3 = THREE.MathUtils.smoothstep(p, 0.34, 0.52);
        camZ = -22.0 - t3 * 18.0; // -22.0 -> -40.0
        camX = 2.6 * Math.sin(t3 * Math.PI); // Banks right toward Blue Galaxy (z = -36)
        camY = -0.08 * Math.sin(t3 * Math.PI);
        flightYaw = -Math.sin(t3 * Math.PI) * 0.16;
        flightRoll = -Math.sin(t3 * Math.PI) * 0.055;
      } else {
        const t4 = THREE.MathUtils.smoothstep(p, 0.52, 1.0);
        camZ = -40.0 - t4 * 55.0; // -40.0 -> -95.0 (deep starfield ready for Part 2)
      }

      // Subtle 0% parallax drift blends smoothly out as flight starts
      const idleParallaxWeight = 1 - THREE.MathUtils.smoothstep(p, 0, 0.05);
      const idleDriftX = darkModeRef.current ? Math.sin(elapsed * 0.35) * 0.25 * idleParallaxWeight : 0;
      const idleDriftY = darkModeRef.current ? Math.cos(elapsed * 0.25) * 0.15 * idleParallaxWeight : 0;

      camera.position.set(camX + breathX + idleDriftX, camY + breathY + idleDriftY, camZ);

      currentLookYaw += (targetLookYaw - currentLookYaw) * 0.08;
      currentLookPitch += (targetLookPitch - currentLookPitch) * 0.08;
      camera.rotation.y = flightYaw + currentLookYaw;
      camera.rotation.x = flightPitch + currentLookPitch;
      camera.rotation.z = flightRoll;

      // Dynamic proximity scaling & fade-in for Stage 2 & Stage 3 Fly-By Galaxies (fixed in world space)
      flightGroup.visible = darkModeRef.current;
      if (darkModeRef.current) {
        const goldReveal = THREE.MathUtils.smoothstep(p, 0.06, 0.15);
        const distGold = Math.abs(camZ - -18);
        const goldScale = 1.0 + 1.3 * THREE.MathUtils.clamp(1 - distGold / 18, 0, 1);
        flightGoldGalaxy.group.scale.setScalar(goldScale);
        flightGoldGalaxy.mat.opacity = 0.92 * goldReveal;
        flightGoldGalaxy.dustMat.opacity = 0.9 * goldReveal;
        flightGoldGalaxy.plane.rotation.z += delta * 0.14;
        flightGoldGalaxy.dust.rotation.z += delta * 0.18;

        const blueReveal = THREE.MathUtils.smoothstep(p, 0.22, 0.32);
        const distBlue = Math.abs(camZ - -36);
        const blueScale = 1.0 + 1.4 * THREE.MathUtils.clamp(1 - distBlue / 20, 0, 1);
        flightBlueGalaxy.group.scale.setScalar(blueScale);
        flightBlueGalaxy.mat.opacity = 0.92 * blueReveal;
        flightBlueGalaxy.dustMat.opacity = 0.9 * blueReveal;
        flightBlueGalaxy.plane.rotation.z -= delta * 0.14;
        flightBlueGalaxy.dust.rotation.z -= delta * 0.18;

        // Black Hole: steady image with subtle floating sway + rotating golden accretion dust
        blackHoleObj.group.position.y = blackHoleBaseY + Math.sin(elapsed * 0.4) * 0.12;
        if (blackHoleObj.dustRing) {
          blackHoleObj.dustRing.rotation.z += delta * 0.18;
        }

        // Spiral Galaxies: clean local Z-axis rotation
        galaxyGoldObj.plane.rotation.z += delta * 0.12;
        galaxyPurpleObj.plane.rotation.z += delta * 0.12;

        // Nebula & Milky Way: very slow subtle drift
        nebulaPinkObj.plane.rotation.z += delta * 0.01;
        milkywayBlueObj.plane.rotation.z += delta * 0.01;

        planetBlue.rotation.y += delta * 0.22;
        planetAmber.rotation.y -= delta * 0.28;

        // Infinite leapfrogging starfield chunks attached to camera.position.z
        const chunkLeadZ = Math.ceil((camera.position.z + 10) / starChunkSpan) * starChunkSpan;
        starChunkA.chunk.position.z = chunkLeadZ;
        starChunkB.chunk.position.z = chunkLeadZ - starChunkSpan;
        starChunkA.fine.rotation.z += delta * 0.004;
        starChunkA.bright.rotation.z += delta * 0.006;
        starChunkB.fine.rotation.z += delta * 0.004;
        starChunkB.bright.rotation.z += delta * 0.006;
      }

      // 4D Wormhole Tunnel around camera during active scroll travel
      const targetWormholeOpacity = speedFactor > 0.03 ? 0.25 + speedFactor * 0.4 : 0;
      wormholeOpacity += (targetWormholeOpacity - wormholeOpacity) * 0.12;
      wormholeUniforms.uTime.value = elapsed;
      wormholeUniforms.uOpacity.value = darkModeRef.current ? wormholeOpacity : wormholeOpacity * 0.45;
      wormholeMesh.position.set(camera.position.x, camera.position.y, camera.position.z - 14);
      wormholeMesh.rotation.z += delta * 0.35;

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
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
