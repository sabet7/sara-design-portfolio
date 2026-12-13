"use client";

import { useEffect, useRef, useState } from "react";
import { ViewTransition } from "react";
import SkeletonImage from "@/components/SkeletonImage";

interface ProjectCardProps {
  slug: string;
  /** The small bold heading on the first line, shown in capitals
   *  (for example "Alterations by R.C."). */
  title: string;
  /** The one-liner under the heading, in larger type. Case study cards and
   *  exploration cards both pass theirs. */
  subtitle?: string;
  year: string;
  types: string[];
  thumbnailSrc: string;
  gifSrc?: string;
  variant: "case-study" | "exploration";
  featured?: boolean;
  /** No longer shown on the card (it still appears in the project modal).
   *  Kept as an optional prop so HomeGrid can keep passing it. */
  timeline?: string;
  onClick?: () => void;
}

const ACCENT: Record<ProjectCardProps["variant"], string> = {
  "case-study": "255 128 0",
  exploration: "99 198 255",
};

// The card shows only the primary type, as an outlined pill. The full
// `types` array still reaches the case study page, which reads the
// frontmatter on its own.
const MAX_TYPES_ON_CARD = 1;

export default function ProjectCard({
  slug,
  title,
  subtitle,
  year,
  types,
  thumbnailSrc,
  gifSrc,
  variant,
  featured,
  onClick,
}: ProjectCardProps) {
  const [hovering, setHovering] = useState(false);
  const [canHover, setCanHover] = useState(false);
  const underlineRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    setCanHover(window.matchMedia("(hover: hover)").matches);
  }, []);

  const showGif = canHover && hovering && Boolean(gifSrc);

  // Hand-drawn underline: resetting the img's src makes the animated webp
  // replay its draw-in from the first frame every time the card is hovered.
  function restart(img: HTMLImageElement | null) {
    if (!img) return;
    const src = img.src;
    img.src = "";
    requestAnimationFrame(() => {
      img.src = src;
    });
  }

  function handleMouseEnter() {
    setHovering(true);
    restart(underlineRef.current);
  }

  // LAYOUT. This component renders no box of its own (display: contents).
  // Its pieces are placed directly into the grid that HomeGrid.tsx sets up
  // on each card's link: four rows shared with the other cards in the same
  // row of the page.
  //   row 1  heading (capitals, bold) + year on the right
  //   row 2  the one-liner, in larger type, with your hand-drawn underline
  //          (title-underline.webp, styled in globals.css) drawing under it
  //          on hover
  //   row 3  the outlined type pill
  //   row 4  the image
  // Sharing the rows is what lines the images up across a row of cards.
  // All the sizes and gaps for these classes (.sdv-card-*) are in
  // HomeGrid.tsx, in the block marked CARD SPACING.
  //
  // data-sdv-text marks the pieces that fade in on the opening animation and
  // fade out during the zoom when a card is clicked (see HomeGrid.tsx).
  return (
    <div
      onClick={onClick}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={() => setHovering(false)}
      style={{ display: "contents", cursor: onClick ? "pointer" : undefined }}
    >
      {featured && <span className="sdv-card-dot" aria-hidden="true" data-sdv-text />}

      <div className="sdv-card-meta" data-sdv-text>
        <span className="sdv-card-title">{title}</span>
        <span className="sdv-card-year">{year}</span>
      </div>

      {subtitle && (
        <p className="sdv-card-line" data-sdv-text>
          {subtitle}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={underlineRef}
            src="/media/effects/title-underline.webp"
            alt=""
            aria-hidden="true"
            className={`title-underline${hovering ? " active" : ""}`}
          />
        </p>
      )}

      {types.slice(0, MAX_TYPES_ON_CARD).map((type) => (
        <span key={type} className="sdv-card-tag" data-sdv-text>
          {type}
        </span>
      ))}

      {/* Row 4: the image, across the full width of the card (including the
          column the featured dot sits in). */}
      <div className="sdv-card-media-row">
        <div
          className="project-card-media"
          data-card-media={slug}
          style={{ "--accent": ACCENT[variant] } as React.CSSProperties}
        >
          <div className="project-card-placeholder">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect x="3" y="4" width="18" height="16" rx="2" stroke="currentColor" strokeWidth="1.5" />
              <circle cx="8.5" cy="9.5" r="1.5" stroke="currentColor" strokeWidth="1.5" />
              <path d="M21 15l-5-5-9 9" stroke="currentColor" strokeWidth="1.5" />
            </svg>
            <span>Image</span>
          </div>

          <ViewTransition name={`project-media-${slug}`} default="none">
            {showGif ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={gifSrc}
                alt=""
                style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
              />
            ) : (
              <SkeletonImage src={thumbnailSrc} alt={title} fill style={{ objectFit: "cover" }} />
            )}
          </ViewTransition>
        </div>
      </div>
    </div>
  );
}
