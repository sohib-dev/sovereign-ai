"use client";

import React, { useRef, useState } from "react";
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  HTMLMotionProps,
} from "framer-motion";
import gsap from "gsap";
import { useAppStore } from "@/lib/store";
import { playButtonPop } from "@/lib/soundEffects";

export type GlowThemeColor = "purple" | "rose" | "cyan" | "default";

export interface Interactive3DButtonProps
  extends Omit<HTMLMotionProps<"button">, "children"> {
  children: React.ReactNode;
  variant?: "primary" | "secondary" | "danger" | "ghost" | "gold";
  enableParticles?: boolean;
  glowColor?: GlowThemeColor | string;
  asCard?: boolean;
}

/**
 * Triggers a vibrant, physics-based glowing particle explosion using GSAP.
 */
export function triggerParticleBurst(
  x: number,
  y: number,
  glowColor: GlowThemeColor | string = "default",
  isDark = true
) {
  if (typeof window === "undefined") return;

  const colorPalettes: Record<string, string[]> = {
    purple: ["#9333ea", "#a855f7", "#c084fc", "#e879f9", "#ffffff"],
    rose: ["#e11d48", "#f43f5e", "#fb7185", "#fda4af", "#ffffff"],
    cyan: ["#06b6d4", "#22d3ee", "#67e8f9", "#a855f7", "#ffffff"],
    default: isDark
      ? ["#9333ea", "#a855f7", "#c084fc", "#d8b4fe", "#ffffff"]
      : ["#e11d48", "#f43f5e", "#fb7185", "#fda4af", "#ffffff"],
  };

  const palette =
    colorPalettes[glowColor] ||
    (isDark ? colorPalettes.purple : colorPalettes.rose);

  const count = 16;

  for (let i = 0; i < count; i++) {
    const particle = document.createElement("div");
    const size = Math.random() * 5 + 3; // 3px to 8px
    const color = palette[Math.floor(Math.random() * palette.length)];

    particle.style.position = "fixed";
    particle.style.left = `${x}px`;
    particle.style.top = `${y}px`;
    particle.style.width = `${size}px`;
    particle.style.height = `${size}px`;
    particle.style.borderRadius = "9999px";
    particle.style.backgroundColor = color;
    particle.style.boxShadow = `0 0 ${size * 2}px ${color}, 0 0 ${size * 3}px ${color}`;
    particle.style.pointerEvents = "none";
    particle.style.zIndex = "999999";
    particle.style.transform = "translate(-50%, -50%)";

    document.body.appendChild(particle);

    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
    const velocity = Math.random() * 65 + 30;
    const destX = Math.cos(angle) * velocity;
    const destY = Math.sin(angle) * velocity + Math.random() * 18;

    gsap.to(particle, {
      x: destX,
      y: destY,
      scale: Math.random() * 0.3 + 0.1,
      opacity: 0,
      rotation: Math.random() * 360,
      duration: Math.random() * 0.35 + 0.4,
      ease: "power2.out",
      onComplete: () => {
        particle.remove();
      },
    });
  }
}

export default function Interactive3DButton({
  children,
  className = "",
  onClick,
  variant = "primary",
  enableParticles = true,
  glowColor = "default",
  asCard = false,
  disabled = false,
  ...rest
}: Interactive3DButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const [isHovered, setIsHovered] = useState(false);
  const { themeMode } = useAppStore();
  const isDark = themeMode === "dark";

  // Motion values for 3D tilt tracking
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  // Spring physics for smooth tilt interpolation
  const springConfig = { damping: 18, stiffness: 350, mass: 0.4 };
  const rotateX = useSpring(
    useTransform(mouseY, [-0.5, 0.5], [asCard ? 6 : 10, asCard ? -6 : -10]),
    springConfig
  );
  const rotateY = useSpring(
    useTransform(mouseX, [-0.5, 0.5], [asCard ? -7 : -12, asCard ? 7 : 12]),
    springConfig
  );

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    mouseX.set(x);
    mouseY.set(y);
  };

  const handleMouseEnter = () => {
    if (disabled) return;
    setIsHovered(true);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    mouseX.set(0);
    mouseY.set(0);
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled) return;

    playButtonPop();

    if (enableParticles) {
      const rect = e.currentTarget.getBoundingClientRect();
      const clickX = e.clientX || rect.left + rect.width / 2;
      const clickY = e.clientY || rect.top + rect.height / 2;
      triggerParticleBurst(clickX, clickY, glowColor, isDark);
    }

    if (onClick) {
      onClick(e);
    }
  };

  // Theme-aware 3D bevel styling:
  // Dark Mode: Electric Purple (#9333EA / #A855F7)
  // Light Mode: Super Saiyan Rosé Crimson-Pink (#E11D48 / #F43F5E)
  const variantStyles = {
    primary: isDark
      ? "bg-gradient-to-r from-purple-600 via-purple-500 to-fuchsia-600 hover:from-purple-500 hover:to-fuchsia-500 text-white font-bold shadow-[0_4px_0_#6b21a8,0_10px_24px_rgba(147,51,234,0.38)] active:shadow-[0_1px_0_#6b21a8,0_3px_8px_rgba(147,51,234,0.2)] border-t border-purple-300/30"
      : "bg-gradient-to-r from-rose-600 via-rose-500 to-pink-600 hover:from-rose-500 hover:to-pink-500 text-white font-bold shadow-[0_4px_0_#9f1239,0_10px_24px_rgba(244,63,94,0.38)] active:shadow-[0_1px_0_#9f1239,0_3px_8px_rgba(244,63,94,0.2)] border-t border-rose-300/40",
    secondary: isDark
      ? "bg-[#14141e]/90 hover:bg-[#1c1c2b] text-zinc-100 font-semibold border border-purple-500/20 shadow-[0_4px_0_#09090e,0_8px_18px_rgba(0,0,0,0.5)] active:shadow-[0_1px_0_#09090e,0_2px_6px_rgba(0,0,0,0.4)]"
      : "bg-white/90 hover:bg-rose-50/60 text-zinc-800 font-semibold border border-rose-200/80 shadow-[0_4px_0_#fecdd3,0_8px_18px_rgba(244,63,94,0.08)] active:shadow-[0_1px_0_#fecdd3,0_2px_5px_rgba(244,63,94,0.05)]",
    gold: isDark
      ? "bg-gradient-to-r from-purple-500 via-fuchsia-500 to-purple-600 text-white font-extrabold shadow-[0_4px_0_#6b21a8,0_10px_24px_rgba(168,85,247,0.4)] active:shadow-[0_1px_0_#6b21a8,0_2px_8px_rgba(168,85,247,0.2)] border-t border-white/30"
      : "bg-gradient-to-r from-rose-500 via-pink-500 to-rose-600 text-white font-extrabold shadow-[0_4px_0_#9f1239,0_10px_24px_rgba(244,63,94,0.4)] active:shadow-[0_1px_0_#9f1239,0_2px_8px_rgba(244,63,94,0.2)] border-t border-white/40",
    danger:
      "bg-gradient-to-r from-rose-600 to-red-600 text-white font-bold shadow-[0_4px_0_#9f1239,0_10px_20px_rgba(225,29,72,0.35)] active:shadow-[0_1px_0_#9f1239,0_2px_6px_rgba(225,29,72,0.2)] border-t border-white/20",
    ghost: isDark
      ? "bg-purple-950/20 hover:bg-purple-900/30 text-purple-300 font-semibold border border-purple-500/25 shadow-[0_3px_0_#0f0f18] active:shadow-none"
      : "bg-rose-100/50 hover:bg-rose-100/90 text-rose-700 font-semibold border border-rose-200 shadow-[0_3px_0_#fecdd3] active:shadow-none",
  };

  return (
    <motion.button
      ref={ref}
      type="button"
      disabled={disabled}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={handleClick}
      style={{
        rotateX: isHovered ? rotateX : 0,
        rotateY: isHovered ? rotateY : 0,
        transformStyle: "preserve-3d",
        perspective: 800,
      }}
      whileHover={
        disabled
          ? {}
          : {
              scale: asCard ? 1.02 : 1.04,
              translateY: -2,
              transition: { type: "spring", stiffness: 450, damping: 15 },
            }
      }
      whileTap={
        disabled
          ? {}
          : {
              scale: asCard ? 0.98 : 0.94,
              translateY: 3,
              rotateX: asCard ? 4 : 8,
              transition: { type: "spring", stiffness: 600, damping: 18 },
            }
      }
      className={`relative ${
        asCard
          ? "flex flex-col items-start text-left rounded-2xl p-3.5 backdrop-blur-md"
          : "inline-flex items-center justify-center rounded-full px-4 py-2 backdrop-blur-md"
      } select-none cursor-pointer overflow-hidden transition-colors text-xs disabled:opacity-40 disabled:cursor-not-allowed disabled:transform-none ${
        variantStyles[variant]
      } ${className}`}
      {...rest}
    >
      {/* Dynamic 3D Glare Lighting Effect on Hover */}
      {isHovered && !disabled && (
        <motion.div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `radial-gradient(circle at 50% 25%, ${
              isDark ? "rgba(168, 85, 247, 0.25)" : "rgba(244, 63, 94, 0.22)"
            } 0%, transparent 65%)`,
            mixBlendMode: isDark ? "overlay" : "normal",
          }}
        />
      )}

      {/* Button Content in 3D Layer */}
      <span
        className={`relative z-10 ${asCard ? "w-full" : "flex items-center gap-1.5"}`}
        style={{ transform: "translateZ(8px)" }}
      >
        {children}
      </span>
    </motion.button>
  );
}
