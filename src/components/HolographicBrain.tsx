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
    const primaryHex = isDark ? "#f59e0b" : "#e11d48";
    const secondaryHex = isDark ? "#22d3ee" : "#fb7185";
    const tertiaryHex = isDark ? "#fbbf24" : "#be123c";
    const wireHex = isDark ? "#22d3ee" : "#9f1239";

    const primaryColor = new THREE.Color(primaryHex);
    const secondaryColor = new THREE.Color(secondaryHex);
    const tertiaryColor = new THREE.Color(tertiaryHex);

    const disposables: Array<{ dispose: () => void }> = [];

    // ─── 0. Sculpted Translucent 3D Brain Cortex Mesh (Left/Right Hemispheres) ─
    const cortexGroup = new THREE.Group();
    brainGroup.add(cortexGroup);

    const hemisphereGeo = new THREE.SphereGeometry(0.88, 32, 32);
    // Deform into organic hemisphere lobes
    const posAttr = hemisphereGeo.attributes.position;
    const v3 = new THREE.Vector3();
    for (let i = 0; i < posAttr.count; i++) {
      v3.fromBufferAttribute(posAttr, i);
      v3.y *= 0.82;
      v3.z *= 1.28;
      if (v3.z > 0) v3.x *= (1 - 0.14 * (v3.z / 1.2));
      posAttr.setXYZ(i, v3.x, v3.y, v3.z);
    }
    hemisphereGeo.computeVertexNormals();

    const cortexMat = new THREE.MeshBasicMaterial({
      color: isDark ? 0x22d3ee : 0xe11d48,
      wireframe: true,
      transparent: true,
      opacity: isDark ? 0.12 : 0.09,
      blending,
    });
    disposables.push(hemisphereGeo, cortexMat);

    [-1, 1].forEach((side) => {
      const hemi = new THREE.Mesh(hemisphereGeo, cortexMat);
      hemi.position.set(side * 0.38, 0.12, 0);
      hemi.scale.set(0.95, 0.98, 1.02);
      cortexGroup.add(hemi);
    });

    const primaryColor = new THREE.Color(primaryHex);
    const secondaryColor = new THREE.Color(secondaryHex);
    const tertiaryColor = new THREE.Color(tertiaryHex);

    const disposables: Array<{ dispose: () => void }> = [];

    // ─── 1. Sculpted Anatomical Brain (Cerebrum + Fissure + Gyri + Cerebellum) ─
    const cerebrumCount = 2200;
    const cerebellumCount = 480;
    const totalParticles = cerebrumCount + cerebellumCount;
    const positions = new Float32Array(totalParticles * 3);
    const colors = new Float32Array(totalParticles * 3);
    const hubPoints: THREE.Vector3[] = [];

    // 1a. Left & Right Cerebral Hemispheres with central fissure & gyri ridges
    for (let i = 0; i < cerebrumCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const u = Math.random();
      const v = Math.random();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);

      const isCore = i % 6 === 0;
      const rBase = isCore ? 0.45 + Math.random() * 0.42 : 0.94 + Math.random() * 0.12;

      const sinPhi = Math.sin(phi);
      const cosPhi = Math.cos(phi);
      const cosTheta = Math.cos(theta);
      const sinTheta = Math.sin(theta);

      // Base anatomical cerebrum proportions
      let x = sinPhi * cosTheta * rBase;
      let y = cosPhi * rBase * 0.84;
      let z = sinPhi * sinTheta * rBase * 1.26;

      // Taper frontal pole slightly (+z) and widen temporal/parietal region
      const frontalTaper = z > 0 ? 1 - 0.16 * Math.min(1, z / 1.2) : 1;
      x *= frontalTaper;

      // Subtle temporal lobe bulge on lower-lateral sides
      if (y < 0.05 && z > -0.35 && z < 0.55) {
        const temporalFactor = Math.exp(-Math.pow((z - 0.1) / 0.45, 2)) * (0.05 - y);
        x += Math.sign(x || 1) * temporalFactor * 0.24;
        y -= temporalFactor * 0.12;
      }

      // Flatten medial wall & create distinct central longitudinal fissure
      const medialDist = Math.abs(x);
      x = (medialDist * 0.6 + 0.12) * side;

      // Flatten inferior base slightly
      if (y < -0.25) {
        y = -0.25 + (y + 0.25) * 0.55;
      }

      // Cortical gyri & sulci fold ridges
      const gyriWave =
        Math.sin(theta * 6 + phi * 3.5) * Math.cos(phi * 5 - theta * 2.5) +
        0.5 * Math.sin(theta * 11 - phi * 7);
      const fold = 1 + 0.058 * gyriWave;
      x *= fold;
      y *= fold;
      z *= fold;

      // Slight upward shift so cerebellum sits naturally underneath
      y += 0.14;

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      if (i % 20 === 0) {
        hubPoints.push(new THREE.Vector3(x, y, z));
      }

      const crestBoost = (gyriWave + 1.5) / 3;
      const c =
        i % 3 === 0
          ? primaryColor.clone().lerp(secondaryColor, crestBoost * 0.35)
          : secondaryColor.clone().lerp(tertiaryColor, 1 - crestBoost * 0.7);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    // 1b. Lower-Back Cerebellum (twin hemispheres + horizontal folia striations)
    for (let j = 0; j < cerebellumCount; j++) {
      const idx = cerebrumCount + j;
      const side = j % 2 === 0 ? -1 : 1;
      const u = Math.random();
      const v = Math.random();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);

      const r = 0.34 + Math.random() * 0.08;
      let cx = Math.sin(phi) * Math.cos(theta) * r * 0.92;
      let cy = Math.cos(phi) * r * 0.68;
      let cz = Math.sin(phi) * Math.sin(theta) * r * 0.85;

      // Horizontal cerebellar folia ridges
      const folia = 1 + 0.055 * Math.sin(cy * 28);
      cx *= folia;
      cz *= folia;

      // Position at lower-back beneath occipital lobes
      const x = (Math.abs(cx) * 0.78 + 0.06) * side;
      const y = cy - 0.52;
      const z = cz - 0.68;

      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;

      if (j % 24 === 0) {
        hubPoints.push(new THREE.Vector3(x, y, z));
      }

      const mix = (Math.sin(j * 0.37) + 1) * 0.5;
      const c = tertiaryColor.clone().lerp(primaryColor, mix);
      colors[idx * 3] = c.r;
      colors[idx * 3 + 1] = c.g;
      colors[idx * 3 + 2] = c.b;
    }

    const particleGeom = new THREE.BufferGeometry();
    particleGeom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    particleGeom.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const particleMat = new THREE.PointsMaterial({
      size: isDark ? 0.042 : 0.045,
      vertexColors: true,
      transparent: true,
      opacity: isDark ? 0.95 : 0.9,
      blending,
      depthWrite: false,
    });

    const brainPoints = new THREE.Points(particleGeom, particleMat);
    brainGroup.add(brainPoints);
    disposables.push(particleGeom, particleMat);

    // ─── 1c. Inner Wireframe Hemisphere Cores ────────────────────────────────
    const coreGeom = new THREE.IcosahedronGeometry(0.62, 2);
    const coreMat = new THREE.MeshBasicMaterial({
      color: wireHex,
      wireframe: true,
      transparent: true,
      opacity: isDark ? 0.16 : 0.14,
      blending,
    });
    disposables.push(coreGeom, coreMat);

    [-1, 1].forEach((side) => {
      const hemiCore = new THREE.Mesh(coreGeom, coreMat);
      hemiCore.scale.set(0.66, 0.78, 1.16);
      hemiCore.position.set(side * 0.36, 0.14, 0);
      brainGroup.add(hemiCore);
    });

    // ─── 2. Pulsing Neural Pathways ─────────────────────────────────────────
    const lineVertices: number[] = [];
    const lineColors: number[] = [];
    for (let i = 0; i < hubPoints.length; i++) {
      for (let j = i + 1; j < hubPoints.length; j++) {
        const dist = hubPoints[i].distanceTo(hubPoints[j]);
        if (dist < 0.68) {
          lineVertices.push(
            hubPoints[i].x,
            hubPoints[i].y,
            hubPoints[i].z,
            hubPoints[j].x,
            hubPoints[j].y,
            hubPoints[j].z
          );
          const c = (i + j) % 3 === 0 ? primaryColor : secondaryColor;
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
      opacity: isDark ? 0.45 : 0.36,
      blending,
    });
    brainGroup.add(new THREE.LineSegments(lineGeom, lineMat));
    disposables.push(lineGeom, lineMat);

    // ─── 2b. Animated Electrical Light Pulses along Neural Fibers ────────────
    const pulseCount = 18;
    const pulseGeo = new THREE.SphereGeometry(0.045, 12, 12);
    const pulseMat = new THREE.MeshBasicMaterial({
      color: isDark ? 0xffffff : 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
    });
    disposables.push(pulseGeo, pulseMat);

    const pulseParticles: Array<{ mesh: THREE.Mesh; path: THREE.Vector3[]; progress: number; speed: number }> = [];
    if (hubPoints.length > 6) {
      for (let p = 0; p < pulseCount; p++) {
        const startHub = hubPoints[Math.floor(Math.random() * hubPoints.length)];
        const endHub = hubPoints[Math.floor(Math.random() * hubPoints.length)];
        if (startHub.distanceTo(endHub) > 0.1 && startHub.distanceTo(endHub) < 0.8) {
          const mesh = new THREE.Mesh(pulseGeo, pulseMat.clone());
          brainGroup.add(mesh);
          disposables.push(mesh.material as THREE.Material);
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

      // Subtle holographic synaptic pulse
      lineMat.opacity = (isDark ? 0.32 : 0.24) + 0.16 * Math.sin(time * 2.2);
      particleMat.size = (isDark ? 0.042 : 0.044) + 0.005 * Math.sin(time * 2.8);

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
