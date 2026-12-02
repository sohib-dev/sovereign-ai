"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { useAppStore } from "@/lib/store";

interface HolographicBrainProps {
  isDarkMode?: boolean;
  size?: number;
  className?: string;
}

export default function HolographicBrain({
  isDarkMode,
  className = "",
}: HolographicBrainProps) {
  const { themeMode } = useAppStore();
  const isDark = typeof isDarkMode === "boolean" ? isDarkMode : themeMode === "dark";
  const containerRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef({ targetRx: 0.14, targetRy: 0, hovering: false });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = window.innerWidth;
    const height = window.innerHeight;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.z = width < 640 ? 6.2 : 5.0;

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const rootGroup = new THREE.Group();
    rootGroup.position.y = width < 640 ? 0.35 : 0.25;
    scene.add(rootGroup);

    const brainGroup = new THREE.Group();
    rootGroup.add(brainGroup);

    const blending = isDark ? THREE.AdditiveBlending : THREE.NormalBlending;
    // Dual-Tone Palette: Light Mode = Rose & Emerald Teal; Dark Mode = Neon Cyan & Amber Gold
    const primaryHex = isDark ? "#22d3ee" : "#e11d48";
    const secondaryHex = isDark ? "#f59e0b" : "#059669";
    const tertiaryHex = isDark ? "#fbbf24" : "#fb7185";
    const wireHex = isDark ? "#22d3ee" : "#10b981";

    // Helper: Create radial-gradient canvas texture for ultra-radiant glowing sprites & particles
    const createGlowingDotTexture = (innerColor = "#ffffff", outerColor = "#ff1744") => {
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        const grad = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
        grad.addColorStop(0, innerColor);
        grad.addColorStop(0.2, outerColor);
        grad.addColorStop(0.6, outerColor);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 256, 256);
      }
      const texture = new THREE.CanvasTexture(canvas);
      texture.needsUpdate = true;
      return texture;
    };

    const dotTexture = createGlowingDotTexture("#ffffff", isDark ? "#22d3ee" : "#ff1744");
    const coreGlowTexture = createGlowingDotTexture("#ffffff", isDark ? "#ff1744" : "#e11d48");

    const primaryColor = new THREE.Color(primaryHex);
    const secondaryColor = new THREE.Color(secondaryHex);
    const tertiaryColor = new THREE.Color(tertiaryHex);

    const disposables: Array<{ dispose: () => void }> = [];

    // ─── 1. Spherical Holographic Core & Fibonacci Particle Shell ───────────
    const particleCount = 1800;
    const sphereRadius = 1.55;
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const hubPoints: THREE.Vector3[] = [];

    const phiOffset = Math.PI * (3.0 - Math.sqrt(5.0)); // Golden ratio

    for (let i = 0; i < particleCount; i++) {
      const y = 1 - (i / (particleCount - 1)) * 2;
      const radiusAtY = Math.sqrt(1 - y * y);
      const theta = phiOffset * i;

      const x = Math.cos(theta) * radiusAtY * sphereRadius;
      const z = Math.sin(theta) * radiusAtY * sphereRadius;
      const py = y * sphereRadius;

      positions[i * 3] = x;
      positions[i * 3 + 1] = py;
      positions[i * 3 + 2] = z;

      const vPos = new THREE.Vector3(x, py, z);
      if (i % 18 === 0) {
        hubPoints.push(vPos);
      }

      const mixFactor = (y + 1) * 0.5;
      const c = primaryColor.clone().lerp(secondaryColor, (Math.sin(i * 0.2) + 1) * 0.5);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const particleGeom = new THREE.BufferGeometry();
    particleGeom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    particleGeom.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const particleMat = new THREE.PointsMaterial({
      size: isDark ? 0.075 : 0.085,
      map: dotTexture,
      vertexColors: true,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const brainPoints = new THREE.Points(particleGeom, particleMat);
    brainGroup.add(brainPoints);
    disposables.push(particleGeom, particleMat);

    // ─── 1b. Inner Rotating Wireframe Geodesic Sphere & Glowing Core ────────
    const innerGeo = new THREE.IcosahedronGeometry(1.05, 3);
    const innerMat = new THREE.MeshBasicMaterial({
      color: wireHex,
      wireframe: true,
      transparent: true,
      opacity: isDark ? 0.22 : 0.18,
      blending,
    });
    const innerSphere = new THREE.Mesh(innerGeo, innerMat);
    brainGroup.add(innerSphere);
    disposables.push(innerGeo, innerMat);

    // ─── Ultra-Shining Multi-Layered Crimson/Rose Core ──────────────
    const coreGroup = new THREE.Group();
    brainGroup.add(coreGroup);

    // 1. White-hot inner nucleus
    const nucleusGeo = new THREE.SphereGeometry(0.38, 32, 32);
    const nucleusMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
    });
    const nucleusMesh = new THREE.Mesh(nucleusGeo, nucleusMat);
    coreGroup.add(nucleusMesh);
    disposables.push(nucleusGeo, nucleusMat);

    // 2. Intense neon crimson-rose core sphere
    const crimsonGeo = new THREE.SphereGeometry(0.68, 32, 32);
    const crimsonMat = new THREE.MeshBasicMaterial({
      color: 0xff1744,
      transparent: true,
      opacity: isDark ? 0.95 : 0.9,
      blending: THREE.AdditiveBlending,
    });
    const crimsonMesh = new THREE.Mesh(crimsonGeo, crimsonMat);
    coreGroup.add(crimsonMesh);
    disposables.push(crimsonGeo, crimsonMat);

    // 3. Multiple radial glow THREE.Sprite aura halos for immense radiance
    const spriteMat1 = new THREE.SpriteMaterial({
      map: coreGlowTexture,
      color: 0xff1744,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const spriteMat2 = new THREE.SpriteMaterial({
      map: coreGlowTexture,
      color: 0xffe4e6,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const spriteMat3 = new THREE.SpriteMaterial({
      map: coreGlowTexture,
      color: isDark ? 0x22d3ee : 0x059669,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposables.push(spriteMat1, spriteMat2, spriteMat3);

    const coreSprite1 = new THREE.Sprite(spriteMat1);
    coreSprite1.scale.set(3.2, 3.2, 1);
    coreGroup.add(coreSprite1);

    const coreSprite2 = new THREE.Sprite(spriteMat2);
    coreSprite2.scale.set(5.2, 5.2, 1);
    coreGroup.add(coreSprite2);

    const coreSprite3 = new THREE.Sprite(spriteMat3);
    coreSprite3.scale.set(6.8, 6.8, 1);
    coreGroup.add(coreSprite3);

    // ─── 2. Glowing Synaptic Constellation Lines ────────────────────────────
    const lineVertices: number[] = [];
    const lineColors: number[] = [];
    for (let i = 0; i < hubPoints.length; i++) {
      for (let j = i + 1; j < hubPoints.length; j++) {
        const dist = hubPoints[i].distanceTo(hubPoints[j]);
        if (dist < 0.65) {
          lineVertices.push(
            hubPoints[i].x,
            hubPoints[i].y,
            hubPoints[i].z,
            hubPoints[j].x,
            hubPoints[j].y,
            hubPoints[j].z
          );
          const c = (i + j) % 2 === 0 ? primaryColor : secondaryColor;
          lineColors.push(c.r, c.g, c.b, c.r, c.g, c.b);
        }
      }
    }

    const lineGeom = new THREE.BufferGeometry();
    lineGeom.setAttribute("position", new THREE.Float32BufferAttribute(lineVertices, 3));
    lineGeom.setAttribute("color", new THREE.Float32BufferAttribute(lineColors, 3));

    const lineMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: isDark ? 0.88 : 0.82,
      blending: THREE.AdditiveBlending,
    });
    brainGroup.add(new THREE.LineSegments(lineGeom, lineMat));
    disposables.push(lineGeom, lineMat);

    // ─── 2b. Animated Electrical Light Pulses along Neural Fibers ────────────
    const pulseCount = 18;
    const pulseGeo = new THREE.SphereGeometry(0.06, 16, 16);
    const pulseMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
    });
    disposables.push(pulseGeo, pulseMat);

    // Glowing sprite flare for pulse particles
    const pulseSpriteMat = new THREE.SpriteMaterial({
      map: coreGlowTexture,
      color: 0xff1744,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposables.push(pulseSpriteMat);

    const pulseParticles: Array<{ mesh: THREE.Mesh; path: THREE.Vector3[]; progress: number; speed: number }> = [];
    if (hubPoints.length > 6) {
      for (let p = 0; p < pulseCount; p++) {
        const startHub = hubPoints[Math.floor(Math.random() * hubPoints.length)];
        const endHub = hubPoints[Math.floor(Math.random() * hubPoints.length)];
        if (startHub.distanceTo(endHub) > 0.1 && startHub.distanceTo(endHub) < 0.8) {
          const mesh = new THREE.Mesh(pulseGeo, pulseMat.clone());
          brainGroup.add(mesh);
          disposables.push(mesh.material as THREE.Material);
          const flare = new THREE.Sprite(pulseSpriteMat);
          flare.scale.set(0.35, 0.35, 1);
          mesh.add(flare);

          pulseParticles.push({
            mesh,
            path: [startHub, endHub],
            progress: Math.random(),
            speed: 0.8 + Math.random() * 1.4,
          });
        }
      }
    }

    // ─── 2c. 3D Floating Ambient Bokeh Dust Particles & Radar Grid ──────────
    const dustCount = 200;
    const dustPos = new Float32Array(dustCount * 3);
    for (let d = 0; d < dustCount; d++) {
      dustPos[d * 3] = (Math.random() - 0.5) * 8.0;
      dustPos[d * 3 + 1] = (Math.random() - 0.5) * 8.0;
      dustPos[d * 3 + 2] = (Math.random() - 0.5) * 6.0;
    }
    const dustGeom = new THREE.BufferGeometry();
    dustGeom.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({
      size: 0.035,
      color: isDark ? 0x22d3ee : 0xfb7185,
      transparent: true,
      opacity: isDark ? 0.6 : 0.5,
      blending,
    });
    const dustField = new THREE.Points(dustGeom, dustMat);
    rootGroup.add(dustField);
    disposables.push(dustGeom, dustMat);

    // Holographic Perspective Radar Grid below brain
    const gridHelper = new THREE.GridHelper(6, 16, isDark ? 0x22d3ee : 0xe11d48, isDark ? 0x1e293b : 0xfbcfe8);
    gridHelper.position.y = -1.6;
    gridHelper.material.transparent = true;
    gridHelper.material.opacity = isDark ? 0.35 : 0.28;
    rootGroup.add(gridHelper);
    disposables.push(gridHelper.geometry, gridHelper.material as THREE.Material);

    // ─── 3. Dense Sci-Fi Holographic Telemetry Rings (J.A.R.V.I.S. / Ultron) ──
    const hudGroup = new THREE.Group();
    rootGroup.add(hudGroup);

    // Helper: Segmented glowing energy arc
    const createArcRing = (
      radius: number,
      tube: number,
      arcCount: number,
      arcSpan: number,
      colorHex: string,
      opacity: number,
      tiltX: number,
      tiltY: number
    ) => {
      const grp = new THREE.Group();
      grp.rotation.x = tiltX;
      grp.rotation.y = tiltY;
      for (let a = 0; a < arcCount; a++) {
        const geom = new THREE.TorusGeometry(radius, tube, 6, 36, arcSpan);
        const mat = new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity,
          blending,
        });
        const mesh = new THREE.Mesh(geom, mat);
        mesh.rotation.z = (a / arcCount) * Math.PI * 2;
        grp.add(mesh);
        disposables.push(geom, mat);
      }
      hudGroup.add(grp);
      return grp;
    };

    // Helper: Fine degree tick marks ring
    const createTickRing = (
      innerR: number,
      outerR: number,
      tickCount: number,
      colorHex: string,
      opacity: number,
      tiltX: number,
      tiltZ: number
    ) => {
      const verts: number[] = [];
      for (let i = 0; i < tickCount; i++) {
        const ang = (i / tickCount) * Math.PI * 2;
        const lenBoost = i % 5 === 0 ? 0.08 : 0;
        verts.push(
          Math.cos(ang) * innerR,
          Math.sin(ang) * innerR,
          0,
          Math.cos(ang) * (outerR + lenBoost),
          Math.sin(ang) * (outerR + lenBoost),
          0
        );
      }
      const geom = new THREE.BufferGeometry();
      geom.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
      const mat = new THREE.LineBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity,
        blending,
      });
      const ticks = new THREE.LineSegments(geom, mat);
      ticks.rotation.x = tiltX;
      ticks.rotation.z = tiltZ;
      hudGroup.add(ticks);
      disposables.push(geom, mat);
      return ticks;
    };

    // Helper: Dashed geometric track + orbiting data nodes
    const createDashedOrbit = (
      radius: number,
      segments: number,
      nodeCount: number,
      colorHex: string,
      tiltX: number,
      tiltY: number
    ) => {
      const grp = new THREE.Group();
      grp.rotation.x = tiltX;
      grp.rotation.y = tiltY;

      const pts: number[] = [];
      for (let i = 0; i < segments; i++) {
        if (i % 2 === 0) {
          const a1 = (i / segments) * Math.PI * 2;
          const a2 = ((i + 0.65) / segments) * Math.PI * 2;
          pts.push(
            Math.cos(a1) * radius,
            Math.sin(a1) * radius,
            0,
            Math.cos(a2) * radius,
            Math.sin(a2) * radius,
            0
          );
        }
      }
      const dashGeom = new THREE.BufferGeometry();
      dashGeom.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
      const dashMat = new THREE.LineBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: isDark ? 0.45 : 0.4,
        blending,
      });
      grp.add(new THREE.LineSegments(dashGeom, dashMat));
      disposables.push(dashGeom, dashMat);

      // Orbiting data nodes along this track
      const nodeGeom = new THREE.SphereGeometry(0.038, 10, 10);
      const nodeMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.92,
        blending,
      });
      disposables.push(nodeGeom, nodeMat);
      for (let n = 0; n < nodeCount; n++) {
        const ang = (n / nodeCount) * Math.PI * 2;
        const orb = new THREE.Mesh(nodeGeom, nodeMat);
        orb.position.set(Math.cos(ang) * radius, Math.sin(ang) * radius, 0);
        grp.add(orb);
      }

      hudGroup.add(grp);
      return grp;
    };

    const arcRing1 = createArcRing(1.58, 0.012, 4, Math.PI * 0.34, secondaryHex, isDark ? 0.65 : 0.55, Math.PI / 2.4, 0.3);
    const arcRing2 = createArcRing(1.82, 0.014, 3, Math.PI * 0.42, primaryHex, isDark ? 0.58 : 0.5, -Math.PI / 3.2, -0.45);
    const arcRing3 = createArcRing(2.08, 0.008, 6, Math.PI * 0.2, tertiaryHex, isDark ? 0.45 : 0.4, Math.PI / 6, 0.8);

    const tickRing1 = createTickRing(1.9, 1.98, 72, secondaryHex, isDark ? 0.45 : 0.38, Math.PI / 2.8, 0.2);
    const tickRing2 = createTickRing(1.44, 1.5, 48, primaryHex, isDark ? 0.42 : 0.35, -Math.PI / 2.5, -0.35);

    const dashOrbit1 = createDashedOrbit(1.7, 64, 4, primaryHex, Math.PI / 3.5, 0.6);
    const dashOrbit2 = createDashedOrbit(2.22, 80, 6, secondaryHex, -Math.PI / 4, -0.4);

    // ─── Resize Handler (100vw x 100vh) ─────────────────────────────────────
    const handleResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      camera.aspect = w / h;
      camera.position.z = w < 640 ? 6.2 : 5.0;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    // ─── Mouse & Touch 3D Rotation ──────────────────────────────────────────
    const onPointerMove = (e: PointerEvent) => {
      const nx = e.clientX / window.innerWidth - 0.5;
      const ny = e.clientY / window.innerHeight - 0.5;
      pointerRef.current.hovering = true;
      pointerRef.current.targetRy = nx * Math.PI * 1.1;
      pointerRef.current.targetRx = ny * Math.PI * 0.65;
    };
    const onPointerLeave = () => {
      pointerRef.current.hovering = false;
    };
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerleave", onPointerLeave);

    // ─── Animation Loop ─────────────────────────────────────────────────────
    let animId = 0;
    let time = 0;

    const animate = () => {
      animId = requestAnimationFrame(animate);
      time += 0.016;

      const ptr = pointerRef.current;
      if (!ptr.hovering) {
        ptr.targetRy += 0.005;
      }

      brainGroup.rotation.x += (ptr.targetRx - brainGroup.rotation.x) * 0.06;
      brainGroup.rotation.y += (ptr.targetRy - brainGroup.rotation.y) * 0.06;

      // Counter-rotating gyroscope telemetry rings
      arcRing1.rotation.z += 0.0065;
      arcRing2.rotation.z -= 0.0052;
      arcRing3.rotation.z += 0.0038;
      tickRing1.rotation.z -= 0.0025;
      tickRing2.rotation.z += 0.0032;
      dashOrbit1.rotation.z += 0.0045;
      dashOrbit2.rotation.z -= 0.0035;

      // Rhythmic energy pulse animation for the ultra-shining central core & halos
      const corePulse = 1.0 + 0.24 * Math.sin(time * 4.0);
      coreGroup.scale.set(corePulse, corePulse, corePulse);
      coreSprite1.material.opacity = 0.8 + 0.2 * Math.sin(time * 5.0);
      coreSprite2.material.opacity = 0.6 + 0.3 * Math.cos(time * 4.0);
      coreSprite3.material.opacity = 0.4 + 0.3 * Math.sin(time * 3.0);

      // Subtle holographic synaptic pulse & particle vibrancy
      lineMat.opacity = (isDark ? 0.55 : 0.48) + 0.2 * Math.sin(time * 2.5);
      particleMat.size = (isDark ? 0.052 : 0.058) + 0.006 * Math.sin(time * 3.0);

      // Animate electrical light pulses along fibers
      pulseParticles.forEach((item) => {
        item.progress += item.speed * 0.016;
        if (item.progress > 1) item.progress = 0;
        const currentPos = new THREE.Vector3().lerpVectors(
          item.path[0],
          item.path[1],
          item.progress
        );
        item.mesh.position.copy(currentPos);
      });

      // Drift ambient dust particles
      dustField.rotation.y = time * 0.05;

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, [isDark]);

  return (
    <div
      ref={containerRef}
      className={`fixed inset-0 w-screen h-screen pointer-events-none z-0 overflow-hidden ${className}`}
      aria-hidden="true"
    />
  );
}
