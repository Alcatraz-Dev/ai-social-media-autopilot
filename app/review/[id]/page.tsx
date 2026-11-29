import type { Metadata } from "next";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { studioProjects } from "@/db/schema";
import { verifyReviewToken } from "@/lib/review-links";
import { TemplatePreview } from "@/components/studio/template-preview";
import type { StudioImageDocument } from "@/lib/studio/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Design review",
  robots: { index: false, follow: false },
};

/**
 * The link someone receives is signed and read-only: it renders the same
 * composition the editor shows, at the same proportions, with no editing
 * surface and nothing that writes.
 */
export default async function ReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const { id } = await params;
  const { t } = await searchParams;

  if (!verifyReviewToken(id, t)) {
    return (
      <main className="mx-auto w-full max-w-[520px] px-5 py-16">
        <p className="label-caps mb-2">Design review</p>
        <h1 className="page-title mb-3">This link is not valid</h1>
        <p className="text-[13px] leading-relaxed text-muted-foreground">
          Review links are signed and expire after 30 days. Ask for a fresh link from the design
          owner — nothing here can be opened by guessing an address.
        </p>
      </main>
    );
  }

  const [project] = await db
    .select({
      id: studioProjects.id,
      name: studioProjects.name,
      document: studioProjects.document,
      updatedAt: studioProjects.updatedAt,
    })
    .from(studioProjects)
    .where(eq(studioProjects.id, id))
    .limit(1);

  if (!project || project.document.kind !== "image") {
    return (
      <main className="mx-auto w-full max-w-[520px] px-5 py-16">
        <p className="label-caps mb-2">Design review</p>
        <h1 className="page-title mb-3">This design is no longer available</h1>
        <p className="text-[13px] leading-relaxed text-muted-foreground">
          The project was deleted or replaced. Ask for a new review link.
        </p>
      </main>
    );
  }

  const slide = project.document as StudioImageDocument;
  const ids = slide.set && slide.set.ids.length > 0 ? slide.set.ids : [project.id];
  const siblings =
    ids.length > 1
      ? await db
          .select({ id: studioProjects.id, document: studioProjects.document })
          .from(studioProjects)
          .where(inArray(studioProjects.id, ids))
      : [{ id: project.id, document: project.document }];

  const byId = new Map(siblings.map((row) => [row.id, row]));
  const ordered = ids
    .map((slideId) => byId.get(slideId))
    .filter((row): row is (typeof siblings)[number] => Boolean(row));
  const title = project.name.split(" · ")[0] || "Design review";

  return (
    <main className="mx-auto w-full max-w-[560px] px-5 py-10">
      <header className="mb-6 border-b border-border pb-4">
        <p className="label-caps mb-1">Design review</p>
        <h1 className="page-title">{title}</h1>
        <p className="mt-1.5 text-[12px] text-muted-foreground numeral">
          {ordered.length} {ordered.length === 1 ? "slide" : "slides"} · read-only · updated{" "}
          {project.updatedAt.toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })}
        </p>
      </header>

      <div className="space-y-5">
        {ordered.map((row, index) => {
          const document = row.document as StudioImageDocument;
          return (
            <figure key={row.id}>
              <div
                className="overflow-hidden rounded-xl border border-border"
                style={{ aspectRatio: `${document.canvas.width} / ${document.canvas.height}` }}
              >
                <TemplatePreview
                  canvas={document.canvas}
                  elements={document.elements}
                  className="size-full"
                  label={`Slide ${index + 1} of ${ordered.length}`}
                />
              </div>
              <figcaption className="mt-1.5 flex items-baseline justify-between gap-3 text-[11px] text-muted-foreground">
                <span>{document.set?.label || `Slide ${index + 1}`}</span>
                <span className="numeral">
                  {index + 1} / {ordered.length}
                </span>
              </figcaption>
            </figure>
          );
        })}
      </div>

      <p className="mt-8 border-t border-border pt-4 text-[11px] leading-relaxed text-muted-foreground">
        Shared for review only. Nothing on this page can edit the design, and the link stops working
        after 30 days or when the project is deleted.
      </p>
    </main>
  );
}
