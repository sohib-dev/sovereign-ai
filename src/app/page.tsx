"use client";

import React, { useEffect } from "react";
import ChatInterface from "by-sohib-sovereign-ai";

export default function HomePage() {
  useEffect(() => {
    // Ensure fresh new chat session on initial load or refresh
    const activeChatId = localStorage.getItem("sovereign_active_chat_id");
    if (activeChatId) {
      localStorage.removeItem("sovereign_active_chat_id");
    }
  }, []);

  return <ChatInterface />;
}