/**
 * Deterministic starter drafts. These are explicitly NOT AI output: they are
 * structural patterns the user can edit when no AI provider is configured.
 */

export type TemplateTask = "caption" | "ideas" | "rewrite" | "hashtags" | "tone" | "translate" | "adapt";

const PLATFORM_HINT: Record<string, string> = {
  instagram: "first line hooks, then one concrete detail",
  facebook: "plain sentences, no hashtag pile",
  tiktok: "spoken-word hook, one idea, fast",
  youtube: "specific promise, then the payoff",
  linkedin: "one idea per line, no broetry",
  threads: "conversational, reply-worthy",
};

export function templateVariants(params: {
  task: TemplateTask;
  brief: string;
  platform: string;
  tone: string;
}): string[] {
  const brief = params.brief.trim() || "your next announcement";
  const hint = PLATFORM_HINT[params.platform] ?? "clear and specific";
  const lead = brief.charAt(0).toUpperCase() + brief.slice(1);

  switch (params.task) {
    case "ideas":
      return [
        `1. The mistake: what most people get wrong about ${brief}, and what to do instead.`,
        `2. The teardown: walk through one real example of ${brief}, decision by decision.`,
        `3. The objection: answer the question people actually ask about ${brief}.`,
      ];
    case "hashtags":
      return [
        `1. #${slug(brief)} #behindthescenes #smallbusiness`,
        `2. #${slug(brief)} #howto #creators`,
        `3. #${slug(brief)} #process #buildinpublic`,
      ];
    case "rewrite":
      return [
        `1. ${lead} — said once, with the detail that makes it believable.`,
        `2. ${lead}. Here is the part that usually gets left out.`,
        `3. ${lead}, without the warm-up.`,
      ];
    case "translate":
      return [
        `1. ${lead} (translation requires an AI model — this is a placeholder you can edit).`,
      ];
    case "adapt":
      return [
        `1. ${lead}\n\nAdapted for ${params.platform}: ${hint}.`,
        `2. ${lead}\n\nShorter cut for ${params.platform}: one promise, one proof, one ask.`,
      ];
    case "tone":
      return [
        `1. ${lead} — ${params.tone.toLowerCase()} version, same facts.`,
        `2. ${lead}. Cut the filler and keep the specifics.`,
      ];
    default:
      return [
        `1. ${lead}\n\nHere is the specific thing we learned. ${capitalize(hint)}.\n\nWhat would you add?`,
        `2. Most people treat ${brief} as a checkbox.\n\nIt is not. Here is what changed when we looked at it properly.`,
        `3. ${lead}.\n\nNo thread, no funnel — just the part that worked and the part that did not.`,
      ];
  }
}

function slug(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .split(/\s+/)
    .slice(0, 3)
    .join("");
}

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
