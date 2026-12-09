import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TOKEN_HEADER, type Project } from "@ve/schema";
import { clipEnd, framesToSeconds } from "@ve/timeline-core";
import { z } from "zod";
import type { PlayheadClock } from "./clock.js";
import type { EngineConfig } from "./engine.js";
import { useClockTick } from "./useClock.js";

type Request = { assetId: string; startSeconds: number; durationSeconds: number };
type Group = {
  id: string; start: number; end: number; request: Request; identity: string;
  window?: { sourceIn: number; sourceOut: number; speed: number };
  baseIdentity?: string;
};
const responseSchema = z.object({
  projectId: z.string(),
  generation: z.number().int().nonnegative().safe(),
  segments: z.array(z.object({ key: z.string().regex(/^[a-f0-9]{64}$/),
    state: z.enum(["queued", "running", "ready", "failed"]), diagnosticId: z.string().optional() })),
});

const clientId = crypto.randomUUID();
let sequence = 0;

export class SegmentBlob {
  private references = 1;
  constructor(readonly url: string, readonly startSeconds: number, readonly key: string, readonly identity: string,
    readonly durationSeconds: number, readonly pausedOnly: boolean) {}
  retain(): void { this.references++; }
  release(): void {
    if (--this.references === 0) URL.revokeObjectURL(this.url);
  }
}

export function segmentGroups(project: Project, offline?: ReadonlySet<string>): Group[] {
  const result: Group[] = [];
  for (const track of project.tracks) {
    if (track.kind === "audio") continue;
    const clips = [...track.clips].sort((a, b) => a.timelineStart - b.timelineStart);
    for (let index = 0; index < clips.length;) {
      const first = clips[index]!;
      let last = first;
      index++;
      while (index < clips.length) {
        const next = clips[index]!;
        if (clipEnd(last) !== next.timelineStart || last.assetId !== next.assetId ||
          last.sourceOut !== next.sourceIn || last.speed !== next.speed) break;
        last = next;
        index++;
      }
      const asset = project.assets.find((item) => item.id === first.assetId);
      if (!asset || asset.kind !== "video" || !asset.fps || offline?.has(asset.id)) continue;
      const startSeconds = framesToSeconds(first.sourceIn, project.settings.fps);
      const durationSeconds = framesToSeconds(last.sourceOut - first.sourceIn, project.settings.fps);
      if (!(durationSeconds > 0)) continue;
      const request = { assetId: asset.id, startSeconds, durationSeconds };
      const window = durationSeconds > 10
        ? { sourceIn: first.sourceIn, sourceOut: last.sourceOut, speed: first.speed } : undefined;
      result.push({
        id: `${project.id}:${track.id}:${first.id}`, start: first.timelineStart, end: clipEnd(last),
        request, identity: JSON.stringify([project.id, request, asset.contentHash, asset.sourcePath, asset.fps, asset.hasAudio,
          ...(window ? [first.timelineStart, clipEnd(last), first.speed] : [])]),
        ...(window ? { window } : {}),
      });
    }
  }
  return result;
}

function pausedWindow(group: Group, frame: number, fps: Project["settings"]["fps"]): Group | null {
  const window = group.window;
  if (!window || frame < group.start || frame >= group.end) return null;
  if (fps.den / fps.num > 10) return null;
  const sourceFrame = Math.min(window.sourceOut - 1,
    Math.max(window.sourceIn, window.sourceIn + (frame - group.start) * window.speed));
  const windowFrames = Math.max(1, Math.floor(5 * fps.num / fps.den));
  const start = window.sourceIn + Math.floor((sourceFrame - window.sourceIn) / windowFrames) * windowFrames;
  const end = Math.min(window.sourceOut, start + windowFrames);
  const startSeconds = framesToSeconds(start, fps);
  const request = { assetId: group.request.assetId, startSeconds,
    durationSeconds: framesToSeconds(end, fps) - startSeconds };
  return { ...group, request, baseIdentity: group.identity, identity: JSON.stringify([group.identity, request]) };
}

export function useSegmentPreview(
  enabled: boolean, config: EngineConfig, project: Project, folder: string | undefined,
  clock: PlayheadClock, offline?: ReadonlySet<string>,
): { segments: ReadonlyMap<string, SegmentBlob>; identities: ReadonlyMap<string, string>; warning: string | null; preparing: boolean } {
  const rawGroups = useMemo(() => enabled && folder ? segmentGroups(project, offline).map((group) => ({
    ...group, identity: JSON.stringify([folder, group.identity]),
  })) : [], [enabled, folder, project, offline]);
  const groupKey = JSON.stringify(rawGroups);
  const groups = useMemo(() => JSON.parse(groupKey) as Group[], [groupKey]);
  const [plan, setPlan] = useState<Group[]>([]);
  const planKey = useRef("");
  const files = useRef(new Map<string, SegmentBlob>());
  const [, refresh] = useState(0);
  const [warning, setWarning] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const hadDemand = useRef(false);
  const update = useCallback(() => {
    const frame = clock.frame;
    const horizon = 5 * project.settings.fps.num / project.settings.fps.den;
    const candidates = enabled && folder ? groups.flatMap((group) => {
      if (!group.window) return group.end >= frame - horizon && group.start <= frame + horizon ? [group] : [];
      const current = !clock.playing && pausedWindow(group, frame, project.settings.fps);
      return current ? [current] : [];
    })
      .sort((a, b) => {
        const rank = (group: Group) => frame >= group.start && frame < group.end ? 0 : group.start > frame ? 1 : 2;
        return rank(a) - rank(b) || Math.abs(a.start - frame) - Math.abs(b.start - frame);
      }) : [];
    const identities = new Set<string>();
    const chosen = candidates.filter((group) => {
      if (identities.has(group.identity)) return true;
      if (identities.size >= 6) return false;
      identities.add(group.identity);
      return true;
    });
    const next = JSON.stringify(chosen);
    if (next !== planKey.current) { planKey.current = next; setPlan(chosen); }
  }, [clock, enabled, folder, groups, project.settings.fps]);
  useClockTick(clock, update);

  useEffect(() => {
    const current = new Map(groups.map((group) => [group.id, group.identity]));
    const validPlan = plan.filter((group) => current.get(group.id) === (group.baseIdentity ?? group.identity));
    const wanted = new Set(validPlan.map((item) => item.identity));
    for (const [identity, file] of files.current) {
      if (!wanted.has(identity)) { files.current.delete(identity); file.release(); }
    }
    if (!folder || (!enabled && !hadDemand.current)) return;
    hadDemand.current = enabled;
    const unique = enabled ? [...new Map(validPlan.map((group) => [group.identity, group])).values()] : [];
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const headers = { [TOKEN_HEADER]: config.token, "content-type": "application/json" };
    const report = () => {
      setPreparing(false);
      setWarning("Segment preview is unavailable; the existing preview source is the fallback.");
    };
    const signal = () => AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]);
    setWarning(null);
    setPreparing(unique.length > 0);
    const run = async () => {
      const currentStatus = await fetch(`${config.url}/project/segment-preview`, { headers, signal: signal() });
      if (!currentStatus.ok) throw new Error(`Segment status returned HTTP ${currentStatus.status}.`);
      const current = responseSchema.parse(await currentStatus.json());
      if (controller.signal.aborted) return;
      if (current.projectId !== project.id) throw new Error("Segment project changed.");
      const submitted = await fetch(`${config.url}/project/segment-preview`, {
        method: "POST", headers, signal: signal(),
        body: JSON.stringify({ clientId, sequence: ++sequence, generation: current.generation,
          expectedProject: { id: project.id, folder },
          segments: enabled ? unique.map((group) => group.request) : [] }),
      });
      if (!submitted.ok) throw new Error(`Segment demand returned HTTP ${submitted.status}.`);
      const initial = responseSchema.parse(await submitted.json());
      if (controller.signal.aborted) return;
      if (initial.projectId !== project.id || initial.generation !== current.generation ||
        initial.segments.length !== unique.length) throw new Error("Segment demand response did not match.");
      const keys = initial.segments.map((state) => state.key);
      const poll = async (states: z.infer<typeof responseSchema>["segments"]) => {
        if (controller.signal.aborted) return;
        for (let i = 0; i < states.length; i++) {
          const state = states[i]!, group = unique[i]!;
          if (state.key !== keys[i]) throw new Error("Segment demand changed.");
          if (state.state === "failed") {
            setWarning(`Segment preparation failed; using the existing preview source.${state.diagnosticId ? ` Diagnostic ID: ${state.diagnosticId}` : ""}`);
            continue;
          }
          const cached = files.current.get(group.identity);
          if (cached && cached.key !== state.key) {
            files.current.delete(group.identity);
            cached.release();
            refresh((value) => value + 1);
          }
          if (state.state !== "ready" || files.current.has(group.identity)) continue;
          const response = await fetch(`${config.url}/media/segment/${state.key}`, { headers, signal: signal() });
          if (!response.ok) throw new Error(`Segment download returned HTTP ${response.status}.`);
          if (controller.signal.aborted) return;
          const blob = await response.blob();
          if (controller.signal.aborted) return;
          const file = new SegmentBlob(URL.createObjectURL(blob), group.request.startSeconds, state.key, group.identity,
            group.request.durationSeconds, Boolean(group.window));
          const previous = files.current.get(group.identity);
          files.current.set(group.identity, file);
          previous?.release();
          refresh((value) => value + 1);
        }
        if (states.some((item) => item.state === "queued" || item.state === "running")) {
          timer = setTimeout(() => {
            void (async () => {
              const response = await fetch(`${config.url}/project/segment-preview`, { headers, signal: signal() });
              if (!response.ok) throw new Error(`Segment status returned HTTP ${response.status}.`);
              const status = responseSchema.parse(await response.json());
              if (status.projectId !== project.id || status.generation !== current.generation ||
                status.segments.length !== unique.length) throw new Error("Segment status did not match.");
              await poll(status.segments);
            })().catch((error: unknown) => {
              if (!controller.signal.aborted) { console.warn("Experimental segment status failed.", error); report(); }
            });
          }, 300);
        } else {
          setPreparing(false);
        }
      };
      await poll(initial.segments);
    };
    void run().catch((error: unknown) => {
      if (!controller.signal.aborted) { console.warn("Experimental segment preparation failed.", error); report(); }
    });
    return () => { controller.abort(); if (timer) clearTimeout(timer); };
  }, [config.token, config.url, enabled, folder, groups, plan, project.id]);

  useEffect(() => () => {
    for (const file of files.current.values()) file.release();
    files.current.clear();
  }, []);

  const segments = new Map<string, SegmentBlob>();
  for (const group of plan) {
    if (!groups.some((current) => current.id === group.id && current.identity === (group.baseIdentity ?? group.identity))) continue;
    const file = files.current.get(group.identity);
    if (file) segments.set(group.id, file);
  }
  const identities = new Map(groups.filter((group) => !group.window).map((group) => [group.id, group.identity]));
  for (const group of plan) {
    if (group.window && groups.some((current) => current.id === group.id && current.identity === group.baseIdentity)) {
      identities.set(group.id, group.identity);
    }
  }
  return { segments, identities, warning, preparing };
}
