import { timingSafeEqual } from "node:crypto";
import path from "node:path";
import cors from "@fastify/cors";
import Fastify, { type FastifyInstance } from "fastify";
import { CLIP_ANIMATION_VERSIONS, TOKEN_HEADER, TOKEN_QUERY, type ApiError, type HealthResponse } from "@ve/schema";
import type { EngineConfig } from "./config.js";
import { registerProjectStorage } from "./projectStorage.js";
import { defaultProbes, type Probes } from "./probes.js";
import { Importer, type ProbeFn } from "./importer.js";
import { Exporter, findOfflineAssets, type DurationProbe, type ExportFileRemover, type ExportRunner } from "./exporter.js";
import { registerExportRoutes } from "./exportRoutes.js";
import { registerMediaRoutes } from "./mediaRoutes.js";
import { ProxyManager, type ProxyRunner } from "./proxy.js";
import { registerProjectRoutes } from "./projectRoutes.js";
import { RecentProjects } from "./recent.js";
import { ProjectSession } from "./session.js";
import { reportDiagnostic } from "./diagnostics.js";
import { registerUnknownErrorRoutes } from "./unknownErrors.js";
import { registerAnimationLibraryRoutes } from "./animationLibrary.js";
import { SegmentRoutes } from "./segmentRoutes.js";
import type { SegmentRunner } from "./segmentPreview.js";
import { registerComplementarySample } from "./complementarySample.js";

function tokensMatch(expected: string, provided: unknown): boolean {
  if (typeof provided !== "string") return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  return a.length === b.length && timingSafeEqual(a, b);
}

const apiError = (code: string, message: string): ApiError => ({ error: { code, message } });

export async function buildApp(
  config: EngineConfig,
  probes: Probes = defaultProbes,
  overrides: { proxyRunner?: ProxyRunner; probe?: ProbeFn; exportRunner?: ExportRunner; probeDuration?: DurationProbe; exportFileRemover?: ExportFileRemover; offlineAssetsFinder?: typeof findOfflineAssets; segmentRunner?: SegmentRunner; enableSegmentPreview?: boolean; enableComplementarySample?: boolean } = {},
): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  app.setErrorHandler((error, request, reply) => {
    const status = error instanceof Error && "statusCode" in error &&
      typeof error.statusCode === "number" && error.statusCode >= 400 && error.statusCode < 500
      ? error.statusCode : 500;
    if (status < 500) {
      return reply.code(status).send(apiError("INVALID_REQUEST", "The engine could not process this request. Check its body, content type and size."));
    }
    const diagnosticId = reportDiagnostic("ENGINE_UNEXPECTED_ERROR", error, {
      method: request.routeOptions.method instanceof Array ? request.routeOptions.method.join(",") : request.routeOptions.method,
      route: request.routeOptions.url,
    });
    return reply.code(500).send({ error: {
      code: "ENGINE_UNEXPECTED_ERROR", diagnosticId,
      message: "Unexpected engine failure. Check local engine diagnostics using the diagnostic ID. The operation may have committed; reconcile its status before retrying.",
    } } satisfies ApiError);
  });

  await app.register(cors, {
    origin: (origin, cb) => cb(null, !origin || config.allowedOrigins.includes(origin)),
    allowedHeaders: ["content-type", TOKEN_HEADER],
  });

  app.addHook("onRequest", async (request, reply) => {
    if (request.method === "OPTIONS") return;
    const origin = request.headers.origin;
    if (origin && !config.allowedOrigins.includes(origin)) {
      return reply.code(403).send(apiError("FORBIDDEN_ORIGIN", "Origin is not allowed."));
    }
    const query = request.query as Record<string, unknown>;
    const provided = request.headers[TOKEN_HEADER] ?? query[TOKEN_QUERY];
    if (!tokensMatch(config.token, provided)) {
      return reply.code(401).send(apiError("UNAUTHORIZED", "Missing or invalid engine token."));
    }
  });

  app.get("/health", async (): Promise<HealthResponse> => {
    const components = await Promise.all([
      probes.ffmpeg(config),
      probes.ffprobe(config),
      probes.ollama(config),
      probes.vision(config),
    ]);
    return {
      ok: true,
      version: config.version,
      clipAnimations: CLIP_ANIMATION_VERSIONS.map(({ id, version }) => ({ id, version })),
      components: [{ name: "engine", status: "ok" }, ...components],
    };
  });

  const recent = new RecentProjects(path.join(config.dataDir, "recent.json"));
  registerUnknownErrorRoutes(app, config.dataDir, config.version);
  registerAnimationLibraryRoutes(app, config.dataDir);
  const session = new ProjectSession(recent);
  const segments = (overrides.enableSegmentPreview ?? process.env.VE_EXPERIMENTAL_SEGMENTS === "1")
    ? new SegmentRoutes(session, config.ffmpegPath, overrides.segmentRunner) : null;
  const proxies = new ProxyManager(config.ffmpegPath, overrides.proxyRunner);
  const importer = new Importer(session, proxies, config, overrides.probe);
  const exporter = new Exporter(session, config, overrides.exportRunner, overrides.probeDuration, undefined, overrides.exportFileRemover);
  registerProjectStorage(app, config.projectsDir, config.dataDir);
  registerProjectRoutes(app, session, recent, {
    onRelinked: () => importer.reconcileProxies(),
    onOpened: async () => {
      closeReview();
      proxies.reset();
      exporter.reset();
      await Promise.all([proxies.idle(), exporter.settled(), segments?.reset()]);
      await importer.reconcileProxies();
    },
    onClosed: async () => {
      closeReview();
      proxies.reset();
      exporter.reset();
      await Promise.all([proxies.idle(), exporter.settled(), segments?.reset()]);
    },
  });
  registerMediaRoutes(app, session, importer, proxies);
  segments?.register(app);
  if (overrides.enableComplementarySample ?? process.env.VE_EXPERIMENTAL_COMPLEMENTARY === "1") {
    registerComplementarySample(app, config.ffmpegPath);
  }
  const closeReview = registerExportRoutes(app, session, exporter, overrides.offlineAssetsFinder);
  app.addHook("onClose", async () => {
    closeReview();
    proxies.reset();
    exporter.reset();
    await Promise.all([proxies.idle(), exporter.settled(), segments?.reset()]);
  });

  return app;
}
