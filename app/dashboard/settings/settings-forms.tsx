"use client";

import { useActionState } from "react";
import { Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  saveAiAction,
  saveBrandAction,
  saveNotificationsAction,
  saveProfileAction,
  type SettingsState,
} from "@/app/dashboard/actions/settings";

const initial: SettingsState = { status: "idle" };

function Feedback({ state }: { state: SettingsState }) {
  if (state.status === "idle") return null;
  return (
    <p
      role="status"
      className={
        state.status === "success"
          ? "rounded-md bg-[var(--success-soft)] px-3 py-2 text-[12px] text-[var(--success-ink)]"
          : "rounded-md bg-[var(--danger-soft)] px-3 py-2 text-[12px] text-[var(--danger-ink)]"
      }
    >
      {state.message}
    </p>
  );
}

function Submit({ pending, label }: { pending: boolean; label: string }) {
  return (
    <Button type="submit" size="lg" disabled={pending}>
      {pending ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Check className="size-3.5" aria-hidden />}
      {pending ? "Saving…" : label}
    </Button>
  );
}

export function ProfileForm({
  name,
  email,
  workspaceName,
  timezone,
  plan,
}: {
  name: string;
  email: string;
  workspaceName: string;
  timezone: string;
  plan: string;
}) {
  const [state, action, pending] = useActionState(saveProfileAction, initial);

  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="name" className="label-caps">Your name</Label>
          <Input id="name" name="name" defaultValue={name} className="mt-1 h-8" required />
          {state.fieldErrors?.name && (
            <p className="mt-1 text-[11px] text-[var(--danger-ink)]">{state.fieldErrors.name}</p>
          )}
        </div>
        <div>
          <Label htmlFor="email" className="label-caps">Email</Label>
          <Input id="email" value={email} readOnly disabled className="mt-1 h-8" />
          <p className="mt-1 text-[10.5px] text-muted-foreground">
            Email changes are not enabled in this build.
          </p>
        </div>
        <div>
          <Label htmlFor="workspaceName" className="label-caps">Workspace name</Label>
          <Input id="workspaceName" name="workspaceName" defaultValue={workspaceName} className="mt-1 h-8" required />
          {state.fieldErrors?.workspaceName && (
            <p className="mt-1 text-[11px] text-[var(--danger-ink)]">{state.fieldErrors.workspaceName}</p>
          )}
        </div>
        <div>
          <Label htmlFor="timezone" className="label-caps">Timezone</Label>
          <Input id="timezone" name="timezone" defaultValue={timezone} className="mt-1 h-8" />
          <p className="mt-1 text-[10.5px] text-muted-foreground">IANA name, e.g. Europe/Paris.</p>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-muted/30 p-3">
        <p className="label-caps">Plan</p>
        <p className="mt-1 text-[12.5px] capitalize">{plan} plan</p>
        <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
          Free, Pro and Agency tiers are modelled in the schema but billing is intentionally not part
          of this milestone. No payment provider is connected.
        </p>
      </div>

      <Feedback state={state} />
      <Submit pending={pending} label="Save profile" />
    </form>
  );
}

export function BrandAndAiForm({
  brand,
  ai,
  models,
  aiConfigured,
}: {
  brand: {
    businessName: string;
    description: string;
    audience: string;
    voice: string;
    languages: string[];
    preferences: string;
    knowledge: string;
  };
  ai: {
    model: string;
    temperature: number;
    maxTokens: number;
    monthlyTokenBudget: number;
    defaultTone: string;
    defaultLanguage: string;
  };
  models: Array<{ id: string }>;
  aiConfigured: boolean;
}) {
  const [brandState, brandAction, brandPending] = useActionState(saveBrandAction, initial);
  const [aiState, aiAction, aiPending] = useActionState(saveAiAction, initial);

  return (
    <div className="space-y-6">
      <form action={brandAction} className="space-y-4">
        <div>
          <p className="label-caps mb-2">Brand context</p>
          <p className="mb-3 max-w-xl text-[11.5px] leading-relaxed text-muted-foreground">
            The studio and every automated reply may only state facts written in “Verified facts”.
            Leave it empty and the AI will ask people to contact you instead of guessing.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="businessName" className="label-caps">Business name</Label>
            <Input id="businessName" name="businessName" defaultValue={brand.businessName} className="mt-1 h-8" />
          </div>
          <div>
            <Label htmlFor="languages" className="label-caps">Languages (comma separated)</Label>
            <Input
              id="languages"
              name="languages"
              defaultValue={brand.languages.join(", ")}
              placeholder="English, French"
              className="mt-1 h-8"
            />
          </div>
        </div>

        <div>
          <Label htmlFor="description" className="label-caps">What the business does</Label>
          <Textarea
            id="description"
            name="description"
            defaultValue={brand.description}
            rows={2}
            className="mt-1 resize-y text-[12.5px]"
            placeholder="A two-person studio making modular furniture in Marseille."
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="audience" className="label-caps">Audience</Label>
            <Textarea
              id="audience"
              name="audience"
              defaultValue={brand.audience}
              rows={2}
              className="mt-1 resize-y text-[12.5px]"
              placeholder="Interior designers sourcing small runs."
            />
          </div>
          <div>
            <Label htmlFor="voice" className="label-caps">Voice</Label>
            <Textarea
              id="voice"
              name="voice"
              defaultValue={brand.voice}
              rows={2}
              className="mt-1 resize-y text-[12.5px]"
              placeholder="Plain, precise, low-adjective. No exclamation marks."
            />
          </div>
        </div>

        <div>
          <Label htmlFor="preferences" className="label-caps">Content preferences</Label>
          <Textarea
            id="preferences"
            name="preferences"
            defaultValue={brand.preferences}
            rows={2}
            className="mt-1 resize-y text-[12.5px]"
            placeholder="Always end with a question. Never use emoji."
          />
        </div>

        <div>
          <Label htmlFor="knowledge" className="label-caps">Verified facts the AI may use</Label>
          <Textarea
            id="knowledge"
            name="knowledge"
            defaultValue={brand.knowledge}
            rows={4}
            className="mt-1 resize-y text-[12.5px]"
            placeholder={"Prices: studio chair €240.\nShipping: 5 working days in the EU.\nReturns: 14 days, unused."}
          />
          <p className="mt-1 text-[10.5px] leading-relaxed text-muted-foreground">
            Anything not written here is off-limits: the AI is instructed to invite the person to
            contact you instead of inventing an answer.
          </p>
        </div>

        <Feedback state={brandState} />
        <Submit pending={brandPending} label="Save brand context" />
      </form>

      <form action={aiAction} className="space-y-4 border-t border-border pt-5">
        <div>
          <p className="label-caps mb-1">Model &amp; cost control</p>
          <p className="text-[11.5px] leading-relaxed text-muted-foreground">
            {aiConfigured
              ? "Models are read live from your CloudHike AI key. Availability is checked before each request."
              : "CloudHike AI is not configured. Add AI_BASE_URL and AI_API_KEY to enable generation."}
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="model" className="label-caps">Model</Label>
            {models.length > 0 ? (
              <select
                id="model"
                name="model"
                defaultValue={ai.model}
                className="mt-1 h-8 w-full rounded-lg border border-input bg-transparent px-2 text-[12px]"
              >
                <option value="">Auto-select a capable model</option>
                {models.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.id}
                  </option>
                ))}
              </select>
            ) : (
              <Input
                id="model"
                name="model"
                defaultValue={ai.model}
                placeholder="openai/gpt-5-mini"
                className="mt-1 h-8 font-mono text-[11.5px]"
              />
            )}
          </div>
          <div>
            <Label htmlFor="monthlyTokenBudget" className="label-caps">Monthly token budget</Label>
            <Input
              id="monthlyTokenBudget"
              name="monthlyTokenBudget"
              type="number"
              min={1000}
              step={1000}
              defaultValue={ai.monthlyTokenBudget}
              className="mt-1 h-8"
            />
            <p className="mt-1 text-[10.5px] text-muted-foreground">
              Requests are refused once the last 30 days hit this budget.
            </p>
          </div>
          <div>
            <Label htmlFor="temperature" className="label-caps">Temperature (0–100)</Label>
            <Input
              id="temperature"
              name="temperature"
              type="number"
              min={0}
              max={100}
              defaultValue={ai.temperature}
              className="mt-1 h-8"
            />
          </div>
          <div>
            <Label htmlFor="maxTokens" className="label-caps">Max output tokens</Label>
            <Input
              id="maxTokens"
              name="maxTokens"
              type="number"
              min={64}
              max={2000}
              defaultValue={ai.maxTokens}
              className="mt-1 h-8"
            />
          </div>
          <div>
            <Label htmlFor="defaultTone" className="label-caps">Default tone</Label>
            <Input id="defaultTone" name="defaultTone" defaultValue={ai.defaultTone} className="mt-1 h-8" />
          </div>
          <div>
            <Label htmlFor="defaultLanguage" className="label-caps">Default language</Label>
            <Input id="defaultLanguage" name="defaultLanguage" defaultValue={ai.defaultLanguage} className="mt-1 h-8" />
          </div>
        </div>

        <Feedback state={aiState} />
        <Submit pending={aiPending} label="Save AI settings" />
      </form>
    </div>
  );
}

export function NotificationsForm({
  notifyOnPublish,
  notifyOnFailure,
  notifyOnAutomation,
  emailConfigured,
}: {
  notifyOnPublish: boolean;
  notifyOnFailure: boolean;
  notifyOnAutomation: boolean;
  emailConfigured: boolean;
}) {
  const [state, action, pending] = useActionState(saveNotificationsAction, initial);

  const rows = [
    {
      name: "notifyOnPublish",
      label: "Publishing results",
      description: "Tell me when a platform confirms or rejects a publication.",
      checked: notifyOnPublish,
    },
    {
      name: "notifyOnFailure",
      label: "Failures and expiring connections",
      description: "Surface provider errors and connections that need re-authorisation.",
      checked: notifyOnFailure,
    },
    {
      name: "notifyOnAutomation",
      label: "Automation activity",
      description: "Reply drafts waiting for approval and rules that hit a limit.",
      checked: notifyOnAutomation,
    },
  ];

  return (
    <form action={action} className="space-y-4">
      <ul className="divide-y divide-border rounded-xl border border-border">
        {rows.map((row) => (
          <li key={row.name} className="flex items-start gap-3 p-3">
            <input
              id={row.name}
              name={row.name}
              type="checkbox"
              defaultChecked={row.checked}
              className="mt-0.5 size-4 accent-[var(--accent-ink)]"
            />
            <label htmlFor={row.name} className="min-w-0 cursor-pointer">
              <p className="text-[12.5px] font-medium">{row.label}</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{row.description}</p>
            </label>
          </li>
        ))}
      </ul>

      <div className="rounded-lg border border-border bg-muted/30 p-3">
        <p className="label-caps">Email delivery</p>
        <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
          {emailConfigured
            ? "An email API is configured. Notifications are stored in-app; transactional email is used for password resets."
            : "No email provider is configured, so password reset links are stored in the outbox and shown locally in development. In-app notifications still work."}
        </p>
      </div>

      <Feedback state={state} />
      <Submit pending={pending} label="Save preferences" />
    </form>
  );
}
