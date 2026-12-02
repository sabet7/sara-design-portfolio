import { NextRequest, NextResponse } from "next/server";
import { getCaseStudyBySlug } from "@/lib/content";

// "Summarize this" button on case study pages. Uses the same
// ANTHROPIC_API_KEY as Elie (/api/elie). The browser only sends the case
// study's slug; the text is read here on the server, so the route can't be
// used to summarize (or chat about) anything else. If a case study has a
// `summary:` in its frontmatter, that text is shown instead of an AI summary.

const MODEL = "claude-haiku-4-5-20251001";
const MAX_SOURCE_CHARS = 30000;

// Cost guards. Each case study's summary is generated once and then kept in
// memory, so repeat clicks are free. On top of that, one visitor can start at
// most MAX_NEW_SUMMARIES_PER_HOUR new summaries per hour. Both live in the
// server's memory, which on Vercel is cleared whenever the function restarts
// (and after every deploy), so treat them as protection against runaway use,
// not as exact limits.
const MAX_NEW_SUMMARIES_PER_HOUR = 10;
const HOUR_MS = 60 * 60 * 1000;
const summaryCache = new Map<string, string>();
const recentRequests = new Map<string, number[]>();

function allowNewSummary(ip: string): boolean {
  const now = Date.now();
  if (recentRequests.size > 1000) recentRequests.clear();
  const stamps = (recentRequests.get(ip) ?? []).filter((t) => now - t < HOUR_MS);
  if (stamps.length >= MAX_NEW_SUMMARIES_PER_HOUR) {
    recentRequests.set(ip, stamps);
    return false;
  }
  stamps.push(now);
  recentRequests.set(ip, stamps);
  return true;
}

// MDX -> plain text: drops components like <VoiceNote />, keeps image captions
// (the quoted text after an image path), keeps link text and heading text.
function toPlainText(mdx: string): string {
  return mdx
    .replace(/<[A-Za-z][^>]*>/g, "")
    .replace(/<\/[A-Za-z][^>]*>/g, "")
    .replace(/!\[[^\]]*\]\([^)"]*?(?:\s+"([^"]*)")?\)/g, (_m, caption) => caption ?? "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_`>]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const SYSTEM_PROMPT = `You write short summaries of case studies for Sara Del Villar's design portfolio. Readers are recruiters and hiring managers skimming the page.

Summarize ONLY the case study text provided. Write 2 to 3 short sentences, under 60 words, as plain text: no markdown, no bullet points, no headings. Cover what the project is, what Sara did, and the result or current status if the text states one. Refer to her as Sara.

Do not invent details, numbers or results that are not in the text. If the text states no result, leave it out.`;

export async function POST(req: NextRequest) {
  let slug: unknown;
  try {
    const body = await req.json();
    slug = body.slug;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  if (typeof slug !== "string" || !slug || slug.length > 100) {
    return NextResponse.json({ error: "Invalid slug" }, { status: 400 });
  }

  const caseStudy = getCaseStudyBySlug(slug);
  if (!caseStudy) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { frontmatter, content } = caseStudy;

  // Password-protected and coming-soon case studies are never summarized: a
  // summary would reveal what the password hides.
  if (frontmatter.private || frontmatter.comingSoon) {
    return NextResponse.json({ error: "Not available" }, { status: 403 });
  }

  // A summary written in the MDX frontmatter always wins. It is returned as
  // is: no AI call, no cache, no rate limit.
  if (frontmatter.summary) {
    return NextResponse.json({ summary: frontmatter.summary });
  }

  const cached = summaryCache.get(slug);
  if (cached) return NextResponse.json({ summary: cached });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!allowNewSummary(ip)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "Missing ANTHROPIC_API_KEY." }, { status: 500 });
  }

  const source = [
    `Title: ${frontmatter.projectTitle}`,
    `One-liner: ${frontmatter.oneLiner}`,
    frontmatter.role.length > 0 ? `Role: ${frontmatter.role.join(", ")}` : null,
    `Year: ${frontmatter.year}`,
    `Status: ${frontmatter.status}`,
    "",
    toPlainText(content).slice(0, MAX_SOURCE_CHARS),
  ]
    .filter((line) => line !== null)
    .join("\n");

  let response: Response;
  try {
    response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 200,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: source }],
      }),
    });
  } catch {
    return NextResponse.json({ error: "Could not reach the model." }, { status: 502 });
  }

  if (!response.ok) {
    console.error("Anthropic API error (summarize):", await response.text());
    return NextResponse.json({ error: "Something went wrong." }, { status: 502 });
  }

  const data = await response.json();
  const summary = typeof data?.content?.[0]?.text === "string" ? data.content[0].text.trim() : "";
  if (!summary) {
    return NextResponse.json({ error: "Empty summary." }, { status: 502 });
  }

  summaryCache.set(slug, summary);
  return NextResponse.json({ summary });
}
