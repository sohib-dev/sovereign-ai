"use client";

import React, { useEffect, useRef } from "react";
import { useAppStore } from "@/lib/store";

interface Node3D {
  x: number;
  y: number;
  z: number;
  pulseOffset: number;
  isInner: boolean;
}

interface HolographicBrainProps {
  size?: number;
  className?: string;
}

export default function HolographicBrain({
  size = 180,
  className = "",
}: HolographicBrainProps) {
  const { themeMode } = useAppStore();
  const isDark = themeMode === "dark";
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointerRef = useRef({ targetRx: 0.25, targetRy: 0, rx: 0.25, ry: 0, hovering: false });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    // Build 3D Fibonacci-sphere brain nodes (outer cortex + inner core)
    const nodes: Node3D[] = [];
    const outerCount = 54;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let i = 0; i < outerCount; i++) {
      const y = 1 - (i / (outerCount - 1)) * 2;
      const radiusAtY = Math.sqrt(1 - y * y);
      const theta = goldenAngle * i;
      // Subtle brain-hemisphere pinch along x=0
      const xRaw = Math.cos(theta) * radiusAtY;
      const zRaw = Math.sin(theta) * radiusAtY;
      const hemisphereScale = 0.88 + 0.14 * Math.abs(xRaw);
      nodes.push({
        x: xRaw * hemisphereScale,
        y: y * 0.86,
        z: zRaw * 1.04,
        pulseOffset: i * 0.37,
        isInner: false,
      });
    }

    // Inner synaptic core nodes
    for (let i = 0; i < 16; i++) {
      const y = 1 - (i / 15) * 2;
      const r = Math.sqrt(1 - y * y) * 0.48;
      const theta = goldenAngle * i * 1.7;
      nodes.push({
        x: Math.cos(theta) * r,
        y: y * 0.48,
        z: Math.sin(theta) * r,
        pulseOffset: i * 0.6,
        isInner: true,
      });
    }

    // Precompute synaptic connections (nearest neighbors)
    const edges: Array<[number, number]> = [];
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const dx = nodes[i].x - nodes[j].x;
        const dy = nodes[i].y - nodes[j].y;
        const dz = nodes[i].z - nodes[j].z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dist < 0.56) {
          edges.push([i, j]);
        }
      }
    }

    let animId = 0;
    let time = 0;

    const project = (x: number, y: number, z: number, rx: number, ry: number, scale: number) => {
      // Rotate Y
      const cosY = Math.cos(ry);
      const sinY = Math.sin(ry);
      const x1 = x * cosY - z * sinY;
      const z1 = x * sinY + z * cosY;

      // Rotate X
      const cosX = Math.cos(rx);
      const sinX = Math.sin(rx);
      const y2 = y * cosX - z1 * sinX;
      const z2 = y * sinX + z1 * cosX;

      const perspective = 3.2 / (3.2 - z2);
      return {
        px: size / 2 + x1 * scale * perspective,
        py: size / 2 + y2 * scale * perspective,
        depth: z2,
        scale: perspective,
      };
    };

    const drawOrbitalRing = (
      tiltX: number,
      tiltZ: number,
      ringRadius: number,
      phase: number,
      color: string,
      alpha: number
    ) => {
      ctx.save();
      ctx.beginPath();
      const steps = 48;
      for (let s = 0; s <= steps; s++) {
        const a = (s / steps) * Math.PI * 2;
        const rx0 = Math.cos(a) * ringRadius;
        const ry0 = Math.sin(a) * ringRadius * Math.cos(tiltX);
        const rz0 = Math.sin(a) * ringRadius * Math.sin(tiltX);

        const rx1 = rx0 * Math.cos(tiltZ) - ry0 * Math.sin(tiltZ);
        const ry1 = rx0 * Math.sin(tiltZ) + ry0 * Math.cos(tiltZ);

        const p = project(rx1, ry1, rz0, pointerRef.current.rx * 0.4, pointerRef.current.ry * 0.4 + phase, size * 0.34);
        if (s === 0) ctx.moveTo(p.px, p.py);
        else ctx.lineTo(p.px, p.py);
      }
      ctx.strokeStyle = color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();
    };

    const render = () => {
      time += 0.018;
      ctx.clearRect(0, 0, size, size);

      const ptr = pointerRef.current;
      if (!ptr.hovering) {
        ptr.targetRy += 0.009;
      }
      ptr.rx += (ptr.targetRx - ptr.rx) * 0.08;
      ptr.ry += (ptr.targetRy - ptr.ry) * 0.08;

      const primaryColor = isDark ? "#F59E0B" : "#2563EB"; // Gold/Amber vs Cobalt Blue
      const secondaryColor = isDark ? "#22D3EE" : "#06B6D4"; // Neon Cyan
      const coreGlow = isDark ? "rgba(245, 158, 11, 0.22)" : "rgba(37, 99, 235, 0.16)";

      // Ambient core glow
      const grad = ctx.createRadialGradient(
        size / 2,
        size / 2,
        4,
        size / 2,
        size / 2,
        size * 0.44
      );
      grad.addColorStop(0, coreGlow);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      // Draw 3 J.A.R.V.I.S. orbital rings
      drawOrbitalRing(1.05, 0.4, 1.24, time * 0.6, secondaryColor, isDark ? 0.38 : 0.35);
      drawOrbitalRing(-0.9, -0.5, 1.32, -time * 0.45, primaryColor, isDark ? 0.35 : 0.32);
      drawOrbitalRing(0.3, 1.2, 1.18, time * 0.8, secondaryColor, isDark ? 0.25 : 0.22);

      // Project all nodes
      const projected = nodes.map((n) => ({
        ...n,
        ...project(n.x, n.y, n.z, ptr.rx, ptr.ry, size * 0.31),
      }));

      // Draw synaptic pathways
      ctx.lineWidth = 0.85;
      for (const [i, j] of edges) {
        const a = projected[i];
        const b = projected[j];
        const avgDepth = (a.depth + b.depth) / 2;
        const alpha = Math.max(0.08, Math.min(0.65, (avgDepth + 1.1) * 0.32));
        ctx.strokeStyle = i % 3 === 0 ? primaryColor : secondaryColor;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.moveTo(a.px, a.py);
        ctx.lineTo(b.px, b.py);
        ctx.stroke();
      }

      // Draw glowing synaptic nodes sorted by depth
      const sorted = [...projected].sort((a, b) => a.depth - b.depth);
      for (const node of sorted) {
        const pulse = 0.75 + 0.35 * Math.sin(time * 2.5 + node.pulseOffset);
        const radius = (node.isInner ? 2.3 : 1.75) * node.scale * pulse;
        ctx.globalAlpha = Math.max(0.25, Math.min(0.98, (node.depth + 1.2) * 0.48));
        ctx.fillStyle = node.isInner ? primaryColor : secondaryColor;
        ctx.beginPath();
        ctx.arc(node.px, node.py, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [isDark, size]);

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
          ? "bg-[#07070c]/85 border border-amber-500/25 shadow-[0_0_40px_rgba(245,158,11,0.18)]"
          : "bg-white/75 backdrop-blur-md border border-sky-200/80 shadow-[0_8px_30px_rgba(37,99,235,0.14)]"
      } ${className}`}
      title="Interactive 3D Holographic AI Core (move cursor to rotate)"
    >
      <canvas
        ref={canvasRef}
        style={{ width: size, height: size }}
        className="rounded-full pointer-events-none"
      />
    </div>
  );
}
