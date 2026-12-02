import { z } from "zod";

/**
 * Media paths in frontmatter are root-relative paths into /public, e.g.
 * "/media/case-studies/hakmigo/thumbnail.webp" — the actual file lives at
 * public/media/case-studies/hakmigo/thumbnail.webp in this same repo.
 */

/**
 * CASE STUDY — maps to the old "Design Projects" Webflow collection.
 *   Name              -> client        (who you built it for)
 *   Project title      -> projectTitle  (what it is)
 *   One line           -> oneLiner
 *   Featured Project?  -> featured
 *   Design type         -> designType    (drives the navbar filter)
 *   Project thumbnail/GIF/hero image -> thumbnailImage / gifImage / heroImage
 *   Role, Year, Status, Skills -> same names
 *   Section 2-7 (rich text) -> written directly in the MDX body as
 *     ###### Heading lines, any names (e.g. Overview, Discovery, Process or
 *     Engineering and Design, Reflection). None are required; the sidebar lists
 *     the ones present.
 */
export const CaseStudyFrontmatterSchema = z.object({
  type: z.literal("case-study"),
  slug: z
    .string()
    .min(1, "slug is required")
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "slug must be lowercase letters, numbers, and hyphens only (e.g. \"hakmigo\", \"work-order-system\")"),
  client: z.string().min(1, "client is required"),
  projectTitle: z.string().min(1, "projectTitle is required"),
  oneLiner: z.string().min(1, "oneLiner is required"),
  featured: z.boolean().default(false),
  designType: z.array(z.string()).min(1, "designType needs at least one tag for filtering"),
  // Optional: only case studies show a timeline on their project card
  // (explorations never do — see ProjectCard.tsx, which gates this on
  // `variant === "case-study"` rather than just checking truthiness).
  timeline: z.string().optional(),
  role: z.array(z.string()).default([]),
  // Optional: the people you worked with. Shown under the role tags in the
  // case study modal. Leave it out (or leave it empty) for solo projects and
  // nothing is shown. Each person can be written as just a name, or with a role
  // and a link (name is the only required part):
  //   team:
  //     - "Angela He"
  //     - name: "Kristina Moroz"
  //       role: "Researcher"
  //       url: "https://www.linkedin.com/in/..."
  team: z
    .array(
      z.union([
        z.string().min(1, "team member name can't be empty"),
        z.object({
          name: z.string().min(1, "team member name is required"),
          role: z.string().optional(),
          url: z.string().url("team member url must be a full link, like https://...").optional(),
        }),
      ])
    )
    .transform((members) =>
      members.map((m) => (typeof m === "string" ? { name: m } : m)) as {
        name: string;
        role?: string;
        url?: string;
      }[]
    )
    .default([]),
  // Optional: the case study summary, written by you. When this is filled in,
  // the "Summarize this" button shows this exact text and the AI is not used.
  // Leave it out and the button writes a summary from the page instead. Keep it
  // to one paragraph of plain text (no markdown).
  summary: z.string().trim().min(1).optional(),
  // Optional: other work from this project that is not a case study of its
  // own. Each item opens in a panel beside the modal when its words are
  // clicked in the text. In the MDX, write
  //   <OtherWork id="intake">intake form</OtherWork>
  // where id matches one of these. image, images, text and url are optional.
  // For text, leave a blank line between paragraphs.
  //   image   one picture shown above the text.
  //   images  any number of pictures or videos, shown under the text in the
  //           order written. Each can be just a path, or a path with a caption
  //           (and optional alt text). A path ending in .mp4, .webm or .mov
  //           plays as a muted, looping video.
  //             images:
  //               - "/media/case-studies/millie/character/sketch.png"
  //               - src: "/media/case-studies/millie/character/motion.mp4"
  //                 caption: "Blob motion test"
  otherWork: z
    .array(
      z.object({
        id: z.string().min(1, "otherWork id is required"),
        title: z.string().min(1, "otherWork title is required"),
        image: z.string().optional(),
        images: z
          .array(
            z.union([
              z.string().min(1, "otherWork image path can't be empty"),
              z.object({
                src: z.string().min(1, "otherWork image src is required"),
                caption: z.string().optional(),
                alt: z.string().optional(),
              }),
            ])
          )
          .transform((items) =>
            items.map((m) => (typeof m === "string" ? { src: m } : m)) as {
              src: string;
              caption?: string;
              alt?: string;
            }[]
          )
          .default([]),
        text: z.string().optional(),
        url: z.string().url("otherWork url must be a full link").optional(),
      })
    )
    .default([]),
  year: z.string().min(1, "year is required"),
  status: z.string().default("Complete"), // e.g. "In Progress" | "Concept" | "Complete"
  skills: z.array(z.string()).default([]),
  thumbnailImage: z.string().min(1, "thumbnailImage is required"),
  gifImage: z.string().optional(),
  heroImage: z.string().min(1, "heroImage is required"),
  // Privacy gate. `private: true`  -> GATED: hidden behind PasswordGate's
  //                                    blur + password prompt.
  // `private: false` (the default) -> PUBLIC: renders normally, as every
  //                                    project does today.
  // Defaults to false, so no existing project's frontmatter needs to
  // change — add `private: true` only to a project you want to hide right
  // now, like an unreleased Duolingo concept.
  private: z.boolean().default(false),
  // This project's own password, checked against what the visitor types
  // into PasswordGate. Required (in practice) for any project with
  // `private: true` — each gated project now sets its own, rather than
  // sharing one global password. Optional here in the schema only because
  // public projects (`private: false`) don't need it at all.
  password: z.string().optional(),
  // Set per project — the hint shown to the visitor, distinct from the
  // actual password above.
  passwordHint: z.string().optional(),
  // Leave these two unset almost always: every gated project shares one
  // drawn frame + one keyhole animation by default (see PasswordGate.tsx's
  // DEFAULT_FRAME_IMAGE/DEFAULT_ANIMATION). Only set one here if this
  // specific project needs a different image than the shared default.
  passwordFrameImage: z.string().optional(),
  passwordAnimation: z.string().optional(),
  // "Coming soon" modal. `comingSoon: true` -> the project opens as a short
  // "Coming soon" page (client name, design type, one-liner, role/year/skills
  // and comingSoonSummary) instead of the full case study. The MDX body is
  // left alone and not shown. Set it to false
  // (or delete the line) to publish the full case study.
  comingSoon: z.boolean().default(false),
  // The short paragraph on the "Coming soon" page: what the project is and
  // what stage it is in. Only used when comingSoon is true.
  comingSoonSummary: z.string().optional(),
});

export type CaseStudyFrontmatter = z.infer<typeof CaseStudyFrontmatterSchema>;

/**
 * DESIGN EXPLORATION — maps to the old "Design Explorations" Webflow
 * collection, plus role/skills/painPoints/solutions/learnings from your
 * verbal spec, which weren't in the old CMS.
 *   Name / Slug / Images -> name / slug / images
 *   Exploration Year / Type -> explorationYear / category
 *   Project Details, Summary (rich text) -> ## Summary / ## Project Details in the MDX body
 *   One liner / Main Project Image -> oneLiner / mainImage
 *   Client / Client Logo -> client / clientLogo (blank for personal work)
 *   Color / Video -> color / video
 */
export const ExplorationFrontmatterSchema = z.object({
  type: z.literal("design-exploration"),
  slug: z
    .string()
    .min(1, "slug is required")
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "slug must be lowercase letters, numbers, and hyphens only"),
  name: z.string().min(1, "name is required"),
  oneLiner: z.string().min(1, "oneLiner is required"),
  explorationYear: z.string().min(1, "explorationYear is required"),
  category: z.string().min(1, "category is required"),
  client: z.string().optional(),
  clientLogo: z.string().optional(),
  color: z.string().optional(),
  mainImage: z.string().min(1, "mainImage is required"),
  // Optional. A GIF or image shown on the card while hovering. Leave it out
  // and the card just keeps showing mainImage.
  gifImage: z.string().optional(),
  video: z.string().url().optional(),
  images: z.array(z.string()).default([]),
  // Optional notes shown under videos in the gallery. Each key is a video's
  // path exactly as written in `images`, each value is the note under it.
  // Left empty or deleted, it simply means no notes.
  imageCaptions: z
    .record(z.string(), z.string())
    .nullish()
    .transform((value) => value ?? {}),
  role: z.array(z.string()).default([]),
  skills: z.array(z.string()).default([]),
  collaborators: z.string().optional(),
  painPoints: z.array(z.string()).default([]),
  solutions: z.array(z.string()).default([]),
  learnings: z.array(z.string()).default([]),
  // Same privacy gate as CaseStudyFrontmatterSchema above: `true` = gated,
  // `false` (default) = public. See that comment for the full explanation
  // — works identically here for explorations.
  private: z.boolean().default(false),
  // Same per-project password as CaseStudyFrontmatterSchema above.
  password: z.string().optional(),
  passwordHint: z.string().optional(),
  passwordFrameImage: z.string().optional(),
  passwordAnimation: z.string().optional(),
});

export type ExplorationFrontmatter = z.infer<typeof ExplorationFrontmatterSchema>;
