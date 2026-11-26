import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireWorkspace } from "@/lib/session";
import { isAiConfigured } from "@/lib/env";
import { listAiModels, type AiModel } from "@/lib/ai";
import { aiUsageThisMonth } from "@/lib/ai";
import { PageHeader } from "@/components/page-header";
import { formatNumber } from "@/lib/format";
import { BrandAndAiForm } from "../settings-forms";

export const metadata: Metadata = { title: "AI & brand voice" };
export const dynamic = "force-dynamic";

export default async function AiSettingsPage() {
  const { workspace, brand, ai } = await requireWorkspace();

  let models: AiModel[] = [];
  let modelError: string | null = null;
  if (isAiConfigured) {
    try {
      models = await listAiModels();
    } catch (error) {
      modelError = error instanceof Error ? error.message : "Could not load the model list.";
    }
  }

  const usage = await aiUsageThisMonth(workspace.id);

  return (
    <div>
      <Link
        href="/dashboard/settings"
        className="mb-4 inline-flex items-center gap-1.5 text-[12px] text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden /> Settings
      </Link>
      <PageHeader
        eyebrow="Intelligence"
        title="AI & brand voice"
        description="The model, the budget, and the only facts the AI is allowed to state."
      />

      <div className="mb-4 grid gap-2 sm:grid-cols-3">
        <div className="surface p-3">
          <p className="label-caps">Provider</p>
          <p className="mt-1 text-[12.5px] font-medium">
            {isAiConfigured ? "CloudHike AI (configured)" : "Not configured"}
          </p>
        </div>
        <div className="surface p-3">
          <p className="label-caps">Models available</p>
          <p className="mt-1 text-[12.5px] font-medium">
            {models.length > 0 ? `${models.length} from the live catalog` : "—"}
          </p>
        </div>
        <div className="surface p-3">
          <p className="label-caps">Tokens used · 30 days</p>
          <p className="mt-1 numeral text-[12.5px] font-medium">
            {formatNumber(usage.totals.prompt + usage.totals.completion)} of{" "}
            {formatNumber(ai?.monthlyTokenBudget ?? 200000)}
          </p>
        </div>
      </div>

      {modelError && (
        <p className="mb-4 rounded-lg border border-[var(--danger-ink)]/20 bg-[var(--danger-soft)] px-3 py-2 text-[11.5px] text-[var(--danger-ink)]">
          {modelError}
        </p>
      )}

      <div className="surface max-w-3xl p-4">
        <BrandAndAiForm
          brand={{
            businessName: brand?.businessName ?? "",
            description: brand?.description ?? "",
            audience: brand?.audience ?? "",
            voice: brand?.voice ?? "",
            languages: brand?.languages ?? [],
            preferences: brand?.preferences ?? "",
            knowledge: brand?.knowledge ?? "",
          }}
          ai={{
            model: ai?.model ?? "",
            temperature: ai?.temperature ?? 70,
            maxTokens: ai?.maxTokens ?? 700,
            monthlyTokenBudget: ai?.monthlyTokenBudget ?? 200000,
            defaultTone: ai?.defaultTone ?? "Confident",
            defaultLanguage: ai?.defaultLanguage ?? "English",
          }}
          models={models.map((model) => ({ id: model.id }))}
          aiConfigured={isAiConfigured}
        />
      </div>
    </div>
  );
}
