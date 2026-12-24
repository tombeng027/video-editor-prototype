import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { expect, it, onTestFinished, vi } from "vitest";
import {
  DEFAULT_EXPORT_SETTINGS, ExportReviewSchema, resolveExportSettings, toStoredProject,
  type ExportSettings, type ExportState, type Project,
} from "@ve/schema";
import { buildRenderPlan, createEmptyProject } from "@ve/timeline-core";
import { loadConfig } from "./config.js";
import { Exporter, ExportError } from "./exporter.js";
import { registerExportRoutes } from "./exportRoutes.js";
import { RecentProjects } from "./recent.js";
import { ProjectSession } from "./session.js";

// Inject the live endpoints with simulated project and job ownership.
const burn = { ...DEFAULT_EXPORT_SETTINGS, burnCaptions: true, frameRate: "30" as const };

function fixture() {
  const project = createEmptyProject({ id: "p", name: "Test", width: 640, height: 360, fps: { num: 60, den: 1 } });
  project.tracks = [{ id: "audio", kind: "audio", order: 0, locked: false, muted: false, clips: [{
    id: "bed", assetId: "synthetic", timelineStart: 0, sourceIn: 0, sourceOut: 8, speed: 1, audioLinked: false,
  }] }];
  project.captionCues = [{ id: "short", start: 3, end: 4, text: "Brief" }, { id: "tail", start: 8, end: 12, text: "End" }];
  return project;
}

function harness() {
  const app = Fastify();
  onTestFinished(async () => { await app.close(); });
  const current = { project: fixture() as Project, generation: 1 };
  const session = new ProjectSession(new RecentProjects("unused"));
  vi.spyOn(session, "open", "get").mockImplementation(() => ({
    project: current.project, folder: "unused", recoveredFromBackup: false,
  }));
  vi.spyOn(session, "version", "get").mockImplementation(() => current.generation);
  vi.spyOn(session, "withConfirmedExport").mockImplementation(async reserve => reserve(current.project, "unused"));
  const exporter = new Exporter(session, loadConfig({}));
  let state: ExportState = { state: "idle", percent: 0 };
  const run = vi.fn((project: Project, settings: ExportSettings, attemptId?: string) => {
    const plan = buildRenderPlan(project, settings.burnCaptions);
    state = { state: "running", percent: 0, settings: resolveExportSettings(project.settings, settings), attemptId };
    return plan;
  });
  vi.spyOn(exporter, "state", "get").mockImplementation(() => state);
  vi.spyOn(exporter, "start").mockImplementation(async (id, settings = DEFAULT_EXPORT_SETTINGS) => {
    if (state.state === "running") throw new ExportError("EXPORT_BUSY", "Already running");
    run(current.project, settings, id);
    return state;
  });
  registerExportRoutes(app, session, exporter);

  const post = (url: string, payload: object) => app.inject({ method: "POST", url, payload });
  const ticket = async () => (await post("/project/export/ticket", {})).json();
  const open = async () => (await post("/project/export/open", {
    ...await ticket(), projectId: current.project.id, folder: "unused",
  })).json<{ dialogId: string }>().dialogId;
  const review = async (dialogId: string, settings: ExportSettings, revision = 1) =>
    ExportReviewSchema.parse((await post("/project/export/review", { dialogId, settings, revision })).json());
  return { ticket, app, current, post, open, review, run };
}

it("rejects delayed opens before rotating the active dialog, including across project switches", async () => {
  const { current, post, open, review, run, ticket } = harness();
  const earlier = await ticket();
  const dialogId = await open();
  expect((await post("/project/export/open", { ...earlier, projectId: "p", folder: "unused" })).statusCode).toBe(409);
  const previous = await review(dialogId, burn);
  const beforeSwitch = await ticket();
  current.generation++;
  current.project = fixture();
  const next = await open();
  expect((await post("/project/export/open", { ...beforeSwitch, projectId: "p", folder: "unused" })).statusCode).toBe(409);
  expect((await post("/project/export/review", { dialogId, settings: burn, revision: 2 })).statusCode).toBe(409);
  expect((await post("/project/export/reviewed-start", { token: previous.token, settings: burn, attemptId: randomUUID(), action: "accept-warnings" })).statusCode).toBe(409);
  expect((await review(next, burn)).captionCount).toBe(2);
  expect(run).not.toHaveBeenCalled();
});

it.each(["edit", "settings", "warning"] as const)("returns a definite rejection before reservation for %s", async reason => {
  const { current, open, review, post, run } = harness();
  const confirmed = fixture();
  confirmed.captionCues[0]!.id = "confirmed";
  current.project = confirmed;
  const dialogId = await open();
  const result = await review(dialogId, burn);
  expect(result.missed).toEqual([{ id: "confirmed", start: 3 }]);
  expect(result).not.toHaveProperty("plan");
  if (reason === "edit") current.project = fixture();
  const settings = reason === "settings" ? { ...burn, quality: "high" } : burn;
  const start = await post("/project/export/reviewed-start", { token: result.token, attemptId: randomUUID(), settings,
    action: reason === "warning" ? "start" : "accept-warnings" });
  expect(start.statusCode).toBe(409);
  expect(start.json().error.code).toBe("REVIEW_REQUIRED");
  expect(run).not.toHaveBeenCalled();
  expect((await review(dialogId, burn, 2)).token).not.toBe(result.token);
});

it.each([
  { settings: DEFAULT_EXPORT_SETTINGS, loss: false, frames: 8 },
  { settings: { ...burn, frameRate: "project" as const }, loss: false, frames: 12 },
  { settings: { ...burn, resolution: "720p" as const, quality: "high" as const }, loss: true, frames: 12 },
  { settings: burn, loss: false, frames: 12 },
])("matches the legacy render plan and resolved settings for case $#", async ({ settings, loss, frames }) => {
  const { current, open, review, post, run } = harness();
  if (!loss && settings.frameRate === "30") {
    const retained = fixture();
    retained.captionCues[0]!.start = 2;
    retained.captionCues[0]!.end = 3;
    current.project = retained;
  }
  const result = await review(await open(), settings);
  expect(result.missed).toHaveLength(loss ? 1 : 0);
  const attemptId = randomUUID();
  const start = await post("/project/export/reviewed-start", { settings, attemptId, token: result.token, action: loss ? "accept-warnings" : "start" });
  expect(start.statusCode).toBe(202);
  expect(start.json().settings).toEqual(resolveExportSettings(current.project.settings, settings));
  expect(start.json().settings.fps).toEqual(result.outputFps);
  expect(run).toHaveBeenCalledExactlyOnceWith(current.project, settings, attemptId);
  const recorded = run.mock.results[0]!;
  if (recorded.type !== "return") throw new Error("Expected the simulated runner to return a plan.");
  const plan = recorded.value;
  expect(plan.totalFrames).toBe(frames);
  expect(result.totalFrames).toBe(frames);
  expect(result.captionCount).toBe(plan.captionCues?.length ?? 0);
});

it("recovers a lost response by attempt ID and leaves only one reservation after duplicate and busy starts", async () => {
  const { app, open, review, post, run } = harness();
  const dialogId = await open();
  const { token } = await review(dialogId, burn);
  const request = { token, settings: burn, attemptId: randomUUID(), action: "accept-warnings" };
  await post("/project/export/reviewed-start", request); // Discard the response as if delivery failed.
  const status = () => app.inject({ method: "GET", url: "/project/export" });
  expect((await status()).json()).toMatchObject({ state: "running", attemptId: request.attemptId });
  expect((await post("/project/export/reviewed-start", request)).statusCode).toBe(409);
  const next = await review(dialogId, burn, 2);
  expect((await post("/project/export/reviewed-start", { ...request, token: next.token, attemptId: randomUUID() })).json().error.code).toBe("EXPORT_BUSY");
  expect((await status()).json().attemptId).toBe(request.attemptId);
  expect(run).toHaveBeenCalledTimes(1);
});

it("cannot accept a blocking error even alongside a frame-rate warning", async () => {
  const { current, open, review, post, run } = harness();
  const empty = fixture();
  empty.tracks = [];
  current.project = empty;
  const result = await review(await open(), burn);
  expect(result.blocked).toBe(true);
  expect(result.missed).toHaveLength(1);
  const response = await post("/project/export/reviewed-start", { token: result.token, settings: burn, attemptId: randomUUID(), action: "accept-warnings" });
  expect(response.statusCode).toBe(409);
  expect(run).not.toHaveBeenCalled();
});

it("rejects unsupported choices and keeps the legacy request separate", async () => {
  const { current, open, post, run } = harness();
  const dialogId = await open();
  const request = { dialogId, settings: burn, revision: 1 };
  expect((await post("/project/export/review", { ...request, srt: "combined" })).statusCode).toBe(400);
  current.project = toStoredProject(fixture());
  const result = await post("/project/export/review", { ...request, delivery: { video: false, srt: "combined" } });
  expect(result.statusCode).toBe(200);
  expect(result.json().files).toEqual([{ name: "Combined", count: 2 }]);
  expect((await post("/project/export/reviewed-start", { token: result.json().token, settings: burn,
    attemptId: randomUUID(), action: "start" })).statusCode).toBe(409);
  current.project = fixture();
  expect((await post("/project/export", { token: randomUUID() })).statusCode).toBe(400);
  expect(run).not.toHaveBeenCalled();
  expect((await post("/project/export", {})).statusCode).toBe(202);
  expect(run).toHaveBeenCalledExactlyOnceWith(current.project, DEFAULT_EXPORT_SETTINGS, undefined);
});
