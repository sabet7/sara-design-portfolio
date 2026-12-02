"use client";

import { useEffect, useRef, useState } from "react";

// OPENING. When the home page loads, the whole screen is covered by a solid
// color: black in dark mode, near-white in light mode (it follows the visitor's
// system setting, or the site's own theme switch if they have used it). Elie's
// animation starts at the bottom left and travels to the bottom right. While
// she is on her way the curtains part from the middle and the site opens behind
// her like a theater screen: first a wide, short band opens out sideways, then
// the top and bottom lift later and more slowly until the screen is full. When a
// large part of the site is visible she fades out, and the curtains are removed
// once the site is fully open.
//
// It plays once per page load, on the home page only (a visitor who lands
// straight on a case study never sees it), and not at all for visitors who
// have "reduce motion" turned on. It is not tied to scroll.
//
// TIMELINE. All times are in milliseconds from t = 0, the moment the black
// screen ends and Elie's animation starts. With the numbers below:
//
//   0.00 s   Elie's animation starts at the bottom left (screen is one solid color)
//   0.80 s   the site starts opening sideways, as a wide, short band
//   1.50 s   the top and bottom start to lift
//   2.80 s   Elie starts fading out (about two thirds of the site is visible)
//   3.60 s   Elie is gone: her animation needs to run 3.6 s
//   4.00 s   the site is fully open and the curtains are removed
//
// Change the numbers below and every time above follows (update this list by
// hand), including the cards' entrance. Visitors never see these timestamps.
//
// Everything you may want to change is in this block.

// When the site starts opening, counted from t = 0. Before this the screen is
// all black.
const OPEN_START_MS = 800;

// How long the curtains take to part. 3200 is the chosen setting; 2200 was the
// runner-up.
// const OPEN_MS = 2200;
const OPEN_MS = 3200;

// THE TOP AND BOTTOM. They do not move at the same pace as the sides. The band
// that opens sideways starts out LETTERBOX_PCT of the window's height, like a
// widescreen picture, and the top and bottom lift to full height later, over
// OPEN_V_MS, with their own easing. Together with the sides they finish at the
// same moment by default (OPEN_V_START_MS + OPEN_V_MS = OPEN_START_MS + OPEN_MS).
// Make OPEN_V_START_MS larger to hold the wide band longer.
const OPEN_V_START_MS = 1500;
const OPEN_V_MS = 2500;
const LETTERBOX_PCT = 36;
const EASE_V = "cubic-bezier(0.6, 0, 0.3, 1)";

// Elie starts fading out here and is gone FADE_MS later. She keeps moving to
// the right while she fades. Raise FADE_START_MS to fade her later, lower it to
// fade her sooner.
const FADE_START_MS = 2800;
const FADE_MS = 800;

// ELIE'S ANIMATION. Put her files in /public and set the paths here, for example
// "/media/opening/elie-opening-dark.webp". There is one slot for each mode:
// "light" is used when the site is in light mode and "dark" when it is in dark
// mode. If you only fill in one, it is used for both. While both are null a
// dashed placeholder box stands in for her, so the timing can be judged without
// the artwork. Her file starts playing at t = 0.
//   ELIE_TRAVELS_IN_CODE = true   the file is Elie walking (or riding) in place
//                                 and the code moves her from the bottom left to
//                                 the bottom right, taking from t = 0 until she
//                                 is gone (FADE_START_MS + FADE_MS).
//   ELIE_TRAVELS_IN_CODE = false  the file already travels across the screen and
//                                 is as wide as the window. The code only fades
//                                 it, so the file should be FADE_START_MS +
//                                 FADE_MS long.
const ELIE_SRC: { light: string | null; dark: string | null } = { light: null, dark: null };
const ELIE_HEIGHT_PX = 120;
const ELIE_TRAVELS_IN_CODE = true;
const ELIE_EASE = "linear";

// Space between Elie and the bottom edge of the window.
const ELIE_BOTTOM_PX = 20;

// A short pause on the solid color before t = 0, and how long the opening will wait for the
// page's fonts and images to load before starting anyway.
const HOLD_MS = 300;
const MAX_WAIT_MS = 2500;

// false = plays on every full page load. true = plays once per browser session.
const PLAY_ONCE_PER_SESSION = false;

// The curtains also part to the top and bottom, so the screen widens in both
// directions at once. Set to false for left and right only.
const WIDEN_VERTICALLY = true;

// Curtain and placeholder colors. Dark mode is pure black. In light mode a soft
// edge shadow marks where the screen is, since the curtain and the page are
// nearly the same color.
const CURTAIN_LIGHT = "#FCFDFF";
const CURTAIN_DARK = "#000000";
const INK_LIGHT = "#1F160F";
const INK_DARK = "#FCFDFF";
const EDGE_LIGHT = "0 0 0 1px rgba(31, 22, 15, 0.06), 0 0 48px rgba(31, 22, 15, 0.2)";
const EDGE_DARK = "none";
const EASE = "cubic-bezier(0.45, 0, 0.25, 1)";
const SESSION_KEY = "sdv-opening-played";

// If the script never loads, the curtains remove themselves after this long so
// the site can't stay covered.
const FAILSAFE_MS = 8000;

// Cards arrive from the back as the site opens (the grid entrance from the
// motion preview). They start a fifth of the way into the opening, with a short
// delay between cards.
const CARD_IN_START_MS = OPEN_START_MS + Math.round(OPEN_MS * 0.2);
const CARD_IN_STAGGER_MS = 65;
const CARD_IN_MS = 850;
const CARD_IN_MAX_STAGGERED = 12;

const ELIE_END_MS = FADE_START_MS + FADE_MS;

const cardDelays = Array.from({ length: 24 }, (_, i) => {
  const delay = CARD_IN_START_MS + Math.min(i, CARD_IN_MAX_STAGGERED) * CARD_IN_STAGGER_MS;
  return `body:has(.sdv-opening[data-phase="play"]) .sdv-home-grid > .sdv-home-card:nth-child(${i + 1}) { animation-delay: ${delay}ms; }`;
}).join("\n");

const CSS = `
.sdv-opening {
  position: fixed;
  inset: 0;
  z-index: 9998;
  overflow: hidden;
  pointer-events: auto;
  animation: sdv-opening-failsafe 0.01s ${FAILSAFE_MS}ms forwards;
}
.sdv-opening[data-phase="done"] { display: none; }

/* Light mode is the default. Dark mode applies when the visitor's system is in
   dark mode, unless the site has been switched to light, or when the site has
   been switched to dark. This follows <html data-theme="light|dark"> or
   <html class="light|dark">. --sdv-mode is read by the script to pick Elie's
   file. */
.sdv-opening {
  --sdv-mode: light;
  --sdv-curtain: ${CURTAIN_LIGHT};
  --sdv-ink: ${INK_LIGHT};
  --sdv-edge: ${EDGE_LIGHT};
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]):not(.light) .sdv-opening {
    --sdv-mode: dark;
    --sdv-curtain: ${CURTAIN_DARK};
    --sdv-ink: ${INK_DARK};
    --sdv-edge: ${EDGE_DARK};
  }
}
:root[data-theme="dark"] .sdv-opening,
:root.dark .sdv-opening {
  --sdv-mode: dark;
  --sdv-curtain: ${CURTAIN_DARK};
  --sdv-ink: ${INK_DARK};
  --sdv-edge: ${EDGE_DARK};
}

/* Curtains that meet in the middle. The extra 1px keeps a hairline of the site
   from showing between them. */
.sdv-opening-curtain {
  position: absolute;
  background: var(--sdv-curtain);
  will-change: transform;
}
.sdv-opening-curtain.left,
.sdv-opening-curtain.right {
  top: 0;
  bottom: 0;
  width: calc(50% + 1px);
}
.sdv-opening-curtain.left { left: 0; }
.sdv-opening-curtain.right { right: 0; }
.sdv-opening-curtain.top,
.sdv-opening-curtain.bottom {
  left: 0;
  right: 0;
  height: calc(50% + 1px);
}
.sdv-opening-curtain.top { top: 0; }
.sdv-opening-curtain.bottom { bottom: 0; }

/* An empty frame that grows with the curtains. Its shadow is the soft edge
   around the screen in light mode. */
.sdv-opening-frame {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 0;
  height: ${WIDEN_VERTICALLY ? LETTERBOX_PCT + "%" : "100%"};
  transform: translate(-50%, -50%);
  opacity: 0;
  box-shadow: var(--sdv-edge);
  pointer-events: none;
}

.sdv-opening-elie {
  position: absolute;
  left: 0;
  bottom: calc(${ELIE_BOTTOM_PX}px + env(safe-area-inset-bottom, 0px));
  height: ${ELIE_HEIGHT_PX}px;
  display: flex;
  align-items: flex-end;
}
.sdv-opening[data-phase="pre"] .sdv-opening-elie { visibility: hidden; }
.sdv-opening-elie img {
  display: block;
  height: 100%;
  width: auto;
}
.sdv-opening-placeholder {
  box-sizing: border-box;
  height: 100%;
  aspect-ratio: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 8px;
  border: 2px dashed #FF540A;
  border-radius: 16px;
  background: var(--sdv-ink);
  color: var(--sdv-curtain);
  font: 500 12px/1.3 system-ui, sans-serif;
}

/* Cards stay hidden until the opening starts, then arrive from the back. */
body:has(.sdv-opening[data-phase="pre"]) .sdv-home-card {
  opacity: 0;
  animation: sdv-opening-show 0.01s ${FAILSAFE_MS}ms forwards;
}
body:has(.sdv-opening[data-phase="play"]) .sdv-home-card {
  animation: sdv-card-in ${CARD_IN_MS}ms cubic-bezier(0.2, 0.7, 0.2, 1) backwards;
}
${cardDelays}

@keyframes sdv-opening-failsafe { to { visibility: hidden; } }
@keyframes sdv-opening-show { to { opacity: 1; } }
@keyframes sdv-card-in {
  from { opacity: 0; translate: 0 26px; }
}
`;

// Set once the opening has finished, so going to another page and back to the
// home page in the same visit doesn't play it again.
let hasPlayed = false;

type Phase = "pre" | "play" | "done";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export default function Opening() {
  // Rendered into the page's HTML so the curtains are up before any script
  // runs, which keeps the site from flashing before the opening starts.
  const [show] = useState(() => !hasPlayed);
  const [phase, setPhase] = useState<Phase>("pre");
  const [mode, setMode] = useState<"light" | "dark">("light");
  const rootRef = useRef<HTMLDivElement | null>(null);
  const leftRef = useRef<HTMLDivElement | null>(null);
  const rightRef = useRef<HTMLDivElement | null>(null);
  const topRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const elieRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!show) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let playedBefore = false;
    if (PLAY_ONCE_PER_SESSION) {
      try {
        playedBefore = sessionStorage.getItem(SESSION_KEY) === "1";
      } catch {
        /* storage blocked: just play it */
      }
    }
    if (reduce || playedBefore) {
      hasPlayed = true;
      setPhase("done");
      return;
    }

    let cancelled = false;
    const animations: Animation[] = [];

    async function run() {
      const loaded = new Promise<void>((resolve) => {
        if (document.readyState === "complete") resolve();
        else window.addEventListener("load", () => resolve(), { once: true });
      });
      const fonts = document.fonts?.ready ?? Promise.resolve();
      await Promise.race([Promise.all([loaded, fonts]), sleep(MAX_WAIT_MS)]);
      await sleep(HOLD_MS);
      if (cancelled) return;

      const root = rootRef.current;
      const left = leftRef.current;
      const right = rightRef.current;
      const elie = elieRef.current;
      const top = topRef.current;
      const bottom = bottomRef.current;
      const frame = frameRef.current;
      // Elie is switched off for now (see the commented-out block at the bottom
      // of this file), so she is not required here. `elie` is null until her
      // markup is restored.
      if (!root || !left || !right || !frame) return;
      if (WIDEN_VERTICALLY && (!top || !bottom)) return;

      // t = 0. The site's current mode decides which of Elie's files is used.
      const siteMode = getComputedStyle(root).getPropertyValue("--sdv-mode").trim();
      setMode(siteMode === "dark" ? "dark" : "light");
      setPhase("play");

      const timing = (delay: number, duration: number, easing: string): KeyframeAnimationOptions => ({
        delay,
        duration,
        easing,
        fill: "both",
      });

      // The curtains part from the middle, starting at OPEN_START_MS.
      animations.push(
        left.animate(
          [{ transform: "translateX(0)" }, { transform: "translateX(-100%)" }],
          timing(OPEN_START_MS, OPEN_MS, EASE),
        ),
        right.animate(
          [{ transform: "translateX(0)" }, { transform: "translateX(100%)" }],
          timing(OPEN_START_MS, OPEN_MS, EASE),
        ),
      );
      if (WIDEN_VERTICALLY && top && bottom) {
        animations.push(
          // Start already lifted far enough to leave the wide band.
          top.animate(
            [{ transform: `translateY(-${LETTERBOX_PCT}%)` }, { transform: "translateY(-100%)" }],
            timing(OPEN_V_START_MS, OPEN_V_MS, EASE_V),
          ),
          bottom.animate(
            [{ transform: `translateY(${LETTERBOX_PCT}%)` }, { transform: "translateY(100%)" }],
            timing(OPEN_V_START_MS, OPEN_V_MS, EASE_V),
          ),
        );
      }

      // The frame grows with the screen and carries its soft edge. Its width
      // follows the sides and its height follows the top and bottom. It stays
      // invisible until the opening starts.
      animations.push(
        frame.animate([{ width: "0%" }, { width: "100%" }], timing(OPEN_START_MS, OPEN_MS, EASE)),
        frame.animate([{ opacity: 0 }, { opacity: 1 }], timing(OPEN_START_MS, 1, "linear")),
      );
      if (WIDEN_VERTICALLY) {
        animations.push(
          frame.animate(
            [{ height: `${LETTERBOX_PCT}%` }, { height: "100%" }],
            timing(OPEN_V_START_MS, OPEN_V_MS, EASE_V),
          ),
        );
      }

      // Elie's travel and fade. Skipped while her markup is commented out
      // (elie is null), so the curtains play on their own.
      if (elie) {
        if (ELIE_TRAVELS_IN_CODE) {
          // Bottom left to bottom right: her right edge ends at the window's edge.
          animations.push(
            elie.animate(
              [{ translate: "0px 0" }, { translate: `calc(${root.clientWidth}px - 100%) 0` }],
              timing(0, ELIE_END_MS, ELIE_EASE),
            ),
          );
        }

        // She fades out while the site is still opening.
        animations.push(
          elie.animate([{ opacity: 1 }, { opacity: 0 }], timing(FADE_START_MS, FADE_MS, "ease-out")),
        );
      }

      await Promise.all(animations.map((a) => a.finished.catch(() => undefined)));
      if (cancelled) return;

      hasPlayed = true;
      if (PLAY_ONCE_PER_SESSION) {
        try {
          sessionStorage.setItem(SESSION_KEY, "1");
        } catch {
          /* ignore */
        }
      }
      setPhase("done");
    }

    run();
    return () => {
      cancelled = true;
      animations.forEach((a) => a.cancel());
    };
  }, [show]);

  if (!show) return null;

  // The file for the current mode, or the other mode's file if only one is set.
  // Not used while Elie is switched off (see the commented-out block below).
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const elieSrc = ELIE_SRC[mode] ?? ELIE_SRC.light ?? ELIE_SRC.dark;

  return (
    <div ref={rootRef} className="sdv-opening" data-phase={phase} aria-hidden="true">
      <style>{CSS}</style>
      <div ref={leftRef} className="sdv-opening-curtain left" />
      <div ref={rightRef} className="sdv-opening-curtain right" />
      {WIDEN_VERTICALLY && (
        <>
          <div ref={topRef} className="sdv-opening-curtain top" />
          <div ref={bottomRef} className="sdv-opening-curtain bottom" />
        </>
      )}
      <div ref={frameRef} className="sdv-opening-frame" />
      {/* ELIE IS OFF FOR NOW. Nothing is shown in her place (no placeholder
          box, no text). When her opening animation is ready, set ELIE_SRC at
          the top of this file and delete the comment markers around this block.

      <div ref={elieRef} className="sdv-opening-elie">
        {phase !== "pre" &&
          (elieSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={elieSrc} alt="" />
          ) : (
            <div className="sdv-opening-placeholder">Elie animation goes here</div>
          ))}
      </div>
      */}
    </div>
  );
}
