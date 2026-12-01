"use client";

import React from "react";
import { SessionProvider } from "next-auth/react";
import TermsModal from "@/components/TermsModal";

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider refetchOnWindowFocus={true} refetchWhenOffline={false}>
      <TermsModal />
      {children}
    </SessionProvider>
  );
}
