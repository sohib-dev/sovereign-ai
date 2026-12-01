// ============================================
// Master Intent Router — src/lib/intentRouter.ts
// Classifies user messages into structured intents so the chat
// can automatically trigger the correct tool without saying
// "I don't have direct access to …".
// ============================================

export type ChatIntent =
  | "GENERATE_WEBSITE"
  | "GENERATE_IMAGE"
  | "WHATSAPP_PITCH"
  | "SCHEDULE_CALENDAR"
  | "DRAFT_EMAIL"
  | "FIND_LEADS"
  | "GENERAL_CHAT";

// ─── Calendar event structured payload ──────────────────────────────────────
export interface CalendarPayload {
  title: string;
  date: string;        // e.g. "2024-12-05" or "tomorrow"
  startTime: string;   // e.g. "15:00" (24-h) or "3 PM"
  endTime: string;     // e.g. "16:00"
  description: string;
}

// ─── Email structured payload ────────────────────────────────────────────────
export interface EmailPayload {
  to: string;
  subject: string;
  body: string;
}

// ─── Leads structured payload ────────────────────────────────────────────────
export interface LeadsPayload {
  businessType: string;
  location: string;
}

// ─── Full router result ───────────────────────────────────────────────────────
export interface RouterResult {
  intent: ChatIntent;
  calendarPayload?: CalendarPayload;
  emailPayload?: EmailPayload;
  leadsPayload?: LeadsPayload;
}

// ─── Build a Google Calendar deep-link ───────────────────────────────────────
export function buildCalendarLink(p: CalendarPayload): string {
  // Attempt to build RFC-5545 dates; fallback to leaving them blank so the
  // URL still opens Google Calendar pre-filled with the title/details.
  let dates = "";
  try {
    const parseDateTime = (dateStr: string, timeStr: string): Date | null => {
      const now = new Date();
      let base: Date;

      const dl = dateStr.toLowerCase().trim();
      if (dl === "today") {
        base = new Date(now);
      } else if (dl === "tomorrow") {
        base = new Date(now);
        base.setDate(base.getDate() + 1);
      } else {
        const parsed = new Date(`${dateStr} ${timeStr}`);
        if (!isNaN(parsed.getTime())) return parsed;
        return null;
      }

      // Parse time like "3 PM", "15:00", "3:30 PM"
      const timeLower = timeStr.toLowerCase().trim();
      const match = timeLower.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
      if (match) {
        let hours = parseInt(match[1], 10);
        const mins = parseInt(match[2] || "0", 10);
        const meridiem = match[3];
        if (meridiem === "pm" && hours < 12) hours += 12;
        if (meridiem === "am" && hours === 12) hours = 0;
        base.setHours(hours, mins, 0, 0);
      }
      return base;
    };

    const start = parseDateTime(p.date, p.startTime);
    const end = parseDateTime(p.date, p.endTime) ?? (start ? new Date(start.getTime() + 60 * 60 * 1000) : null);

    const toGCal = (d: Date) =>
      d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");

    if (start && end) {
      dates = `${toGCal(start)}/${toGCal(end)}`;
    }
  } catch {
    // ignore date parse errors — calendar URL is still useful without exact dates
  }

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: p.title,
    ...(dates ? { dates } : {}),
    details: p.description || "",
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

// ─── Build a Gmail compose deep-link ─────────────────────────────────────────
export function buildGmailLink(p: EmailPayload): string {
  const params = new URLSearchParams({
    view: "cm",
    fs: "1",
    ...(p.to ? { to: p.to } : {}),
    su: p.subject || "",
    body: p.body || "",
  });
  return `https://mail.google.com/mail/?${params.toString()}`;
}

// ─── Lightweight Gemini intent classifier (server-side only) ─────────────────
// Called from /api/chat route — not imported directly into client components.
export async function classifyIntent(userMessage: string): Promise<RouterResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? "";
  if (!apiKey) return { intent: "GENERAL_CHAT" };

  const systemPrompt = `You are a lightweight intent classifier for Sovereign AI.
Given a user message, return ONLY a valid JSON object with this exact shape (no markdown, no extra text):

{
  "intent": "<INTENT>",
  "calendarPayload": { ... } | null,
  "emailPayload": { ... } | null,
  "leadsPayload": { ... } | null
}

Allowed intents and when to use them:
- "GENERATE_WEBSITE"  → user wants to build/create/design a website, landing page, or web app
- "GENERATE_IMAGE"    → user wants to generate, draw, create an image, logo, banner, illustration
- "WHATSAPP_PITCH"    → user wants to draft/send a WhatsApp message or pitch
- "SCHEDULE_CALENDAR" → user wants to schedule/book a meeting, event, call, appointment, or reminder
- "DRAFT_EMAIL"       → user wants to draft/write/compose an email
- "FIND_LEADS"        → user wants to find local businesses, leads, or clients (e.g. "Find cafes in Jamnagar without a website")
- "GENERAL_CHAT"      → everything else (questions, coding help, conversation, analysis)

For "FIND_LEADS" always populate leadsPayload:
{
  "businessType": "<business niche e.g. Cafe, Gym, Dental Clinic>",
  "location": "<city/area or 'Jamnagar, Gujarat' if not specified>"
}

For "SCHEDULE_CALENDAR" always populate calendarPayload:
{
  "title": "<event title>",
  "date": "<date e.g. tomorrow, 2024-12-05>",
  "startTime": "<start time e.g. 3 PM, 15:00>",
  "endTime": "<end time e.g. 4 PM — if not mentioned add 1 hour>",
  "description": "<any additional details from the message>"
}

For "DRAFT_EMAIL" always populate emailPayload:
{
  "to": "<recipient email or empty string if not mentioned>",
  "subject": "<email subject>",
  "body": "<full email body text>"
}

If unsure, default to "GENERAL_CHAT".`;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: userMessage }] }],
          generationConfig: {
            temperature: 0,
            maxOutputTokens: 512,
            responseMimeType: "application/json",
          },
        }),
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!res.ok) return { intent: "GENERAL_CHAT" };

    const json = await res.json();
    const raw: string =
      json?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const parsed = JSON.parse(raw.trim()) as RouterResult;

    const validIntents: ChatIntent[] = [
      "GENERATE_WEBSITE",
      "GENERATE_IMAGE",
      "WHATSAPP_PITCH",
      "SCHEDULE_CALENDAR",
      "DRAFT_EMAIL",
      "FIND_LEADS",
      "GENERAL_CHAT",
    ];
    if (!validIntents.includes(parsed.intent)) return { intent: "GENERAL_CHAT" };

    return parsed;
  } catch (err) {
    console.warn("[IntentRouter] classification error:", err);
    return { intent: "GENERAL_CHAT" };
  }
}
