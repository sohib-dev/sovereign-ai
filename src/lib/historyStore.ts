import fs from "fs";
import os from "os";
import path from "path";
import type { Conversation, Message } from "@/types";

// Isolated per-device directory (uses OS temp dir so it works cleanly in serverless too)
const SESSIONS_DIR = path.join(os.tmpdir(), "sovereign-ai-sessions");

function sanitizeDeviceId(deviceId?: string | null): string | null {
  if (!deviceId || typeof deviceId !== "string") return null;
  const clean = deviceId.trim().replace(/[^a-zA-Z0-9_-]/g, "");
  return clean.length >= 6 ? clean.slice(0, 80) : null;
}

function getDeviceHistoryPath(deviceId: string): string {
  if (!fs.existsSync(SESSIONS_DIR)) {
    fs.mkdirSync(SESSIONS_DIR, { recursive: true });
  }
  return path.join(SESSIONS_DIR, `${deviceId}.json`);
}

export function getAllConversations(userDeviceId?: string | null): Conversation[] {
  const safeId = sanitizeDeviceId(userDeviceId);
  if (!safeId) return [];

  try {
    const filePath = getDeviceHistoryPath(safeId);
    if (!fs.existsSync(filePath)) return [];
    const raw = fs.readFileSync(filePath, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error("Error reading device history file:", err);
    return [];
  }
}

export function saveConversation(conversation: Conversation, userDeviceId?: string | null): void {
  const safeId = sanitizeDeviceId(userDeviceId || conversation.userDeviceId);
  if (!safeId) return;

  try {
    const filePath = getDeviceHistoryPath(safeId);
    const all = getAllConversations(safeId);
    const scopedConv: Conversation = { ...conversation, userDeviceId: safeId };
    const existingIdx = all.findIndex((c) => c.id === scopedConv.id);

    if (existingIdx >= 0) {
      all[existingIdx] = scopedConv;
    } else {
      all.unshift(scopedConv);
    }

    fs.writeFileSync(filePath, JSON.stringify(all, null, 2), "utf-8");
  } catch (err) {
    console.warn("Could not persist device conversation:", err);
  }
}

export function appendMessageToConversation(
  convId: string,
  message: Message,
  userDeviceId?: string | null,
  customTitle?: string
): Conversation | null {
  const safeId = sanitizeDeviceId(userDeviceId);
  if (!safeId || !convId) return null;

  try {
    const filePath = getDeviceHistoryPath(safeId);
    const all = getAllConversations(safeId);
    let conv = all.find((c) => c.id === convId);

    if (!conv) {
      conv = {
        id: convId,
        userDeviceId: safeId,
        title: customTitle || (message.content ? message.content.slice(0, 36) : "New Session"),
        messages: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      all.unshift(conv);
    }

    conv.messages.push(message);
    conv.updatedAt = new Date();
    if (conv.messages.length === 1 && message.content) {
      conv.title = message.content.slice(0, 36) + (message.content.length > 36 ? "..." : "");
    }

    fs.writeFileSync(filePath, JSON.stringify(all, null, 2), "utf-8");
    return conv;
  } catch (err) {
    console.warn("Could not append device message:", err);
    return null;
  }
}

export function deleteConversationById(id: string, userDeviceId?: string | null): boolean {
  const safeId = sanitizeDeviceId(userDeviceId);
  if (!safeId || !id) return false;

  try {
    const filePath = getDeviceHistoryPath(safeId);
    const all = getAllConversations(safeId);
    const filtered = all.filter((c) => c.id !== id);
    if (filtered.length !== all.length) {
      fs.writeFileSync(filePath, JSON.stringify(filtered, null, 2), "utf-8");
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
