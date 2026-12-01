// ============================================
// Integrations API Route — GET + POST /api/integrations
// GET  → returns the list of available integrations
// POST → connects or disconnects an integration (in-memory mock)
// ============================================

import { NextResponse } from "next/server";
import type { Integration, ApiResponse } from "@/types";

// ---------------------------------------------------------------------------
// In-memory mock data — will be replaced with database storage later
// ---------------------------------------------------------------------------
const integrations: Integration[] = [
  {
    id: "gmail",
    name: "Gmail",
    icon: "Mail",
    description: "Send and read emails directly from the AI platform.",
    connected: false,
    category: "google",
  },
  {
    id: "calendar",
    name: "Google Calendar",
    icon: "Calendar",
    description: "Create events, check availability and manage your schedule.",
    connected: false,
    category: "google",
  },
  {
    id: "drive",
    name: "Google Drive",
    icon: "HardDrive",
    description: "Access, search and manage your Drive files and folders.",
    connected: false,
    category: "google",
  },
  {
    id: "sheets",
    name: "Google Sheets",
    icon: "Table",
    description: "Read, write and analyse spreadsheet data.",
    connected: false,
    category: "google",
  },
  {
    id: "docs",
    name: "Google Docs",
    icon: "FileText",
    description: "Create and edit documents with AI assistance.",
    connected: false,
    category: "google",
  },
  {
    id: "notion",
    name: "Notion",
    icon: "BookOpen",
    description: "Sync pages, databases and wikis from your Notion workspace.",
    connected: false,
    category: "productivity",
  },
  {
    id: "slack",
    name: "Slack",
    icon: "MessageCircle",
    description: "Send messages and receive notifications in Slack channels.",
    connected: false,
    category: "communication",
  },
  {
    id: "whatsapp",
    name: "WhatsApp",
    icon: "Phone",
    description: "Send and receive WhatsApp messages via the platform.",
    connected: false,
    category: "communication",
  },
];

// ---- GET handler ----------------------------------------------------------

export async function GET() {
  try {
    return NextResponse.json(
      {
        success: true,
        data: integrations,
      } satisfies ApiResponse<Integration[]>,
      { status: 200 }
    );
  } catch (error) {
    console.error("[GET /api/integrations] Error:", error);
    return NextResponse.json(
      {
        success: false,
        error: "Failed to retrieve integrations.",
      } satisfies ApiResponse,
      { status: 500 }
    );
  }
}

// ---- POST handler ---------------------------------------------------------

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { integrationId, action } = body as {
      integrationId: string;
      action: "connect" | "disconnect";
    };

    // Validate required fields
    if (!integrationId || !action) {
      return NextResponse.json(
        {
          success: false,
          error: "'integrationId' and 'action' are required.",
        } satisfies ApiResponse,
        { status: 400 }
      );
    }

    if (action !== "connect" && action !== "disconnect") {
      return NextResponse.json(
        {
          success: false,
          error: "action must be 'connect' or 'disconnect'.",
        } satisfies ApiResponse,
        { status: 400 }
      );
    }

    // Find the integration
    const integration = integrations.find((i) => i.id === integrationId);
    if (!integration) {
      return NextResponse.json(
        {
          success: false,
          error: `Integration '${integrationId}' not found.`,
        } satisfies ApiResponse,
        { status: 404 }
      );
    }

    // Toggle connection status
    integration.connected = action === "connect";

    return NextResponse.json(
      {
        success: true,
        data: integration,
      } satisfies ApiResponse<Integration>,
      { status: 200 }
    );
  } catch (error) {
    console.error("[POST /api/integrations] Error:", error);
    const errorMessage =
      error instanceof Error ? error.message : "Internal server error";

    return NextResponse.json(
      {
        success: false,
        error: errorMessage,
      } satisfies ApiResponse,
      { status: 500 }
    );
  }
}
