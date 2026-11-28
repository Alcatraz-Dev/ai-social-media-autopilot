"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  Images,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Loader2,
  Plus,
  Redo2,
  Shapes,
  SlidersHorizontal,
  Trash2,
  Type,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { useStudioHistory } from "@/hooks/use-studio-history";
import { saveStudioProject } from "@/app/dashboard/actions/studio";
import { IMAGE_TEMPLATES } from "@/lib/studio/templates";
import {
  CANVAS_PRESETS,
  createTextElement,
  newId,
  type StudioElement,
  type StudioImageDocument,
} from "@/lib/studio/types";
import { ExportDialog } from "@/components/studio/export-dialog";
import { Inspector } from "@/components/studio/inspector";
import { MediaPanel, type StudioMediaAsset } from "@/components/studio/media-panel";
import { StudioStage } from "@/components/studio/stage";

function ToolButton({
  icon: Icon,
  label,
  onClick,
  disabled,
}: {
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
    >
      <Icon className="size-3.5" aria-hidden />
      {label}
    </button>
  );
}

function makeText(canvas: { width: number; height: number }, content = "Your headline"): StudioElement {
  const base = createTextElement();
  return {
    ...base,
    id: newId("tx"),
    x: Math.round(canvas.width * 0.08),
    y: Math.round(canvas.height * 0.4),
    width: Math.round(canvas.width * 0.84),
    height: Math.round(canvas.height * 0.16),
    text: {
      ...base.text!,
      content,
      fontSize: Math.round(canvas.width * 0.075),
      letterSpacing: -Math.round(canvas.width * 0.001),
    },
  };
}

export function ImageEditor({
  project,
  media,
  businessName,
}: {
  project: { id: string; name: string; document: StudioImageDocument };
  media: StudioMediaAsset[];
  businessName: string;
}) {
  const history = useStudioHistory<StudioImageDocument>(project.document);
  const doc = history.present;

  const [name, setName] = useState(project.name);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [assets, setAssets] = useState(media);
  const [exporting, setExporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<"media" | "inspect" | null>(null);
  const [leftTab, setLeftTab] = useState<"templates" | "media">("media");
  const [rightTab, setRightTab] = useState<"properties" | "layers">("properties");

  const firstRun = useRef(true);
  const lastSaved = useRef({ json: JSON.stringify(project.document), name: project.name });

  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    // Never autosave an untouched document (also keeps StrictMode's double
    // mount from firing a pointless write).
    const json = JSON.stringify(doc);
    if (json === lastSaved.current.json && name === lastSaved.current.name) return;

    const timer = setTimeout(async () => {
      setSaving(true);
      const result = await saveStudioProject(project.id, doc, name);
      setSaving(false);
      if (result.ok) {
        lastSaved.current = { json, name };
        setSavedAt(
          new Date(result.savedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        );
      } else toast.error(result.error);
    }, 1100);
    return () => clearTimeout(timer);
  }, [doc, name, project.id]);

  const selected = doc.elements.find((element) => element.id === selectedId) ?? null;

  const replaceElement = useCallback(
    (id: string, patch: Partial<StudioElement>) => {
      history.replace((current) => ({
        ...current,
        elements: current.elements.map((element) =>
          element.id === id ? { ...element, ...patch } : element,
        ),
      }));
    },
    [history],
  );

  const commitElement = useCallback(
    (id: string, patch: Partial<StudioElement>) => {
      history.commit((current) => ({
        ...current,
        elements: current.elements.map((element) =>
          element.id === id ? { ...element, ...patch } : element,
        ),
      }));
    },
    [history],
  );

  const addText = () => {
    const element = makeText(doc.canvas);
    history.commit((current) => ({ ...current, elements: [...current.elements, element] }));
    setSelectedId(element.id);
  };

  const addShape = () => {
    const element: StudioElement = {
      id: newId("sh"),
      kind: "shape",
      x: Math.round(doc.canvas.width * 0.1),
      y: Math.round(doc.canvas.height * 0.7),
      width: Math.round(doc.canvas.width * 0.4),
      height: Math.round(doc.canvas.height * 0.05),
      rotation: 0,
      opacity: 1,
      locked: false,
      hidden: false,
      fit: "cover",
      radius: 4,
      motion: "none",
      shape: { type: "rect", fill: "#141414", stroke: null, strokeWidth: 0 },
    };
    history.commit((current) => ({ ...current, elements: [...current.elements, element] }));
    setSelectedId(element.id);
  };

  const addAsset = (asset: StudioMediaAsset) => {
    const ratio = (asset.width && asset.height ? asset.width / asset.height : 1) || 1;
    const width = Math.round(doc.canvas.width * 0.6);
    const element: StudioElement = {
      id: newId("im"),
      kind: "image",
      name: asset.filename,
      x: Math.round((doc.canvas.width - width) / 2),
      y: Math.round(doc.canvas.height * 0.15),
      width,
      height: Math.round(width / ratio),
      rotation: 0,
      opacity: 1,
      locked: false,
      hidden: false,
      mediaId: asset.id,
      src: asset.url,
      filename: asset.filename,
      fit: "cover",
      radius: 12,
      motion: "none",
    };
    history.commit((current) => ({ ...current, elements: [...current.elements, element] }));
    setSelectedId(element.id);
  };

  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    history.commit((current) => ({
      ...current,
      elements: current.elements.filter((element) => element.id !== selectedId),
    }));
    setSelectedId(null);
  }, [history, selectedId]);

  const duplicateSelected = useCallback(() => {
    if (!selected) return;
    const clone: StudioElement = {
      ...selected,
      id: newId(selected.kind === "text" ? "tx" : "el"),
      x: selected.x + 24,
      y: selected.y + 24,
    };
    history.commit((current) => ({ ...current, elements: [...current.elements, clone] }));
    setSelectedId(clone.id);
  }, [history, selected]);

  const reorder = (id: string, direction: 1 | -1) => {
    history.commit((current) => {
      const index = current.elements.findIndex((element) => element.id === id);
      const next = index + direction;
      if (index < 0 || next < 0 || next >= current.elements.length) return current;
      const elements = [...current.elements];
      const [moved] = elements.splice(index, 1);
      elements.splice(next, 0, moved);
      return { ...current, elements };
    });
  };

  const applyTemplate = (templateId: string) => {
    const template = IMAGE_TEMPLATES.find((entry) => entry.id === templateId);
    if (!template) return;
    const built = template.build({ canvas: doc.canvas, businessName });
    history.commit((current) => ({ ...current, elements: built.elements }));
    setSelectedId(null);
    toast.success(`${template.name} applied — everything stays editable`);
  };

  const actionsRef = useRef<{
    addText: () => void;
    deleteSelected: () => void;
    duplicateSelected: () => void;
  } | null>(null);

  useEffect(() => {
    actionsRef.current = { addText, deleteSelected, duplicateSelected };
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.matches("input, textarea, select, [contenteditable='true']")) return;
      const meta = event.metaKey || event.ctrlKey;
      const actions = actionsRef.current;
      if (meta && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) history.redo();
        else history.undo();
        return;
      }
      if (meta && event.key.toLowerCase() === "d") {
        event.preventDefault();
        actions?.duplicateSelected();
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        actions?.deleteSelected();
        return;
      }
      if (event.key.toLowerCase() === "t" && !meta) {
        event.preventDefault();
        actions?.addText();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [history]);

  const panelMedia = (
    <MediaPanel
      assets={assets}
      onUploaded={(asset) => setAssets((current) => [asset, ...current])}
      onInsert={(asset) => {
        addAsset(asset);
        setDrawer(null);
      }}
      insertLabel="Place on canvas"
      filter="image"
    />
  );

  const panelInspector = (
    <div className="flex min-h-0 flex-col">
      <Inspector
        element={selected}
        mode="image"
        timing={null}
        onChange={(patch) => selected && commitElement(selected.id, patch)}
        onTimingChange={() => undefined}
      />
    </div>
  );

  const panelLayers = (
    <div className="p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="label-caps">Layers</p>
        <span className="numeral text-[10px] text-muted-foreground">{doc.elements.length}</span>
      </div>
      <ul className="mt-2 space-y-0.5">
          {[...doc.elements].reverse().map((element) => (
            <li
              key={element.id}
              className={cn(
                "flex items-center gap-1 rounded px-1.5 py-1 text-[10.5px]",
                selectedId === element.id ? "bg-[var(--accent-soft)]" : "hover:bg-muted/60",
              )}
            >
              <button
                type="button"
                onClick={() => setSelectedId(element.id)}
                className="min-w-0 flex-1 truncate text-left"
              >
                {element.kind === "text"
                  ? element.text?.content || "Text"
                  : element.name || element.kind}
              </button>
              <button
                type="button"
                aria-label={element.hidden ? "Show layer" : "Hide layer"}
                onClick={() => commitElement(element.id, { hidden: !element.hidden })}
                className="rounded p-0.5 text-muted-foreground hover:text-foreground"
              >
                {element.hidden ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
              </button>
              <button
                type="button"
                aria-label="Move layer up"
                onClick={() => reorder(element.id, 1)}
                className="rounded p-0.5 text-muted-foreground hover:text-foreground"
              >
                <ChevronUp className="size-3" />
              </button>
              <button
                type="button"
                aria-label="Move layer down"
                onClick={() => reorder(element.id, -1)}
                className="rounded p-0.5 text-muted-foreground hover:text-foreground"
              >
                <ChevronDown className="size-3" />
              </button>
            </li>
          ))}
          {doc.elements.length === 0 && (
            <li className="px-1.5 py-1 text-[10.5px] text-muted-foreground">No layers yet.</li>
          )}
      </ul>
      <p className="mt-2 px-1.5 text-[10px] leading-relaxed text-muted-foreground">
        Top of this list is the front of the canvas.
      </p>
    </div>
  );

  const templateList = (
    <div className="space-y-1">
      {IMAGE_TEMPLATES.map((template) => (
        <button
          key={template.id}
          type="button"
          onClick={() => applyTemplate(template.id)}
          className="w-full rounded-lg border border-border px-2.5 py-2 text-left transition-colors hover:border-foreground/20 hover:bg-muted/60"
        >
          <span className="block text-[11.5px] font-medium">{template.name}</span>
          <span className="mt-0.5 block text-[10px] leading-snug text-muted-foreground">
            {template.hint}
          </span>
        </button>
      ))}
    </div>
  );

  const assetsPanel = (
    <div className="flex min-h-0 flex-col">
      <div className="flex shrink-0 border-b border-border">
        {(
          [
            ["media", "Media", Images],
            ["templates", "Templates", LayoutTemplate],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setLeftTab(id)}
            aria-pressed={leftTab === id}
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 border-b-2 px-2 py-2 text-[10.5px] transition-colors",
              leftTab === id
                ? "border-foreground font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-3" aria-hidden />
            {label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {leftTab === "templates" ? <div className="p-2">{templateList}</div> : panelMedia}
      </div>
    </div>
  );

  return (
    <div className="flex w-full min-w-0 flex-col overflow-x-hidden lg:h-[calc(100dvh-108px)]">
      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-2">
        <Link
          href="/dashboard/post-studio"
          aria-label="Back to post studio"
          className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
        </Link>
        <div className="min-w-0 flex-1">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-label="Project name"
            className="w-full max-w-[420px] truncate rounded border border-transparent px-1 text-[15px] font-medium tracking-[-0.01em] outline-none transition-colors hover:border-border focus-visible:border-ring"
          />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 px-1 text-[10.5px] text-muted-foreground">
            <span className="numeral">
              {doc.canvas.width}×{doc.canvas.height}
            </span>
            <span aria-hidden>·</span>
            <span className="numeral">{doc.elements.length} layers</span>
            <span aria-hidden>·</span>
            <span className="inline-flex items-center gap-1 numeral">
              {saving ? (
                <>
                  <Loader2 className="size-2.5 animate-spin" aria-hidden /> Saving…
                </>
              ) : savedAt ? (
                <>
                  <Check className="size-2.5 text-[var(--success-ink)]" aria-hidden /> Saved {savedAt}
                </>
              ) : (
                "Autosave on"
              )}
            </span>
          </div>
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={history.undo}
            disabled={!history.canUndo}
            aria-label="Undo"
            className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
          >
            <Undo2 className="size-4" />
          </button>
          <button
            type="button"
            onClick={history.redo}
            disabled={!history.canRedo}
            aria-label="Redo"
            className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
          >
            <Redo2 className="size-4" />
          </button>
          <span className="mx-0.5 h-4 w-px bg-border" aria-hidden />
          <Button size="sm" onClick={() => setExporting(true)}>
            <Upload className="size-3" aria-hidden /> Export
          </Button>
        </div>

        <div className="flex basis-full items-center gap-0.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <ToolButton icon={Type} label="Text" onClick={addText} />
          <ToolButton icon={Shapes} label="Shape" onClick={addShape} />
          <span className="mx-1 h-3.5 w-px shrink-0 bg-border" aria-hidden />
          <select
            value={`${doc.canvas.width}x${doc.canvas.height}`}
            onChange={(event) => {
              const preset = CANVAS_PRESETS.find(
                (entry) => `${entry.width}x${entry.height}` === event.target.value,
              );
              if (!preset) return;
              history.commit((current) => ({
                ...current,
                canvas: { ...current.canvas, width: preset.width, height: preset.height },
              }));
            }}
            aria-label="Canvas size"
            className="h-7 shrink-0 rounded-md border border-input bg-transparent px-1.5 text-[11px]"
          >
            {CANVAS_PRESETS.map((preset) => (
              <option key={preset.id} value={`${preset.width}x${preset.height}`}>
                {preset.label} · {preset.hint}
              </option>
            ))}
          </select>
          <span className="ml-auto hidden shrink-0 items-center gap-1.5 pr-1 text-[10px] text-muted-foreground lg:flex">
            <kbd className="rounded border border-border px-1 font-sans">⌘Z</kbd> undo
            <kbd className="rounded border border-border px-1 font-sans">⌫</kbd> delete
            <kbd className="rounded border border-border px-1 font-sans">T</kbd> text
          </span>
        </div>
      </div>

      <div className="flex items-center gap-0.5 border-b border-border py-1.5 xl:hidden">
        {(
          [
            ["media", "Assets", Images],
            ["inspect", "Properties", SlidersHorizontal],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setDrawer(drawer === id ? null : id)}
            aria-pressed={drawer === id}
            className={cn(
              "flex h-7 flex-1 items-center justify-center gap-1.5 rounded-md border text-[10.5px] transition-colors",
              drawer === id
                ? "border-foreground/20 bg-muted font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:bg-muted/60",
            )}
          >
            <Icon className="size-3" aria-hidden />
            {label}
          </button>
        ))}
      </div>

      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col lg:flex-row">
        <aside className="hidden w-[236px] shrink-0 border-r border-border lg:flex lg:flex-col">
          {assetsPanel}
        </aside>

        <main className="flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden bg-muted/20">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5">
            <p className="label-caps">
              Canvas · {doc.canvas.width}×{doc.canvas.height}
            </p>
            <label className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
              Background
              <input
                type="color"
                value={doc.canvas.background}
                onChange={(event) =>
                  history.commit((current) => ({
                    ...current,
                    canvas: { ...current.canvas, background: event.target.value },
                  }))
                }
                aria-label="Canvas background colour"
                className="h-5 w-8 rounded border border-input bg-transparent"
              />
            </label>
          </div>
          <div
            className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-3 pb-2 sm:px-5"
            style={{
              backgroundImage:
                "radial-gradient(circle at 1px 1px, var(--border) 1px, transparent 0)",
              backgroundSize: "22px 22px",
            }}
          >
            <StudioStage
              canvas={doc.canvas}
              elements={doc.elements}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onChange={replaceElement}
              onInteractionStart={history.snapshot}
              className="min-h-[180px] p-0"
              emptyHint="Add text, a shape or an image from the assets panel — or start from a template."
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-border bg-card px-3 py-1.5">
            <Button variant="outline" size="sm" onClick={duplicateSelected} disabled={!selected}>
              <Copy className="size-3" aria-hidden /> Duplicate
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={deleteSelected}
              disabled={!selected}
              className="text-[var(--danger-ink)]"
            >
              <Trash2 className="size-3" aria-hidden /> Delete
            </Button>
            <span className="ml-auto inline-flex items-center gap-1 text-[10px] text-muted-foreground">
              <ImageIcon className="size-2.5" aria-hidden /> Drag to move · corners to resize
            </span>
          </div>
        </main>

        <aside className="hidden w-[288px] shrink-0 flex-col overflow-hidden border-l border-border xl:flex">
          <div className="flex shrink-0 border-b border-border">
            {(
              [
                ["properties", "Properties", SlidersHorizontal],
                ["layers", "Layers", Layers],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setRightTab(id)}
                aria-pressed={rightTab === id}
                className={cn(
                  "flex flex-1 items-center justify-center gap-1.5 border-b-2 px-3 py-2 text-[10.5px] transition-colors",
                  rightTab === id
                    ? "border-foreground font-medium text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-3" aria-hidden />
                {label}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {rightTab === "properties" ? panelInspector : panelLayers}
          </div>
        </aside>

        {drawer && (
          <div
            className="fixed inset-0 z-50 flex justify-end xl:hidden"
            role="dialog"
            aria-modal="true"
            aria-label={drawer === "media" ? "Assets" : "Properties"}
          >
            <button
              type="button"
              aria-label="Close panel"
              onClick={() => setDrawer(null)}
              className="absolute inset-0 bg-foreground/40 backdrop-blur-[1px]"
            />
            <div className="relative flex h-full w-[90%] max-w-[380px] flex-col border-l border-border bg-card shadow-2xl">
              <div className="flex h-11 shrink-0 items-center justify-between border-b border-border px-3">
                <span className="text-[12px] font-medium">
                  {drawer === "media" ? "Assets" : "Properties"}
                </span>
                <button
                  type="button"
                  onClick={() => setDrawer(null)}
                  aria-label="Close panel"
                  className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto">
                {drawer === "media" ? assetsPanel : (
                  <div>
                    {panelInspector}
                    <div className="border-t border-border">{panelLayers}</div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-border py-1.5 text-[10px] text-muted-foreground">
        <span className="inline-flex items-center gap-1 truncate">
          <Plus className="size-2.5 shrink-0" aria-hidden /> Tap an asset to place it on the canvas.
        </span>
        <span className="shrink-0 numeral">{doc.elements.length} layers</span>
      </div>

      {exporting && (
        <ExportDialog document={doc} projectId={project.id} onClose={() => setExporting(false)} />
      )}
    </div>
  );
}
