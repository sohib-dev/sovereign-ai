'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface HolographicBrainProps {
  isDarkMode?: boolean;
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

export default function HolographicBrain({ isDarkMode = true }: HolographicBrainProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const darkModeRef = useRef<boolean>(isDarkMode);

  useEffect(() => {
    darkModeRef.current = isDarkMode;
  }, [isDarkMode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 140);
    camera.position.set(0, 0.1, 6.4);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.NoToneMapping;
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

    const swirlUniformsList: Array<{ uTime: { value: number } }> = [];

    const createSwirlSpaceObject = (options: {
      url: string;
      w: number;
      h: number;
      x: number;
      y: number;
      z: number;
      opacity: number;
      tiltX: number;
      tiltY: number;
      tiltZ: number;
      swirlStrength: number;
      withOrbitDust?: boolean;
      dustColors?: [string, string];
    }) => {
      const group = new THREE.Group();
      group.position.set(options.x, options.y, options.z);
      group.rotation.set(options.tiltX, options.tiltY, options.tiltZ);

      const tex = textureLoader.load(options.url);
      tex.colorSpace = THREE.SRGBColorSpace;

      const uniforms = {
        uMap: { value: tex },
        uAlphaMap: { value: spaceAlphaMap },
        uTime: { value: 0 },
        uOpacity: { value: options.opacity },
        uSwirlStrength: { value: options.swirlStrength },
      };
      swirlUniformsList.push(uniforms);

      const mat = new THREE.ShaderMaterial({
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
          uniform sampler2D uMap;
          uniform sampler2D uAlphaMap;
          uniform float uTime;
          uniform float uOpacity;
          uniform float uSwirlStrength;
          varying vec2 vUv;

          void main() {
            vec2 centered = vUv - 0.5;
            float dist = length(centered);
            float kepler = (uSwirlStrength / (dist + 0.22)) * sin(uTime * 0.9 - dist * 6.5);
            float s = sin(kepler);
            float c = cos(kepler);
            vec2 swirled = vec2(
              centered.x * c - centered.y * s,
              centered.x * s + centered.y * c
            ) + 0.5;

            vec4 tex = texture2D(uMap, clamp(swirled, 0.0, 1.0));
            float mask = texture2D(uAlphaMap, vUv).g;
            gl_FragColor = vec4(tex.rgb * uOpacity * mask, tex.a * mask * uOpacity);
          }
        `,
      });

      const plane = new THREE.Mesh(new THREE.PlaneGeometry(options.w, options.h), mat);
      group.add(plane);

      // 3D ring of 350 glowing orbiting star-dust particles
      let dustRing: THREE.Points | null = null;
      if (options.withOrbitDust) {
        const dustCount = 350;
        const dustGeo = new THREE.BufferGeometry();
        const dustPos = new Float32Array(dustCount * 3);
        const dustCol = new Float32Array(dustCount * 3);
        const c1 = new THREE.Color(options.dustColors?.[0] || '#fde68a');
        const c2 = new THREE.Color(options.dustColors?.[1] || '#f472b6');
        const minR = Math.min(options.w, options.h) * 0.16;
        const maxR = Math.min(options.w, options.h) * 0.48;

        for (let i = 0; i < dustCount; i++) {
          const ang = Math.random() * Math.PI * 2;
          const r = minR + Math.random() * (maxR - minR);
          dustPos[i * 3] = Math.cos(ang) * r;
          dustPos[i * 3 + 1] = Math.sin(ang) * r;
          dustPos[i * 3 + 2] = (Math.random() - 0.5) * 0.65;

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
            size: 0.13,
            map: softDotTex,
            vertexColors: true,
            transparent: true,
            opacity: 0.9,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          })
        );
        group.add(dustRing);
      }

      spaceGroup.add(group);
      return { group, plane, dustRing };
    };

    const createSpaceBackdropPlane = (
      url: string,
      w: number,
      h: number,
      x: number,
      y: number,
      z: number,
      opacity: number,
      rotZ: number
    ) => {
      const tex = textureLoader.load(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        alphaMap: spaceAlphaMap,
        transparent: true,
        opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      mesh.position.set(x, y, z);
      mesh.rotation.z = rotZ;
      spaceGroup.add(mesh);
      return mesh;
    };

    // Rich Twinkling Starfield across Z-depths (-12 to -24)
    const starCount = 3400;
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    const palette = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#bae6fd'),
      new THREE.Color('#fde68a'),
      new THREE.Color('#f9a8d4'),
      new THREE.Color('#c4b5fd'),
    ];

    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 46;
      starPos[i * 3 + 1] = (Math.random() - 0.5) * 26;
      starPos[i * 3 + 2] = -12 - Math.random() * 12;

      const c = palette[Math.floor(Math.random() * palette.length)];
      const brightness = Math.random() * 0.7 + 0.3;
      starCol[i * 3] = c.r * brightness;
      starCol[i * 3 + 1] = c.g * brightness;
      starCol[i * 3 + 2] = c.b * brightness;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));

    const starField = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        size: 0.14,
        map: softDotTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    spaceGroup.add(starField);

    // Top-Left (z = -15): Large Black Hole with live Keplerian swirl + 350 orbiting dust
    const blackHoleObj = createSwirlSpaceObject({
      url: '/space/blackhole.jpg',
      w: 9.5,
      h: 9.5,
      x: -11.2,
      y: 5.2,
      z: -15,
      opacity: 0.95,
      tiltX: 0.25,
      tiltY: 0.2,
      tiltZ: -0.22,
      swirlStrength: 0.35,
      withOrbitDust: true,
      dustColors: ['#fde68a', '#93c5fd'],
    });

    // Mid-Left (z = -22): Wide Atmospheric Pink Nebula
    const nebulaPinkPlane = createSpaceBackdropPlane(
      '/space/nebula-pink.jpg',
      15,
      12,
      -15.0,
      0.2,
      -22,
      0.68,
      0.15
    );

    // Bottom-Left (z = -14): Large 3D-Tilted Golden Spiral Galaxy + 350 orbiting dust
    const galaxyGoldObj = createSwirlSpaceObject({
      url: '/space/galaxy-gold.jpg',
      w: 8.5,
      h: 8.5,
      x: -10.6,
      y: -4.6,
      z: -14,
      opacity: 0.92,
      tiltX: 1.05,
      tiltY: 0.22,
      tiltZ: 0.28,
      swirlStrength: 0.42,
      withOrbitDust: true,
      dustColors: ['#fef08a', '#f472b6'],
    });

    // Far-Right (z = -20): Massive Angled Cosmic Blue Milky Way Band
    const milkywayBluePlane = createSpaceBackdropPlane(
      '/space/milkyway-blue.jpg',
      16,
      18,
      14.2,
      0.4,
      -20,
      0.86,
      -0.28
    );

    // Bottom-Right (z = -16): Medium-Large 3D-Tilted Purple Galaxy + 350 orbiting dust
    const galaxyPurpleObj = createSwirlSpaceObject({
      url: '/space/galaxy-purpul.jpg',
      w: 6.5,
      h: 6.5,
      x: 10.6,
      y: -4.4,
      z: -16,
      opacity: 0.9,
      tiltX: 0.98,
      tiltY: -0.25,
      tiltZ: -0.35,
      swirlStrength: 0.45,
      withOrbitDust: true,
      dustColors: ['#c4b5fd', '#38bdf8'],
    });

    // Realistic Shaded 3D Planets (Right Side Corners)
    const planetBlue = createShadedPlanet(0.46, '#475569', '#7dd3fc');
    planetBlue.position.set(9.8, 0.8, -13);
    spaceGroup.add(planetBlue);

    const planetAmber = createShadedPlanet(0.28, '#b45309', '#fde68a');
    planetAmber.position.set(7.8, 4.2, -15);
    spaceGroup.add(planetAmber);

    // =========================================================================
    // 2. FOREGROUND 3D HOLOGRAPHIC ORB (VIVID NEON CYAN & DEEP GOLD)
    // =========================================================================
    const orbGroup = new THREE.Group();
    orbGroup.position.set(0, 0.45, 0);
    scene.add(orbGroup);

    // Faceted Glowing Core (Rich Saturated Gold)
    const coreGeo = new THREE.IcosahedronGeometry(0.56, 1);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xff9500,
      emissive: 0xff7b00,
      emissiveIntensity: 1.25,
      roughness: 0.25,
      metalness: 0.25,
      flatShading: true,
    });
    const crystalCore = new THREE.Mesh(coreGeo, coreMat);
    orbGroup.add(crystalCore);

    const coreEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(coreGeo),
      new THREE.LineBasicMaterial({ color: 0xfff099, transparent: true, opacity: 0.92 })
    );
    crystalCore.add(coreEdges);

    // Subtle Core Aura Sprite
    const auraMat = new THREE.SpriteMaterial({
      map: createGlowTexture([
        [0, 'rgba(255, 149, 0, 0.48)'],
        [0.45, 'rgba(255, 123, 0, 0.14)'],
        [1, 'rgba(255, 123, 0, 0.0)'],
      ]),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const coreAura = new THREE.Sprite(auraMat);
    coreAura.scale.set(2.5, 2.5, 1);
    orbGroup.add(coreAura);

    // Inner Glowing Geodesic Wireframe Cage (Vivid Electric Cyan)
    const innerCageMat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      wireframe: true,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const innerCage = new THREE.Mesh(new THREE.IcosahedronGeometry(1.12, 2), innerCageMat);
    orbGroup.add(innerCage);

    // Outer Geodesic Wireframe Mesh (Vivid Electric Cyan)
    const outerCageMat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      wireframe: true,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerCage = new THREE.Mesh(new THREE.IcosahedronGeometry(1.62, 3), outerCageMat);
    orbGroup.add(outerCage);

    // Dense Glowing Fibonacci Particle Shell
    const shellCount = 2200;
    const shellGeo = new THREE.BufferGeometry();
    const shellPos = new Float32Array(shellCount * 3);
    const shellColors = new Float32Array(shellCount * 3);
    const shellRadius = 1.65;

    for (let i = 0; i < shellCount; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / shellCount);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      shellPos[i * 3] = shellRadius * Math.sin(phi) * Math.cos(theta);
      shellPos[i * 3 + 1] = shellRadius * Math.sin(phi) * Math.sin(theta);
      shellPos[i * 3 + 2] = shellRadius * Math.cos(phi);
    }
    shellGeo.setAttribute('position', new THREE.BufferAttribute(shellPos, 3));
    shellGeo.setAttribute('color', new THREE.BufferAttribute(shellColors, 3));

    const shellMat = new THREE.PointsMaterial({
      size: 0.095,
      map: softDotTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const particleShell = new THREE.Points(shellGeo, shellMat);
    orbGroup.add(particleShell);

    // Sleek Thin Glowing Orbital Energy Rings (No bulky plastic hoops)
    const ring1Mat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.86, 0.01, 12, 128), ring1Mat);
    ring1.rotation.set(1.18, 0.38, 0.1);
    orbGroup.add(ring1);

    const ring2Mat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.02, 0.009, 12, 128), ring2Mat);
    ring2.rotation.set(-0.98, 0.52, 0.35);
    orbGroup.add(ring2);

    // Glowing Energy Node Flares on Rings
    const flareGreen = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createGlowTexture([
          [0, 'rgba(255, 255, 255, 1.0)'],
          [0.25, 'rgba(52, 211, 153, 0.9)'],
          [1, 'rgba(52, 211, 153, 0.0)'],
        ]),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    flareGreen.scale.set(0.45, 0.45, 1);
    flareGreen.position.set(1.86, 0, 0);
    ring1.add(flareGreen);

    const flareGold = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createGlowTexture([
          [0, 'rgba(255, 255, 255, 1.0)'],
          [0.25, 'rgba(251, 191, 36, 0.9)'],
          [1, 'rgba(251, 191, 36, 0.0)'],
        ]),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    flareGold.scale.set(0.38, 0.38, 1);
    flareGold.position.set(-2.02, 0, 0);
    ring2.add(flareGold);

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

      const primary = new THREE.Color(dark ? '#ffaa00' : '#e11d48');
      const secondary = new THREE.Color(dark ? '#00f5ff' : '#059669');
      const cageColor = new THREE.Color(dark ? '#00f0ff' : '#059669');
      const blendMode = dark ? THREE.AdditiveBlending : THREE.NormalBlending;

      coreMat.color.setHex(dark ? 0xff9500 : 0xe11d48);
      coreMat.emissive.setHex(dark ? 0xff7b00 : 0xe11d48);
      coreLight.color.setHex(dark ? 0xff9500 : 0xe11d48);
      rimLight1.color.copy(cageColor);

      innerCageMat.color.copy(cageColor);
      innerCageMat.blending = blendMode;
      innerCageMat.opacity = dark ? 0.55 : 0.3;
      innerCageMat.needsUpdate = true;

      outerCageMat.color.copy(cageColor);
      outerCageMat.blending = blendMode;
      outerCageMat.opacity = dark ? 0.35 : 0.2;
      outerCageMat.needsUpdate = true;

      shellMat.blending = blendMode;
      shellMat.needsUpdate = true;

      ring1Mat.color.copy(primary);
      ring1Mat.blending = blendMode;
      ring1Mat.needsUpdate = true;

      ring2Mat.color.copy(secondary);
      ring2Mat.blending = blendMode;
      ring2Mat.needsUpdate = true;

      tickMat.color.copy(primary);

      auraMat.blending = blendMode;
      auraMat.map = createGlowTexture(
        dark
          ? [
              [0, 'rgba(245, 158, 11, 0.45)'],
              [0.45, 'rgba(245, 158, 11, 0.12)'],
              [1, 'rgba(245, 158, 11, 0.0)'],
            ]
          : [
              [0, 'rgba(225, 29, 72, 0.30)'],
              [0.45, 'rgba(225, 29, 72, 0.08)'],
              [1, 'rgba(225, 29, 72, 0.0)'],
            ]
      );
      auraMat.needsUpdate = true;

      const colAttr = shellGeo.getAttribute('color') as THREE.BufferAttribute;
      for (let i = 0; i < shellCount; i++) {
        const c = i % 5 === 0 ? primary : secondary;
        colAttr.setXYZ(i, c.r, c.g, c.b);
      }
      colAttr.needsUpdate = true;
    };

    syncThemeColors(darkModeRef.current);

    // Interactive Drag ONLY for Foreground Orb (Space Universe stays 100% untouched)
    let isDragging = false;
    let prevX = 0;
    let prevY = 0;
    let targetRotX = 0;
    let targetRotY = 0;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      prevX = e.clientX;
      prevY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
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

      crystalCore.rotation.y -= delta * 0.22;
      crystalCore.rotation.x += delta * 0.1;
      innerCage.rotation.y += delta * 0.16;
      outerCage.rotation.y -= delta * 0.08;
      ring1.rotation.z += delta * 0.28;
      ring2.rotation.z -= delta * 0.22;
      hudTicks.rotation.z -= delta * 0.04;

      const pulse = 1 + Math.sin(elapsed * 2.0) * 0.03;
      crystalCore.scale.setScalar(pulse);

      // Independent Smooth Motion for Dark Mode Deep-Space Universe
      if (darkModeRef.current) {
        swirlUniformsList.forEach((u) => {
          u.uTime.value = elapsed;
        });

        // Subtle autonomous 3D parallax camera drift across Z-depths
        camera.position.x = Math.sin(elapsed * 0.35) * 0.35;
        camera.position.y = 0.1 + Math.cos(elapsed * 0.25) * 0.2;
        camera.lookAt(0, 0.15, 0);

        blackHoleObj.plane.rotation.z += delta * 0.2;
        if (blackHoleObj.dustRing) blackHoleObj.dustRing.rotation.z += delta * 0.24;

        galaxyGoldObj.plane.rotation.z += delta * 0.18;
        if (galaxyGoldObj.dustRing) galaxyGoldObj.dustRing.rotation.z += delta * 0.22;

        galaxyPurpleObj.plane.rotation.z -= delta * 0.16;
        if (galaxyPurpleObj.dustRing) galaxyPurpleObj.dustRing.rotation.z -= delta * 0.2;

        nebulaPinkPlane.rotation.z += delta * 0.025;
        milkywayBluePlane.rotation.z += delta * 0.02;
        planetBlue.rotation.y += delta * 0.22;
        planetAmber.rotation.y -= delta * 0.28;
        starField.rotation.z += delta * 0.005;
      } else {
        camera.position.x = 0;
        camera.position.y = 0.1;
        camera.lookAt(0, 0.15, 0);
      }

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
    <div
      ref={mountRef}
      className="fixed inset-0 w-full h-full pointer-events-auto"
      style={{ zIndex: 0 }}
    />
  );
}
