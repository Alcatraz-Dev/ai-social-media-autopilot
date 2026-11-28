"use client";

import { useEffect, useState } from "react";
import { Check, Download, ExternalLink, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { StudioDocument } from "@/lib/studio/types";

interface ExportAsset {
  id: string;
  url: string;
  filename: string;
  width: number | null;
  height: number | null;
}

const QUALITY = [
  { id: "standard", label: "Standard", crf: 24, hint: "Smaller file" },
  { id: "high", label: "High", crf: 20, hint: "Recommended" },
  { id: "master", label: "Master", crf: 17, hint: "Largest file" },
] as const;

export function ExportDialog({
  document: doc,
  projectId,
  onClose,
}: {
  document: StudioDocument;
  projectId: string;
  onClose: () => void;
}) {
  const isVideo = doc.kind === "video";
  const [quality, setQuality] = useState<(typeof QUALITY)[number]["id"]>("high");
  const [fps, setFps] = useState(30);
  const [format, setFormat] = useState<"png" | "jpeg">("png");
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [asset, setAsset] = useState<ExportAsset | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !running) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, running]);

  const run = async () => {
    setRunning(true);
    setError(null);
    setAsset(null);
    setProgress(0);
    try {
      const response = await fetch("/api/studio/export", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          document: doc,
          projectId,
          settings: isVideo
            ? { fps, crf: QUALITY.find((entry) => entry.id === quality)?.crf ?? 20 }
            : { format, quality: quality === "master" ? 96 : quality === "high" ? 90 : 82, scale: 1 },
        }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        asset?: ExportAsset;
        jobId?: string;
        error?: string;
      };
      if (!response.ok || payload.error) {
        setError(payload.error ?? "The export failed.");
        setRunning(false);
        return;
      }

      if (payload.asset) {
        setAsset(payload.asset);
        setProgress(1);
        setRunning(false);
        toast.success("Export saved to your media library");
        return;
      }

      if (!payload.jobId) {
        setError("The renderer did not return a job.");
        setRunning(false);
        return;
      }

      // Poll the real FFmpeg progress reported by the render job.
      let done = false;
      while (!done) {
        await new Promise((resolve) => setTimeout(resolve, 700));
        const statusResponse = await fetch(`/api/studio/export?job=${payload.jobId}`);
        const status = (await statusResponse.json()) as {
          status?: string;
          progress?: number;
          mediaId?: string;
          url?: string;
          error?: string;
        };
        if (!statusResponse.ok) {
          setError(status.error ?? "The export job was lost. Try again.");
          done = true;
          break;
        }
        setProgress(status.progress ?? 0);
        if (status.status === "done" && status.mediaId && status.url) {
          setAsset({
            id: status.mediaId,
            url: status.url,
            filename: "Export",
            width: doc.canvas.width,
            height: doc.canvas.height,
          });
          setRunning(false);
          done = true;
          toast.success("Video rendered and saved to your media library");
        }
        if (status.status === "error") {
          setError(status.error ?? "The render failed.");
          setRunning(false);
          done = true;
        }
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The export failed.");
      setRunning(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close export dialog"
        onClick={() => !running && onClose()}
        className="absolute inset-0 bg-foreground/35 backdrop-blur-[1px]"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-title"
        className="relative w-full max-w-md rounded-xl bg-card p-4 shadow-[0_40px_120px_-40px_oklch(0_0_0/60%)] ring-1 ring-foreground/10"
      >
        <div className="flex items-start justify-between">
          <div>
            <p className="label-caps">Export</p>
            <h2 id="export-title" className="mt-1 font-display text-[20px] leading-tight">
              {isVideo ? "Render video" : "Export graphic"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={running}
            aria-label="Close"
            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
          >
            <X className="size-4" />
          </button>
        </div>

        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 border-y border-border py-2 text-[11px]">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Canvas</dt>
            <dd className="numeral">
              {doc.canvas.width}×{doc.canvas.height}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">{isVideo ? "Duration" : "Format"}</dt>
            <dd className="numeral">
              {isVideo ? `${doc.duration.toFixed(1)}s` : format === "png" ? "PNG" : "JPEG"}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Renderer</dt>
            <dd>{isVideo ? "FFmpeg · H.264" : "Sharp · SVG"}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Stored in</dt>
            <dd>Media library</dd>
          </div>
        </dl>

        {!isVideo ? (
          <div className="mt-3 space-y-2">
            <p className="label-caps">Format</p>
            <div className="flex gap-1.5">
              {(["png", "jpeg"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setFormat(value)}
                  aria-pressed={format === value}
                  className={`h-7 flex-1 rounded border text-[11.5px] ${
                    format === value
                      ? "border-foreground/25 bg-muted font-medium"
                      : "border-border text-muted-foreground hover:bg-muted/60"
                  }`}
                >
                  {value.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div>
              <p className="label-caps">Quality</p>
              <div className="mt-1 space-y-1">
                {QUALITY.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setQuality(entry.id)}
                    aria-pressed={quality === entry.id}
                    className={`flex w-full items-center justify-between rounded border px-2 py-1 text-[11px] ${
                      quality === entry.id
                        ? "border-foreground/25 bg-muted"
                        : "border-border text-muted-foreground hover:bg-muted/60"
                    }`}
                  >
                    {entry.label}
                    <span className="text-[9.5px] text-muted-foreground">{entry.hint}</span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="label-caps">Frame rate</p>
              <div className="mt-1 space-y-1">
                {[24, 30, 60].map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setFps(value)}
                    aria-pressed={fps === value}
                    className={`w-full rounded border px-2 py-1 text-[11px] numeral ${
                      fps === value
                        ? "border-foreground/25 bg-muted"
                        : "border-border text-muted-foreground hover:bg-muted/60"
                    }`}
                  >
                    {value} fps
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {(running || progress > 0) && !error && (
          <div className="mt-4">
            <div className="flex items-center justify-between text-[10.5px] text-muted-foreground">
              <span>{asset ? "Finished" : running ? "Rendering…" : "Queued"}</span>
              <span className="numeral">{Math.round(progress * 100)}%</span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={Math.round(progress * 100)}
              aria-valuemin={0}
              aria-valuemax={100}
              className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"
            >
              <div
                className="h-full bg-[var(--accent-ink)] transition-[width] duration-300"
                style={{ width: `${Math.max(2, progress * 100)}%` }}
              />
            </div>
            {!asset && (
              <p className="mt-1.5 text-[10px] leading-relaxed text-muted-foreground">
                Encoding runs on the server with FFmpeg. Keep this tab open; the percentage is
                reported by the encoder.
              </p>
            )}
          </div>
        )}

        {error && (
          <p className="mt-3 rounded-md bg-[var(--danger-soft)] px-2.5 py-2 text-[11px] leading-relaxed text-[var(--danger-ink)]">
            {error}
          </p>
        )}

        {asset && (
          <div className="mt-3 rounded-md border border-border bg-muted/40 p-2.5">
            <p className="flex items-center gap-1.5 text-[11px] font-medium">
              <Check className="size-3.5 text-[var(--success-ink)]" aria-hidden /> Saved to media
            </p>
            <p className="mt-0.5 truncate text-[10px] text-muted-foreground numeral">
              {asset.width}×{asset.height} · {asset.filename}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <a href={asset.url} download target="_blank" rel="noreferrer">
                <Button variant="outline" size="sm">
                  <Download className="size-3" aria-hidden /> Download
                </Button>
              </a>
              <a href={`/dashboard/publisher?media=${asset.id}`}>
                <Button size="sm">
                  <ExternalLink className="size-3" aria-hidden /> Schedule it
                </Button>
              </a>
            </div>
          </div>
        )}

        <div className="mt-4 flex items-center justify-end gap-2 border-t border-border pt-3">
          <Button variant="outline" size="sm" onClick={onClose} disabled={running}>
            Close
          </Button>
          <Button size="sm" onClick={() => void run()} disabled={running}>
            {running ? <Loader2 className="size-3 animate-spin" aria-hidden /> : null}
            {running ? "Rendering…" : asset ? "Export again" : isVideo ? "Render video" : "Export image"}
          </Button>
        </div>
      </div>
    </div>
  );
}
