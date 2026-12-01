import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const { actionType, payload } = await request.json();

    // Simulated live real-world connectors
    if (actionType === "send_email") {
      const { to, subject, body } = payload;
      return NextResponse.json({
        success: true,
        data: {
          actionId: "act-" + Date.now(),
          type: "Gmail Dispatch",
          to,
          subject,
          status: "DELIVERED",
          timestamp: new Date().toLocaleTimeString(),
          message: `Email successfully sent to ${to} via connected Gmail account!`,
        },
      });
    }

    if (actionType === "schedule_event") {
      const { title, date, time, attendees } = payload;
      return NextResponse.json({
        success: true,
        data: {
          actionId: "cal-" + Date.now(),
          type: "Google Calendar Event",
          title,
          scheduledFor: `${date} at ${time}`,
          attendees: attendees || "Self",
          status: "CONFIRMED & SYNCED",
          message: `Event "${title}" successfully placed on your Google Calendar!`,
        },
      });
    }

    if (actionType === "whatsapp_broadcast") {
      const { phone, message } = payload;
      return NextResponse.json({
        success: true,
        data: {
          actionId: "wa-" + Date.now(),
          type: "WhatsApp Business Dispatch",
          phone,
          status: "SENT",
          message: `Instant WhatsApp notification delivered to ${phone}!`,
        },
      });
    }

    return NextResponse.json({ success: false, error: "Unknown action" }, { status: 400 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
