// GET    /api/knowledge  — list docs for signed-in user
// POST   /api/knowledge  — save a new document (text already extracted client-side)
// DELETE /api/knowledge?id=<id> — delete a doc by id
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  listKnowledgeDocs,
  saveKnowledgeDoc,
  deleteKnowledgeDoc,
} from "@/lib/supabaseKnowledge";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ docs: [], warning: "Not signed in." });
    }
    const docs = await listKnowledgeDocs(session.user.email);
    return NextResponse.json({ docs });
  } catch (err) {
    console.error("[GET /api/knowledge]", err);
    return NextResponse.json({ docs: [], warning: "Failed to load docs." });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ success: false, error: "Not signed in." }, { status: 401 });
    }

    const body = (await req.json()) as { filename?: string; content?: string };
    if (!body.content?.trim()) {
      return NextResponse.json({ success: false, error: "content is required." }, { status: 400 });
    }

    const doc = await saveKnowledgeDoc(
      session.user.email,
      body.filename || "document.txt",
      body.content
    );

    if (!doc) {
      return NextResponse.json({ success: false, error: "Failed to save document." }, { status: 500 });
    }

    return NextResponse.json({ success: true, doc });
  } catch (err) {
    console.error("[POST /api/knowledge]", err);
    return NextResponse.json({ success: false, error: "Failed to save document." }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ success: false, error: "Not signed in." }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id") || "";
    if (!id) {
      return NextResponse.json({ success: false, error: "id is required." }, { status: 400 });
    }

    const ok = await deleteKnowledgeDoc(id, session.user.email);
    return NextResponse.json({ success: ok });
  } catch (err) {
    console.error("[DELETE /api/knowledge]", err);
    return NextResponse.json({ success: false, error: "Failed to delete document." }, { status: 500 });
  }
}
