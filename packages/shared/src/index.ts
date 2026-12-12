export type Priority = "lowest" | "low" | "normal" | "high" | "urgent" | "critical";
export type ApiSuccess<T> = { data: T };
export type ApiFailure = { error: { code: string; message?: string; details?: unknown } };
