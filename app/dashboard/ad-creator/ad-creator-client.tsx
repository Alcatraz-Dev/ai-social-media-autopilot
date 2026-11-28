"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Loader2, Sparkles, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PlatformIcon } from "@/components/platform-badge";
import { PLATFORM_LIST } from "@/lib/platforms";
import { buildAdProject, requestAdConcepts } from "@/app/dashboard/actions/studio";
import type { AdConcept } from "@/lib/studio/ai";
import { defaultAdCanvas } from "@/lib/studio/compose";
import type { StudioMediaAsset } from "@/components/studio/media-panel";

const OBJECTIVES = ["Sales", "Awareness", "Launch", "Retention", "Lead generation"];

export function AdCreatorClient({
  media,
  aiConfigured,
  defaultTone,
  brandName,
}: {
  media: StudioMediaAsset[];
  aiConfigured: boolean;
  defaultTone: string;
  brandName: string;
}) {
  const router = useRouter();
  const [product, setProduct] = useState("");
  const [audience, setAudience] = useState("");
  const [objective, setObjective] = useState(OBJECTIVES[0]);
  const [platform, setPlatform] = useState("instagram");
  const [format, setFormat] = useState<"video" | "image">("video");
  const [tone, setTone] = useState(defaultTone);
  const [productMediaId, setProductMediaId] = useState<string | null>(null);
  const [concepts, setConcepts] = useState<AdConcept[]>([]);
  const [model, setModel] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canvas = defaultAdCanvas(format, platform);

  const generate = async () => {
    setLoading(true);
    setError(null);
    setConcepts([]);
    setSelected(null);
    try {
      const result = await requestAdConcepts({
        product,
        audience,
        objective,
        platform,
        format,
        tone,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setConcepts(result.concepts);
      setModel(result.model);
      setSelected(0);
    } finally {
      setLoading(false);
    }
  };

  const build = async (concept: AdConcept) => {
    setBuilding(true);
    try {
      const chosen = media.find((asset) => asset.id === productMediaId);
      const result = await buildAdProject({
        concept,
        kind: format,
        platform,
        canvas: defaultAdCanvas(format, platform),
        productMediaId,
        productSrc: chosen?.url ?? null,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      router.push(
        `/dashboard/${format === "video" ? "video-studio" : "post-studio"}/${result.id}`,
      );
    } finally {
      setBuilding(false);
    }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] xl:items-start">
      <div className="space-y-3 xl:sticky xl:top-4">
        <section className="surface p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="label-caps flex items-center gap-2">
                <span className="numeral text-[10px] text-muted-foreground/60">01</span> The brief
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                Facts you enter here are the only product claims the AI may use.
              </p>
            </div>
            <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-[10px] text-muted-foreground numeral">
              {canvas.width}×{canvas.height}
            </span>
          </div>

          <div className="mt-3 space-y-3">
            <div>
              <Label htmlFor="product" className="label-caps">
                Product or offer
              </Label>
              <Textarea
                id="product"
                value={product}
                onChange={(event) => setProduct(event.target.value)}
                rows={3}
                placeholder="What is it, what does it do, what is the offer? Include the specifics you want kept."
                className="mt-1.5 resize-y text-[12.5px] leading-relaxed"
              />
            </div>

            <div>
              <Label htmlFor="audience" className="label-caps">
                Target audience
              </Label>
              <Input
                id="audience"
                value={audience}
                onChange={(event) => setAudience(event.target.value)}
                placeholder="Who is this for?"
                className="mt-1.5 h-8 text-[12.5px]"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="objective" className="label-caps">
                  Objective
                </Label>
                <select
                  id="objective"
                  value={objective}
                  onChange={(event) => setObjective(event.target.value)}
                  className="mt-1.5 h-8 w-full rounded border border-input bg-transparent px-2 text-[12px]"
                >
                  {OBJECTIVES.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="platform" className="label-caps">
                  Platform
                </Label>
                <div className="relative mt-1.5">
                  <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2">
                    <PlatformIcon platform={platform} size={16} />
                  </span>
                  <select
                    id="platform"
                    value={platform}
                    onChange={(event) => setPlatform(event.target.value)}
                    className="h-8 w-full appearance-none rounded border border-input bg-transparent pl-8 pr-2 text-[12px]"
                  >
                    {PLATFORM_LIST.map((entry) => (
                      <option key={entry.key} value={entry.key}>
                        {entry.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <Label className="label-caps">Format</Label>
                <div className="mt-1.5 flex gap-1">
                  {(["video", "image"] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setFormat(value)}
                      aria-pressed={format === value}
                      className={cn(
                        "h-8 flex-1 rounded border text-[12px] capitalize",
                        format === value
                          ? "border-foreground/25 bg-muted font-medium"
                          : "border-border text-muted-foreground hover:bg-muted/60",
                      )}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <Label htmlFor="tone" className="label-caps">
                  Tone
                </Label>
                <Input
                  id="tone"
                  value={tone}
                  onChange={(event) => setTone(event.target.value)}
                  className="mt-1.5 h-8 text-[12.5px]"
                />
              </div>
            </div>

            {media.some((asset) => asset.kind === "image") && (
              <div>
                <p className="label-caps">Product image (optional)</p>
                <div className="mt-1.5 grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                  {media
                    .filter((asset) => asset.kind === "image")
                    .slice(0, 12)
                    .map((asset) => (
                      <button
                        key={asset.id}
                        type="button"
                        onClick={() =>
                          setProductMediaId(productMediaId === asset.id ? null : asset.id)
                        }
                        aria-pressed={productMediaId === asset.id}
                        aria-label={`Use ${asset.filename}`}
                        className={cn(
                          "relative aspect-square overflow-hidden rounded border",
                          productMediaId === asset.id
                            ? "border-[var(--accent-ink)] ring-1 ring-[var(--accent-ink)]"
                            : "border-border",
                        )}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={asset.url} alt="" className="size-full object-cover" />
                        {productMediaId === asset.id && (
                          <span className="absolute right-0.5 top-0.5 rounded-full bg-[var(--accent-ink)] p-0.5 text-white">
                            <Check className="size-2" />
                          </span>
                        )}
                      </button>
                    ))}
                </div>
              </div>
            )}
          </div>

          <Button
            type="button"
            className="mt-4 w-full"
            onClick={() => void generate()}
            disabled={loading || product.trim().length < 4}
          >
            {loading ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Sparkles className="size-4" aria-hidden />
            )}
            {loading ? "Thinking…" : aiConfigured ? "Generate 3 concepts" : "AI not configured"}
          </Button>
          {!aiConfigured && (
            <p className="mt-2 rounded bg-[var(--warn-soft)] px-2.5 py-2 text-[10.5px] leading-relaxed text-[var(--warn-ink)]">
              Add AI_BASE_URL and AI_API_KEY to generate concepts. You can still build a blank
              composition and use the templates in the studio.
            </p>
          )}
          {error && (
            <p className="mt-2 rounded bg-[var(--danger-soft)] px-2.5 py-2 text-[10.5px] leading-relaxed text-[var(--danger-ink)]">
              {error}
            </p>
          )}
          {!aiConfigured && (
            <Button
              type="button"
              variant="outline"
              className="mt-2 w-full"
              onClick={() =>
                void build({
                  name: "Blank composition",
                  hook: product.slice(0, 120) || "Your headline",
                  angle: "",
                  visualStyle: "",
                  cta: "Learn more",
                  caption: "",
                  hashtags: [],
                  beats: [
                    { overlay: "The specific thing that changed", detail: "" },
                    { overlay: "Why it matters this week", detail: "" },
                  ],
                })
              }
            >
              Build a blank composition <ArrowRight className="size-3" aria-hidden />
            </Button>
          )}
        </section>

        <section className="surface p-3.5 text-[10.5px] leading-relaxed text-muted-foreground">
          <p className="label-caps mb-1.5 flex items-center justify-between gap-2 text-foreground">
            What gets generated
            <span className="font-normal normal-case tracking-normal">{brandName || "No brand set"}</span>
          </p>
          <p>
            Text, scripts, storyboards and styling come from your configured AI provider. The
            composition itself is assembled programmatically from those beats — no footage is
            generated, and nothing is claimed as AI-generated media.
          </p>
        </section>
      </div>

      <div className="min-w-0">
        <div className="mb-2 flex items-center justify-between gap-3 border-b border-border pb-2">
          <p className="label-caps flex items-center gap-2">
            <span className="numeral text-[10px] text-muted-foreground/60">02</span> Concepts
            {concepts.length > 0 && (
              <span className="numeral normal-case tracking-normal text-muted-foreground">
                {concepts.length}
              </span>
            )}
          </p>
          <p className="truncate text-[10px] text-muted-foreground">{model ?? "Awaiting a brief"}</p>
        </div>

        {concepts.length === 0 ? (
          <div className="overflow-hidden rounded-xl border border-dashed border-border bg-card/40">
            <div className="px-6 py-12 text-center">
              <Wand2 className="mx-auto size-5 text-muted-foreground" aria-hidden />
              <p className="mt-3 text-[13.5px] font-medium">No concepts yet</p>
              <p className="mx-auto mt-1 max-w-sm text-[12px] leading-relaxed text-muted-foreground">
                Describe the offer, pick the platform, and generate three directions. Each one becomes
                an editable timeline or canvas.
              </p>
            </div>
            <div className="grid border-t border-border text-[11px] text-muted-foreground sm:grid-cols-3 sm:divide-x sm:divide-border">
              {[
                ["Hook", "One claim the audience can repeat."],
                ["Beats", "A storyboard you can retime or delete."],
                ["Build", "A real document in the studio, not a mockup."],
              ].map(([label, copy]) => (
                <div key={label} className="border-b border-border px-4 py-3 last:border-b-0 sm:border-b-0">
                  <span className="label-caps mb-0.5 block text-foreground">{label}</span>
                  {copy}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {concepts.map((concept, index) => {
              const active = selected === index;
              return (
                <article
                  key={concept.name + index}
                  className={cn(
                    "surface relative overflow-hidden p-3.5 transition-colors",
                    active
                      ? "border-[var(--accent-ink)]/40 ring-1 ring-[var(--accent-ink)]/30"
                      : "hover:border-foreground/20",
                  )}
                >
                  {active && (
                    <span
                      aria-hidden
                      className="absolute inset-y-0 left-0 w-[2px] bg-[var(--accent-ink)]"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => setSelected(index)}
                    className="w-full text-left"
                    aria-pressed={active}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[12.5px] font-medium">{concept.name}</p>
                        <p className="mt-1 font-display text-[18px] leading-snug tracking-[-0.01em]">
                          {concept.hook}
                        </p>
                      </div>
                      {active && (
                        <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-[var(--accent-ink)] text-white">
                          <Check className="size-2.5" aria-hidden />
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                      {concept.angle}
                    </p>
                  </button>

                  <ol className="mt-2.5 space-y-1 border-t border-border pt-2">
                    {concept.beats.map((beat, beatIndex) => (
                      <li key={beatIndex} className="flex gap-2 text-[11px] leading-snug">
                        <span className="numeral text-muted-foreground">{beatIndex + 1}</span>
                        <span>
                          <span className="font-medium">{beat.overlay}</span>
                          {beat.detail ? (
                            <span className="text-muted-foreground"> — {beat.detail}</span>
                          ) : null}
                        </span>
                      </li>
                    ))}
                  </ol>

                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
                    <span>Style: {concept.visualStyle}</span>
                    <span>CTA: {concept.cta}</span>
                  </div>

                  {active && (
                    <Button
                      type="button"
                      size="sm"
                      className="mt-2.5 w-full"
                      onClick={() => void build(concept)}
                      disabled={building}
                    >
                      {building ? (
                        <Loader2 className="size-3 animate-spin" aria-hidden />
                      ) : (
                        <ArrowRight className="size-3" aria-hidden />
                      )}
                      Build editable {format}
                      <span className="opacity-60 numeral">
                        {canvas.width}×{canvas.height}
                      </span>
                    </Button>
                  )}
                </article>
              );
            })}
            <p className="px-1 text-[10px] leading-relaxed text-muted-foreground">
              Building opens the {format === "video" ? "video timeline" : "canvas"} with every beat as
              a clip or layer you can restyle, retime or delete.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
