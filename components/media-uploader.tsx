"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "cn";

export interface UploadedAsset {
  id: string;
  filename: string;
  mimeType: string;
  kind: string;
  size: number;
  width: number | null;
  height: number | null;
  url: string;
}

export function MediaUploader({
  onUploaded,
  className,
  compact = false,
}: {
  onUploaded?: (assets: UploadedAsset[]) => void;
  className?: string;
  compact?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [progress, setProgress] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);

  const upload = (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0 || progress !== null) return;

    setProgress(0);
    let completed = 0;
    const uploaded: UploadedAsset[] = [];
    let failed = 0;

    list.forEach((file) => {
      const formData = new FormData();
      formData.append("file", file);
      const request = new XMLHttpRequest();
      request.open("POST", "/api/media/upload");

      request.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          const fileShare = event.loaded / event.total;
          setProgress(Math.round(((completed + fileShare) / list.length) * 100));
        }
      };

      request.onload = () => {
        completed += 1;
        if (request.status >= 200 && request.status < 300) {
          try {
            const payload = JSON.parse(request.responseText) as { asset: UploadedAsset };
            uploaded.push(payload.asset);
          } catch {
            failed += 1;
          }
        } else {
          failed += 1;
          try {
            const payload = JSON.parse(request.responseText) as { error?: string };
            toast.error(payload.error ?? `${file.name} could not be uploaded.`);
          } catch {
            toast.error(`${file.name} could not be uploaded.`);
          }
        }

        if (completed === list.length) {
          setProgress(null);
          if (uploaded.length > 0) {
            toast.success(`${uploaded.length} file${uploaded.length === 1 ? "" : "s"} uploaded`);
            onUploaded?.(uploaded);
            router.refresh();
          }
          if (failed === 0) {
            if (inputRef.current) inputRef.current.value = "";
          }
        }
      };

      request.onerror = () => {
        completed += 1;
        failed += 1;
        toast.error(`${file.name} failed to upload.`);
        if (completed === list.length) setProgress(null);
      };

      request.send(formData);
    });
  };

  return (
    <div className={className}>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          upload(event.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card/50 text-center transition-colors",
          compact ? "px-4 py-5" : "px-6 py-10",
          dragging && "border-[var(--accent-ink)] bg-[var(--accent-soft)]",
        )}
      >
        <span className="mb-2 flex size-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          {progress !== null ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
        </span>
        <p className="text-[12.5px] font-medium">
          {progress !== null ? `Uploading… ${progress}%` : "Drop images or video here"}
        </p>
        <p className="mt-0.5 text-[11px] text-muted-foreground">
          JPEG, PNG, WebP, GIF to 15 MB · MP4, MOV, WebM to 100 MB
        </p>
        {progress !== null ? (
          <div className="mt-3 h-1 w-40 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-[var(--accent-ink)] transition-[width] duration-150"
              style={{ width: `${progress}%` }}
            />
          </div>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => inputRef.current?.click()}
          >
            <Upload className="size-3.5" aria-hidden /> Choose files
          </Button>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm"
          multiple
          className="sr-only"
          onChange={(event) => {
            if (event.target.files) upload(event.target.files);
          }}
        />
      </div>
    </div>
  );
}
