import { getAllCaseStudies, getAllExplorations } from "@/lib/content";
import HomeGrid, { CardData } from "@/components/HomeGrid";

export default function Home() {
  const caseStudies = getAllCaseStudies();
  const explorations = getAllExplorations();

  const items: CardData[] = [
    ...caseStudies.map((cs) => ({
      slug: cs.frontmatter.slug,
      title: cs.frontmatter.projectTitle,
      subtitle: cs.frontmatter.oneLiner,
      year: cs.frontmatter.year,
      types: cs.frontmatter.designType,
      thumbnailSrc: cs.frontmatter.thumbnailImage,
      gifSrc: cs.frontmatter.gifImage,
      variant: "case-study" as const,
      featured: cs.frontmatter.featured,
      timeline: cs.frontmatter.timeline,
      href: `/case-studies/${cs.frontmatter.slug}`,
    })),
    ...explorations.map((ex) => ({
      slug: ex.frontmatter.slug,
      title: ex.frontmatter.name,
      subtitle: ex.frontmatter.oneLiner,
      year: ex.frontmatter.explorationYear,
      types: [ex.frontmatter.category],
      thumbnailSrc: ex.frontmatter.mainImage,
      gifSrc: ex.frontmatter.gifImage,
      variant: "exploration" as const,
      href: `/explorations/${ex.frontmatter.slug}`,
    })),
  ];

  return (
    // No bottom padding: the footer (see Footer.tsx) supplies the space under
    // the last row of cards.
    <main style={{ padding: "0 3rem" }}>
      {/* Portrait removed — it now lives in Elie's "About" modal instead of
          next to this paragraph (see Elie.tsx's ProfileCircle, which reads
          from /media/elie/sara-profile.webp). This is a single-column block
          now, no more flex row / FrostedReveal here. */}
      <div className="home-hero">
        <h1 className="home-intro-heading">
          Product designer who loves untangling complex problems.
        </h1>
        <p className="home-intro">
          Welcome to my digital archive of design projects and explorations. I design products and ship them, owning the whole process: talking to stakeholders, getting buy-in, and shipping solutions that bring businesses and their customers together while meeting business goals. Some of what&apos;s archived here is shipped, in use, or in beta. The rest came from curiosity and exploration.
        </p>
      </div>
      <HomeGrid items={items} />
    </main>
  );
}
