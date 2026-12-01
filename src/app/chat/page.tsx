"use client";

import React from "react";
import Header from "@/components/Header";
import ChatInterface from "@/components/ChatInterface";

export default function ChatPage() {
  return (
    <>
      <Header title="Chat" />
      <ChatInterface />
    </>
  );
}
