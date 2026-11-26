import type { Metadata } from "next";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { automationRules, socialConnections } from "@/db/schema";
import { requireWorkspace } from "@/lib/session";
import { isAiConfigured } from "@/lib/env";
import { latestExecutions } from "@/lib/automation";
import { PageHeader } from "@/components/page-header";
import { AutomationClient, type RuleView } from "./automation-client";

export const metadata: Metadata = { title: "Automation" };
export const dynamic = "force-dynamic";

export default async function AutomationPage() {
  const { workspace } = await requireWorkspace();

  const [rules, executions, connections] = await Promise.all([
    db
      .select()
      .from(automationRules)
      .where(eq(automationRules.workspaceId, workspace.id))
      .orderBy(asc(automationRules.priority), desc(automationRules.createdAt)),
    latestExecutions(workspace.id, 24),
    db
      .select({ platform: socialConnections.platform })
      .from(socialConnections)
      .where(eq(socialConnections.workspaceId, workspace.id)),
  ]);

  const ruleViews: RuleView[] = rules.map((rule) => ({
    id: rule.id,
    name: rule.name,
    description: rule.description,
    enabled: rule.enabled,
    matchType: rule.matchType as RuleView["matchType"],
    keywords: rule.keywords,
    categories: rule.categories,
    platforms: rule.platforms,
    actions: rule.actions,
    replyMode: rule.replyMode as RuleView["replyMode"],
    replyTemplate: rule.replyTemplate,
    replyInstructions: rule.replyInstructions,
    requireApproval: rule.requireApproval,
    dailyLimit: rule.dailyLimit,
    cooldownMinutes: rule.cooldownMinutes,
  }));

  return (
    <div>
      <PageHeader
        eyebrow="Engage"
        title="AI community manager"
        description="Classify comments, like where the network allows it, and draft replies that wait for approval. Every action is idempotent, rate-limited and logged."
      />
      <AutomationClient
        rules={ruleViews}
        executions={executions.map((execution) => ({
          id: execution.id,
          ruleName: execution.ruleName,
          action: execution.action,
          status: execution.status,
          detail: execution.detail,
          createdAt: execution.createdAt.toISOString(),
          commentBody: execution.commentBody,
          platform: execution.platform,
        }))}
        paused={workspace.automationsPaused}
        aiConfigured={isAiConfigured}
        connectedPlatforms={[...new Set(connections.map((connection) => connection.platform))]}
      />
    </div>
  );
}
