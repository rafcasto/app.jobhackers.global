import "server-only";
import { adminDb } from "../firebase/admin";
import { DEFAULT_MODELS, isModelId, isModeName, type ModeName } from "../anthropic/models";

// Which model runs which mode — the admin's choice in `config/models` (server-only document), else the default tier.
// Read once a minute per server instance, so a change on the admin page reaches the next call without a deploy.

export const MODELS_DOC = "config/models";
const TTL_MS = 60_000;

/** Modes whose request shape forces a tool call: that is a 400 on Sonnet and Opus, so they stay on the economy model. */
export const PINNED_MODES: readonly ModeName[] = ["search-profile", "intake"];

export interface ModelsConfig { modes: Partial<Record<ModeName, string>>; updatedAt?: number; updatedBy?: string }

let cache: { at: number; config: ModelsConfig } | null = null;

export async function readModelsConfig(force = false): Promise<ModelsConfig> {
  if (!force && cache && Date.now() - cache.at < TTL_MS) return cache.config;
  let config: ModelsConfig = { modes: {} };
  try {
    const snap = await adminDb().doc(MODELS_DOC).get();
    const d = (snap.data() ?? {}) as Partial<ModelsConfig>;
    const modes: Partial<Record<ModeName, string>> = {};
    for (const [k, v] of Object.entries(d.modes ?? {})) if (isModeName(k) && isModelId(v) && !PINNED_MODES.includes(k)) modes[k] = v;
    config = { modes, updatedAt: d.updatedAt, updatedBy: d.updatedBy };
  } catch (e) {
    console.warn(JSON.stringify({ at: "models.config", error: e instanceof Error ? e.message : String(e) }));
  }
  cache = { at: Date.now(), config };
  return config;
}

/** The model for a mode right now: the admin's pick, else the default. */
export async function modelFor(mode: ModeName): Promise<string> {
  if (PINNED_MODES.includes(mode)) return DEFAULT_MODELS[mode];
  const c = await readModelsConfig();
  return c.modes[mode] ?? DEFAULT_MODELS[mode];
}

/** Every mode with its effective model, for the admin page. */
export async function effectiveModels(): Promise<{ mode: ModeName; model: string; default: string; pinned: boolean; overridden: boolean }[]> {
  const c = await readModelsConfig(true);
  return (Object.keys(DEFAULT_MODELS) as ModeName[]).map((mode) => {
    const pinned = PINNED_MODES.includes(mode);
    const model = pinned ? DEFAULT_MODELS[mode] : c.modes[mode] ?? DEFAULT_MODELS[mode];
    return { mode, model, default: DEFAULT_MODELS[mode], pinned, overridden: !pinned && !!c.modes[mode] && c.modes[mode] !== DEFAULT_MODELS[mode] };
  });
}

export async function setModelFor(mode: ModeName, model: string | null, by: string): Promise<void> {
  if (PINNED_MODES.includes(mode)) throw new Error(`${mode} is pinned to ${DEFAULT_MODELS[mode]} — its request shape only runs there.`);
  if (model !== null && !isModelId(model)) throw new Error(`Unknown model: ${model}`);
  const ref = adminDb().doc(MODELS_DOC);
  await adminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const modes = { ...((snap.data() as Partial<ModelsConfig> | undefined)?.modes ?? {}) } as Record<string, string>;
    if (model === null || model === DEFAULT_MODELS[mode]) delete modes[mode]; else modes[mode] = model;
    tx.set(ref, { modes, updatedAt: Date.now(), updatedBy: by });
  });
  cache = null;
}
