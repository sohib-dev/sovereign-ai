"use client";

import React, { useState, useEffect } from "react";
import { ShieldAlert, CheckCircle2 } from "lucide-react";

const TERMS_KEY = "sovereign_terms_v1";

export default function TermsModal() {
  const [mounted, setMounted] = useState(false);
  const [accepted, setAccepted] = useState(true);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const val = localStorage.getItem(TERMS_KEY);
      if (val !== "accepted") {
        setAccepted(false);
      }
    } catch {
      setAccepted(false);
    }
  }, []);

  if (!mounted || accepted) return null;

  const handleAccept = () => {
    if (!checked) return;
    try {
      localStorage.setItem(TERMS_KEY, "accepted");
    } catch {
      // ignore storage errors
    }
    setAccepted(true);
  };

  return (
    <div
      className="fixed inset-0 z-[9999] bg-slate-900/50 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="terms-modal-title"
    >
      <div className="w-full max-w-lg rounded-3xl bg-white/95 backdrop-blur-xl border border-slate-200/90 shadow-2xl p-6 sm:p-7 text-slate-900 space-y-5">
        {/* Header */}
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <h2 id="terms-modal-title" className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900">
              ⚠️ Terms &amp; Conditions &amp; AI Usage Warning
            </h2>
            <p className="text-xs font-semibold text-rose-600 mt-0.5">
              Created by Sohib • Sovereign AI Platform
            </p>
          </div>
        </div>

        {/* Terms Bullet Points */}
        <div className="rounded-2xl bg-slate-50/90 border border-slate-200/80 p-4 space-y-2.5 text-xs leading-relaxed text-slate-700">
          <p>
            <strong className="text-slate-900">1. AI Accuracy:</strong> Responses and generated code/websites are AI-generated and must be verified before production or financial/legal use.
          </p>
          <p>
            <strong className="text-slate-900">2. User Responsibility:</strong> Users are solely responsible for actions taken via connected tools (Gmail, Calendar, Web Builder) and must review external actions before approving.
          </p>
          <p>
            <strong className="text-slate-900">3. Fair Usage &amp; Privacy:</strong> Do not input sensitive passwords, bank details, or misuse automated agents for spam or unauthorized outreach.
          </p>
          <p>
            <strong className="text-slate-900">4. Platform Rights:</strong> Sovereign AI is provided &quot;as-is&quot; without warranties; abusive accounts or API abuse may be restricted.
          </p>
        </div>

        {/* Mandatory Checkbox */}
        <label className="flex items-start gap-2.5 cursor-pointer select-none text-xs font-semibold text-slate-800">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
            className="mt-0.5 w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer accent-rose-600"
          />
          <span>
            I have read and agree to the Terms &amp; Conditions and AI Usage Warning.
          </span>
        </label>

        {/* Primary Button */}
        <button
          type="button"
          onClick={handleAccept}
          disabled={!checked}
          className={`w-full py-3 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all ${
            checked
              ? "bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 text-white shadow-md cursor-pointer active:scale-[0.99]"
              : "bg-slate-200 text-slate-400 cursor-not-allowed"
          }`}
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>Accept &amp; Continue</span>
        </button>
      </div>
    </div>
  );
}
