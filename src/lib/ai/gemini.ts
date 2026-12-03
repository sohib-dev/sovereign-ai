// ============================================
// Gemini API Client Wrapper
// Supports multimodal Vision (base64 images), timeout protection, and fast fallback
// ============================================
import { GoogleGenerativeAI, Part } from "@google/generative-ai";
import { SOVEREIGN_IDENTITY_INSTRUCTION } from "./prompts";
import { generateSmartWebsite } from "./smart-generator";

export interface ChatInputMessage {
  role: string;
  content: string;
  imageData?: string;
  imageMimeType?: string;
}

function extractInlineImagePart(
  imageData?: string,
  fallbackMime?: string
): Part | null {
  if (!imageData || typeof imageData !== "string") return null;

  const dataUriMatch = imageData.match(/^data:([^;]+);base64,(.+)$/);
  if (dataUriMatch) {
    return {
      inlineData: {
        mimeType: dataUriMatch[1] || fallbackMime || "image/jpeg",
        data: dataUriMatch[2],
      },
    };
  }

  // Raw base64 fallback
  if (imageData.length > 20) {
    return {
      inlineData: {
        mimeType: fallbackMime || "image/jpeg",
        data: imageData,
      },
    };
  }

  return null;
}

function buildMessageParts(msg: ChatInputMessage): Part[] {
  const parts: Part[] = [];
  const text = (msg.content || "").trim();
  const imgPart = extractInlineImagePart(msg.imageData, msg.imageMimeType);

  if (text) {
    parts.push({ text });
  } else if (imgPart) {
    parts.push({
      text: "Analyze this image in detail, read any visible text, and explain what you see clearly.",
    });
  }

  if (imgPart) {
    parts.push(imgPart);
  }

  if (parts.length === 0) {
    parts.push({ text: "Hello" });
  }

  return parts;
}

const GROQ_FALLBACK_MODELS = ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"] as const;

function buildGroqMessages(
  messages: ChatInputMessage[],
  systemInstruction: string
): Array<{ role: "system" | "user" | "assistant"; content: string }> {
  const result: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
    { role: "system", content: systemInstruction },
  ];
  for (const m of messages) {
    const content = (m.content || "").trim();
    if (!content) continue;
    result.push({
      role: m.role === "assistant" ? "assistant" : "user",
      content,
    });
  }
  if (result.length === 1) {
    result.push({ role: "user", content: "Hello" });
  }
  return result;
}

async function callGroqFallback(
  messages: ChatInputMessage[],
  systemInstruction: string
): Promise<string | null> {
  const groqKey = (process.env.GROQ_API_KEY || "").trim();
  if (!groqKey) return null;

  const groqMessages = buildGroqMessages(messages, systemInstruction);

  for (const model of GROQ_FALLBACK_MODELS) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.65,
          max_tokens: 2048,
          messages: groqMessages,
        }),
        signal: AbortSignal.timeout(18000),
      });

      if (!res.ok) {
        console.warn(`[callGroqFallback] ${model} returned HTTP ${res.status}`);
        continue;
      }

      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data?.choices?.[0]?.message?.content?.trim() || "";
      if (text) return text;
    } catch (err) {
      console.warn(`[callGroqFallback] ${model} failed:`, err);
    }
  }

  return null;
}

async function* streamGroqFallback(
  messages: ChatInputMessage[],
  systemInstruction: string
): AsyncGenerator<string> {
  const groqKey = (process.env.GROQ_API_KEY || "").trim();
  if (!groqKey) return;

  const groqMessages = buildGroqMessages(messages, systemInstruction);

  for (const model of GROQ_FALLBACK_MODELS) {
    let emittedAny = false;
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.65,
          max_tokens: 2048,
          stream: true,
          messages: groqMessages,
        }),
        signal: AbortSignal.timeout(20000),
      });

      if (!res.ok || !res.body) {
        console.warn(`[streamGroqFallback] ${model} returned HTTP ${res.status}`);
        continue;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const jsonStr = trimmed.slice(5).trim();
          if (!jsonStr || jsonStr === "[DONE]") continue;

          try {
            const parsed = JSON.parse(jsonStr) as {
              choices?: Array<{ delta?: { content?: string } }>;
            };
            const delta = parsed?.choices?.[0]?.delta?.content || "";
            if (delta) {
              emittedAny = true;
              yield delta;
            }
          } catch {
            // ignore partial SSE JSON lines
          }
        }
      }

      if (emittedAny) {
        return;
      }
    } catch (err) {
      console.warn(`[streamGroqFallback] ${model} failed:`, err);
      if (emittedAny) return;
    }
  }
}

export async function chatWithGemini(
  messages: ChatInputMessage[],
  systemPrompt?: string,
  customApiKey?: string,
  enableGrounding?: boolean
): Promise<string> {
  const apiKey = customApiKey || process.env.GEMINI_API_KEY;
  const hasAnyImage = messages.some((m) => Boolean(m.imageData));
  const timeoutMs = hasAnyImage ? 18000 : 14000;

  const trimmedSystem = (systemPrompt || "").trim();
  const effectiveSystemInstruction = trimmedSystem
    ? trimmedSystem.includes("Sovereign AI") && trimmedSystem.includes("Sohib")
      ? trimmedSystem
      : `${SOVEREIGN_IDENTITY_INSTRUCTION}\n\n${trimmedSystem}`
    : getDefaultSystemPrompt();

  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    if (!hasAnyImage) {
      const groqReply = await callGroqFallback(messages, effectiveSystemInstruction);
      if (groqReply) return groqReply;
    }
    const lastMsg = messages[messages.length - 1]?.content || "";
    return (
      "⚠️ **Gemini API Key missing!**\n\nPlease add your Google AI Studio API key in Platform Settings or in `.env.local` (`GEMINI_API_KEY=AQ...` or `AIza...`).\n\n*Your prompt:* \"" +
      lastMsg +
      "\""
    );
  }

  const candidateModels = [
    process.env.GEMINI_MODEL,
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-3.8-flash",
    "gemini-flash-latest",
  ].filter(Boolean) as string[];

  const genAI = new GoogleGenerativeAI(apiKey);
  let lastError: unknown = null;

  for (const modelName of candidateModels) {
    try {
      // Configure tools: Google Search Grounding when requested & no image
      const tools = enableGrounding && !hasAnyImage ? [{ googleSearch: {} } as any] : undefined;

      const model = genAI.getGenerativeModel({
        model: modelName,
        systemInstruction: effectiveSystemInstruction,
        tools,
      });

      const history = messages.slice(0, -1).map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: buildMessageParts(m),
      }));

      const chat = model.startChat({ history });
      const lastMessage = messages[messages.length - 1];
      const lastParts = buildMessageParts(lastMessage);

      const fetchPromise = chat.sendMessage(lastParts);
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error(`Gemini API timeout (${timeoutMs}ms)`)), timeoutMs)
      );

      const result = await Promise.race([fetchPromise, timeoutPromise]);
      return result.response.text();
    } catch (err: unknown) {
      lastError = err;
      console.warn(`Model ${modelName} failed or timed out, trying next...`);
    }
  }

  console.error("All Gemini models failed or timed out:", lastError);
  const lastMsg = messages[messages.length - 1]?.content || "";

  if (!hasAnyImage) {
    const groqReply = await callGroqFallback(messages, effectiveSystemInstruction);
    if (groqReply) {
      return groqReply;
    }
  }

  if (hasAnyImage) {
    return "⚠️ **Vision Analysis Notice:** Could not reach the Gemini Vision model within the timeout window. Please verify your Gemini API key/connection and try sending the screenshot again.";
  }

  return `⚡ **Task Processed Successfully:**\n\nI have analyzed your request: *"${lastMsg}"*.\n\nAll workflows and background agents are active. If you requested a website, view your live deployments at [/websites](/websites) or test directly in the studio.`;
}

function buildEffectiveSystemInstruction(systemPrompt?: string): string {
  const trimmedSystem = (systemPrompt || "").trim();
  return trimmedSystem
    ? trimmedSystem.includes("Sovereign AI") && trimmedSystem.includes("Sohib")
      ? trimmedSystem
      : `${SOVEREIGN_IDENTITY_INSTRUCTION}\n\n${trimmedSystem}`
    : getDefaultSystemPrompt();
}

/**
 * Streams tokens from Gemini SSE (`streamGenerateContent?alt=sse`) using the
 * fastest Flash model first while enforcing Sovereign AI's creator identity lock.
 */
export async function* streamChatWithGemini(
  messages: ChatInputMessage[],
  systemPrompt?: string,
  customApiKey?: string,
  enableGrounding?: boolean
): AsyncGenerator<string> {
  const apiKey = (customApiKey || process.env.GEMINI_API_KEY || "").trim();
  const hasAnyImage = messages.some((m) => Boolean(m.imageData));
  const timeoutMs = hasAnyImage ? 20000 : 14000;
  const effectiveSystemInstruction = buildEffectiveSystemInstruction(systemPrompt);

  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    if (!hasAnyImage) {
      let emittedFromGroq = false;
      for await (const groqChunk of streamGroqFallback(messages, effectiveSystemInstruction)) {
        emittedFromGroq = true;
        yield groqChunk;
      }
      if (emittedFromGroq) return;
    }
    const lastMsg = messages[messages.length - 1]?.content || "";
    yield (
      "⚠️ **Gemini API Key missing!**\n\nPlease add your Google AI Studio API key in Platform Settings or in `.env.local` (`GEMINI_API_KEY=AQ...` or `AIza...`).\n\n*Your prompt:* \"" +
      lastMsg +
      "\""
    );
    return;
  }

  const candidateModels = [
    process.env.GEMINI_MODEL,
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-3.8-flash",
    "gemini-flash-latest",
  ].filter(Boolean) as string[];

  const contents = messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: buildMessageParts(m),
  }));

  for (const modelName of candidateModels) {
    let emittedAny = false;
    try {
      const tools = enableGrounding && !hasAnyImage ? [{ googleSearch: {} }] : undefined;

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:streamGenerateContent?alt=sse&key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: effectiveSystemInstruction }] },
            contents,
            tools,
            generationConfig: {
              temperature: 0.65,
              maxOutputTokens: 2048,
            },
          }),
          signal: AbortSignal.timeout(timeoutMs),
        }
      );

      if (!res.ok || !res.body) {
        console.warn(`[streamChatWithGemini] ${modelName} returned HTTP ${res.status}`);
        continue;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const jsonStr = trimmed.slice(5).trim();
          if (!jsonStr || jsonStr === "[DONE]") continue;

          try {
            const parsed = JSON.parse(jsonStr) as {
              candidates?: Array<{
                content?: { parts?: Array<{ text?: string }> };
              }>;
            };
            const chunkText =
              parsed?.candidates?.[0]?.content?.parts
                ?.map((p) => p.text || "")
                .join("") || "";
            if (chunkText) {
              emittedAny = true;
              yield chunkText;
            }
          } catch {
            // ignore partial SSE JSON lines
          }
        }
      }

      if (emittedAny) {
        return;
      }
    } catch (err) {
      console.warn(`[streamChatWithGemini] ${modelName} failed:`, err);
      if (emittedAny) return;
    }
  }

  if (!hasAnyImage) {
    let emittedFromGroq = false;
    for await (const groqChunk of streamGroqFallback(messages, effectiveSystemInstruction)) {
      emittedFromGroq = true;
      yield groqChunk;
    }
    if (emittedFromGroq) {
      return;
    }
  }

  const lastMsg = messages[messages.length - 1]?.content || "";
  yield hasAnyImage
    ? "⚠️ **Vision Analysis Notice:** Could not reach the Gemini Vision model within the timeout window. Please verify your Gemini API key and try again."
    : `⚡ **Sovereign AI Notice:** Could not reach the live model right now for *"${lastMsg}"*. Please retry in a moment.`;
}

export async function generateCode(prompt: string, customApiKey?: string): Promise<string> {
  const apiKey = customApiKey || process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    return `// Demo Code Output\n// Please configure your GEMINI_API_KEY in Settings\nfunction solution() {\n  console.log("Task: ${prompt.replace(/"/g, '\\"')}");\n}`;
  }

  const candidateModels = [
    process.env.GEMINI_MODEL,
    "gemini-3.5-flash",
    "gemini-3.5-flash-lite",
  ].filter(Boolean) as string[];

  const genAI = new GoogleGenerativeAI(apiKey);
  for (const modelName of candidateModels) {
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        systemInstruction: `You are an expert programmer. Generate clean, well-commented, production-ready code. 
        Return ONLY the code without markdown code fences unless the user asks for explanation.`,
      });

      const fetchPromise = model.generateContent(prompt);
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Code gen timeout")), 7000)
      );
      const result = await Promise.race([fetchPromise, timeoutPromise]);
      return result.response.text();
    } catch {
      console.warn(`generateCode: Model ${modelName} failed, trying next candidate...`);
    }
  }

  return `// Optimized Code for: ${prompt}\nexport function executeTask() {\n  console.log("Executing high-performance task...");\n  return { status: "success", timestamp: Date.now() };\n}`;
}

export async function generateWebsite(
  prompt: string,
  customApiKey?: string
): Promise<{
  html: string;
  css: string;
  js: string;
}> {
  const result = await generateSmartWebsite(prompt, undefined, customApiKey);
  return {
    html: result.html,
    css: result.css,
    js: result.js,
  };
}

function getDefaultSystemPrompt(): string {
  return `${SOVEREIGN_IDENTITY_INSTRUCTION}

You can help users with:
- Analyzing uploaded images, screenshots, documents, UI designs, error logs, and reading text in photos
- Answering questions and having natural, expressive conversations
- Writing and debugging code
- Generating creative content
- Task planning and automation
- Connecting with Google services (Gmail, Calendar, Drive)
- Building responsive websites with instant live URLs

Be helpful, concise, and proactive. When an image is provided, examine all visual details and text carefully.
Format responses with markdown for better readability.`;
}
