"use client";

import React, { useState } from "react";
import { ChevronDown, Bell, Sun, Moon } from "lucide-react";
import { useAppStore } from "@/lib/store";

interface HeaderProps {
  title: string;
}

export default function Header({ title }: HeaderProps) {
  const { selectedModel, setSelectedModel } = useAppStore();
  const [modelOpen, setModelOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(true);

  const models = [
    { id: "gemini-3.8-flash", name: "Gemini 3.8 Flash", badge: "Primary" },
    { id: "gemini-3.5-flash-lite", name: "Gemini 3.5 Flash Lite", badge: "Lite" },
  ];

  const currentModel = models.find((m) => m.id === selectedModel) || models[0];

  return (
    <header className="h-14 flex items-center justify-between px-6 border-b border-zinc-800 bg-[#0a0a0a] shrink-0">
      {/* Page Title */}
      <h1 className="text-lg font-semibold text-white">{title}</h1>

      {/* Right Section */}
      <div className="flex items-center gap-3">
        {/* Model Selector */}
        <div className="relative">
          <button
            onClick={() => setModelOpen(!modelOpen)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-zinc-800/60 border border-zinc-700 text-sm text-zinc-300 hover:text-white hover:border-zinc-600 transition-all"
          >
            <span className="w-2 h-2 rounded-full bg-green-500" />
            <span>{currentModel.name}</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>

          {modelOpen && (
            <div className="absolute right-0 top-full mt-1.5 w-48 py-1 bg-zinc-800 border border-zinc-700 rounded-lg shadow-xl z-50 animate-fade-in">
              {models.map((model) => (
                <button
                  key={model.id}
                  onClick={() => {
                    setSelectedModel(model.id);
                    setModelOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 text-sm transition-colors ${
                    selectedModel === model.id
                      ? "text-indigo-400 bg-indigo-500/10"
                      : "text-zinc-300 hover:text-white hover:bg-zinc-700/50"
                  }`}
                >
                  <span>{model.name}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                      model.badge === "Fast"
                        ? "bg-green-500/15 text-green-400"
                        : "bg-purple-500/15 text-purple-400"
                    }`}
                  >
                    {model.badge}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Theme Toggle */}
        <button
          onClick={() => setDarkMode(!darkMode)}
          className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
          aria-label="Toggle theme"
        >
          {darkMode ? (
            <Sun className="w-4.5 h-4.5" />
          ) : (
            <Moon className="w-4.5 h-4.5" />
          )}
        </button>

        {/* Notifications */}
        <button
          className="relative p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
          aria-label="Notifications"
        >
          <Bell className="w-4.5 h-4.5" />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-indigo-500" />
        </button>
      </div>
    </header>
  );
}
