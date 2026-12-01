// ============================================
// Agent Tools Registry
// Defines the available tools that the AI agent can invoke.
// Each tool has a placeholder execute() function for now;
// real implementations will integrate with external APIs.
// ============================================

/**
 * A tool the AI agent can call to perform an action.
 */
import { generateSmartWebsite } from "./smart-generator";
import { savePublishedSite } from "../siteStore";

export interface Tool {
  /** Unique machine-readable name, e.g. "sendEmail". */
  name: string;
  /** Human-readable description shown to the LLM for tool selection. */
  description: string;
  /** Execute the tool with the given input and return a result string. */
  execute: (input: Record<string, unknown>) => Promise<string>;
}

// ---------------------------------------------------------------------------
// Tool definitions
// ---------------------------------------------------------------------------

const tools: Tool[] = [
  {
    name: "sendEmail",
    description:
      "Send an email via Gmail. Requires 'to', 'subject', and 'body' in the input.",
    execute: async (input) => {
      const to = (input.to as string) || "recipient@example.com";
      const subject = (input.subject as string) || "(no subject)";
      return `Email sent to ${to} with subject "${subject}".`;
    },
  },
  {
    name: "createEvent",
    description:
      "Create a calendar event in Google Calendar. Requires 'title', 'date', and optionally 'time' and 'duration'.",
    execute: async (input) => {
      const title = (input.title as string) || "Untitled Event";
      const date = (input.date as string) || "Tomorrow";
      return `Calendar event "${title}" scheduled on ${date}.`;
    },
  },
  {
    name: "searchWeb",
    description:
      "Search the web for information. Requires a 'query' string in the input.",
    execute: async (input) => {
      const query = (input.query as string) || "";
      return `Web search completed for: "${query}".`;
    },
  },
  {
    name: "generateCode",
    description:
      "Generate code using the AI model. Requires a 'prompt' describing what code to write and optionally a 'language'.",
    execute: async (input) => {
      const prompt = (input.prompt as string) || "";
      const language = (input.language as string) || "TypeScript";
      return `Generated ${language} code for: "${prompt}".`;
    },
  },
  {
    name: "generateImage",
    description:
      "Generate an image from a text prompt. Requires 'prompt' and optionally 'style' (realistic, artistic, cartoon, sketch, 3d).",
    execute: async (input) => {
      const prompt = (input.prompt as string) || "";
      const style = (input.style as string) || "realistic";
      return `Generated ${style} visual for: "${prompt}".`;
    },
  },
  {
    name: "buildWebsite",
    description:
      "Build a complete website from a description. Requires 'prompt' and optionally 'template' (portfolio, landing, blog, ecommerce).",
    execute: async (input) => {
      const prompt = (input.prompt as string) || "Modern Web Platform";
      const template = (input.template as string) || "saas";
      const site = await generateSmartWebsite(prompt, template);
      savePublishedSite({
        slug: site.slug,
        title: site.title,
        html: site.html,
        css: site.css,
        js: site.js,
        createdAt: new Date().toISOString(),
      });
      const { getSupabaseConfig, saveGeneratedWebsiteToSupabase } = await import(
        "@/lib/supabaseWebsites"
      );
      if (getSupabaseConfig()) {
        await saveGeneratedWebsiteToSupabase({
          slug: site.slug,
          title: site.title,
          prompt,
          category: template,
          html_content: site.html,
          user_email: null,
        });
      }
      return `Website '${site.title}' built and deployed successfully! Live URL: /sites/${site.slug}`;
    },
  },
];

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Look up a tool by its unique name.
 * Returns `undefined` if no tool matches.
 */
export function getToolByName(name: string): Tool | undefined {
  return tools.find((t) => t.name === name);
}

/**
 * Return every registered tool (name + description only, no execute fn).
 */
export function listTools(): Omit<Tool, "execute">[] {
  return tools.map(({ name, description }) => ({ name, description }));
}
