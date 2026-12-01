"use client";

import React, { useEffect, useRef } from "react";
import { useAppStore } from "@/lib/store";

// Procedural Lo-Fi Ambient Synthesizer using Web Audio API
// Generates soft, warm, relaxing generative chords (Pentatonic scale)
export default function AmbientSoundPlayer() {
  const { bgmPlaying } = useAppStore();
  const audioCtxRef = useRef<AudioContext | null>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  // Relaxing gentle frequencies (C Major 9 / Am Pentatonic warm notes)
  const notes = [130.81, 164.81, 196.0, 246.94, 293.66, 329.63, 392.0];

  const playWarmChime = (ctx: AudioContext) => {
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      // Warm low-pass filter
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(600, ctx.currentTime);

      const freq = notes[Math.floor(Math.random() * notes.length)];
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, ctx.currentTime);

      // Soft swelling attack and long peaceful release
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.04, ctx.currentTime + 1.2);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 5.5);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 5.6);
    } catch {
      // Audio error / safe fallback
    }
  };

  useEffect(() => {
    if (bgmPlaying) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") {
        ctx.resume();
      }

      // Play an initial ambient chime
      playWarmChime(ctx);

      // Every 3.5 seconds, gently layer another peaceful chime
      intervalRef.current = setInterval(() => {
        playWarmChime(ctx);
      }, 3500);
    } else {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [bgmPlaying]);

  return null;
}
