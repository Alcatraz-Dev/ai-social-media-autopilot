import type { Metadata } from "next";
import Link from "next/link";
import { Search, Trash2 } from "lucide-react";
import { requireWorkspace } from "@/lib/session";
import { listWorkspaceMedia } from "@/lib/media-library";
import { isStorageConfigured } from "@/lib/env";
import { formatBytes, formatDate } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { Image as ImageIcon } from "lucide-react";
import { MediaUploader } from "@/components/media-uploader";
import { ConfirmForm } from "@/components/confirm-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { deleteMedia } from "../actions/media";

export const metadata: Metadata = { title: "Media library" };
export const dynamic = "force-dynamic";

export default async function MediaPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { workspace } = await requireWorkspace();
  const { q } = await searchParams;
  const assets = await listWorkspaceMedia(workspace.id, { search: q?.trim() || undefined });

  const images = assets.filter((asset) => asset.kind === "image").length;
  const videos = assets.length - images;
  const totalBytes = assets.reduce((sum, asset) => sum + asset.size, 0);

  return (
    <div>
      <PageHeader
        eyebrow="Library"
        title="Media"
        description={
          isStorageConfigured
            ? "Your library, kept private and served through short-lived signed links."
            : "Uploads are stored on this server for now. Cloud media storage is not switched on yet."
        }
        actions={
          <Link href="/dashboard/publisher">
            <Button variant="outline" size="lg">
              Compose with media
            </Button>
          </Link>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <form action="/dashboard/media" className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                name="q"
                defaultValue={q ?? ""}
                placeholder="Search filenames"
                className="h-8 pl-8 text-[12.5px]"
                aria-label="Search media"
              />
            </form>
            <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground numeral">
              <span><b className="font-medium text-foreground">{assets.length}</b> assets</span>
              <span><b className="font-medium text-foreground">{images}</b> images</span>
              <span><b className="font-medium text-foreground">{videos}</b> videos</span>
              <span>{formatBytes(totalBytes)}</span>
            </div>
          </div>

          {assets.length === 0 ? (
            <EmptyState
              icon={ImageIcon}
              title={q ? "No files match that search" : "The library is empty"}
              description="Upload images and video here, then attach them in the composer. Images are resized to 2048px and re-encoded with Sharp; videos are stored as uploaded."
            />
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {assets.map((asset) => (
                <li
                  key={asset.id}
                  className="group relative overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10 transition-shadow hover:shadow-[0_18px_44px_-34px_oklch(0_0_0/60%)]"
                >
                  <div className="relative aspect-square bg-muted">
                    {asset.kind === "video" ? (
                      <video src={asset.url} className="size-full object-cover" muted aria-hidden />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={asset.url} alt={asset.filename} className="size-full object-cover" />
                    )}
                    <span className="absolute left-1.5 top-1.5 rounded bg-black/60 px-1.5 py-0.5 text-[9.5px] font-medium uppercase tracking-wide text-white backdrop-blur-sm">
                      {asset.kind}
                    </span>
                    <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
                    <div className="absolute right-1.5 top-1.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      <ConfirmForm
                        action={deleteMedia}
                        fields={{ mediaId: asset.id }}
                        title="Delete this file?"
                        description="The file is removed from storage and detached from any draft. Posts already published keep their copy at the provider."
                        confirmLabel="Delete file"
                        destructive
                        className="flex size-6 items-center justify-center rounded bg-black/60 text-white hover:bg-black/80"
                      >
                        <Trash2 className="size-3" />
                      </ConfirmForm>
                    </div>
                  </div>
                  <div className="p-2">
                    <p className="truncate text-[11.5px] font-medium" title={asset.filename}>
                      {asset.filename}
                    </p>
                    <p className="mt-0.5 text-[10px] text-muted-foreground numeral">
                      {formatBytes(asset.size)}
                      {asset.width && asset.height ? ` · ${asset.width}×${asset.height}` : ""} ·{" "}
                      {formatDate(asset.createdAt)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <aside>
          <MediaUploader />
          <div className="mt-3 rounded-lg border border-border bg-card p-3 text-[11px] leading-relaxed text-muted-foreground">
            <p className="label-caps mb-1.5">Storage rules</p>
            <ul className="space-y-1">
              <li>Files stay private; downloads use expiring signed links.</li>
              <li>Images up to 15 MB, video up to 100 MB.</li>
              <li>Images are resized to 2048px and re-encoded.</li>
              <li>Videos are stored exactly as uploaded.</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
