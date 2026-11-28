"use client";

import { useRef, useState } from "react";
import { Film, Image as ImageIcon, Loader2, Plus, Upload } from "lucide-react";
import { toast } from "sonner";

export interface StudioMediaAsset {
  id: string;
  filename: string;
  mimeType: string;
  kind: string;
  width: number | null;
  height: number | null;
  url: string;
  durationSeconds?: number | null;
}

export function MediaPanel({
  assets,
  onUploaded,
  onInsert,
  insertLabel = "Add",
  filter,
}: {
  assets: StudioMediaAsset[];
  onUploaded: (asset: StudioMediaAsset) => void;
  onInsert: (asset: StudioMediaAsset) => void;
  insertLabel?: string;
  filter?: "image" | "video";
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const list = filter ? assets.filter((asset) => asset.kind === filter) : assets;

  const upload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(files).slice(0, 4)) {
        const body = new FormData();
        body.append("file", file);
        const response = await fetch("/api/media/upload", { method: "POST", body });
        const payload = (await response.json()) as {
          asset?: StudioMediaAsset;
          error?: string;
        };
        if (!response.ok || !payload.asset) {
          toast.error(payload.error ?? `Could not upload ${file.name}.`);
          continue;
        }
        onUploaded(payload.asset);
        toast.success(`${file.name} uploaded`);
      }
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <p className="label-caps">Media library</p>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5 text-[10.5px] text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
        >
          {uploading ? <Loader2 className="size-3 animate-spin" /> : <Upload className="size-3" />}
          Upload
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          className="sr-only"
          onChange={(event) => void upload(event.target.files)}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {list.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-4 text-center">
            <p className="text-[11px] font-medium">Nothing here yet</p>
            <p className="mt-1 text-[10.5px] leading-relaxed text-muted-foreground">
              Upload images or video, or pick from the media library in the dashboard.
            </p>
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-2">
            {list.map((asset) => (
              <li key={asset.id} className="group relative">
                <button
                  type="button"
                  onClick={() => onInsert(asset)}
                  className="block w-full overflow-hidden rounded-md bg-muted ring-1 ring-foreground/10 focus-visible:ring-[var(--accent-ink)]"
                  title={`${asset.filename} — click to insert`}
                >
                  <span className="relative block aspect-square">
                    {asset.kind === "video" ? (
                      <video src={asset.url} muted className="size-full object-cover" aria-hidden />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={asset.url} alt="" className="size-full object-cover" />
                    )}
                    <span className="absolute left-1 top-1 rounded bg-black/60 p-0.5 text-white">
                      {asset.kind === "video" ? (
                        <Film className="size-2.5" aria-hidden />
                      ) : (
                        <ImageIcon className="size-2.5" aria-hidden />
                      )}
                    </span>
                  </span>
                </button>
                <span className="mt-0.5 flex items-center justify-between gap-1">
                  <span className="min-w-0 flex-1 truncate text-[9.5px] text-muted-foreground">
                    {asset.filename}
                  </span>
                  <Plus className="size-2.5 shrink-0 text-muted-foreground" aria-hidden />
                </span>
                <span className="sr-only">{insertLabel}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
