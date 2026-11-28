import "server-only";

import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { renderOverlayPng } from "@/lib/studio/render-image";
import { kineticWords, overlayMotion } from "@/lib/studio/motion";
import type { SvgAsset } from "@/lib/studio/svg";
import {
  clipToElement,
  documentDuration,
  type StudioVideoClip,
  type StudioVideoDocument,
} from "@/lib/studio/types";

/**
 * FFmpeg is the renderer. It is not bundled: deployments must provide it on
 * PATH (or set FFMPEG_PATH / FFPROBE_PATH) — the export route reports a clear
 * configuration error when it is missing rather than faking a render.
 */
export function ffmpegPath(): string {
  return process.env.FFMPEG_PATH?.trim() || "ffmpeg";
}
export function ffprobePath(): string {
  return process.env.FFPROBE_PATH?.trim() || "ffprobe";
}

export class RendererUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RendererUnavailableError";
  }
}

export interface VideoExportSettings {
  width: number;
  height: number;
  fps: number;
  /** 18 ≈ visually lossless, 26 ≈ small social file. */
  crf: number;
  audioBitrate: string;
}

export const DEFAULT_VIDEO_SETTINGS: VideoExportSettings = {
  width: 1080,
  height: 1920,
  fps: 30,
  crf: 21,
  audioBitrate: "128k",
};

interface ProbeResult {
  duration: number;
  hasAudio: boolean;
}

async function probe(file: string): Promise<ProbeResult> {
  return new Promise((resolve) => {
    const child = spawn(ffprobePath(), [
      "-v",
      "error",
      "-print_format",
      "json",
      "-show_format",
      "-show_streams",
      file,
    ]);
    let stdout = "";
    child.stdout.on("data", (chunk) => (stdout += chunk.toString()));
    child.on("error", () => resolve({ duration: 0, hasAudio: false }));
    child.on("close", () => {
      try {
        const parsed = JSON.parse(stdout) as {
          streams?: Array<{ codec_type?: string }>;
          format?: { duration?: string };
        };
        resolve({
          duration: Number(parsed.format?.duration ?? 0) || 0,
          hasAudio: (parsed.streams ?? []).some((stream) => stream.codec_type === "audio"),
        });
      } catch {
        resolve({ duration: 0, hasAudio: false });
      }
    });
  });
}

function runFfmpeg(args: string[], totalSeconds: number, onProgress: (value: number) => void) {
  return new Promise<string>((resolve, reject) => {
    const child = spawn(ffmpegPath(), ["-hide_banner", "-progress", "pipe:1", "-nostats", ...args]);
    let stderr = "";
    let stdout = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
      const match = [...stdout.matchAll(/out_time_ms=(\d+)/g)].pop();
      if (match && totalSeconds > 0) {
        onProgress(Math.min(0.99, Number(match[1]) / 1_000_000 / totalSeconds));
      }
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString().slice(0, 4000);
    });
    child.on("error", (error) => reject(new RendererUnavailableError(error.message)));
    child.on("close", (code) => {
      if (code === 0) resolve(stderr);
      else reject(new Error(stderr.trim().split("\n").slice(-4).join(" ") || `ffmpeg exited ${code}`));
    });
  });
}

export interface RenderVideoOptions {
  doc: StudioVideoDocument;
  settings?: Partial<VideoExportSettings>;
  /** Resolves a workspace media id to its bytes; the renderer owns temp files. */
  loadMedia: (mediaId: string) => Promise<{ buffer: Buffer; mimeType: string } | null>;
  onProgress?: (value: number) => void;
}

export interface PreparedMedia {
  file: string;
  asset: SvgAsset;
  hasAudio: boolean;
  duration: number;
}

export async function renderVideoDocument(options: RenderVideoOptions): Promise<{
  buffer: Buffer;
  width: number;
  height: number;
  duration: number;
}> {
  const doc = options.doc;
  const settings = { ...DEFAULT_VIDEO_SETTINGS, ...options.settings };
  const width = Math.round(settings.width / 2) * 2;
  const height = Math.round(settings.height / 2) * 2;
  const fps = settings.fps;
  const total = documentDuration(doc);
  const onProgress = options.onProgress ?? (() => undefined);

  const workDir = await mkdtemp(path.join(os.tmpdir(), "socialiq-studio-"));
  const inputs: string[] = [];
  const filters: string[] = [];
  const segments: string[] = [];
  const media = new Map<string, PreparedMedia>();
  const overlayAssets = new Map<string, SvgAsset>();

  let inputCount = 0;
  const pushInput = (args: string[]): number => {
    const index = inputCount;
    inputs.push(...args);
    inputCount += 1;
    return index;
  };

  try {
    // Download each referenced asset once so the render graph stays local.
    const mediaIds = new Set(doc.clips.map((clip) => clip.mediaId).filter(Boolean) as string[]);
    let mediaIndex = 0;
    for (const mediaId of mediaIds) {
      const loaded = await options.loadMedia(mediaId);
      if (!loaded) continue;
      const ext = loaded.mimeType.split("/")[1]?.replace("quicktime", "mov") ?? "bin";
      const file = path.join(workDir, `source-${mediaIndex}.${ext}`);
      await writeFile(file, loaded.buffer);
      const info = await probe(file);
      const asset = { buffer: loaded.buffer, mimeType: loaded.mimeType };
      media.set(mediaId, { file, asset, hasAudio: info.hasAudio, duration: info.duration });
      overlayAssets.set(mediaId, asset);
      mediaIndex += 1;
    }
    const trackKinds = new Map(doc.tracks.map((track) => [track.id, track]));
    const visible = doc.clips.filter((clip) => {
      const track = trackKinds.get(clip.trackId);
      return track ? !track.hidden && !track.muted : true;
    });
    const baseClips = visible
      .filter((clip) => {
        const track = trackKinds.get(clip.trackId);
        return (track?.kind ?? "video") === "video" && (clip.type === "video" || clip.type === "image");
      })
      .sort((a, b) => a.start - b.start);

    let cursor = 0;
    let segmentIndex = 0;
    const pushGap = (duration: number) => {
      if (duration <= 0.01) return;
      filters.push(
        `color=c=${doc.canvas.background.replace("#", "0x")}:s=${width}x${height}:r=${fps}:d=${duration.toFixed(3)},format=yuv420p[v${segmentIndex}]`,
      );
      filters.push(
        `anullsrc=r=48000:cl=stereo,atrim=duration=${duration.toFixed(3)},asetpts=PTS-STARTPTS[a${segmentIndex}]`,
      );
      segments.push(`[v${segmentIndex}][a${segmentIndex}]`);
      segmentIndex += 1;
      cursor += duration;
    };

    for (const clip of baseClips) {
      if (clip.start > cursor + 0.01) pushGap(clip.start - cursor);
      const source = clip.mediaId ? media.get(clip.mediaId) : null;
      if (!source) {
        pushGap(clip.duration);
        continue;
      }
      const inputIndex = pushInput(
        clip.type === "image"
          ? ["-loop", "1", "-t", clip.duration.toFixed(3), "-i", source.file]
          : [
              "-ss",
              Math.max(0, clip.trimStart).toFixed(3),
              "-t",
              clip.duration.toFixed(3),
              "-i",
              source.file,
            ],
      );
      filters.push(
        `[${inputIndex}:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1,fps=${fps},trim=duration=${clip.duration.toFixed(3)},setpts=PTS-STARTPTS[v${segmentIndex}]`,
      );
      const muted = !doc.originalAudio || (trackKinds.get(clip.trackId)?.muted ?? false);
      if (clip.type === "video" && source.hasAudio && !muted) {
        filters.push(
          `[${inputIndex}:a]atrim=duration=${clip.duration.toFixed(3)},asetpts=PTS-STARTPTS,volume=${clip.volume.toFixed(2)}[a${segmentIndex}]`,
        );
      } else {
        filters.push(
          `anullsrc=r=48000:cl=stereo,atrim=duration=${clip.duration.toFixed(3)},asetpts=PTS-STARTPTS[a${segmentIndex}]`,
        );
      }
      segments.push(`[v${segmentIndex}][a${segmentIndex}]`);
      segmentIndex += 1;
      cursor = clip.start + clip.duration;
    }
    if (total > cursor + 0.01) pushGap(total - cursor);

    if (segments.length === 0) {
      throw new Error("The timeline is empty — add a video, image or text clip before exporting.");
    }

    filters.push(
      `${segments.join("")}concat=n=${segments.length}:v=1:a=1[basev][basea0]`,
    );

    // Overlay clips: text, images and shapes on non-video tracks.
    const overlayClips: Array<{ clip: StudioVideoClip; element: ReturnType<typeof clipToElement> }> = [];
    for (const clip of visible) {
      const track = trackKinds.get(clip.trackId);
      if ((track?.kind ?? "video") === "video") continue;
      if (clip.type !== "text" && clip.type !== "image" && clip.type !== "shape") continue;
      overlayClips.push({ clip, element: clipToElement(clip) });
      if (clip.type === "text" && clip.motion === "kinetic" && clip.text) {
        const words = kineticWords(clip.text.content);
        if (words.length > 1) {
          overlayClips.pop();
          const slice = clip.duration / words.length;
          words.forEach((word, index) => {
            overlayClips.push({
              clip: {
                ...clip,
                id: `${clip.id}_w${index}`,
                start: clip.start + slice * index,
                duration: slice,
                motion: "fade",
                text: { ...clip.text!, content: word },
              },
              element: clipToElement({
                ...clip,
                id: `${clip.id}_w${index}`,
                motion: "fade",
                text: { ...clip.text!, content: word },
              }),
            });
          });
        }
      }
    }
    overlayClips.sort((a, b) => a.clip.start - b.clip.start);

    let lastVideoLabel = "basev";
    let overlayIndex = 0;
    for (const entry of overlayClips) {
      const png = await renderOverlayPng(entry.element, doc.canvas, overlayAssets);
      const file = path.join(workDir, `overlay-${overlayIndex}.png`);
      await writeFile(file, png);
      const inputIndex = pushInput([
        "-loop",
        "1",
        "-t",
        entry.clip.duration.toFixed(3),
        "-i",
        file,
      ]);
      const fade = Math.min(0.45, entry.clip.duration / 4);
      const motion = overlayMotion(entry.clip.motion);
      const fadeFilters = motion.fade
        ? `,fade=t=in:st=0:d=${fade.toFixed(2)}:alpha=1,fade=t=out:st=${Math.max(0, entry.clip.duration - fade).toFixed(2)}:d=${fade.toFixed(2)}:alpha=1`
        : "";
      filters.push(
        `[${inputIndex}:v]format=rgba${fadeFilters},setpts=PTS-STARTPTS+${entry.clip.start.toFixed(3)}/TB[ov${overlayIndex}]`,
      );
      const xExpr = motion.offsetX
        ? `x='${motion.offsetX}*(1-min(max((t-${entry.clip.start})/0.55,0),1))'`
        : "x=0";
      const yExpr = motion.offsetY
        ? `y='${motion.offsetY}*(1-min(max((t-${entry.clip.start})/0.55,0),1))'`
        : "y=0";
      filters.push(
        `[${lastVideoLabel}][ov${overlayIndex}]overlay=${xExpr}:${yExpr}:enable='between(t,${entry.clip.start.toFixed(3)},${(entry.clip.start + entry.clip.duration).toFixed(3)})':eof_action=pass[tmp${overlayIndex}]`,
      );
      lastVideoLabel = `tmp${overlayIndex}`;
      overlayIndex += 1;
    }

    // Music / audio-track clips.
    const audioClips = visible.filter((clip) => clip.type === "audio" && clip.mediaId);
    let audioLabel = "basea0";
    if (audioClips.length > 0) {
      const mixLabels = [audioLabel];
      for (const clip of audioClips) {
        const source = media.get(clip.mediaId!);
        if (!source) continue;
        const inputIndex = pushInput([
          "-ss",
          clip.trimStart.toFixed(3),
          "-t",
          clip.duration.toFixed(3),
          "-i",
          source.file,
        ]);
        filters.push(
          `[${inputIndex}:a]atrim=duration=${clip.duration.toFixed(3)},asetpts=PTS-STARTPTS,adelay=${Math.round(clip.start * 1000)}|${Math.round(clip.start * 1000)},volume=${(clip.volume * 0.6).toFixed(2)}[mus${inputIndex}]`,
        );
        mixLabels.push(`mus${inputIndex}`);
      }
      if (mixLabels.length > 1) {
        filters.push(`${mixLabels.map((label) => `[${label}]`).join("")}amix=inputs=${mixLabels.length}:duration=first:dropout_transition=0[outa]`);
        audioLabel = "outa";
      }
    }

    const output = path.join(workDir, "export.mp4");
    const args = [
      ...inputs,
      "-filter_complex",
      filters.join(";"),
      "-map",
      `[${lastVideoLabel}]`,
      "-map",
      `[${audioLabel}]`,
      "-t",
      total.toFixed(3),
      "-r",
      String(fps),
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      String(settings.crf),
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      settings.audioBitrate,
      "-movflags",
      "+faststart",
      "-y",
      output,
    ];

    await runFfmpeg(args, total, onProgress);
    onProgress(0.99);

    const { readFile } = await import("node:fs/promises");
    const buffer = await readFile(output);
    return { buffer, width, height, duration: total };
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => undefined);
  }
}


