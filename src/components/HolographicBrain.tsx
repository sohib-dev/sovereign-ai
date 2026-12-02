'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface HolographicBrainProps {
  isDarkMode?: boolean;
}

function createRadialTexture(stops: [number, string][], size = 256): THREE.CanvasTexture {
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

function createSpiralGalaxyTexture(
  coreColor: string,
  armColor1: string,
  armColor2: string,
  size = 512
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Soft outer nebula halo
  const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, size * 0.48);
  halo.addColorStop(0, coreColor);
  halo.addColorStop(0.22, armColor1);
  halo.addColorStop(0.55, armColor2);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  // Spiral arms stars & dust
  const arms = 3;
  const totalDots = 2400;
  for (let i = 0; i < totalDots; i++) {
    const progress = Math.random();
    const armIndex = i % arms;
    const angle = progress * Math.PI * 3.4 + (armIndex * Math.PI * 2) / arms;
    const radius = progress * (size * 0.44);
    const spread = (1 - progress * 0.4) * 26 * (Math.random() - 0.5);

    const x = cx + Math.cos(angle) * radius + spread;
    const y = cy + Math.sin(angle) * radius * 0.72 + spread;

    const dotSize = Math.random() * 2.1 + 0.4;
    ctx.beginPath();
    ctx.arc(x, y, dotSize, 0, Math.PI * 2);
    if (progress < 0.25) {
      ctx.fillStyle = 'rgba(255, 250, 225, 0.85)';
    } else if (Math.random() > 0.45) {
      ctx.fillStyle = armColor1;
    } else {
      ctx.fillStyle = armColor2;
    }
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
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

    // Scene & Camera
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 120);
    camera.position.set(0, 0.2, 6.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.85);
    scene.add(ambientLight);

    const corePointLight = new THREE.PointLight(0xf59e0b, 3.2, 18);
    corePointLight.position.set(0, 0, 0);
    scene.add(corePointLight);

    const rimLight1 = new THREE.DirectionalLight(0x22d3ee, 1.8);
    rimLight1.position.set(5, 4, 6);
    scene.add(rimLight1);

    const rimLight2 = new THREE.DirectionalLight(0xf59e0b, 1.4);
    rimLight2.position.set(-5, -3, 4);
    scene.add(rimLight2);

    // =========================================================
    // 1. PERIPHERAL DEEP-SPACE UNIVERSE (DARK MODE ONLY, NO TOUCH)
    // =========================================================
    const spaceGroup = new THREE.Group();
    spaceGroup.position.z = -16;
    scene.add(spaceGroup);

    // Distant Starfield across edges & background
    const starCount = 2600;
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    const cWhite = new THREE.Color('#f8fafc');
    const cBlue = new THREE.Color('#7dd3fc');
    const cGold = new THREE.Color('#fde68a');
    const cPink = new THREE.Color('#f472b6');

    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 44;
      starPos[i * 3 + 1] = (Math.random() - 0.5) * 26;
      starPos[i * 3 + 2] = (Math.random() - 0.5) * 14 - 4;

      const pick = Math.random();
      const chosen = pick < 0.55 ? cWhite : pick < 0.75 ? cBlue : pick < 0.9 ? cGold : cPink;
      starCol[i * 3] = chosen.r;
      starCol[i * 3 + 1] = chosen.g;
      starCol[i * 3 + 2] = chosen.b;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));

    const starTex = createRadialTexture([
      [0, 'rgba(255,255,255,1)'],
      [0.4, 'rgba(255,255,255,0.6)'],
      [1, 'rgba(255,255,255,0)'],
    ], 64);

    const starMat = new THREE.PointsMaterial({
      size: 0.14,
      map: starTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const starField = new THREE.Points(starGeo, starMat);
    spaceGroup.add(starField);

    // Top-Left: Gargantua-Style Black Hole
    const blackHoleGroup = new THREE.Group();
    blackHoleGroup.position.set(-10.2, 5.2, -3);
    blackHoleGroup.rotation.set(0.35, 0.25, -0.32);
    spaceGroup.add(blackHoleGroup);

    const bhCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.82, 32, 32),
      new THREE.MeshBasicMaterial({ color: 0x000000 })
    );
    blackHoleGroup.add(bhCore);

    const bhHaloTex = createRadialTexture([
      [0.32, 'rgba(0,0,0,1)'],
      [0.42, 'rgba(254,243,199,0.95)'],
      [0.55, 'rgba(196,181,253,0.45)'],
      [1, 'rgba(0,0,0,0)'],
    ]);
    const bhHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: bhHaloTex, transparent: true, depthWrite: false })
    );
    bhHalo.scale.set(4.2, 4.2, 1);
    blackHoleGroup.add(bhHalo);

    const accretionDisk = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 2.55, 64),
      new THREE.MeshBasicMaterial({
        color: 0xfde68a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
      })
    );
    accretionDisk.rotation.x = Math.PI * 0.44;
    blackHoleGroup.add(accretionDisk);

    // Left & Bottom-Left: Pink/Violet Nebula + Spiral Galaxy
    const pinkNebulaTex = createRadialTexture([
      [0, 'rgba(236,72,153,0.38)'],
      [0.45, 'rgba(124,58,237,0.22)'],
      [1, 'rgba(0,0,0,0)'],
    ]);
    const leftNebula = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: pinkNebulaTex, transparent: true, depthWrite: false })
    );
    leftNebula.position.set(-11.5, -2.5, -6);
    leftNebula.scale.set(13, 13, 1);
    spaceGroup.add(leftNebula);

    const leftGalaxyTex = createSpiralGalaxyTexture(
      'rgba(254,240,138,0.95)',
      'rgba(244,114,182,0.55)',
      'rgba(99,102,241,0.25)'
    );
    const leftGalaxy = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 5.6),
      new THREE.MeshBasicMaterial({
        map: leftGalaxyTex,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      })
    );
    leftGalaxy.position.set(-10.2, -3.8, -2.5);
    leftGalaxy.rotation.set(-0.45, 0.35, 0.4);
    spaceGroup.add(leftGalaxy);

    // Far Right: Cosmic Blue Milky Way Band + Small Galaxy + Planets
    const rightGalaxyTex = createSpiralGalaxyTexture(
      'rgba(224,242,254,0.9)',
      'rgba(56,189,248,0.55)',
      'rgba(129,140,248,0.25)'
    );
    const rightMilkyWay = new THREE.Mesh(
      new THREE.PlaneGeometry(9.5, 9.5),
      new THREE.MeshBasicMaterial({
        map: rightGalaxyTex,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      })
    );
    rightMilkyWay.position.set(12.2, 0.6, -4);
    rightMilkyWay.rotation.set(0.3, -0.65, -0.75);
    spaceGroup.add(rightMilkyWay);

    const lowerRightGalaxy = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 3.4),
      new THREE.MeshBasicMaterial({
        map: leftGalaxyTex,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      })
    );
    lowerRightGalaxy.position.set(9.4, -3.5, -2);
    lowerRightGalaxy.rotation.set(-0.5, -0.3, 0.5);
    spaceGroup.add(lowerRightGalaxy);

    // Small 3D Shaded Planets in Corners
    const planet1 = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 24, 24),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0c4a6e,
        roughness: 0.6,
      })
    );
    planet1.position.set(8.8, 0.2, -1.5);
    spaceGroup.add(planet1);

    const planet2 = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 20, 20),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0x78350f,
        roughness: 0.5,
      })
    );
    planet2.position.set(7.4, 3.6, -1.8);
    spaceGroup.add(planet2);

    // =========================================================
    // 2. FOREGROUND 3D HOLOGRAPHIC SPHERE (INTERACTIVE)
    // =========================================================
    const orbGroup = new THREE.Group();
    orbGroup.position.set(0, 0.35, 0);
    scene.add(orbGroup);

    // Solid Faceted 3D Crystal Core
    const coreGeo = new THREE.IcosahedronGeometry(0.68, 1);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 1.15,
      roughness: 0.25,
      metalness: 0.3,
      flatShading: true,
    });
    const crystalCore = new THREE.Mesh(coreGeo, coreMat);
    orbGroup.add(crystalCore);

    // Core Wireframe Edges
    const coreWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(coreGeo),
      new THREE.LineBasicMaterial({ color: 0xfef3c7, transparent: true, opacity: 0.65 })
    );
    crystalCore.add(coreWire);

    // Subtle Radial Aura behind Core (NormalBlending so no white-out)
    const auraTex = createRadialTexture([
      [0, 'rgba(245, 158, 11, 0.42)'],
      [0.5, 'rgba(245, 158, 11, 0.14)'],
      [1, 'rgba(245, 158, 11, 0)'],
    ]);
    const auraMat = new THREE.SpriteMaterial({
      map: auraTex,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    });
    const coreAura = new THREE.Sprite(auraMat);
    coreAura.scale.set(3.2, 3.2, 1);
    orbGroup.add(coreAura);

    // Inner Geodesic Lattice Sphere
    const innerGeo = new THREE.IcosahedronGeometry(1.18, 2);
    const innerWireMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      wireframe: true,
      transparent: true,
      opacity: 0.28,
    });
    const innerLattice = new THREE.Mesh(innerGeo, innerWireMat);
    orbGroup.add(innerLattice);

    // Outer Fibonacci Particle Shell
    const shellCount = 1400;
    const shellGeo = new THREE.BufferGeometry();
    const shellPos = new Float32Array(shellCount * 3);
    const shellColors = new Float32Array(shellCount * 3);
    const shellRadius = 1.72;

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
      size: 0.048,
      map: starTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const particleShell = new THREE.Points(shellGeo, shellMat);
    orbGroup.add(particleShell);

    // 3D Gyroscope Torus Rings
    const ring1Mat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.7,
      roughness: 0.3,
    });
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.018, 12, 100), ring1Mat);
    ring1.rotation.set(1.15, 0.35, 0);
    orbGroup.add(ring1);

    const ring2Mat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.7,
      roughness: 0.3,
    });
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.22, 0.016, 12, 100), ring2Mat);
    ring2.rotation.set(-0.95, 0.55, 0.4);
    orbGroup.add(ring2);

    // Orbiting Satellite Nodes
    const sat1 = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0x34d399 })
    );
    ring1.add(sat1);
    sat1.position.set(2.05, 0, 0);

    const sat2 = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
    );
    ring2.add(sat2);
    sat2.position.set(-2.22, 0, 0);

    // Theme Updater Function (Dark Mode: Gold + Cyan | Light Mode: Rose + Emerald)
    let appliedDark: boolean | null = null;
    const syncThemeColors = (dark: boolean) => {
      if (appliedDark === dark) return;
      appliedDark = dark;

      spaceGroup.visible = dark;

      const primary = new THREE.Color(dark ? '#f59e0b' : '#e11d48');
      const secondary = new THREE.Color(dark ? '#22d3ee' : '#059669');

      coreMat.color.copy(primary);
      coreMat.emissive.copy(primary);
      corePointLight.color.copy(primary);
      rimLight1.color.copy(secondary);
      rimLight2.color.copy(primary);

      innerWireMat.color.copy(secondary);
      ring1Mat.color.copy(primary);
      ring1Mat.emissive.copy(primary);
      ring2Mat.color.copy(secondary);
      ring2Mat.emissive.copy(secondary);

      auraMat.map = createRadialTexture(
        dark
          ? [
              [0, 'rgba(245, 158, 11, 0.42)'],
              [0.5, 'rgba(245, 158, 11, 0.12)'],
              [1, 'rgba(245, 158, 11, 0)'],
            ]
          : [
              [0, 'rgba(225, 29, 72, 0.34)'],
              [0.5, 'rgba(225, 29, 72, 0.10)'],
              [1, 'rgba(225, 29, 72, 0)'],
            ]
      );
      auraMat.needsUpdate = true;

      const colAttr = shellGeo.getAttribute('color') as THREE.BufferAttribute;
      for (let i = 0; i < shellCount; i++) {
        const c = i % 3 === 0 ? primary : secondary;
        colAttr.setXYZ(i, c.r, c.g, c.b);
      }
      colAttr.needsUpdate = true;
    };

    syncThemeColors(darkModeRef.current);

    // Interactive Drag ONLY for Foreground Orb (Space Background stays untouched)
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
      targetRotY += dx * 0.006;
      targetRotX += dy * 0.006;
    };

    const onPointerUp = () => {
      isDragging = false;
    };

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    // Resize Handler
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Smooth Animation Loop
    const clock = new THREE.Clock();
    let frameId = 0;

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      syncThemeColors(darkModeRef.current);

      // Foreground Orb Smooth Rotation (No Shaking)
      targetRotY += delta * 0.16;
      orbGroup.rotation.y += (targetRotY - orbGroup.rotation.y) * 0.08;
      orbGroup.rotation.x += (targetRotX - orbGroup.rotation.x) * 0.08;

      crystalCore.rotation.y -= delta * 0.25;
      crystalCore.rotation.x += delta * 0.12;
      innerLattice.rotation.y += delta * 0.18;
      ring1.rotation.z += delta * 0.32;
      ring2.rotation.z -= delta * 0.24;

      const pulse = 1 + Math.sin(elapsed * 2.0) * 0.035;
      crystalCore.scale.setScalar(pulse);

      // Autonomous Slow Motion for Dark Mode Deep-Space Universe
      if (darkModeRef.current) {
        accretionDisk.rotation.z += delta * 0.18;
        leftGalaxy.rotation.z += delta * 0.045;
        lowerRightGalaxy.rotation.z -= delta * 0.055;
        rightMilkyWay.rotation.z += delta * 0.02;
        planet1.rotation.y += delta * 0.25;
        planet2.rotation.y -= delta * 0.3;
        starField.rotation.z += delta * 0.004;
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
