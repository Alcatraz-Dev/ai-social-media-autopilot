import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { ProjectList } from "@/components/studio/project-list";
import { listStudioProjects } from "@/app/dashboard/actions/studio";

export const metadata: Metadata = { title: "Post studio" };
export const dynamic = "force-dynamic";

const STEPS = [
  ["01", "Compose", "Text, images and shapes on a real platform canvas, with layers, alignment and type controls."],
  ["02", "Render", "Sharp rasterises the composition to PNG or JPEG at the exact pixel size."],
  ["03", "Publish", "Exports become library assets, so the composer’s per-network checks still apply."],
] as const;

export default async function PostStudioPage() {
  const projects = await listStudioProjects("image");

  return (
    <div>
      <PageHeader
        eyebrow="Create"
        title="Post studio"
        description="A layer-based graphic editor for feed posts, stories, carousels and thumbnails. Every export is a real render at the platform size you picked."
        actions={
          <Link
            href="/dashboard/ad-creator"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-[12px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <Sparkles className="size-3.5" aria-hidden /> Start from an ad concept
          </Link>
        }
      />

      <ol className="mb-6 grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-3">
        {STEPS.map(([step, label, copy]) => (
          <li key={step} className="bg-background p-3.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="label-caps text-foreground">{label}</span>
              <span className="numeral text-[10px] text-muted-foreground/60">{step}</span>
            </div>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">{copy}</p>
          </li>
        ))}
      </ol>

      <ProjectList projects={projects} kind="image" />
    </div>
  );
}
