// Role Change Radar's stored state (lib/server/roleRadar.ts writes it on the application row as `roleRadar`).

export interface RadarCapture { text: string; hash: string; capturedAt: string | null; source: string; basis?: string; chronologyUncertain?: boolean; title?: string | null; company?: string | null }
export interface RadarComparison { id: string; captureHash: string; source: string; checkedAt: string; reviewedAt: string | null; warnings: string[]; changes: { categories: string[]; summary: string; before: unknown; after: unknown }[] }
export interface RadarState { version: 1; baseline: RadarCapture | null; captures: RadarCapture[]; comparisons: RadarComparison[]; lastCheck: { at: string; status: string; error?: string; comparisonId?: string } | null }
export type RadarAction = "load" | "check" | "baseline" | "review";
export interface RadarInput { action: RadarAction; source?: "public" | "paste"; text?: string; comparisonId?: string }
