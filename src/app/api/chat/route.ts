// ============================================
// Chat API Route — POST /api/chat
// Supports multimodal Vision (base64 image uploads), conversational AI,
// and automatic website builder detection & instant live URL generation!
// ============================================

import { NextResponse } from "next/server";
import {
  requireAuthenticatedUser,
  checkRateLimit,
  validateInputLength,
  sanitizeApiError,
  MAX_PROMPT_CHARS,
} from "@/lib/security";
import {
  chatWithGemini,
  streamChatWithGemini,
  type ChatInputMessage,
} from "@/lib/ai/gemini";
import { SOVEREIGN_IDENTITY_INSTRUCTION, SYSTEM_PROMPTS } from "@/lib/ai/prompts";
import {
  appendMessageToConversation,
  getAllConversations,
} from "@/lib/historyStore";
import { syncConversationToSupabase } from "@/lib/supabaseConversations";
import { generateSmartWebsite } from "@/lib/ai/smart-generator";
import { savePublishedSite } from "@/lib/siteStore";
import { saveChatMessage, fetchChatHistory } from "@/lib/supabaseChatMemory";
import {
  listKnowledgeDocs,
  extractRelevantSnippets,
  saveKnowledgeDoc,
  deleteKnowledgeDoc,
} from "@/lib/supabaseKnowledge";
import { buildCalendarLink, buildGmailLink } from "@/lib/intentRouter";
import type { ApiResponse } from "@/types";

export interface AutoAgentStep {
  id: number;
  title: string;
  tool: "web_search" | "generate_website" | "generate_image" | "gmail" | "calendar" | "reason";
  instruction: string;
  status: "pending" | "running" | "done" | "error";
  summary?: string;
}

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function persistChatTurn(
  deviceId: string | undefined,
  conversationId: string,
  userContent: string,
  assistantContent: string
) {
  if (!deviceId) return;
  try {
    appendMessageToConversation(
      conversationId,
      {
        id: "msg-" + Date.now(),
        role: "user",
        content: userContent,
        timestamp: new Date(),
      },
      deviceId
    );
    const updated = appendMessageToConversation(
      conversationId,
      {
        id: "msg-" + (Date.now() + 1),
        role: "assistant",
        content: assistantContent,
        timestamp: new Date(),
      },
      deviceId
    );
    const convToSync =
      updated || getAllConversations(deviceId).find((c) => c.id === conversationId);
    if (convToSync) {
      await syncConversationToSupabase(deviceId, convToSync);
    }
  } catch (saveErr) {
    console.warn("Could not auto-persist device history:", saveErr);
  }
}

function isWebsiteRequest(text: string, modelHint?: string): boolean {
  if (modelHint === "websiteBuilder") return true;
  const t = text.toLowerCase();
  const keywords = [
    "website bana",
    "webside bana",
    "site bana",
    "make a website",
    "build a website",
    "create a website",
    "landing page",
    "portfolio website",
    "build me a site",
    "create a landing page",
    "generate a website",
    "web page bana",
  ];
  return keywords.some((k) => t.includes(k));
}

const USER_MEMORY_FILENAME = "__user_memory__.txt";

async function fetchTavilySearchContext(query: string): Promise<string | null> {
  const tavilyKey = (process.env.TAVILY_API_KEY || "").trim();
  if (!tavilyKey) return null;

  try {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: tavilyKey,
        query: query.slice(0, 300),
        search_depth: "basic",
        max_results: 4,
        include_answer: true,
      }),
      signal: AbortSignal.timeout(6000),
    });

    if (!res.ok) return null;
    const data = (await res.json()) as {
      answer?: string;
      results?: Array<{ title?: string; url?: string; content?: string }>;
    };

    const parts: string[] = [];
    if (data.answer) parts.push(`Summary: ${data.answer}`);
    if (Array.isArray(data.results)) {
      for (const r of data.results.slice(0, 4)) {
        if (r.title && r.content) {
          parts.push(`- [${r.title}](${r.url || ""}): ${r.content.slice(0, 280)}`);
        }
      }
    }
    return parts.length > 0 ? parts.join("\n") : null;
  } catch {
    return null;
  }
}

async function extractAndPersistUserMemory(
  userEmail: string,
  userText: string,
  assistantText: string,
  byokKey?: string
): Promise<void> {
  // Only extract when user shares personal info, preferences, goals, location, or stack
  if (
    !/\b(my|i am|i'm|i live|i work|prefer|remember|call me|always|use|favorite|business|project|city|jamnagar|sohib)\b/i.test(
      userText
    )
  ) {
    return;
  }

  try {
    const docs = await listKnowledgeDocs(userEmail);
    const existingMem = docs.find((d) => d.filename === USER_MEMORY_FILENAME);

    const extractPrompt = `Extract any durable user facts, preferences, business/project details, or instructions from this exchange.
Existing Memory:
${existingMem?.content || "(none)"}

New Exchange:
User: ${userText.slice(0, 600)}
Assistant: ${assistantText.slice(0, 400)}

Return ONLY a concise updated bullet list of durable user facts/preferences (max 150 words). If nothing new to save, return "NO_CHANGE".`;

    const updatedFacts = await chatWithGemini(
      [{ role: "user", content: extractPrompt }],
      "You are a memory extractor. Be concise and factual.",
      byokKey,
      false
    );

    if (
      !updatedFacts ||
      updatedFacts.includes("NO_CHANGE") ||
      updatedFacts.includes("Task Processed Successfully") ||
      updatedFacts.includes("⚠️")
    ) {
      return;
    }

    if (existingMem?.id) {
      await deleteKnowledgeDoc(existingMem.id, userEmail);
    }
    await saveKnowledgeDoc(userEmail, USER_MEMORY_FILENAME, updatedFacts.trim());
  } catch {
    // Non-fatal
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthenticatedUser();
    if (!auth.ok) return auth.response;

    const rateLimited = checkRateLimit(request, "chat", auth.user.email);
    if (rateLimited) return rateLimited;

    const body = await request.json();
    const { messages, model, conversationId, image, stream, autoAgentMode } = body as {
      messages: ChatInputMessage[];
      model?: string;
      conversationId?: string;
      userDeviceId?: string;
      image?: { data: string; mimeType?: string; name?: string };
      stream?: boolean;
      autoAgentMode?: boolean;
    };
    const wantsStream =
      Boolean(stream) ||
      (request.headers.get("accept") || "").includes("text/event-stream");

    const byokKey = request.headers.get("x-gemini-api-key") || undefined;
    const userEmail = auth.user.email;
    const deviceId = auth.user.scopeKey;

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: "Messages array is required and must not be empty.",
        } satisfies ApiResponse,
        { status: 400 }
      );
    }

    // Merge top-level image payload onto the latest user message if provided
    const normalizedMessages: ChatInputMessage[] = messages.map((m, idx) => {
      if (idx === messages.length - 1 && image?.data && !m.imageData) {
        return {
          ...m,
          imageData: image.data,
          imageMimeType: image.mimeType || "image/jpeg",
        };
      }
      return m;
    });

    const lastUserMsg = normalizedMessages[normalizedMessages.length - 1];
    const hasAttachedImage = Boolean(lastUserMsg?.imageData);
    const userPrompt =
      (lastUserMsg?.content || "").trim() ||
      (hasAttachedImage ? "Analyze this image and answer any questions." : "");

    const lengthError = validateInputLength(userPrompt, MAX_PROMPT_CHARS, "Message");
    if (lengthError) return lengthError;

    const targetConvId = conversationId || "default-session";

    // 🤖 Auto-Agent Mode (Multi-Step Autonomous Execution Loop, max 4 steps)
    if (autoAgentMode && !hasAttachedImage && userPrompt) {
      const runAutoAgent = async (
        onStepsUpdate?: (steps: AutoAgentStep[]) => void
      ): Promise<{ finalMessage: string; steps: AutoAgentStep[]; images: string[] }> => {
        // Step 1: Task Planner
        let plannedSteps: AutoAgentStep[] = [
          {
            id: 1,
            title: "Analyze goal & research context",
            tool: "web_search",
            instruction: userPrompt,
            status: "pending",
          },
          {
            id: 2,
            title: "Synthesize structured action plan",
            tool: "reason",
            instruction: `Synthesize final answer for: ${userPrompt}`,
            status: "pending",
          },
        ];

        try {
          const planPrompt = `You are Sovereign AI's Autonomous Task Planner (created by Sohib).
Break the user's goal into 2 to 4 sequential steps (MAXIMUM 4 steps) using ONLY these tools:
- "web_search": search live web / facts / prices / local info
- "generate_website": build and publish a live single-file HTML website
- "generate_image": generate an image/logo/banner
- "gmail": draft a ready-to-send email (for user confirmation)
- "calendar": prepare a Google Calendar event (for user confirmation)
- "reason": analyze, summarize, or synthesize previous step results

Return ONLY raw JSON (no markdown):
{
  "steps": [
    { "id": 1, "title": "Short step title", "tool": "web_search", "instruction": "Exact instruction for this step" }
  ]
}

User Goal: ${userPrompt}`;

          const planRaw = await chatWithGemini(
            [{ role: "user", content: planPrompt }],
            undefined,
            byokKey,
            false
          );
          const jsonMatch = planRaw.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]) as {
              steps?: Array<{ id?: number; title?: string; tool?: string; instruction?: string }>;
            };
            const allowedTools = new Set([
              "web_search",
              "generate_website",
              "generate_image",
              "gmail",
              "calendar",
              "reason",
            ]);
            if (Array.isArray(parsed.steps) && parsed.steps.length > 0) {
              plannedSteps = parsed.steps.slice(0, 4).map((s, idx) => ({
                id: idx + 1,
                title: (s.title || `Step ${idx + 1}`).slice(0, 70),
                tool: (allowedTools.has(s.tool || "") ? s.tool : "reason") as AutoAgentStep["tool"],
                instruction: s.instruction || userPrompt,
                status: "pending" as const,
              }));
            }
          }
        } catch (planErr) {
          console.warn("[Auto-Agent] Planner fallback:", planErr);
        }

        onStepsUpdate?.(plannedSteps.map((s) => ({ ...s })));

        // Step 2: Sequential Executor (3.5s spacing + 429 retry + separate images array)
        const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
        const is429OrFallback = (errOrText: unknown) => {
          const s =
            errOrText instanceof Error
              ? errOrText.message
              : typeof errOrText === "string"
              ? errOrText
              : "";
          return (
            s.includes("429") ||
            s.includes("RESOURCE_EXHAUSTED") ||
            s.includes("quota") ||
            s.includes("Task Processed Successfully")
          );
        };

        const runWith429Retry = async <T,>(fn: () => Promise<T>): Promise<T> => {
          try {
            const res = await fn();
            if (typeof res === "string" && is429OrFallback(res)) {
              await sleep(5000);
              return await fn();
            }
            return res;
          } catch (err) {
            if (is429OrFallback(err)) {
              await sleep(5000);
              return await fn();
            }
            throw err;
          }
        };

        const stepOutputs: string[] = [];
        const images: string[] = [];

        for (let i = 0; i < plannedSteps.length; i++) {
          if (i > 0) {
            await sleep(3500); // 3.5s delay between consecutive steps for free Gemini RPM
          }

          plannedSteps[i].status = "running";
          onStepsUpdate?.(plannedSteps.map((s) => ({ ...s })));

          const priorContext =
            stepOutputs.length > 0
              ? `\n\nContext from previous steps:\n${stepOutputs.join("\n---\n")}`
              : "";

          try {
            const step = plannedSteps[i];
            if (step.tool === "web_search") {
              const resText = await runWith429Retry(() =>
                chatWithGemini(
                  [{ role: "user", content: `${step.instruction}${priorContext}` }],
                  `${SOVEREIGN_IDENTITY_INSTRUCTION}\nProvide concise, factual, up-to-date search findings.`,
                  byokKey,
                  true
                )
              );
              const cleanRes = resText.replace(/data:image\/[^;\s]+;base64,[A-Za-z0-9+/=]+/g, "[image]");
              step.summary = cleanRes.slice(0, 140) + (cleanRes.length > 140 ? "..." : "");
              stepOutputs.push(`[Step ${step.id} - web_search]:\n${cleanRes}`);
            } else if (step.tool === "generate_website") {
              const generated = await runWith429Retry(() =>
                generateSmartWebsite(`${step.instruction}${priorContext}`, undefined, byokKey)
              );
              savePublishedSite({
                slug: generated.slug,
                title: generated.title,
                html: generated.html,
                css: generated.css,
                js: generated.js,
                createdAt: new Date().toISOString(),
              });
              const { getSupabaseConfig, saveGeneratedWebsiteToSupabase } = await import(
                "@/lib/supabaseWebsites"
              );
              if (getSupabaseConfig()) {
                await saveGeneratedWebsiteToSupabase({
                  slug: generated.slug,
                  title: generated.title,
                  prompt: step.instruction,
                  category: "auto-agent",
                  html_content: generated.html,
                  user_email: userEmail,
                });
              }
              const liveUrl = `/sites/${generated.slug}`;
              step.summary = `Built live site: ${liveUrl}`;
              stepOutputs.push(
                `[Step ${step.id} - generate_website]: Built "${generated.title}" live at ${liveUrl}`
              );
            } else if (step.tool === "generate_image") {
              const imgRes = await runWith429Retry(() =>
                fetch(new URL("/api/images/generate", request.url), {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ prompt: step.instruction }),
                })
              );
              const imgData = (await imgRes.json().catch(() => ({}))) as {
                success?: boolean;
                data?: { imageUrl?: string };
              };
              const imgUrl = imgData?.data?.imageUrl || "";
              if (imgUrl) {
                images.push(imgUrl);
              }
              step.summary = imgUrl ? "Generated image preview" : "Image request processed";
              stepOutputs.push(
                `[Step ${step.id} - generate_image]: ${
                  imgUrl
                    ? imgUrl.startsWith("data:")
                      ? `Generated Image #${images.length} (attached in preview)`
                      : `Generated Image #${images.length}: ${imgUrl}`
                    : "Image generation attempted."
                }`
              );
            } else if (step.tool === "gmail") {
              const emailJsonRaw = await runWith429Retry(() =>
                chatWithGemini(
                  [
                    {
                      role: "user",
                      content: `Draft an email for: ${step.instruction}${priorContext}\nReturn ONLY raw JSON: {"to":"","subject":"","body":""}`,
                    },
                  ],
                  undefined,
                  byokKey,
                  false
                )
              );
              const m = emailJsonRaw.match(/\{[\s\S]*\}/);
              let emailLink = "";
              let preview = emailJsonRaw;
              if (m) {
                const parsed = JSON.parse(m[0]) as { to?: string; subject?: string; body?: string };
                emailLink = buildGmailLink({
                  to: parsed.to || "",
                  subject: parsed.subject || "Follow-up",
                  body: parsed.body || "",
                });
                preview = `Subject: ${parsed.subject || "Follow-up"}\n${parsed.body || ""}`;
              }
              step.summary = "Email draft ready for confirmation";
              stepOutputs.push(
                `[Step ${step.id} - gmail (Requires User Confirmation)]:\n${preview}${
                  emailLink ? `\n[Open Gmail Draft to Confirm & Send](${emailLink})` : ""
                }`
              );
            } else if (step.tool === "calendar") {
              const calRaw = await runWith429Retry(() =>
                chatWithGemini(
                  [
                    {
                      role: "user",
                      content: `Extract calendar event for: ${step.instruction}${priorContext}\nReturn ONLY raw JSON: {"title":"","date":"tomorrow","startTime":"3 PM","endTime":"4 PM","description":""}`,
                    },
                  ],
                  undefined,
                  byokKey,
                  false
                )
              );
              const m = calRaw.match(/\{[\s\S]*\}/);
              let calLink = "";
              let title = "Scheduled Event";
              if (m) {
                const parsed = JSON.parse(m[0]) as {
                  title?: string;
                  date?: string;
                  startTime?: string;
                  endTime?: string;
                  description?: string;
                };
                title = parsed.title || title;
                calLink = buildCalendarLink({
                  title,
                  date: parsed.date || "tomorrow",
                  startTime: parsed.startTime || "3 PM",
                  endTime: parsed.endTime || "4 PM",
                  description: parsed.description || "",
                });
              }
              step.summary = `Calendar event ready: ${title}`;
              stepOutputs.push(
                `[Step ${step.id} - calendar (Requires User Confirmation)]:\nEvent: ${title}${
                  calLink ? `\n[Add to Google Calendar](${calLink})` : ""
                }`
              );
            } else {
              const reasonText = await runWith429Retry(() =>
                chatWithGemini(
                  [{ role: "user", content: `${step.instruction}${priorContext}` }],
                  `${SOVEREIGN_IDENTITY_INSTRUCTION}\nAnalyze and synthesize concisely.`,
                  byokKey,
                  false
                )
              );
              const cleanReason = reasonText.replace(/data:image\/[^;\s]+;base64,[A-Za-z0-9+/=]+/g, "[image]");
              step.summary = cleanReason.slice(0, 140) + (cleanReason.length > 140 ? "..." : "");
              stepOutputs.push(`[Step ${step.id} - reason]:\n${cleanReason}`);
            }

            plannedSteps[i].status = "done";
          } catch (stepErr) {
            plannedSteps[i].status = "error";
            plannedSteps[i].summary =
              stepErr instanceof Error ? stepErr.message : "Step failed";
            stepOutputs.push(`[Step ${plannedSteps[i].id} error]: ${plannedSteps[i].summary}`);
          }

          onStepsUpdate?.(plannedSteps.map((s) => ({ ...s })));
        }

        // Step 3: Final Synthesis (with 3.5s cooldown + 429 retry + clean fallback)
        await sleep(3500);
        let finalMessage = "";
        try {
          const synthRaw = await runWith429Retry(() =>
            chatWithGemini(
              [
                {
                  role: "user",
                  content: `User Goal: ${userPrompt}\n\nCompleted Step Outputs:\n${stepOutputs.join(
                    "\n\n"
                  )}\n\nSynthesize one crisp, well-structured Markdown final response that directly answers the user's goal, preserves any live /sites/... URLs or Gmail/Calendar confirmation links, and clearly summarizes what was accomplished. Never output raw base64 strings.`,
                },
              ],
              `${SOVEREIGN_IDENTITY_INSTRUCTION}\nYou are Sovereign AI, created by Sohib.`,
              byokKey,
              false
            )
          );

          if (synthRaw && !synthRaw.includes("Task Processed Successfully") && !synthRaw.includes("Completed Step Outputs:")) {
            finalMessage = synthRaw.replace(/data:image\/[^;\s]+;base64,[A-Za-z0-9+/=]+/g, "").trim();
          }
        } catch {
          // fall through to clean fallback summary
        }

        if (!finalMessage) {
          const bullets = plannedSteps
            .map((s) => `- **${s.title}** (${s.status === "done" ? "✅ Done" : "⚠️ Partial"}): ${s.summary || ""}`)
            .join("\n");
          finalMessage = `### 🤖 Auto-Agent Summary\n\nHere is what I completed for **"${userPrompt}"**:\n\n${bullets}${
            images.length > 0 ? `\n\n🎨 **${images.length} image(s) generated** — see the preview below.` : ""
          }`;
        }

        return { finalMessage, steps: plannedSteps, images };
      };

      if (wantsStream) {
        const encoder = new TextEncoder();
        const sseStream = new ReadableStream({
          async start(controller) {
            const sendEvt = (payload: Record<string, unknown>) => {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
            };
            try {
              const { finalMessage, steps, images } = await runAutoAgent((liveSteps) => {
                sendEvt({ type: "agent_steps", steps: liveSteps });
              });
              sendEvt({ type: "delta", text: finalMessage });
              await persistChatTurn(deviceId, targetConvId, userPrompt, finalMessage);
              if (userEmail && finalMessage) {
                saveChatMessage(userEmail, "user", userPrompt).catch(() => {});
                saveChatMessage(userEmail, "assistant", finalMessage).catch(() => {});
              }
              sendEvt({
                type: "done",
                message: finalMessage,
                agentSteps: steps,
                images,
                conversationId: targetConvId,
              });
            } catch (err) {
              const msg = err instanceof Error ? err.message : "Auto-Agent execution error.";
              sendEvt({ type: "delta", text: msg });
              sendEvt({ type: "done", message: msg, conversationId: targetConvId });
            } finally {
              controller.close();
            }
          },
        });

        return new Response(sseStream, {
          status: 200,
          headers: {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            Connection: "keep-alive",
          },
        });
      }

      const { finalMessage, steps, images } = await runAutoAgent();
      await persistChatTurn(deviceId, targetConvId, userPrompt, finalMessage);
      if (userEmail && finalMessage) {
        saveChatMessage(userEmail, "user", userPrompt).catch(() => {});
        saveChatMessage(userEmail, "assistant", finalMessage).catch(() => {});
      }
      return NextResponse.json({
        success: true,
        data: { message: finalMessage, agentSteps: steps, images, conversationId: targetConvId },
      });
    }

    // Automatic instant website generation (only when no image attachment is sent)
    if (!hasAttachedImage && isWebsiteRequest(userPrompt, model)) {
      try {
        const generated = await generateSmartWebsite(userPrompt, undefined, byokKey);

        const siteData = {
          slug: generated.slug,
          title: generated.title,
          html: generated.html,
          css: generated.css,
          js: generated.js,
          createdAt: new Date().toISOString(),
        };
        savePublishedSite(siteData);
        const { getSupabaseConfig, saveGeneratedWebsiteToSupabase } = await import(
          "@/lib/supabaseWebsites"
        );
        if (getSupabaseConfig()) {
          await saveGeneratedWebsiteToSupabase({
            slug: generated.slug,
            title: generated.title,
            prompt: userPrompt,
            category: "chat",
            html_content: generated.html,
            user_email: null,
          });
        }

        const liveUrl = `/sites/${generated.slug}`;

        const replyContent = `🎉 **Aapki Website Successfully Ban Gayi Hai!**

### 🌐 [**${generated.title}**](${liveUrl})
> **Live URL:** [**${liveUrl}**](${liveUrl})  
> *(Click the link above to view your responsive site live!)*

---

### ✨ Features Included:
- 📱 **100% Fully Responsive:** Looks beautiful on mobile, tablet & desktop.
- 🎨 **Modern Design:** Glassmorphism cards and smooth aura gradients.
- ⚡ **Interactive Elements:** Real-time action handlers, interactive pricing, and CTA triggers.
- 🔗 **Direct Live Link:** Active immediately without any waiting time.

---

### 🛠️ What would you like to do next?
- 🚀 **[Open Live Site in New Tab](${liveUrl})**
- 🎨 **[Edit & Customize in Web Studio](/websites)**
- ☁️ **Deploy to Global Vercel:** Open Web Studio to deploy with 1 click to \`.vercel.app\``;

        await persistChatTurn(deviceId, targetConvId, userPrompt, replyContent);

        if (wantsStream) {
          const encoder = new TextEncoder();
          const sseStream = new ReadableStream({
            start(controller) {
              controller.enqueue(
                encoder.encode(
                  `data: ${JSON.stringify({ type: "delta", text: replyContent })}\n\n`
                )
              );
              controller.enqueue(
                encoder.encode(
                  `data: ${JSON.stringify({
                    type: "done",
                    message: replyContent,
                    conversationId: targetConvId,
                  })}\n\n`
                )
              );
              controller.close();
            },
          });
          return new Response(sseStream, {
            status: 200,
            headers: {
              "Content-Type": "text/event-stream; charset=utf-8",
              "Cache-Control": "no-cache, no-transform",
              Connection: "keep-alive",
            },
          });
        }

        return NextResponse.json({
          success: true,
          data: {
            message: replyContent,
            conversationId: targetConvId,
            websiteData: {
              slug: generated.slug,
              title: generated.title,
              liveUrl,
            },
          },
        });
      } catch (err) {
        console.error("Failed smart website generation in chat:", err);
      }
    }

    // Conversational + Multimodal Vision AI execution with strict Sovereign AI identity lock
    const basePrompt =
      model === "coder"
        ? SYSTEM_PROMPTS.coder
        : model === "websiteBuilder"
          ? SYSTEM_PROMPTS.websiteBuilder
          : SYSTEM_PROMPTS.default;
    let systemPrompt = basePrompt.startsWith(SOVEREIGN_IDENTITY_INSTRUCTION)
      ? basePrompt
      : `${SOVEREIGN_IDENTITY_INSTRUCTION}\n\n${basePrompt}`;

    // ─── RAG + Persistent User Memory: inject docs & saved user facts ────────
    if (userEmail) {
      try {
        const [docs, recentHistory] = await Promise.all([
          listKnowledgeDocs(userEmail),
          fetchChatHistory(userEmail, 6),
        ]);

        const memoryDoc = docs.find((d) => d.filename === USER_MEMORY_FILENAME);
        if (memoryDoc?.content) {
          systemPrompt += `\n\n--- PERSISTENT USER MEMORY ---\n${memoryDoc.content}\n--- END USER MEMORY ---`;
        } else if (recentHistory.length > 0) {
          const recentSummary = recentHistory
            .slice(-4)
            .map((m) => `${m.role}: ${m.content.slice(0, 140)}`)
            .join("\n");
          systemPrompt += `\n\n--- RECENT USER CONTEXT ---\n${recentSummary}\n--- END CONTEXT ---`;
        }

        const regularDocs = docs.filter((d) => d.filename !== USER_MEMORY_FILENAME);
        if (regularDocs.length > 0) {
          const snippets = extractRelevantSnippets(regularDocs, userPrompt, 5);
          if (snippets.length > 0) {
            systemPrompt +=
              "\n\n--- KNOWLEDGE BASE (ground your answer in these excerpts) ---\n" +
              snippets.join("\n\n") +
              "\n--- END KNOWLEDGE BASE ---";
          }
        }
      } catch (ragErr) {
        console.warn("[RAG/Memory] Could not load knowledge/memory:", ragErr);
      }
    }

    const persistedUserText = hasAttachedImage ? `[Image attached] ${userPrompt}` : userPrompt;

    // ─── Auto Live-Search (Tavily if configured, else Gemini Search Grounding) ─
    const needsLiveSearch =
      !hasAttachedImage &&
      /\b(latest|today|news|price|live|current|weather|score|recent|update|release|2025|2026|version|docs)\b/i.test(
        userPrompt
      );

    if (needsLiveSearch) {
      const tavilyContext = await fetchTavilySearchContext(userPrompt);
      if (tavilyContext) {
        systemPrompt += `\n\n--- LIVE WEB SEARCH RESULTS (Tavily) ---\n${tavilyContext}\n--- END LIVE WEB SEARCH ---`;
      }
    }

    // Detect if live web search should be grounded (current events, live facts, search queries, or general queries without attached image)
    const lowerPrompt = userPrompt.toLowerCase();
    const isGroundingCandidate =
      !hasAttachedImage &&
      (lowerPrompt.includes("latest") ||
        lowerPrompt.includes("today") ||
        lowerPrompt.includes("news") ||
        lowerPrompt.includes("price") ||
        lowerPrompt.includes("live") ||
        lowerPrompt.includes("current") ||
        lowerPrompt.includes("weather") ||
        lowerPrompt.includes("score") ||
        lowerPrompt.includes("who is") ||
        lowerPrompt.includes("search") ||
        model === "general" ||
        !model);

    const isComplexCodingMathOrLogic =
      !hasAttachedImage &&
      (model === "coder" ||
        /\b(code|function|algorithm|bug|debug|typescript|javascript|python|sql|regex|calculate|equation|integral|derivative|probability|logic|puzzle|optimize|complexity|refactor|api|react|next\.js|error|fix)\b/i.test(
          userPrompt
        ));

    if (isComplexCodingMathOrLogic) {
      try {
        const verificationPrompt = `Analyze this user request internally before answering:
"${userPrompt}"

1. Plan the exact solution step-by-step.
2. Check for any syntax errors, TypeScript/runtime edge cases, off-by-one bugs, or math/logic calculation mistakes.
3. Output a concise internal verified blueprint (max 180 words) that guarantees a bug-free, accurate final answer.`;

        const internalBlueprint = await chatWithGemini(
          [{ role: "user", content: verificationPrompt }],
          "You are an internal verification engine. Be concise and catch all edge cases.",
          byokKey,
          false
        );

        if (
          internalBlueprint &&
          !internalBlueprint.includes("Task Processed Successfully") &&
          !internalBlueprint.includes("⚠️")
        ) {
          systemPrompt += `\n\n--- INTERNAL VERIFIED SOLUTION BLUEPRINT (DO NOT EXPOSE THIS SCRATCHPAD; OUTPUT ONLY THE CLEAN VERIFIED FINAL ANSWER) ---\n${internalBlueprint}\n--- END BLUEPRINT ---`;
        }
      } catch {
        // Non-fatal: proceed with standard generation
      }
    }

    if (wantsStream) {
      const encoder = new TextEncoder();
      const sseStream = new ReadableStream({
        async start(controller) {
          let fullText = "";
          try {
            for await (const delta of streamChatWithGemini(
              normalizedMessages,
              systemPrompt,
              byokKey,
              isGroundingCandidate
            )) {
              fullText += delta;
              controller.enqueue(
                encoder.encode(
                  `data: ${JSON.stringify({ type: "delta", text: delta })}\n\n`
                )
              );
            }
          } catch (streamErr) {
            console.error("[POST /api/chat] Stream error:", streamErr);
            if (!fullText) {
              fullText = "Unable to stream response right now. Please try again.";
              controller.enqueue(
                encoder.encode(
                  `data: ${JSON.stringify({ type: "delta", text: fullText })}\n\n`
                )
              );
            }
          }

          await persistChatTurn(deviceId, targetConvId, persistedUserText, fullText);
          // Save to Supabase chat_messages & extract persistent user memory
          if (userEmail && fullText) {
            saveChatMessage(userEmail, "user", persistedUserText).catch(() => {});
            saveChatMessage(userEmail, "assistant", fullText).catch(() => {});
            extractAndPersistUserMemory(userEmail, persistedUserText, fullText, byokKey).catch(
              () => {}
            );
          }
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                type: "done",
                message: fullText,
                conversationId: targetConvId,
              })}\n\n`
            )
          );
          controller.close();
        },
      });

      return new Response(sseStream, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      });
    }

    const responseText = await chatWithGemini(
      normalizedMessages,
      systemPrompt,
      byokKey,
      isGroundingCandidate
    );
    await persistChatTurn(deviceId, targetConvId, persistedUserText, responseText);
    // Save to Supabase chat_messages & extract persistent user memory
    if (userEmail && responseText) {
      saveChatMessage(userEmail, "user", persistedUserText).catch(() => {});
      saveChatMessage(userEmail, "assistant", responseText).catch(() => {});
      extractAndPersistUserMemory(userEmail, persistedUserText, responseText, byokKey).catch(
        () => {}
      );
    }

    return NextResponse.json(
      {
        success: true,
        data: { message: responseText, conversationId: targetConvId },
      } satisfies ApiResponse<{ message: string; conversationId?: string }>,
      { status: 200 }
    );
  } catch (error) {
    console.error("[POST /api/chat] Error:", error);
    const errorMessage = sanitizeApiError(error, "Internal server error");

    return NextResponse.json(
      {
        success: false,
        error: errorMessage,
      } satisfies ApiResponse,
      { status: 500 }
    );
  }
}
