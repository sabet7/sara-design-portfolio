"use client";

import { Fragment, useEffect, useRef, useState } from "react";

interface Section {
  label: string;
  id: string;
}

type SummaryState = "idle" | "loading" | "done" | "error";

// ---------------------------------------------------------------------------
// SUMMARY MOTION. The summary replaces the case study text in the modal and
// appears one word after another, like Elie's answers (same fade and 2px rise
// as .elie-word in globals.css, which is 0.25s per word).
//   SUMMARY_WORD_STEP_MS  time between one word and the next. Lower = faster.
//   SUMMARY_WORD_FADE_MS  how long each word takes to fade in.
//   SUMMARY_MAX_TOTAL_MS  a long summary is sped up so the whole thing never
//                         takes longer than this.
// ---------------------------------------------------------------------------
const SUMMARY_WORD_STEP_MS = 30;
const SUMMARY_WORD_FADE_MS = 200;
const SUMMARY_MAX_TOTAL_MS = 3000;

// Styles for the "Summarize this" button and the summary view live HERE (not
// in globals.css), like the header and the home grid. The wrapper carries
// data-state="idle | loading | done | error" so an animation can hook onto
// each stage, for example .detail-summarize[data-state="loading"] { ... }.
const SUMMARIZE_CSS = `
.detail-summarize {
  position: relative;
  align-self: flex-start;
  max-width: 100%;
  margin-top: 1.25rem;
  /* Lines the button up with the menu labels above it. */
  padding: 0 4px;
}
.detail-summarize-btn {
  font: inherit;
  font-size: 13px;
  color: var(--color-text-muted);
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
  transition: color 0.2s ease;
}
/* Hover: the words turn the brand orange. */
.detail-summarize-btn:hover:not(:disabled),
.detail-summarize-btn:focus-visible:not(:disabled) { color: var(--color-brand-orange); }
.detail-summarize-btn:disabled { cursor: default; }
.detail-summarize-text {
  margin: 0.75rem 0 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--color-text);
  animation: detailSummarizeIn 0.4s ease both;
}
.detail-summarize-error { color: var(--color-text-muted); }
@keyframes detailSummarizeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

/* The summary takes the place of the case study text. The text is hidden
   (not removed) while the summary shows, so going back is instant. */
.detail-body:has(.detail-summary-view) .detail-content { display: none; }
.detail-summary-view {
  grid-column: 2;
  grid-row: 1;
  min-width: 0;
}
.detail-summary-label {
  margin: 0 0 var(--sp-label-heading);
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: var(--color-text-light-muted);
}
.detail-summary-body {
  margin: 0 0 var(--sp-paragraph);
  max-width: 62ch;
  font-size: 1.125rem;
  line-height: 1.6;
  color: var(--color-text);
}
/* Each word is its own box so it can fade in on its own. The spaces between
   the words are real spaces, so lines wrap normally. */
.detail-summary-word {
  display: inline-block;
  animation: detailSummaryWord var(--word-fade) ease-out both;
  animation-delay: calc(var(--i) * var(--word-step));
}
@keyframes detailSummaryWord {
  from { opacity: 0; transform: translateY(2px); }
  to { opacity: 1; transform: translateY(0); }
}
/* Read by screen readers instead of the word-by-word copy. */
.detail-summary-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

/* BACK BUTTON. While the summary shows, the menu is hidden and this button
   takes its place in the sidebar. A plain outlined button for now. When the
   designed button is ready, replace the contents of the button in
   DetailSidebar.tsx and restyle this rule. */
.detail-summary-back {
  align-self: flex-start;
  max-width: 100%;
  font: inherit;
  font-size: 14px;
  line-height: 1.3;
  text-align: left;
  color: var(--color-text);
  background: none;
  border: 1px solid var(--color-text);
  border-radius: 14px;
  padding: 8px 14px;
  cursor: pointer;
  animation: detailSummarizeIn 0.3s ease both;
}
.detail-summary-back:hover { background: rgba(0, 0, 0, 0.06); }

@media (prefers-reduced-motion: reduce) {
  .detail-summarize-text,
  .detail-summary-word,
  .detail-summary-back { animation: none; }
}
/* Phones: the sidebar becomes a wrapping row, so the button and its summary
   take a full row of their own, and the summary sits under it. */
@media (max-width: 640px) {
  .detail-sidebar > .detail-summarize {
    flex-basis: 100%;
    margin-top: 0;
  }
  .detail-summarize-text { max-width: 36rem; }
  .detail-summary-view {
    grid-column: 1;
    grid-row: auto;
  }
}
`;

export default function DetailSidebar({
  sections,
  summarizeSlug,
}: {
  sections: Section[];
  // The case study's slug. When it is set, a "Summarize this" button shows
  // under the menu. Leave it out (as for password-protected case studies)
  // and no button is shown.
  summarizeSlug?: string;
}) {
  const [active, setActive] = useState(sections[0]?.id ?? "");
  // Which item is currently hovered, if any — drives which pair of
  // hover-circle images shows its "active" class. Only one at a time
  // since a mouse can only be over one link, so a single id is enough
  // (no need for a per-item boolean map).
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  // Refs keyed by section id rather than a single ref each, since there
  // are N links here (not one image like the old project-card circle) —
  // each needs its own <img> restarted independently on its own hover.
  const lightRefs = useRef<Record<string, HTMLImageElement | null>>({});
  const darkRefs = useRef<Record<string, HTMLImageElement | null>>({});

  // "Summarize this" button: idle -> loading -> done (or error). Once done,
  // the summary is kept, so the button just shows and hides it.
  const [summaryState, setSummaryState] = useState<SummaryState>("idle");
  const [summary, setSummary] = useState("");
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [summaryError, setSummaryError] = useState("");
  const showingSummary = summaryState === "done" && summaryOpen;
  const summaryViewRef = useRef<HTMLElement | null>(null);
  const backBtnRef = useRef<HTMLButtonElement | null>(null);
  const summarizeBtnRef = useRef<HTMLButtonElement | null>(null);
  const wasShowingRef = useRef(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActive(entry.target.id);
        });
      },
      { rootMargin: "-20% 0px -70% 0px" }
    );

    sections.forEach(({ id }) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [sections]);

  // When the summary opens, make sure it is on screen (the case study text
  // above it just collapsed, which can leave the modal scrolled past it).
  useEffect(() => {
    if (!summaryOpen) return;
    summaryViewRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [summaryOpen]);

  // The button the visitor just used disappears, so keyboard focus moves to
  // the one that replaced it.
  useEffect(() => {
    if (showingSummary) backBtnRef.current?.focus({ preventScroll: true });
    else if (wasShowingRef.current) summarizeBtnRef.current?.focus({ preventScroll: true });
    wasShowingRef.current = showingSummary;
  }, [showingSummary]);

  function handleClick(e: React.MouseEvent<HTMLAnchorElement>, id: string) {
    e.preventDefault();
    setActive(id);
    const scrollToSection = () =>
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (summaryOpen) {
      // A menu link while the summary shows goes back to the full case study
      // first, then scrolls to that section.
      setSummaryOpen(false);
      requestAnimationFrame(() => requestAnimationFrame(scrollToSection));
      return;
    }
    scrollToSection();
  }

  // Same restart trick the project cards used: resetting an animated
  // webp's own src forces it to replay its draw-in from frame one, since
  // a browser won't otherwise rewind an already-played animated image on
  // its own hover-to-hover.
  function restart(img: HTMLImageElement | null) {
    if (!img) return;
    const src = img.src;
    img.src = "";
    requestAnimationFrame(() => {
      img.src = src;
    });
  }

  function handleMouseEnter(id: string) {
    setHoveredId(id);
    restart(lightRefs.current[id]);
    restart(darkRefs.current[id]);
  }

  function handleMouseLeave() {
    setHoveredId(null);
  }

  async function handleSummarize() {
    if (summaryState === "loading") return;
    if (summaryState === "done") {
      setSummaryOpen((open) => !open);
      return;
    }
    setSummaryState("loading");
    setSummaryError("");
    try {
      const res = await fetch("/api/summarize", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug: summarizeSlug }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || typeof data.summary !== "string") {
        setSummaryError(
          res.status === 429
            ? "Too many requests. Try again in a little while."
            : "Couldn't summarize this right now."
        );
        setSummaryState("error");
        return;
      }
      setSummary(data.summary);
      setSummaryState("done");
      setSummaryOpen(true);
    } catch {
      setSummaryError("Couldn't summarize this right now.");
      setSummaryState("error");
    }
  }

  const summarizeLabel =
    summaryState === "loading"
      ? "Summarizing…"
      : summaryState === "done"
        ? summaryOpen
          ? "Hide summary"
          : "Show summary"
        : summaryState === "error"
          ? "Try again"
          : "Summarize this";

  // Word timing for the summary. A long summary is sped up so it finishes
  // within SUMMARY_MAX_TOTAL_MS.
  const words = summary.split(/\s+/).filter(Boolean);
  const stepMs = Math.min(
    SUMMARY_WORD_STEP_MS,
    words.length > 0 ? SUMMARY_MAX_TOTAL_MS / words.length : SUMMARY_WORD_STEP_MS
  );

  return (
    <>
      <style>{SUMMARIZE_CSS}</style>
      <nav className="detail-sidebar">
        {!showingSummary && sections.map(({ label, id }) => (
          <div
            key={id}
            className="detail-sidebar-item"
            onMouseEnter={() => handleMouseEnter(id)}
            onMouseLeave={handleMouseLeave}
          >
            {/* Same two assets as the old project-card hover circle
                (untouched in globals.css, reused here rather than
                duplicated) — sized for a short text label instead of a
                thumbnail image via the new .detail-sidebar-hover-circle
                rule, not the original .hover-circle sizing. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={(el) => {
                lightRefs.current[id] = el;
              }}
              src="/media/effects/hover-oval.webp"
              alt=""
              aria-hidden="true"
              className={`detail-sidebar-hover-circle hover-circle-light${
                hoveredId === id ? " active" : ""
              }`}
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={(el) => {
                darkRefs.current[id] = el;
              }}
              src="/media/effects/hover-circle-dark.webp"
              alt=""
              aria-hidden="true"
              className={`detail-sidebar-hover-circle hover-circle-dark${
                hoveredId === id ? " active" : ""
              }`}
            />
            <a
              href={`#${id}`}
              onClick={(e) => handleClick(e, id)}
              className={active === id ? "active" : ""}
            >
              {label}
            </a>
          </div>
        ))}

        {/* While the summary shows, the menu is hidden and the way back to
            the full case study takes its place. */}
        {showingSummary && (
          <button
            type="button"
            ref={backBtnRef}
            className="detail-summary-back"
            onClick={() => setSummaryOpen(false)}
          >
            Back to full case study
          </button>
        )}

        {summarizeSlug && !showingSummary && (
          <div className="detail-summarize" data-state={summaryState}>
            <button
              type="button"
              ref={summarizeBtnRef}
              className="detail-summarize-btn"
              onClick={handleSummarize}
              disabled={summaryState === "loading"}
              aria-expanded={summaryState === "done" ? summaryOpen : undefined}
            >
              {summarizeLabel}
            </button>
            <div aria-live="polite">
              {summaryState === "error" && (
                <p className="detail-summarize-text detail-summarize-error">{summaryError}</p>
              )}
            </div>
          </div>
        )}
      </nav>

      {/* The summary view. It is a grid item of .detail-body (the same grid
          the menu and the case study text sit in) and takes the text's
          place; the CSS above hides the text while this exists. */}
      {showingSummary && (
        <section
          className="detail-summary-view"
          ref={summaryViewRef}
          aria-label="Summary of this case study"
        >
          <p className="detail-summary-label">Summary</p>
          <p
            className="detail-summary-body"
            style={
              {
                "--word-step": `${stepMs}ms`,
                "--word-fade": `${SUMMARY_WORD_FADE_MS}ms`,
              } as React.CSSProperties
            }
          >
            <span className="detail-summary-sr">{summary}</span>
            {words.map((word, i) => (
              <Fragment key={i}>
                <span
                  className="detail-summary-word"
                  aria-hidden="true"
                  style={{ "--i": i } as React.CSSProperties}
                >
                  {word}
                </span>{" "}
              </Fragment>
            ))}
          </p>
        </section>
      )}
    </>
  );
}
