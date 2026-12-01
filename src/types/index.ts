// ============================================
// AI Agent Platform — Shared Types
// ============================================

// --- Chat & Messages ---
export interface Message {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: Date;
  imageUrl?: string;
  imageMimeType?: string;
  attachments?: Attachment[];
  toolCalls?: ToolCall[];
}

export interface Attachment {
  id: string;
  type: "image" | "file" | "code" | "website";
  url: string;
  name: string;
  mimeType?: string;
}

export interface ToolCall {
  id: string;
  name: string;
  status: "pending" | "running" | "completed" | "failed";
  input?: Record<string, unknown>;
  output?: string;
}

// --- Chat Conversation ---
export interface Conversation {
  id: string;
  userDeviceId?: string;
  title: string;
  messages: Message[];
  createdAt: Date;
  updatedAt: Date;
}

// --- Image Generation ---
export interface ImageGenerationRequest {
  prompt: string;
  style?: "realistic" | "artistic" | "cartoon" | "sketch" | "3d";
  size?: "512x512" | "1024x1024" | "1024x1792" | "1792x1024";
  count?: number;
}

export interface GeneratedImage {
  id: string;
  prompt: string;
  url: string;
  createdAt: Date;
}

// --- Website Builder ---
export interface WebsiteProject {
  id: string;
  name: string;
  description: string;
  template: "portfolio" | "landing" | "blog" | "ecommerce" | "custom";
  html: string;
  css: string;
  js: string;
  createdAt: Date;
  updatedAt: Date;
}

// --- App Integrations ---
export interface Integration {
  id: string;
  name: string;
  icon: string;
  description: string;
  connected: boolean;
  category: "google" | "social" | "productivity" | "communication";
}

// --- User ---
export interface User {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  plan: "free" | "pro" | "enterprise";
  createdAt: Date;
}

// --- Navigation ---
export interface NavItem {
  label: string;
  href: string;
  icon: string;
  badge?: number;
}

// --- API Responses ---
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

// --- Agent Task ---
export interface AgentTask {
  id: string;
  type: "chat" | "image" | "code" | "website" | "email" | "calendar";
  status: "queued" | "running" | "completed" | "failed";
  input: string;
  output?: string;
  createdAt: Date;
  completedAt?: Date;
}
