"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { createWelcomeAndFlightScene } from "@/components/WelcomeSceneV2";
import { createCosmicWebV2 } from "@/components/CosmicWebV2";

interface HolographicBrainProps {
  isDarkMode?: boolean;
  scrollProgress?: number;
  scrollVelocity?: number;
  scrollProgressRef?: React.MutableRefObject<number>;
  scrollVelocityRef?: React.MutableRefObject<number>;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * V2 4D Space Journey & 360° Cosmic Web Canvas Wrapper.
 * Composes WelcomeSceneV2 (Hero + Flight) and CosmicWebV2 (360° Finale)
 * with desktop UnrealBloomPass post-processing and mobile direct rendering.
 */
export default function HolographicBrainV2({
  isDarkMode = true,
  scrollProgress = 0,
  scrollVelocity = 0,
  scrollProgressRef,
  scrollVelocityRef,
}: HolographicBrainProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const isDarkRef = useRef<boolean>(isDarkMode);
  const externalProgressRef = useRef<React.MutableRefObject<number> | undefined>(
    scrollProgressRef
  );
  const externalVelocityRef = useRef<React.MutableRefObject<number> | undefined>(
    scrollVelocityRef
  );
  const propProgressRef = useRef<number>(scrollProgress);
  const propVelocityRef = useRef<number>(scrollVelocity);

  useEffect(() => {
    isDarkRef.current = isDarkMode;
  }, [isDarkMode]);

  useEffect(() => {
    externalProgressRef.current = scrollProgressRef;
  }, [scrollProgressRef]);

  useEffect(() => {
    externalVelocityRef.current = scrollVelocityRef;
  }, [scrollVelocityRef]);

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
    const isMobile = window.innerWidth < 768;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isDarkRef.current ? 0x02030a : 0xf1f5f9);
    const fog = new THREE.FogExp2(isDarkRef.current ? 0x02030a : 0xf1f5f9, 0.0042);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(56, width / height, 0.1, 460);
    camera.position.set(0, 0, 4.5);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isMobile,
      alpha: false,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isDarkRef.current ? 1.0 : 0.96;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    container.appendChild(renderer.domElement);

    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;

    if (!isMobile) {
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(pixelRatio);
      composer.setSize(width, height);

      const renderPass = new RenderPass(scene, camera);
      composer.addPass(renderPass);

      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.38,
        0.35,
        0.78
      );
      composer.addPass(bloomPass);

      const outputPass = new OutputPass();
      composer.addPass(outputPass);
    }

    const welcomeScene = createWelcomeAndFlightScene({
      scene,
      camera,
      pixelRatio,
      isMobile,
      track,
    });

    const cosmicWeb = createCosmicWebV2({
      scene,
      pixelRatio,
      isMobile,
      track,
    });

    welcomeScene.syncTheme(isDarkRef.current);

    let pointerX = 0;
    let pointerY = 0;
    let isDragging = false;
    let lastClientX = 0;
    let lastClientY = 0;
    let yawOffset = 0;
    let pitchOffset = 0;
    let yawVelocity = 0;
    let pitchVelocity = 0;

    const maxPitch = (85 * Math.PI) / 180;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest("button, a, input, textarea, select")) {
        return;
      }
      isDragging = true;
      lastClientX = e.clientX;
      lastClientY = e.clientY;
    };

    const handlePointerMove = (e: PointerEvent) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      pointerX = (e.clientX / w - 0.5) * 2;
      pointerY = (e.clientY / h - 0.5) * 2;

      if (!isDragging) return;
      const dx = e.clientX - lastClientX;
      const dy = e.clientY - lastClientY;
      lastClientX = e.clientX;
      lastClientY = e.clientY;

      const sensitivity = 0.0042;
      yawVelocity = -dx * sensitivity;
      pitchVelocity = -dy * sensitivity;

      yawOffset += yawVelocity;
      pitchOffset = clamp(pitchOffset + pitchVelocity, -maxPitch, maxPitch);
    };

    const handlePointerUp = () => {
      isDragging = false;
    };

    const handleResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) {
        composer.setSize(w, h);
      }
      if (bloomPass) {
        bloomPass.setSize(w, h);
      }
    };

    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    window.addEventListener("resize", handleResize);

    const clock = new THREE.Clock();
    let rafId = 0;
    let lastDark = isDarkRef.current;

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      const isDark = isDarkRef.current;
      if (isDark !== lastDark) {
        lastDark = isDark;
        const bgHex = isDark ? 0x02030a : 0xf1f5f9;
        (scene.background as THREE.Color).setHex(bgHex);
        fog.color.setHex(bgHex);
        renderer.toneMappingExposure = isDark ? 1.0 : 0.96;
        welcomeScene.syncTheme(isDark);
      }

      const rawP =
        externalProgressRef.current?.current ?? propProgressRef.current ?? 0;
      const p = clamp(rawP, 0, 1);

      const rawVel =
        externalVelocityRef.current?.current ?? propVelocityRef.current ?? 0;
      const speedFactor = clamp(Math.abs(rawVel) * 0.65, 0, 1);

      // Camera flight path: Hero z=4.5 -> Deep Cosmic Web z=-110
      const camZ = 4.5 - p * 114.5;
      const finaleWeight = smoothstep(0.76, 0.96, p);

      if (!isDragging) {
        yawOffset += yawVelocity;
        pitchOffset = clamp(pitchOffset + pitchVelocity, -maxPitch, maxPitch);
        const damping = Math.pow(0.92, delta * 60);
        yawVelocity *= damping;
        pitchVelocity *= damping;
      }

      // Gently decay drag offsets while not in finale so Hero stays centered
      if (finaleWeight < 0.05 && !isDragging) {
        const returnDamp = Math.pow(0.94, delta * 60);
        yawOffset *= returnDamp;
        pitchOffset *= returnDamp;
      }

      const breatheX = Math.sin(elapsed * 0.38) * 0.08 * (1 - finaleWeight * 0.5);
      const breatheY = Math.cos(elapsed * 0.31) * 0.06 * (1 - finaleWeight * 0.5);
      const parallaxX = pointerX * 0.24 * (1 - finaleWeight * 0.45);
      const parallaxY = -pointerY * 0.16 * (1 - finaleWeight * 0.45);

      camera.position.set(breatheX + parallaxX, breatheY + parallaxY, camZ);

      const idleOrbitYaw = finaleWeight * Math.sin(elapsed * 0.06) * 0.08;
      const idleOrbitPitch = finaleWeight * Math.cos(elapsed * 0.05) * 0.04;

      camera.rotation.order = "YXZ";
      camera.rotation.y =
        yawOffset * (0.35 + finaleWeight * 0.65) +
        idleOrbitYaw -
        pointerX * 0.05 * (1 - finaleWeight * 0.4);
      camera.rotation.x = clamp(
        pitchOffset * (0.35 + finaleWeight * 0.65) +
          idleOrbitPitch -
          pointerY * 0.04 * (1 - finaleWeight * 0.4),
        -maxPitch,
        maxPitch
      );

      // Subtle warp FOV kick during active flight
      const targetFov = 56 + speedFactor * 6.5 * (1 - finaleWeight);
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov += (targetFov - camera.fov) * 0.12;
        camera.updateProjectionMatrix();
      }

      // Dynamic fog & bloom tuning across Welcome -> Cosmic Web
      fog.density = isDark
        ? 0.0024 - finaleWeight * 0.0012
        : 0.0045 - finaleWeight * 0.0018;

      if (bloomPass) {
        const darkBloom = 0.38 + finaleWeight * 0.28 + speedFactor * 0.06;
        const lightBloom = 0.16 + finaleWeight * 0.18;
        bloomPass.strength = isDark ? darkBloom : lightBloom;
        bloomPass.radius = isDark ? 0.35 : 0.28;
        bloomPass.threshold = isDark ? 0.78 : 0.84;
      }

      welcomeScene.update({
        delta,
        elapsed,
        p,
        camZ,
        speedFactor,
        isDark,
      });

      cosmicWeb.update({
        delta,
        elapsed,
        p,
        isDark,
      });

      if (composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
    };

    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
      window.removeEventListener("resize", handleResize);

      for (const item of disposables) {
        item.dispose();
      }
      if (composer) {
        composer.dispose();
      }
      if (bloomPass) {
        bloomPass.dispose();
      }
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      className="fixed inset-0 w-screen h-screen pointer-events-none z-0 overflow-hidden"
      aria-hidden="true"
    >
      <div ref={mountRef} className="w-full h-full" />
      <div
        className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
          isDarkMode
            ? "bg-[radial-gradient(circle_at_50%_45%,transparent_48%,rgba(2,3,10,0.52)_100%)]"
            : "bg-[radial-gradient(circle_at_50%_45%,transparent_54%,rgba(241,245,249,0.45)_100%)]"
        }`}
      />
    </div>
  );
}
