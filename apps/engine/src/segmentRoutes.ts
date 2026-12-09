import { createReadStream, statSync, type ReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { resolveAssetPath } from "./importer.js";
import { SegmentPreview, type SegmentRequest, type SegmentRunner } from "./segmentPreview.js";
import type { ProjectSession } from "./session.js";

const requestSchema = z.object({
  clientId: z.uuid(),
  sequence: z.number().int().nonnegative().safe(),
  generation: z.number().int().nonnegative().safe(),
  expectedProject: z.object({ id: z.string().min(1), folder: z.string().min(1) }),
  segments: z.array(z.object({
    assetId: z.string().min(1),
    startSeconds: z.number().finite().nonnegative(),
    durationSeconds: z.number().finite().positive().max(10),
  })).max(6),
});

type Source = { request: SegmentRequest; size: number; mtimeMs: number };
const failure = (code: string, message: string) => ({ error: { code, message } });

export class SegmentRoutes {
  private manager: SegmentPreview | null = null;
  private sources = new Map<string, Source>();
  private streams = new Map<ReadStream, Promise<void>>();
  private revision = 0;
  private sequences = new Map<string, number>();
  private resetting = false;

  constructor(
    private readonly session: ProjectSession,
    private readonly ffmpegPath: string,
    private readonly runner?: SegmentRunner,
  ) {}

  async reset(): Promise<void> {
    this.revision++;
    this.resetting = true;
    try {
      for (const stream of this.streams.keys()) stream.destroy();
      await Promise.all(this.streams.values());
      await this.manager?.close();
      this.manager = null;
      this.sources.clear();
      this.sequences.clear();
    } finally {
      this.resetting = false;
    }
  }

  register(app: FastifyInstance): void {
    app.post("/project/segment-preview", async (req, reply) => {
      const parsed = requestSchema.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send(failure("INVALID_REQUEST", "Invalid segment preview demand."));
      const { expectedProject, segments } = parsed.data;
      const open = this.session.open;
      if (this.resetting || !open || parsed.data.generation !== this.session.version || !path.isAbsolute(expectedProject.folder) ||
        open.folder !== path.resolve(expectedProject.folder) || open.project.id !== expectedProject.id) {
        return reply.code(409).send(failure("PROJECT_CHANGED", "The active project changed or preview cleanup is in progress."));
      }
      const version = this.session.version;
      if (parsed.data.sequence <= (this.sequences.get(parsed.data.clientId) ?? -1)) {
        return reply.code(409).send(failure("STALE_DEMAND", "A newer segment demand has already arrived."));
      }
      this.sequences.set(parsed.data.clientId, parsed.data.sequence);
      const revision = ++this.revision;
      const sources: Source[] = [];
      for (const segment of segments) {
        const asset = open.project.assets.find((item) => item.id === segment.assetId);
        if (!asset || asset.kind !== "video" || !asset.fps) {
          return reply.code(422).send(failure("SEGMENT_SOURCE_UNAVAILABLE", "A requested video or its frame rate is unavailable."));
        }
        const source = resolveAssetPath(open.folder, asset);
        let info;
        try { info = await stat(source); }
        catch (error) {
          if (error instanceof Error && "code" in error &&
            ["ENOENT", "ENOTDIR", "EACCES", "EPERM"].includes(String(error.code))) {
            return reply.code(422).send(failure("SEGMENT_SOURCE_UNAVAILABLE", "A requested video cannot be read."));
          }
          throw error;
        }
        if (!info.isFile()) return reply.code(422).send(failure("SEGMENT_SOURCE_UNAVAILABLE", "A requested video is not a file."));
        sources.push({
          request: { ...segment, projectGeneration: version, source, fps: asset.fps, hasAudio: asset.hasAudio,
            contentHash: `${asset.contentHash}:${info.size}:${info.mtimeMs}` },
          size: info.size, mtimeMs: info.mtimeMs,
        });
      }
      if (this.resetting || revision !== this.revision || version !== this.session.version ||
        this.session.open?.project !== open.project) {
        return reply.code(409).send(failure("PROJECT_CHANGED", "The project or preview demand changed during preparation."));
      }
      const manager = this.manager ??= this.runner ? new SegmentPreview(this.runner) : SegmentPreview.withFfmpeg(this.ffmpegPath);
      try { manager.setDemand(sources.map((source) => source.request)); }
      catch (error) {
        if (error instanceof RangeError) return reply.code(400).send(failure("INVALID_REQUEST", error.message));
        throw error;
      }
      const states = manager.snapshot();
      this.sources = new Map(states.map((state, index) => [state.key, sources[index]!]));
      return { projectId: open.project.id, generation: version, segments: states };
    });

    app.get("/project/segment-preview", async (_req, reply) => {
      const open = this.session.open;
      if (this.resetting || !open) return reply.code(409).send(failure("PROJECT_CHANGED", "No project is ready for segment preview."));
      return { projectId: open.project.id, generation: this.session.version, segments: this.manager?.snapshot() ?? [] };
    });

    app.get<{ Params: { key: string } }>("/media/segment/:key", async (req, reply) => {
      if (!/^[a-f0-9]{64}$/.test(req.params.key)) return reply.code(404).send(failure("NOT_FOUND", "Preview segment is unavailable."));
      const source = this.sources.get(req.params.key);
      const open = this.session.open;
      const manager = this.manager;
      const asset = open?.project.assets.find((item) => item.id === source?.request.assetId);
      if (this.resetting || !source || !open || !manager || !asset || asset.kind !== "video" ||
        this.session.version !== source.request.projectGeneration ||
        resolveAssetPath(open.folder, asset) !== source.request.source ||
        source.request.contentHash !== `${asset.contentHash}:${source.size}:${source.mtimeMs}` ||
        asset.hasAudio !== source.request.hasAudio ||
        asset.fps?.num !== source.request.fps.num || asset.fps.den !== source.request.fps.den) {
        return reply.code(404).send(failure("NOT_FOUND", "Preview segment is unavailable."));
      }
      let info;
      try { info = await stat(source.request.source); }
      catch (error) {
        if (error instanceof Error && "code" in error &&
          ["ENOENT", "ENOTDIR", "EACCES", "EPERM"].includes(String(error.code))) {
          return reply.code(404).send(failure("NOT_FOUND", "Preview source is unavailable."));
        }
        throw error;
      }
      if (this.resetting || this.session.version !== source.request.projectGeneration ||
        this.session.open?.project !== open.project || this.manager !== manager ||
        this.sources.get(req.params.key) !== source || !info.isFile() ||
        info.size !== source.size || info.mtimeMs !== source.mtimeMs ||
        !manager.snapshot().some((item) => item.key === req.params.key && item.state === "ready")) {
        return reply.code(404).send(failure("NOT_FOUND", "Preview segment is no longer available."));
      }
      const lease = manager.acquire(req.params.key);
      let size: number;
      try { size = statSync(lease.file).size; }
      catch (error) { lease.release(); throw error; }
      if (size > 32 * 1024 * 1024) {
        lease.release();
        return reply.code(413).send(failure("SEGMENT_TOO_LARGE", "The experimental preview segment exceeds the temporary memory limit."));
      }
      const stream = createReadStream(lease.file);
      const done = new Promise<void>((resolve) => stream.once("close", () => { lease.release(); resolve(); }));
      this.streams.set(stream, done);
      void done.then(() => this.streams.delete(stream));
      reply.header("content-type", "video/mp4").header("content-length", size).header("cache-control", "no-store");
      return reply.send(stream);
    });
  }
}
