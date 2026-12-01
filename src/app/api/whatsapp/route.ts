import { NextResponse } from "next/server";
import { chatWithGemini } from "@/lib/ai/gemini";

// In-memory logs of WhatsApp sync
const globalWa = global as unknown as { __WA_MESSAGES__?: Array<{ id: string; from: string; text: string; reply: string; time: string }> };
if (!globalWa.__WA_MESSAGES__) {
  globalWa.__WA_MESSAGES__ = [
    {
      id: "w1",
      from: "+1 (555) 234-5678 (Acme Corp Partner)",
      text: "Hi, can we schedule a 30-minute sync call tomorrow at 3 PM?",
      reply: "Calendar Checked: Slot is available! Created event 'Strategy Sync with Acme Corp' in Google Calendar for tomorrow at 3:00 PM.",
      time: "11:20 AM",
    },
    {
      id: "w2",
      from: "+1 (555) 987-6543 (Design Lead)",
      text: "What is the status of the new portfolio deployment?",
      reply: "Automated Deployment Report: Production build is live. Accessible at https://sovereign-ai.vercel.app/sites/portfolio",
      time: "11:45 AM",
    },
  ];
}

const waStore = globalWa.__WA_MESSAGES__;

export async function GET() {
  return NextResponse.json({ success: true, data: waStore });
}

export async function POST(request: Request) {
  try {
    const { from, text } = await request.json();
    if (!text) {
      return NextResponse.json({ success: false, error: "Text is required" }, { status: 400 });
    }

    // Call Gemini AI with assistant persona
    const aiReply = await chatWithGemini([
      { role: "system", content: "You are a concise, helpful WhatsApp executive assistant. A user messaged on WhatsApp. Provide a quick 1-2 sentence proactive reply handling their task directly." },
      { role: "user", content: text }
    ]);

    const entry = {
      id: "w-" + Date.now(),
      from: from || "+91 98111 22334 (Visitor)",
      text,
      reply: aiReply,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    waStore.unshift(entry);

    return NextResponse.json({ success: true, data: entry });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
