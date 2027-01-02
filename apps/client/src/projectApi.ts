import {
  ApiErrorSchema, DialogueReviewResponseSchema, type DialogueReviewRequest,
  AnimationLibrarySchema,
  CommandOperationSchema,
  CommandsResponseSchema,
  DefaultFolderResponseSchema,
  ExportStateSchema,
  ExportReviewTicketSchema, ExportReviewDialogSchema, ExportReviewSchema,
  ImportOperationSchema,
  ImportResponseSchema,
  MediaStatusResponseSchema,
  ProjectResponseSchema,
  ProjectOperationSchema,
  ProxyListResponseSchema,
  RecentProjectsResponseSchema,
  TOKEN_HEADER,
  UnknownErrorListSchema,
  type ErrorContext,
  type Command,
  type CommandsResponse,
  type CloseProjectRequest,
  type CreateProjectRequest,
  type ExportState,
  type ExportSettings,
  type ImportRequest,
  type ImportResponse,
  type MediaStatusResponse,
  type ProjectResponse,
  type ApiError,
  type PreviewJobRequest,
  type AnimationLibraryWrite,
} from "@ve/schema";
import { z, type ZodType } from "zod";
import type { EngineConfig } from "./engine.js";

export type ApiResult<T> = { ok: true; data: T } | { ok: false; code: string; message: string; outcome?: "not-applied"; diagnosticId?: string };
export const RECOVERY_TIMEOUT_MS = 15000;
export const diagnosticMessage = (error: ApiError["error"]) =>
  `${error.message}${error.diagnosticId ? ` Diagnostic ID: ${error.diagnosticId}` : ""}`;

async function call<T>(
  config: EngineConfig,
  method: "GET" | "POST",
  path: string,
  schema: ZodType<T>,
  body?: unknown,
  fetchImpl: typeof fetch = fetch,
  timeoutMs?: number,
): Promise<ApiResult<T>> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const request = async (): Promise<ApiResult<T>> => {
      const res = await fetchImpl(`${config.url}${path}`, {
        method,
        headers: {
          [TOKEN_HEADER]: config.token,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
      const json: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const parsed = ApiErrorSchema.safeParse(json);
        return parsed.success
          ? { ok: false, code: parsed.data.error.code, message: diagnosticMessage(parsed.data.error),
            ...(parsed.data.outcome ? { outcome: parsed.data.outcome } : {}),
            ...(parsed.data.error.diagnosticId ? { diagnosticId: parsed.data.error.diagnosticId } : {}) }
          : { ok: false, code: `HTTP_${res.status}`, message: `Engine returned HTTP ${res.status}.` };
      }
      const parsed = schema.safeParse(json);
      if (!parsed.success) return { ok: false, code: "BAD_RESPONSE", message: "Engine sent an unexpected response." };
      return { ok: true, data: parsed.data };
    };
    if (timeoutMs === undefined) return await request();
    const timeout = new Promise<ApiResult<T>>((resolve) => {
      timer = setTimeout(() => {
        resolve({ ok: false, code: "REQUEST_TIMEOUT",
          message: "The engine response timed out. The operation may still be running; check authoritative state before retrying." });
        controller.abort();
      }, timeoutMs);
    });
    return await Promise.race([request(), timeout]);
  } catch {
    return { ok: false, code: "UNREACHABLE", message: "Cannot reach the engine. Is it running?" };
  } finally {
    clearTimeout(timer);
  }
}

export const createProject = (c: EngineConfig, req: CreateProjectRequest, f?: typeof fetch) =>
  call<ProjectResponse>(c, "POST", "/project/create", ProjectResponseSchema, req, f, RECOVERY_TIMEOUT_MS);

export const openProject = (c: EngineConfig, folder: string, f?: typeof fetch, attemptId?: string) =>
  call<ProjectResponse>(c, "POST", "/project/open", ProjectResponseSchema, { folder, attemptId }, f, RECOVERY_TIMEOUT_MS);

export const getProjectOperation = (c: EngineConfig, attemptId: string, f?: typeof fetch) =>
  call(c, "GET", `/project/operations/${encodeURIComponent(attemptId)}`, ProjectOperationSchema, undefined, f, RECOVERY_TIMEOUT_MS);

export const sendCommands = (c: EngineConfig, commands: Command[], f?: typeof fetch, attemptId?: string) =>
  call<CommandsResponse>(c, "POST", "/project/commands", CommandsResponseSchema, { commands, ...(attemptId ? { attemptId } : {}) }, f, RECOVERY_TIMEOUT_MS);

export const getCommandOperation = (c: EngineConfig, attemptId: string, f?: typeof fetch) =>
  call(c, "GET", `/project/command-operations/${encodeURIComponent(attemptId)}`, CommandOperationSchema, undefined, f, RECOVERY_TIMEOUT_MS);
export const listRecent = (c: EngineConfig, f?: typeof fetch) =>
  call(c, "GET", "/projects/recent", RecentProjectsResponseSchema, undefined, f, RECOVERY_TIMEOUT_MS);

export const closeProject = (c: EngineConfig, expectedProject?: CloseProjectRequest["expectedProject"], f?: typeof fetch) =>
  call(c, "POST", "/project/close", z.object({ ok: z.literal(true) }), { expectedProject }, f, RECOVERY_TIMEOUT_MS);

export const importFiles = (c: EngineConfig, req: ImportRequest, f?: typeof fetch) =>
  call<ImportResponse>(c, "POST", "/project/import", ImportResponseSchema, req, f, RECOVERY_TIMEOUT_MS);

export const getImportOperation = (c: EngineConfig, attemptId: string, f?: typeof fetch) =>
  call(c, "GET", `/project/imports/${encodeURIComponent(attemptId)}`, ImportOperationSchema, undefined, f, RECOVERY_TIMEOUT_MS);

export const getProject = (c: EngineConfig, f?: typeof fetch) =>
  call<ProjectResponse>(c, "GET", "/project", ProjectResponseSchema, undefined, f, RECOVERY_TIMEOUT_MS);

export const getMediaStatus = (c: EngineConfig, f?: typeof fetch) =>
  call<MediaStatusResponse>(c, "GET", "/project/media-status", MediaStatusResponseSchema, undefined, f, RECOVERY_TIMEOUT_MS);

export const getProxyStates = (c: EngineConfig, f?: typeof fetch) =>
  call(c, "GET", "/project/proxies", ProxyListResponseSchema, undefined, f, RECOVERY_TIMEOUT_MS);
export const updatePreviewJob = (c: EngineConfig, request: PreviewJobRequest, f?: typeof fetch) =>
  call(c, "POST", "/project/preview-jobs", ProxyListResponseSchema, request, f, RECOVERY_TIMEOUT_MS);

export const getExport = (c: EngineConfig, f?: typeof fetch) =>
  call<ExportState>(c, "GET", "/project/export", ExportStateSchema, undefined, f, RECOVERY_TIMEOUT_MS);

export const startExport = (c: EngineConfig, attemptId?: string, f?: typeof fetch, settings?: ExportSettings) =>
  call<ExportState>(c, "POST", "/project/export", ExportStateSchema, { attemptId, ...(settings ? { settings } : {}) }, f, RECOVERY_TIMEOUT_MS);

export const exportTicket = (c: EngineConfig) =>
  call(c, "POST", "/project/export/ticket", ExportReviewTicketSchema, {}, fetch, RECOVERY_TIMEOUT_MS);
export const openExportReview = (c: EngineConfig, ticket: { generation: number; sequence: number }, projectId: string, folder: string) =>
  call(c, "POST", "/project/export/open", ExportReviewDialogSchema, { ...ticket, projectId, folder }, fetch, RECOVERY_TIMEOUT_MS);
export const closeExportReview = (c: EngineConfig, dialogId: string) =>
  call(c, "POST", "/project/export/close", ExportReviewDialogSchema, { dialogId }, fetch, RECOVERY_TIMEOUT_MS);
export const prepareSubtitleSource = (c: EngineConfig, project: { id: string; updatedAt: string },
  action: { name: string; text: string } | { remove: string }) =>
  call(c, "POST", "/project/subtitle-source", z.strictObject({ type: z.literal("ApplyDialogueImport"), token: z.uuid() }),
    { projectId: project.id, updatedAt: project.updatedAt, action }, fetch, RECOVERY_TIMEOUT_MS);
export const reviewDialogue = (c: EngineConfig, request: DialogueReviewRequest) =>
  call(c, "POST", "/project/dialogue/review", DialogueReviewResponseSchema, request, fetch, RECOVERY_TIMEOUT_MS);
export const forgetDialogueHistory = (c: EngineConfig, tokens: string[]) =>
  call(c, "POST", "/project/dialogue/forget", z.object({ forgotten: z.boolean() }), { tokens });
export const cancelDialogue = (c: EngineConfig, token: string) =>
  call(c, "POST", "/project/dialogue/cancel", z.object({ cancelled: z.boolean() }), { token });

export const reviewExport = (c: EngineConfig, dialogId: string, revision: number, settings: ExportSettings, delivery?: import("@ve/schema").Delivery) =>
  call(c, "POST", "/project/export/review", ExportReviewSchema, { dialogId, revision, settings, delivery }, fetch, RECOVERY_TIMEOUT_MS);
export const startReviewedExport = (c: EngineConfig, attemptId: string, settings: ExportSettings, token: string, accept: boolean, delivery?: import("@ve/schema").Delivery) =>
  call(c, "POST", "/project/export/reviewed-start", ExportStateSchema,
    { attemptId, settings, token, delivery, action: accept ? "accept-warnings" : "start" }, fetch, RECOVERY_TIMEOUT_MS);

export const cancelExport = (c: EngineConfig, f?: typeof fetch) =>
  call<ExportState>(c, "POST", "/project/export/cancel", ExportStateSchema, {}, f, RECOVERY_TIMEOUT_MS);

export const setDefaultFolder = (c: EngineConfig, folder: string | null) =>
  call(c, "POST", "/projects/default-folder", DefaultFolderResponseSchema, { folder }, undefined, RECOVERY_TIMEOUT_MS);

export const getDefaultFolder = (c: EngineConfig, f?: typeof fetch) =>
  call(c, "GET", "/projects/default-folder", DefaultFolderResponseSchema, undefined, f, RECOVERY_TIMEOUT_MS);

export const getUnknownEditErrors = (c: EngineConfig, f?: typeof fetch) =>
  call(c, "GET", "/diagnostics/unknown-edits", UnknownErrorListSchema, undefined, f, RECOVERY_TIMEOUT_MS);
export const recordUnknownEditError = (c: EngineConfig, context: ErrorContext, f?: typeof fetch) =>
  call(c, "POST", "/diagnostics/unknown-edits", UnknownErrorListSchema, context, f, RECOVERY_TIMEOUT_MS);

export const getAnimationLibrary = (c: EngineConfig, f?: typeof fetch) =>
  call(c, "GET", "/animation-library", AnimationLibrarySchema, undefined, f, RECOVERY_TIMEOUT_MS);
export const writeAnimationLibrary = (c: EngineConfig, request: AnimationLibraryWrite, f?: typeof fetch) =>
  call(c, "POST", "/animation-library", AnimationLibrarySchema, request, f, RECOVERY_TIMEOUT_MS);
