import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { ProjectList } from "@/components/studio/project-list";
import { listStudioProjects } from "@/app/dashboard/actions/studio";

export const metadata: Metadata = { title: "Video studio" };
export const dynamic = "force-dynamic";

const STEPS = [
  ["01", "Edit", "Trim, split, layer and animate on a real timeline. Every change is undoable and autosaved."],
  ["02", "Render", "FFmpeg encodes an MP4 at your canvas size on the server — not a screen recording."],
  ["03", "Publish", "Exports land in the media library, ready for the existing composer and scheduler."],
] as const;

export default async function VideoStudioPage() {
  const projects = await listStudioProjects("video");

  return (
    <div>
      <PageHeader
        eyebrow="Create"
        title="Video studio"
        description="A timeline editor with real rendering. Cut, layer and animate, then export an MP4 with FFmpeg and schedule it without leaving the app."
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

      <ProjectList projects={projects} kind="video" />
    </div>
  );
}
