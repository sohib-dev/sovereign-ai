"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { useAppStore } from "@/lib/store";

interface HolographicBrainProps {
  size?: number;
  className?: string;
}

export default function HolographicBrain({
  size = 260,
  className = "",
}: HolographicBrainProps) {
  const { themeMode } = useAppStore();
  const isDark = themeMode === "dark";
  const containerRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef({ targetRx: 0.18, targetRy: 0, hovering: false });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.z = 4.6;

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(size, size);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const brainGroup = new THREE.Group();
    scene.add(brainGroup);

    // ─── 1. Left & Right Brain Hemispheres (1,600+ glowing synaptic particles) ─
    const particleCount = 1640;
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const hubPoints: THREE.Vector3[] = [];

    const cyanColor = new THREE.Color("#22d3ee");
    const goldColor = new THREE.Color("#f59e0b");
    const blueColor = new THREE.Color("#38bdf8");

    for (let i = 0; i < particleCount; i++) {
      const isLeft = i % 2 === 0;
      const side = isLeft ? -1 : 1;

      const u = Math.random();
      const v = Math.random();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);

      const isCore = i % 5 === 0;
      const rBase = isCore ? 0.45 + Math.random() * 0.45 : 0.88 + Math.random() * 0.18;

      let x = Math.sin(phi) * Math.cos(theta) * rBase;
      let y = Math.cos(phi) * rBase * 0.82;
      let z = Math.sin(phi) * Math.sin(theta) * rBase * 1.16;

      // Medial fissure separation between left & right hemispheres
      x = Math.abs(x) * 0.62 * side + side * 0.14;

      // Subtle cortical fold ridges
      const fold = 1 + 0.06 * Math.sin(theta * 5) * Math.cos(phi * 4);
      x *= fold;
      y *= fold;
      z *= fold;

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      if (i % 18 === 0) {
        hubPoints.push(new THREE.Vector3(x, y, z));
      }

      const mix = (Math.sin(i * 0.31) + 1) * 0.5;
      const c =
        i % 4 === 0
          ? goldColor
          : cyanColor.clone().lerp(blueColor, mix);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const particleGeom = new THREE.BufferGeometry();
    particleGeom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    particleGeom.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const particleMat = new THREE.PointsMaterial({
      size: 0.042,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const brainPoints = new THREE.Points(particleGeom, particleMat);
    brainGroup.add(brainPoints);

    // ─── 2. Pulsing Neural Pathways (Synaptic Connections) ──────────────────
    const lineVertices: number[] = [];
    const lineColors: number[] = [];
    for (let i = 0; i < hubPoints.length; i++) {
      for (let j = i + 1; j < hubPoints.length; j++) {
        const dist = hubPoints[i].distanceTo(hubPoints[j]);
        if (dist < 0.72) {
          lineVertices.push(
            hubPoints[i].x,
            hubPoints[i].y,
            hubPoints[i].z,
            hubPoints[j].x,
            hubPoints[j].y,
            hubPoints[j].z
          );
          const c = (i + j) % 3 === 0 ? goldColor : cyanColor;
          lineColors.push(c.r, c.g, c.b, c.r, c.g, c.b);
        }
      }
    }

    const lineGeom = new THREE.BufferGeometry();
    lineGeom.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(lineVertices, 3)
    );
    lineGeom.setAttribute(
      "color",
      new THREE.Float32BufferAttribute(lineColors, 3)
    );
    const lineMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
    });
    const neuralLines = new THREE.LineSegments(lineGeom, lineMat);
    brainGroup.add(neuralLines);

    // ─── 3. Orbiting 3D Holographic Rings ───────────────────────────────────
    const ringGroup = new THREE.Group();
    scene.add(ringGroup);

    const createRing = (radius: number, colorHex: string, tiltX: number, tiltZ: number) => {
      const geom = new THREE.TorusGeometry(radius, 0.009, 8, 96);
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.rotation.x = tiltX;
      mesh.rotation.z = tiltZ;
      ringGroup.add(mesh);
      return mesh;
    };

    const ring1 = createRing(1.48, "#22d3ee", Math.PI / 2.6, 0.35);
    const ring2 = createRing(1.64, "#f59e0b", -Math.PI / 3.1, -0.5);
    const ring3 = createRing(1.36, "#38bdf8", Math.PI / 5, 1.1);

    // ─── Animation Loop ─────────────────────────────────────────────────────
    let animId = 0;
    let time = 0;

    const animate = () => {
      animId = requestAnimationFrame(animate);
      time += 0.016;

      const ptr = pointerRef.current;
      if (!ptr.hovering) {
        ptr.targetRy += 0.0065;
      }

      brainGroup.rotation.x += (ptr.targetRx - brainGroup.rotation.x) * 0.07;
      brainGroup.rotation.y += (ptr.targetRy - brainGroup.rotation.y) * 0.07;

      lineMat.opacity = 0.28 + 0.18 * Math.sin(time * 2.4);
      particleMat.size = 0.039 + 0.006 * Math.sin(time * 3.0);

      ring1.rotation.z += 0.007;
      ring2.rotation.y -= 0.005;
      ring3.rotation.x += 0.004;

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(animId);
      particleGeom.dispose();
      particleMat.dispose();
      lineGeom.dispose();
      lineMat.dispose();
      ringGroup.children.forEach((c) => {
        const m = c as THREE.Mesh;
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      });
      renderer.dispose();
    };
  }, [size]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    pointerRef.current.hovering = true;
    pointerRef.current.targetRy = nx * Math.PI * 1.4;
    pointerRef.current.targetRx = ny * Math.PI * 0.9;
  };

  const handlePointerLeave = () => {
    pointerRef.current.hovering = false;
  };

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{ width: size, height: size }}
      className={`relative rounded-full flex items-center justify-center cursor-grab active:cursor-grabbing select-none transition-all duration-300 ${
        isDark
          ? "bg-[#050814]/95 border border-cyan-400/30 shadow-[0_0_60px_rgba(34,211,238,0.22),0_0_30px_rgba(245,158,11,0.18)]"
          : "bg-[#070b18]/95 border-2 border-cyan-400/45 shadow-[0_18px_50px_rgba(6,182,212,0.28),0_0_0_6px_rgba(255,255,255,0.65)]"
      } ${className}`}
      title="Interactive 3D Holographic Neural Core (move cursor or touch to rotate)"
    >
      <div
        ref={containerRef}
        style={{ width: size, height: size }}
        className="rounded-full overflow-hidden pointer-events-none"
      />
    </div>
  );
}
