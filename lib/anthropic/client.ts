import Anthropic from "@anthropic-ai/sdk";

// One place that knows how the portal reaches Claude. Two env vars:
//   ANTHROPIC_API_KEY       — required. A key scoped to a workspace works on its own.
//   ANTHROPIC_WORKSPACE_ID  — required only when the key is NOT scoped to a workspace: the API then
//                             insists on an `anthropic-workspace-id` header naming the workspace to bill.
export function anthropicConfigured(): boolean {
  return !!process.env.ANTHROPIC_API_KEY;
}

export function anthropicClient(): Anthropic {
  const workspace = process.env.ANTHROPIC_WORKSPACE_ID?.trim();
  return new Anthropic({ defaultHeaders: workspace ? { "anthropic-workspace-id": workspace } : undefined });
}

// The API's own message for an unscoped key is long and names a header the member can't set.
// Turn it into the sentence the admin needs.
export function anthropicErrorMessage(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  if (/anthropic-workspace-id/.test(text)) return "The Anthropic API key isn't tied to a workspace. Set ANTHROPIC_WORKSPACE_ID (or use a workspace-scoped key).";
  return text || "The model stopped.";
}
