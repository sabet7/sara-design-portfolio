"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import ProjectCard from "./ProjectCard";
import LiquidNav, { Filter } from "./LiquidNav";

export interface CardData {
  slug: string;
  title: string;
  subtitle?: string;
  year: string;
  types: string[];
  thumbnailSrc: string;
  gifSrc?: string;
  variant: "case-study" | "exploration";
  featured?: boolean;
  timeline?: string;
  href: string;
}

// "Works" = case studies, "Fun" = design explorations — matches on the
// card's variant directly rather than its types, since the nav no longer
// filters by project type (Product/Web/Brand now live on the card
// itself instead — see ProjectCard).
function matchesFilter(item: CardData, filter: Filter): boolean {
  return filter === "Works" ? item.variant === "case-study" : item.variant === "exploration";
}

// Columns are chosen from how many cards are showing (Works and Fun are
// counted separately) so the grid fills the page edge to edge, lined up with
// the heading and paragraph above it, with the last row as full as possible:
// 4 cards -> 4 across, 5 -> 3+2, 6 -> 3x2, 7 -> 4+3, 8 -> 4x2, 9 -> 3x3.
// A last row that isn't full lines up with the columns above it. Fewer columns means bigger cards
// and more space between them (see gapFor). Screens narrower than 1100px use
// at most 3 columns, and narrower than 760px at most 2, by the same rule.
const DESKTOP_MAX_COLUMNS = 4;
const TABLET_MAX_COLUMNS = 3;
const MOBILE_MAX_COLUMNS = 2;
const MOBILE_GAP_PX = 16;

function pickColumns(count: number, minColumns: number, maxColumns: number): number {
  // One or two cards: sized like a 3-column grid (2 on phones).
  if (count <= 2) return Math.min(3, maxColumns);
  let best = minColumns;
  let bestScore = Infinity;
  for (let cols = minColumns; cols <= Math.min(maxColumns, count); cols++) {
    const rows = Math.ceil(count / cols);
    const empty = rows * cols - count; // empty cells in the last row
    const lastRow = cols - empty; // cards in the last row
    // Near-full, near-square, and never a single card left alone on its row.
    const score = empty * 3 + Math.abs(cols - rows) + (lastRow === 1 ? 6 : 0);
    if (score < bestScore) {
      best = cols;
      bestScore = score; // a tie keeps the smaller column count (bigger cards)
    }
  }
  return best;
}

// Space between cards: a little more when there are fewer, bigger cards.
function gapFor(cols: number): string {
  if (cols >= 4) return "24px";
  if (cols === 3) return "40px";
  return "56px";
}

// ---------------------------------------------------------------------------
// OPENING ANIMATION. When the home page first loads, the screen is covered by
// a plain stage (white, or near-black when the visitor's device is set to dark
// mode). Every project card in the grid rises up onto it at the same moment,
// each at its own speed, into the same grid they will sit in on the page. They
// hold for a beat, then settle into place while the stage fades away. After
// that the text fades in (the heading, the paragraph, each card's words), and
// last the header, the nav and the footer.
//
//   INTRO_ENABLED        false turns the whole opening animation off
//   INTRO_ONCE_PER_SESSION  true = plays on the first visit of a browser
//                        session only, not every time the visitor comes back
//                        to the home page. false = plays every time.
//   INTRO_RISE_MIN_MS / INTRO_RISE_MAX_MS   each card gets a random rise time
//                        between these two (that is the uneven pace)
//   INTRO_HOLD_MS        how long the finished grid holds before it settles
//   INTRO_SETTLE_MS      how long the move into the page takes
//   INTRO_SETTLE_STAGGER_MS  delay between one card and the next as they settle
//   INTRO_IMAGE_WAIT_MS  the longest the opening waits for card pictures to
//                        load before it starts anyway (a picture that is
//                        still loading fades in on its own afterwards)
//
// The whole opening takes about 2.5 seconds from the first card to a page you
// can use. The words start fading in while the cards are still settling, so
// the screen is never empty between the two.
//
// A visitor who has "reduce motion" turned on never sees it. Clicking the
// stage, scrolling, swiping or pressing any key skips it. Screens narrower than the grid's two columns (a phone) show
// a simpler version: the cards that are on screen rise straight into place.
// ---------------------------------------------------------------------------
const INTRO_ENABLED = true;
const INTRO_ONCE_PER_SESSION = true;
const INTRO_STORAGE_KEY = "sdv-intro-played";
const INTRO_START_MS = 100;
const INTRO_RISE_MIN_MS = 600;
const INTRO_RISE_MAX_MS = 1100;
const INTRO_HOLD_MS = 250;
const INTRO_SETTLE_MS = 800;
const INTRO_SETTLE_STAGGER_MS = 30;
const INTRO_IMAGE_WAIT_MS = 900;
const INTRO_EASE = "cubic-bezier(0.2, 0.7, 0.2, 1)";

// ---------------------------------------------------------------------------
// CLICK TRANSITION. Two styles, chosen with CLICK_STYLE:
//
//   "grow"   (current) Clicking a card opens the project at once and its modal
//            grows out of the card (Modal.tsx) while the other cards, the
//            heading and the nav fade out behind it. Closing runs it backwards.
//            GROW_MS / GROW_CLOSE_MS are its open and close times. Keep
//            PULL_OUT_MS / PULL_IN_MS in Modal.tsx equal to them.
//   "dolly"  The camera pulls back first: the other cards drift away in depth
//            and fade out while the clicked card stays put, and part-way
//            through the modal grows out of the card. For this style set
//            PULL_OUT_MS = 1200 and PULL_IN_MS = 700 in Modal.tsx.
//
// Reduced motion skips both (the modal just appears). Dolly settings:
//
//   DOLLY_MS             the whole zoom, start to finish
//   DOLLY_OPEN_AT        how far through the zoom (0 to 1) the project opens
//   DOLLY_CLOSE_MS       how long it takes to come back when the modal closes
//   DOLLY_MIN_WIDTH_PX   narrower screens skip the zoom and just grow the card
//   DOLLY_FAR / DOLLY_NEAR   the camera distance at the start and at the end
//                        of the pull-back (a smaller number is a stronger zoom)
// ---------------------------------------------------------------------------
const CLICK_STYLE: "grow" | "dolly" = "grow";
const GROW_MS = 1300;
const GROW_CLOSE_MS = 900;
const DOLLY_MS = 2600;
const DOLLY_OPEN_AT = 0.55;
const DOLLY_CLOSE_MS = 1500;
const DOLLY_MIN_WIDTH_PX = 900;
const DOLLY_FAR = 3200;
const DOLLY_NEAR = 480;

// The featured dot: its size, and the width of the column it sits in (the
// card's words start after this column on featured cards).
const DOT_SIZE_PX = 14;
const DOT_COLUMN_PX = 28;

// Grid rules live HERE, not in globals.css, so the layout can never depend
// on whether globals.css was swapped/reloaded. The column counts and gaps
// arrive as CSS variables set on the grid element below.
//
// CARD SPACING. All the gaps on a card are the --card-* variables here:
//   --card-meta-line   heading + year row -> one-liner
//   --card-line-tag    one-liner -> type pill. The hand-drawn underline hangs
//                      about 10px under the one-liner, so keep this at 14px
//                      or more.
//   --card-tag-media   type pill -> image
//   --card-row-gap     image -> the heading row of the next row of cards
//
// ALIGN_CARD_IMAGES decides what happens when cards in the same row have
// one-liners of different lengths:
//   false  every pill and image sits the same distance under its own text, so
//          the space adapts to the one-liner. The images in a row can then
//          start a line's height apart.
//   true   the images in a row all start at the same height, so the card
//          with the shorter one-liner has extra space under it. (The grid is
//          a CSS "subgrid": each card spans four rows shared across the row.)
const ALIGN_CARD_IMAGES = true;

const CARD_ROWS_CSS = ALIGN_CARD_IMAGES
  ? "grid-row: span 4; grid-template-rows: subgrid;"
  : "align-self: start; grid-template-rows: auto auto auto auto;";

const GRID_CSS = `
.sdv-home-grid {
  --cols: var(--cols-d);
  --gap: var(--gap-d);
  --card-meta-line: 4px;
  --card-line-tag: 17px;
  --card-tag-media: 14px;
  --card-row-gap: 3rem;
  display: grid;
  grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
  column-gap: var(--gap);
  row-gap: 0;
  /* Each card keeps --card-row-gap under its image, which also lands under
     the last row. The negative margin cancels that, so the footer sits right
     under the last row of cards at any number of projects. */
  margin-bottom: calc(var(--card-row-gap) * -1);
}
.sdv-home-card {
  display: grid;
  ${CARD_ROWS_CSS}
  /* First column holds the featured dot (--dot-w is set per card below). */
  grid-template-columns: var(--dot-w, 0px) minmax(0, 1fr);
  column-gap: 0;
  min-width: 0;
  text-decoration: none;
  color: inherit;
}

/* Row 1: the heading in small bold capitals, the year on the right. */
.sdv-card-meta {
  grid-column: 2;
  grid-row: 1;
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 10px;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.2;
  text-transform: uppercase;
}
.sdv-card-title {
  min-width: 0;
  overflow-wrap: anywhere;
}
.sdv-card-year {
  flex-shrink: 0;
  white-space: nowrap;
  font-weight: 400;
  color: rgb(var(--fg-muted));
}
.sdv-card-dot {
  grid-column: 1;
  grid-row: 1;
  align-self: center;
  width: ${DOT_SIZE_PX}px;
  height: ${DOT_SIZE_PX}px;
  border-radius: 50%;
  background: var(--color-featured);
}

/* Row 2: the one-liner, larger. Your hand-drawn underline (.title-underline
   in globals.css) sits just under it and draws in on hover. */
.sdv-card-line {
  grid-column: 2;
  grid-row: 2;
  align-self: start;
  position: relative;
  margin: var(--card-meta-line) 0 0;
  font-size: clamp(13px, 1.15vw, 16px);
  font-weight: 400;
  line-height: 1.28;
  overflow-wrap: break-word;
}

/* Row 3: the outlined type pill. */
.sdv-card-tag {
  grid-column: 2;
  grid-row: 3;
  justify-self: start;
  margin-top: var(--card-line-tag);
  max-width: 100%;
  font-size: 11px;
  font-weight: 500;
  line-height: 1;
  padding: 7px 8px 6px;
  border: 1px solid currentColor;
  border-radius: 7px;
  color: rgb(var(--fg));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Row 4: the image. */
.sdv-card-media-row {
  grid-column: 1 / -1;
  grid-row: 4;
  position: relative;
  margin: var(--card-tag-media) 0 var(--card-row-gap);
}

/* The card image's own filter and its image's fade come from globals.css and
   SkeletonImage.tsx; these keep both and add the slow zoom-in on hover. */
.sdv-home-card .project-card-media {
  transition: filter 0.7s cubic-bezier(0.2, 0.7, 0.2, 1), border-color 0.2s ease, box-shadow 0.2s ease;
}
.sdv-home-card .project-card-media img {
  transition: opacity 300ms ease, transform 1.4s cubic-bezier(0.16, 1, 0.3, 1) !important;
}

/* HOVER. The hovered card's image pushes in slowly while the cards around
   it go out of focus (a rack focus). The hand-drawn underline is driven by
   ProjectCard.tsx. Mouse only: touch screens skip it. Switched off during
   the click zoom. */
@media (hover: hover) and (pointer: fine) {
  .sdv-home-grid:not([data-dolly]) .sdv-home-card:hover .project-card-media img {
    transform: scale(1.07);
  }
  .sdv-home-grid:not([data-dolly]):has(.sdv-home-card:hover) .sdv-home-card:not(:hover) .project-card-media {
    filter: blur(2.5px) brightness(0.72) saturate(0.8);
  }
}

@media (max-width: 1100px) {
  .sdv-home-grid {
    --cols: var(--cols-t);
    --gap: var(--gap-t);
  }
}
@media (max-width: 760px) {
  .sdv-home-grid {
    --cols: var(--cols-m);
    --gap: ${MOBILE_GAP_PX}px;
    --card-row-gap: 2rem;
  }
}

/* OPENING ANIMATION STAGE. Its background is the same flat color as the site
   itself, so the stage and the page are one surface and nothing changes color
   when the stage fades away. It follows the visitor's device setting: light
   mode (also used when the device has no setting) or dark mode.
   --sdv-stage-bg is an "R G B" triplet used only until the dimmer has run
   (see the data-dimmer-stage rule below). Keep the two values equal to the
   dimmer's automatic stages (AUTO_LIGHT_STAGE / AUTO_DARK_STAGE in
   Dimmer.tsx), which are the --bg values in globals.css: light = 252 253 255,
   near-black = 8 8 9. The shadow is the cards' shadow while they are on the
   stage. z-index 9800 puts it above the nav
   (9100) and the pencil button (9200) and below the cursor (10000). The
   animation at the end is only a safety net: if the script ever fails, the
   stage fades itself away after 15 seconds. */
.sdv-stage {
  --sdv-stage-bg: 252 253 255;
  --sdv-stage-shadow: 0 30px 70px rgba(31, 22, 15, 0.26);
  position: fixed;
  inset: 0;
  z-index: 9800;
  overflow: hidden;
  cursor: pointer;
  animation: sdv-stage-failsafe 0.5s ease 15s forwards;
}
@media (prefers-color-scheme: dark) {
  .sdv-stage {
    --sdv-stage-bg: 8 8 9;
    --sdv-stage-shadow: 0 30px 70px rgba(0, 0, 0, 0.6);
  }
}
@keyframes sdv-stage-failsafe {
  to { opacity: 0; visibility: hidden; }
}
.sdv-stage-bg {
  position: absolute;
  inset: 0;
  background: rgb(var(--sdv-stage-bg));
  transition: background-color 0.3s ease; /* same as body in globals.css */
}
/* As soon as the dimmer has set the site's own stage (Dimmer.tsx does this on
   load, and again whenever the dimmer button is clicked), the stage takes the
   site's actual background, so the two can never disagree, whatever the
   computer's setting is. The values above only cover the first moment of the
   page load, before the dimmer has run. */
:root[data-dimmer-stage] .sdv-stage-bg {
  background: rgb(var(--bg));
}
.sdv-actor {
  position: fixed;
  margin: 0;
  border-radius: 4px;
  transform-origin: 50% 50%;
  will-change: transform;
}
.sdv-actor > .project-card-media {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  aspect-ratio: auto;
}
`;

// ---------------------------------------------------------------------------
// Small helpers for the two animations below.
// ---------------------------------------------------------------------------
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeIO = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function cardsOf(grid: HTMLElement): HTMLElement[] {
  return Array.from(grid.querySelectorAll<HTMLElement>(":scope > .sdv-home-card"));
}
function mediaOf(card: HTMLElement): HTMLElement | null {
  return card.querySelector<HTMLElement>("[data-card-media]");
}

// Cards below the screen's bottom edge load their pictures late. The opening
// animation copies every picture onto the stage, so ask for them now and wait,
// but never longer than INTRO_IMAGE_WAIT_MS: a blank stage costs more than a
// picture that fades in a moment late.
async function waitForImages(grid: HTMLElement, maxMs = INTRO_IMAGE_WAIT_MS) {
  const imgs = Array.from(grid.querySelectorAll<HTMLImageElement>("[data-card-media] img"));
  imgs.forEach((img) => {
    img.loading = "eager";
  });
  const waiting = imgs
    .filter((img) => !(img.complete && img.naturalWidth > 0))
    .map(
      (img) =>
        new Promise<void>((resolve) => {
          img.addEventListener("load", () => resolve(), { once: true });
          img.addEventListener("error", () => resolve(), { once: true });
        })
    );
  if (waiting.length > 0) {
    await Promise.race([Promise.all(waiting), new Promise((r) => setTimeout(r, maxMs))]);
  }
  await new Promise((r) => setTimeout(r, 40));
}

interface IntroHandle {
  /** Jump to the finished page (the visitor clicked the stage). */
  skip: () => void;
  /** Stop and put everything back (the page is being left). */
  cancel: () => void;
}

function playIntro(grid: HTMLElement, stage: HTMLElement, onStageDone: () => void): IntroHandle {
  const stageAnims: Animation[] = [];
  const uiAnims: Animation[] = [];
  const actors: HTMLElement[] = [];
  const hiddenMedia: HTMLElement[] = [];
  let finished = false;

  const animate = (list: Animation[], el: Element, kf: Keyframe[], opts: KeyframeAnimationOptions) => {
    const a = el.animate(kf, opts);
    list.push(a);
    return a;
  };

  // Puts the page back exactly as it was before the animation touched it.
  function release() {
    window.removeEventListener("keydown", onKey);
    stageAnims.forEach((a) => a.cancel());
    actors.forEach((a) => a.remove());
    hiddenMedia.forEach((m) => {
      m.style.visibility = "";
    });
  }
  function finish() {
    if (finished) return;
    finished = true;
    // Hide the stage first, so nothing flashes while React removes it.
    stage.style.visibility = "hidden";
    release();
    onStageDone();
  }

  const handle: IntroHandle = {
    skip() {
      if (finished) return;
      uiAnims.forEach((a) => a.cancel());
      finish();
    },
    cancel() {
      uiAnims.forEach((a) => a.cancel());
      finished = true;
      release();
    },
  };

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  // Scrolling, swiping or pressing a key skips straight to the finished page
  // (the gesture itself is swallowed, so the page doesn't jump).
  function onKey() {
    handle.skip();
  }
  const skipOnGesture = (e: Event) => {
    e.preventDefault();
    handle.skip();
  };
  stage.addEventListener("wheel", skipOnGesture, { passive: false });
  stage.addEventListener("touchmove", skipOnGesture, { passive: false });
  window.addEventListener("keydown", onKey);
  window.scrollTo(0, 0);

  const cols = Math.max(1, getComputedStyle(grid).gridTemplateColumns.split(" ").length);
  const info = cardsOf(grid)
    .map((card, i) => ({ card, media: mediaOf(card), col: i % cols, row: Math.floor(i / cols) }))
    .filter((o): o is { card: HTMLElement; media: HTMLElement; col: number; row: number } => o.media !== null)
    .map((o) => ({ ...o, r: o.media.getBoundingClientRect() }));
  // In a grid every card joins the stage. In a single column only the cards
  // on screen do; the rest are simply there when the visitor scrolls to them.
  const useGrid = cols >= 2;
  const vis = useGrid ? info : info.filter((o) => o.r.top < vh - 40);
  if (vis.length === 0) {
    finish();
    return handle;
  }

  const bg = stage.querySelector<HTMLElement>(".sdv-stage-bg");
  const shadow =
    getComputedStyle(stage).getPropertyValue("--sdv-stage-shadow").trim() || "0 30px 70px rgba(0,0,0,0.5)";
  const noShadow = "0 0 0 rgba(0,0,0,0)";

  // 1. Where each card sits on the stage: the page's own grid (same columns,
  //    same order) spread out to fill the screen.
  const N = vis.length;
  const r0 = vis[0].r;
  let pos: { x: number; y: number; sc: number }[];
  if (useGrid) {
    const rows = Math.ceil(N / cols);
    const gap = Math.max(10, vw * 0.014);
    const margin = vw * 0.02;
    let cw = (vw - 2 * margin - (cols - 1) * gap) / cols;
    let ch = (cw * r0.height) / r0.width;
    if (rows * ch + (rows - 1) * gap > vh * 0.9) {
      ch = (vh * 0.9 - (rows - 1) * gap) / rows;
      cw = (ch * r0.width) / r0.height;
    }
    const x0 = (vw - (cols * cw + (cols - 1) * gap)) / 2;
    const y0 = (vh - (rows * ch + (rows - 1) * gap)) / 2;
    pos = vis.map((_, i) => ({
      x: x0 + (i % cols) * (cw + gap) + cw / 2,
      y: y0 + Math.floor(i / cols) * (ch + gap) + ch / 2,
      sc: cw / r0.width,
    }));
  } else {
    pos = vis.map((o) => ({ x: o.r.left + o.r.width / 2, y: o.r.top + o.r.height / 2, sc: 1 }));
  }

  // 2. Every card leaves at the same moment, each with its own rise time.
  const rises = vis.map(() => INTRO_RISE_MIN_MS + Math.random() * (INTRO_RISE_MAX_MS - INTRO_RISE_MIN_MS));
  const rank = rises
    .map((ms, i) => ({ ms, i }))
    .sort((a, b) => a.ms - b.ms)
    .reduce<number[]>((acc, o, k) => {
      acc[o.i] = k;
      return acc;
    }, []);
  const holdMs = useGrid ? INTRO_HOLD_MS : 0;
  const settleMs = useGrid ? INTRO_SETTLE_MS : 600; // on a phone the cards land where they stay
  const lastLand = INTRO_START_MS + Math.max(...rises);
  const settleAt = lastLand + holdMs;
  const settleEnd = settleAt + (N - 1) * INTRO_SETTLE_STAGGER_MS + settleMs;
  let left = N;

  vis.forEach((o, i) => {
    const cx = o.r.left + o.r.width / 2;
    const cy = o.r.top + o.r.height / 2;
    const tx = pos[i].x - cx;
    const ty = pos[i].y - cy;
    const sc = pos[i].sc;
    const actor = document.createElement("div");
    actor.className = "sdv-actor";
    actor.style.cssText = `left:${o.r.left}px;top:${o.r.top}px;width:${o.r.width}px;height:${o.r.height}px;box-shadow:${shadow};z-index:${rank[i]};`;
    const copy = o.media.cloneNode(true) as HTMLElement;
    copy.removeAttribute("data-card-media"); // so the modal never mistakes the copy for the card
    copy.querySelectorAll("img").forEach((img) => {
      img.style.opacity = "1";
      img.style.transition = "none";
    });
    actor.appendChild(copy);
    stage.appendChild(actor);
    actors.push(actor);
    o.media.style.visibility = "hidden";
    hiddenMedia.push(o.media);

    // The rise: straight up from below the screen, slowing as it arrives.
    const fromBelow = vh - pos[i].y + (o.r.height * sc) / 2 + 80;
    const kf: Keyframe[] = [];
    const steps = 48;
    for (let k = 0; k <= steps; k++) {
      const s = k / steps;
      kf.push({
        offset: s,
        transform: `translate(${tx.toFixed(1)}px, ${(ty + (1 - easeExpo(s)) * fromBelow).toFixed(1)}px) scale(${sc.toFixed(4)})`,
      });
    }
    animate(stageAnims, actor, kf, { duration: rises[i], delay: INTRO_START_MS, easing: "linear", fill: "both" });

    // The settle: from the stage into the page's own grid.
    const settle = animate(
      stageAnims,
      actor,
      [
        { transform: `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${sc.toFixed(4)})`, boxShadow: shadow },
        { transform: "none", boxShadow: noShadow },
      ],
      {
        duration: settleMs,
        delay: settleAt + i * INTRO_SETTLE_STAGGER_MS,
        easing: "cubic-bezier(0.7, 0, 0.16, 1)",
        fill: "forwards",
      }
    );
    settle.onfinish = () => {
      o.media.style.visibility = "";
      actor.remove();
      left -= 1;
      if (left === 0) finish();
    };
  });
  if (bg) {
    animate(stageAnims, bg, [{ opacity: 1 }, { opacity: 0 }], {
      duration: 600,
      delay: settleAt + 100,
      easing: "cubic-bezier(0.4, 0, 0.2, 1)",
      fill: "forwards",
    });
  }

  // 3. While the pictures are settling, the words fade in, so the screen is
  //    never empty between the stage and the page. (Each of these is a single
  //    keyframe at offset 0: it fades FROM that state TO however the element
  //    normally looks, and holds it hidden until its delay is over.)
  const textStart = Math.min(settleAt + 250, settleEnd);
  vis.forEach((o) => {
    o.card.querySelectorAll<HTMLElement>("[data-sdv-text]").forEach((el) => {
      animate(uiAnims, el, [{ offset: 0, opacity: 0, transform: "translateY(10px)" }], {
        duration: 500,
        delay: textStart + o.col * 40 + o.row * 60,
        easing: INTRO_EASE,
        fill: "backwards",
      });
    });
  });
  document.querySelectorAll<HTMLElement>(".home-hero h1, .home-hero p").forEach((el, k) => {
    animate(uiAnims, el, [{ offset: 0, opacity: 0, transform: "translateY(10px)" }], {
      duration: 500,
      delay: textStart + k * 100,
      easing: INTRO_EASE,
      fill: "backwards",
    });
  });

  // 4. Then everything else: header, nav, footer. Opacity only, because the
  //    nav is centred with a transform that must not be touched.
  const chromeStart = textStart + 300;
  document.querySelectorAll<HTMLElement>(".sdv-hdr, .sara-float-nav, footer").forEach((el, k) => {
    animate(uiAnims, el, [{ offset: 0, opacity: 0 }], {
      duration: 500,
      delay: chromeStart + k * 80,
      easing: INTRO_EASE,
      fill: "backwards",
    });
  });

  return handle;
}

// ---------------------------------------------------------------------------
// The click zoom's working state.
// ---------------------------------------------------------------------------
interface DollyGeo {
  cards: HTMLElement[];
  dist: number[];
  maxDist: number;
  texts: HTMLElement[][];
  chrome: { el: HTMLElement; base: number; fast: boolean }[];
}
interface DollyState {
  active: boolean;
  closing: boolean;
  opened: boolean;
  mode: "grow" | "dolly";
  idx: number;
  t: number;
  raf: number;
  navTimer: number | null;
  geo: DollyGeo | null;
}

export default function HomeGrid({ items }: { items: CardData[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const [filter, setFilter] = useState<Filter>("Works");
  // "pending" while the stage covers the page; the stage is part of the
  // server-rendered page so the cards are never seen before it starts.
  const [intro, setIntro] = useState<"pending" | "done">("pending");
  const gridRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const skipRef = useRef<(() => void) | null>(null);
  const dolly = useRef<DollyState>({
    active: false,
    closing: false,
    opened: false,
    mode: CLICK_STYLE,
    idx: -1,
    t: 0,
    raf: 0,
    navTimer: null,
    geo: null,
  });

  const visible = items.filter((item) => matchesFilter(item, filter));

  const colsDesktop = pickColumns(visible.length, 3, DESKTOP_MAX_COLUMNS);
  const colsTablet = pickColumns(visible.length, 2, TABLET_MAX_COLUMNS);
  const colsMobile = pickColumns(visible.length, 2, MOBILE_MAX_COLUMNS);
  const gridVars = {
    "--cols-d": colsDesktop,
    "--cols-t": colsTablet,
    "--cols-m": colsMobile,
    "--gap-d": gapFor(colsDesktop),
    "--gap-t": gapFor(colsTablet),
  } as React.CSSProperties;

  // ---- Opening animation ----------------------------------------------------
  useLayoutEffect(() => {
    const grid = gridRef.current;
    const stage = stageRef.current;
    if (!grid || !stage) return;

    let played = false;
    try {
      played = INTRO_ONCE_PER_SESSION && sessionStorage.getItem(INTRO_STORAGE_KEY) === "1";
    } catch {
      /* private mode: just play it */
    }
    if (!INTRO_ENABLED || played || prefersReducedMotion()) {
      setIntro("done");
      return;
    }

    let cancelled = false;
    let handle: IntroHandle | null = null;
    (async () => {
      await waitForImages(grid);
      if (cancelled) return;
      handle = playIntro(grid, stage, () => {
        try {
          sessionStorage.setItem(INTRO_STORAGE_KEY, "1");
        } catch {
          /* ignore */
        }
        setIntro("done");
      });
      skipRef.current = () => handle?.skip();
    })();

    return () => {
      cancelled = true;
      skipRef.current = null;
      handle?.cancel();
    };
  }, []);

  // ---- Click zoom -----------------------------------------------------------
  const dollyRender = useCallback((t: number) => {
    const grid = gridRef.current;
    const g = dolly.current.geo;
    if (!grid || !g) return;
    const d = dolly.current;
    const dollyStyle = d.mode === "dolly";
    // dolly: the camera pulls back (e1), then the clicked card takes over (e2).
    // grow: only the card growing (e2) over the whole time.
    const e1 = dollyStyle ? easeIO(clamp(t / 0.7)) : 0;
    const e2 = dollyStyle ? easeIO(clamp((t - 0.55) / 0.45)) : easeIO(clamp(t));
    if (dollyStyle) {
      grid.style.perspective = `${(DOLLY_FAR * Math.pow(DOLLY_NEAR / DOLLY_FAR, e1)).toFixed(1)}px`;
    }
    g.cards.forEach((card, i) => {
      if (i === d.idx) {
        card.style.zIndex = "5";
        const o = String(clamp(1 - e2 * 2.4));
        g.texts[i].forEach((el) => {
          el.style.opacity = o;
        });
        return;
      }
      if (dollyStyle) {
        const nd = g.dist[i] / g.maxDist; // 0 = right next to the clicked card, 1 = furthest
        card.style.transform = `translateZ(${(-(260 + 760 * nd) * e1).toFixed(1)}px)`;
        card.style.opacity = (1 - easeIO(clamp((t - 0.03) / (0.9 - 0.22 * nd)))).toFixed(3);
      } else {
        card.style.opacity = (1 - e2).toFixed(3);
      }
      card.style.filter = `blur(${(e1 * 1.6 + e2 * 3).toFixed(2)}px)`;
    });
    const slow = easeIO(clamp(t / 0.85));
    const fast = easeIO(clamp(t / 0.7));
    g.chrome.forEach(({ el, base, fast: isFast }) => {
      const gone = dollyStyle ? (isFast ? fast : slow) : isFast ? e2 : e2 * 0.3;
      el.style.opacity = String(base * (1 - gone));
    });
  }, []);

  const dollyEnd = useCallback(() => {
    const d = dolly.current;
    cancelAnimationFrame(d.raf);
    if (d.navTimer !== null) window.clearTimeout(d.navTimer);
    const grid = gridRef.current;
    const g = d.geo;
    if (grid) {
      grid.style.perspective = "";
      grid.style.perspectiveOrigin = "";
      grid.removeAttribute("data-dolly");
    }
    if (g) {
      g.cards.forEach((card, i) => {
        card.style.transform = "";
        card.style.opacity = "";
        card.style.filter = "";
        card.style.zIndex = "";
        g.texts[i].forEach((el) => {
          el.style.opacity = "";
        });
      });
      g.chrome.forEach(({ el }) => {
        el.style.opacity = "";
      });
    }
    d.active = false;
    d.closing = false;
    d.opened = false;
    d.idx = -1;
    d.t = 0;
    d.navTimer = null;
    d.geo = null;
  }, []);

  const dollyAnimate = useCallback(
    (target: number, ms: number, onEnd?: () => void) => {
      const d = dolly.current;
      cancelAnimationFrame(d.raf);
      const from = d.t;
      const total = Math.abs(target - from) * ms;
      const t0 = performance.now();
      if (total < 1) {
        d.t = target;
        dollyRender(target);
        onEnd?.();
        return;
      }
      const step = (now: number) => {
        const k = clamp((now - t0) / total);
        d.t = lerp(from, target, k);
        dollyRender(d.t);
        if (k < 1) d.raf = requestAnimationFrame(step);
        else onEnd?.();
      };
      d.raf = requestAnimationFrame(step);
    },
    [dollyRender]
  );

  // The modal closed (its close button, Escape, the backdrop or the browser's
  // back button): bring the page back.
  const dollyBack = useCallback(() => {
    const d = dolly.current;
    if (!d.active || d.closing) return;
    d.closing = true;
    if (d.navTimer !== null) {
      window.clearTimeout(d.navTimer);
      d.navTimer = null;
    }
    dollyAnimate(0, d.mode === "dolly" ? DOLLY_CLOSE_MS : GROW_CLOSE_MS, dollyEnd);
  }, [dollyAnimate, dollyEnd]);

  useEffect(() => {
    // Modal.tsx announces the start of its closing animation.
    window.addEventListener("sdv:modal-closing", dollyBack);
    return () => window.removeEventListener("sdv:modal-closing", dollyBack);
  }, [dollyBack]);

  useEffect(() => {
    // Back to the home page by any other route (the browser's back button).
    if (pathname === "/" && dolly.current.opened) dollyBack();
  }, [pathname, dollyBack]);

  useEffect(() => dollyEnd, [dollyEnd]); // leaving the page: put everything back

  function startDolly(index: number, href: string) {
    const grid = gridRef.current;
    if (!grid) return;
    const d = dolly.current;
    const cards = cardsOf(grid);
    const card = cards[index];
    const media = card ? mediaOf(card) : null;
    if (!card || !media) {
      router.push(href);
      return;
    }
    const r = media.getBoundingClientRect();
    const gr = grid.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const dist = cards.map((c) => {
      const m = mediaOf(c);
      if (!m) return 0;
      const q = m.getBoundingClientRect();
      return Math.hypot(q.left + q.width / 2 - cx, q.top + q.height / 2 - cy);
    });
    const chrome: DollyGeo["chrome"] = [];
    const addChrome = (selector: string, fast: boolean) => {
      document.querySelectorAll<HTMLElement>(selector).forEach((el) => {
        chrome.push({ el, base: parseFloat(getComputedStyle(el).opacity) || 1, fast });
      });
    };
    addChrome(".home-hero", false);
    addChrome(".sdv-hdr", false);
    addChrome("footer", false);
    addChrome(".sara-float-nav", true);

    d.geo = {
      cards,
      dist,
      maxDist: Math.max(...dist, 1),
      texts: cards.map((c) => Array.from(c.querySelectorAll<HTMLElement>("[data-sdv-text]"))),
      chrome,
    };
    d.mode = CLICK_STYLE;
    d.idx = index;
    d.t = 0;
    d.active = true;
    d.closing = false;
    d.opened = false;
    grid.setAttribute("data-dolly", "");
    grid.style.perspectiveOrigin = `${cx - gr.left}px ${cy - gr.top}px`;
    dollyRender(0);
    if (d.mode === "grow") {
      // The project opens right away; its modal grows out of the card while
      // the page behind fades.
      dollyAnimate(1, GROW_MS);
      d.opened = true;
      router.push(href);
      return;
    }
    dollyAnimate(1, DOLLY_MS);
    // Dolly: part-way through the zoom the project opens, and its modal grows
    // out of the card while the page behind keeps fading.
    d.navTimer = window.setTimeout(() => {
      d.navTimer = null;
      d.opened = true;
      router.push(href);
    }, DOLLY_MS * DOLLY_OPEN_AT);
  }

  function onCardClick(e: React.MouseEvent<HTMLAnchorElement>, item: CardData, index: number) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (intro === "pending" || dolly.current.active) {
      e.preventDefault();
      return;
    }
    // Reduced motion: no transition, the link works as a plain link. The dolly
    // is also skipped on narrow screens (it falls back to the modal growing
    // out of the card on its own).
    if (prefersReducedMotion()) return;
    if (CLICK_STYLE === "dolly" && window.innerWidth < DOLLY_MIN_WIDTH_PX) return;
    e.preventDefault();
    startDolly(index, item.href);
  }

  return (
    <>
      <style>{GRID_CSS}</style>
      <noscript>
        <style>{`.sdv-stage { display: none; }`}</style>
      </noscript>
      {intro === "pending" && (
        <div ref={stageRef} className="sdv-stage" aria-hidden="true" onClick={() => skipRef.current?.()}>
          <div className="sdv-stage-bg" />
        </div>
      )}
      <div ref={gridRef} className="sdv-home-grid" style={gridVars}>
        {visible.map((item, index) => (
          <Link
            key={item.slug}
            href={item.href}
            className="sdv-home-card"
            style={{ "--dot-w": item.featured ? `${DOT_COLUMN_PX}px` : undefined } as React.CSSProperties}
            onClick={(e: React.MouseEvent<HTMLAnchorElement>) => onCardClick(e, item, index)}
          >
            <ProjectCard
              slug={item.slug}
              title={item.title}
              subtitle={item.subtitle}
              year={item.year}
              types={item.types}
              thumbnailSrc={item.thumbnailSrc}
              gifSrc={item.gifSrc}
              variant={item.variant}
              featured={item.featured}
              timeline={item.timeline}
            />
          </Link>
        ))}
      </div>
      <LiquidNav active={filter} onChange={setFilter} />
    </>
  );
}
