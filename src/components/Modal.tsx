"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";

// ---------------------------------------------------------------------------
// MOTION. Opening pulls the modal out of the project card you clicked: it
// starts at the card's size and position, slightly turned, and grows into
// place with a small sway. Closing pulls it back into that card. Change the
// numbers here.
//   PULL_OUT_MS / PULL_IN_MS  how long opening / closing takes. The home page
//     fades its cards and nav behind the modal for the same time (GROW_MS and
//     GROW_CLOSE_MS in HomeGrid.tsx), so keep them equal. If CLICK_STYLE in
//     HomeGrid.tsx is changed to "dolly", use 1200 and 700 instead.
//   PULL_OUT_EASE / PULL_IN_EASE  the easing of each
//   SWAY_DEG  how far the modal turns while it moves (0 = no sway)
// If a modal is opened with no card on the page to come from (a direct link,
// for example), it just fades in as before.
// ---------------------------------------------------------------------------
const PULL_OUT_MS = 1300;
const PULL_IN_MS = 900;
const pullOutMs = () => PULL_OUT_MS;
const pullInMs = () => PULL_IN_MS;
const PULL_OUT_EASE = "cubic-bezier(0.3, 0, 0.1, 1)";
const PULL_IN_EASE = "cubic-bezier(0.6, 0, 0.3, 1)";
const SWAY_DEG = 1.2;

// Used when there is no card to pull back into. Must match the
// .detail-modal-backdrop.is-closing animation time in globals.css (0.2s).
const FADE_OUT_MS = 200;

// ---------------------------------------------------------------------------
// OTHER WORK. A panel that opens beside the modal when words marked
// <OtherWork id="..."> in a case study are clicked. The items come from the
// case study's frontmatter `otherWork` list (see types.ts). The panel's
// sizes and timing are the .detail-modal-row / .detail-side rules in
// globals.css.
// ---------------------------------------------------------------------------
export interface OtherWorkMedia {
  src: string;
  caption?: string;
  alt?: string;
}

export interface OtherWorkItem {
  id: string;
  title: string;
  image?: string;
  images?: OtherWorkMedia[];
  text?: string;
  url?: string;
}

// The open item is kept in one small store so any <OtherWorkLink> in the text
// and the panel (rendered by Modal below) stay in step.
let currentItem: OtherWorkItem | null = null;
const listeners = new Set<() => void>();
function setOtherWork(item: OtherWorkItem | null) {
  if (currentItem === item) return;
  currentItem = item;
  listeners.forEach((l) => l());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function useOtherWork() {
  return useSyncExternalStore(
    subscribe,
    () => currentItem,
    () => null
  );
}

// A path ending in one of these plays as a video instead of showing as a picture.
const VIDEO_EXT = /\.(mp4|webm|mov)(\?.*)?$/i;

// A video in the panel. It plays (muted, looping) only while it is on screen,
// so it stops by itself when scrolled out of view or when the panel closes.
// With "reduce motion" on, it does not autoplay and shows its own controls.
function SideVideo({ src, label }: { src: string; label?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.controls = true;
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) el.play().catch(() => {});
        else el.pause();
      },
      { threshold: 0.25 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <video
      ref={ref}
      className="detail-side-img"
      src={src}
      muted
      loop
      playsInline
      preload="metadata"
      aria-label={label || undefined}
    />
  );
}

// The content of an item. Used by the panel, and by the full-page route.
// Order: title, the single `image`, the text, then the `images` list.
function OtherWorkBody({ item }: { item: OtherWorkItem }) {
  const paragraphs = (item.text ?? "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  return (
    <>
      <span className="detail-side-title">{item.title}</span>
      {item.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.image} alt="" className="detail-side-img" />
      )}
      {paragraphs.map((p, i) => (
        <span key={i} className="detail-side-text">
          {p}
        </span>
      ))}
      {(item.images ?? []).map((media, i) => (
        <span key={`${media.src}-${i}`} className="detail-side-fig">
          {VIDEO_EXT.test(media.src) ? (
            <SideVideo src={media.src} label={media.alt ?? media.caption} />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={media.src}
              alt={media.alt ?? media.caption ?? ""}
              loading="lazy"
              decoding="async"
              className="detail-side-img"
            />
          )}
          {media.caption && <span className="detail-side-caption">{media.caption}</span>}
        </span>
      ))}
      {item.url && (
        <span className="detail-side-text">
          <a href={item.url} target="_blank" rel="noreferrer" className="detail-side-visit">
            Visit
          </a>
        </span>
      )}
    </>
  );
}

// The words in a case study's text that open the panel. CaseStudyDetail.tsx
// maps <OtherWork id="..."> in the MDX to this.
export function OtherWorkLink({
  item,
  children,
}: {
  item?: OtherWorkItem;
  children: ReactNode;
}) {
  const current = useOtherWork();
  const ref = useRef<HTMLButtonElement>(null);
  const [inlineOpen, setInlineOpen] = useState(false);

  // An id with no matching item in the frontmatter: show the words plain.
  if (!item) return <>{children}</>;

  const active = current?.id === item.id;

  function onClick() {
    if (!item) return;
    // On the full-page route there is no modal, so the content opens under
    // the text instead of beside it.
    if (!ref.current?.closest(".detail-modal-backdrop")) {
      setInlineOpen((open) => !open);
      return;
    }
    setOtherWork(active ? null : item);
  }

  return (
    <>
      <button
        ref={ref}
        type="button"
        className="detail-other-link"
        aria-expanded={active || inlineOpen}
        aria-controls="other-work-panel"
        onClick={onClick}
      >
        {children}
      </button>
      {inlineOpen && (
        <span className="detail-other-inline">
          <OtherWorkBody item={item} />
        </span>
      )}
    </>
  );
}

// Where the modal comes from: the image of the project card with the same
// slug as the page being opened (ProjectCard.tsx marks it data-card-media).
function findCardRect(pathname: string): DOMRect | null {
  const slug = pathname.split("/").filter(Boolean).pop();
  if (!slug) return null;
  const el = document.querySelector<HTMLElement>(
    `[data-card-media="${CSS.escape(slug)}"]`
  );
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? r : null;
}

// A transform that puts the modal's box on top of the card.
function transformOnto(from: DOMRect, to: DOMRect, deg: number) {
  const s = Math.min(1, Math.max(0.12, from.width / to.width));
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  return `translate(${dx}px, ${dy}px) scale(${s}) rotate(${deg}deg)`;
}

const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Shared shell for both intercepted routes (case studies + explorations).
// router.back() instead of a Link to "/" — this is what actually makes it
// feel like closing a window instead of navigating: it returns to exactly
// wherever the visitor was (scroll position, active Works/Fun filter)
// rather than hard-resetting to the homepage.
//
// Closing pulls the modal back into its card first, then goes back. The
// fade-in on open and the soft fade at the card's bottom edge are in
// globals.css.
export default function Modal({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const cardRef = useRef<HTMLDivElement>(null);
  const [closing, setClosing] = useState(false);
  // How long the backdrop takes to fade out (0 = the quick default).
  const [closeMs, setCloseMs] = useState(0);
  const closingRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pulledOutRef = useRef(false);

  const item = useOtherWork();
  // The panel keeps showing the last item while it closes.
  const [shown, setShown] = useState<OtherWorkItem | null>(null);
  useEffect(() => {
    if (item) setShown(item);
  }, [item]);

  // Opening: pull the modal out of its card. Runs before the first paint, so
  // the full-size modal is never seen first.
  useLayoutEffect(() => {
    if (pulledOutRef.current) return;
    pulledOutRef.current = true;
    const card = cardRef.current;
    if (!card || prefersReducedMotion()) return;
    const from = findCardRect(pathname);
    if (!from) return;
    const to = card.getBoundingClientRect();
    const outMs = pullOutMs();

    card.animate(
      [
        { transform: transformOnto(from, to, -SWAY_DEG) },
        {
          offset: 0.62,
          transform: `translate(0, 0) scale(1.012) rotate(${SWAY_DEG * 0.3}deg)`,
        },
        { transform: "none" },
      ],
      { duration: outMs, easing: PULL_OUT_EASE, fill: "backwards" }
    );
    // The contents appear once the modal is most of the way out.
    Array.from(card.children).forEach((child) => {
      (child as HTMLElement).animate(
        [{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1 }],
        { duration: outMs, easing: "ease-out", fill: "backwards" }
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Leaving the page closes the other-work panel.
  useEffect(() => {
    return () => {
      setOtherWork(null);
    };
  }, []);

  function close() {
    if (closingRef.current) return;
    closingRef.current = true;
    setOtherWork(null);
    // Tells the home page to bring itself back (the click zoom in reverse).
    window.dispatchEvent(new Event("sdv:modal-closing"));

    const card = cardRef.current;
    const from = card && !prefersReducedMotion() ? findCardRect(pathname) : null;
    if (!card || !from) {
      if (prefersReducedMotion()) {
        router.back();
        return;
      }
      setClosing(true);
      timerRef.current = setTimeout(() => router.back(), FADE_OUT_MS);
      return;
    }

    // Pull back into the card.
    const to = card.getBoundingClientRect();
    const inMs = pullInMs();
    setCloseMs(inMs);
    setClosing(true);
    card.animate(
      [{ transform: "none" }, { transform: transformOnto(from, to, SWAY_DEG * 0.7) }],
      { duration: inMs, easing: PULL_IN_EASE, fill: "forwards" }
    );
    Array.from(card.children).forEach((child) => {
      (child as HTMLElement).animate(
        [{ opacity: 1 }, { opacity: 0, offset: 0.4 }, { opacity: 0 }],
        { duration: inMs, easing: "ease-in", fill: "forwards" }
      );
    });
    timerRef.current = setTimeout(() => router.back(), inMs);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      // Escape closes the other-work panel first, then the modal.
      if (currentItem) setOtherWork(null);
      else close();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Marks the card when it is scrolled to the very end (or has nothing to
  // scroll), which turns the bottom-edge fade off in globals.css.
  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;

    function update() {
      const el = cardRef.current;
      if (!el) return;
      const atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 4;
      el.setAttribute("data-at-end", atEnd ? "true" : "false");
    }

    update();
    card.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    // Images and other content change the card's scroll height as they load.
    card.addEventListener("load", update, true);
    const observer = new ResizeObserver(update);
    observer.observe(card);
    Array.from(card.children).forEach((child) => observer.observe(child));

    return () => {
      card.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      card.removeEventListener("load", update, true);
      observer.disconnect();
    };
  }, []);

  return (
    // .detail-modal-backdrop already exists in globals.css (built for
    // exactly this, just never wired into an actual route before) — its
    // own comment has the nav-clearance math worked out already.
    <div
      className={`detail-modal-backdrop${closing ? " is-closing" : ""}`}
      style={
        closing && closeMs
          ? ({ "--modal-close-ms": `${closeMs}ms` } as CSSProperties)
          : undefined
      }
      onClick={close}
    >
      <div className="detail-modal-row" data-side={item ? "open" : "closed"}>
        <div ref={cardRef} className="detail-card" onClick={(e) => e.stopPropagation()}>
          <button onClick={close} className="detail-close" aria-label="Close">
            ×
          </button>
          {children}
        </div>

        {/* The other-work panel. It sits beside the card; opening it makes
            the card shrink and move left (see .detail-modal-row). */}
        <aside
          id="other-work-panel"
          className="detail-side"
          aria-label="Other work"
          aria-hidden={!item}
          inert={!item}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={() => setOtherWork(null)}
            className="detail-close"
            aria-label="Close other work"
          >
            ×
          </button>
          {shown && (
            <div className="detail-side-inner" key={shown.id}>
              <OtherWorkBody item={shown} />
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
