// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { Asset, Clip, CreatorDesign } from "@ve/schema";
import { createEmptyProject } from "@ve/timeline-core";
import { PlayheadClock } from "../clock.js";
import { RegionalClipPreview } from "./RegionalClipPreview.js";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("renders independent canvas regions with clip-relative timing and preserves transparency", () => {
  const project = createEmptyProject({ id: "p", name: "Fixture", fps: { num: 30, den: 1 }, width: 640, height: 360 });
  const asset: Asset = { id: "a", name: "Still", kind: "image", mediaMode: "reference", sourcePath: "fixture",
    contentHash: "fixture", durationFrames: 180, fps: null, width: 400, height: 200, hasAudio: false, proxyPath: null };
  const clip: Clip = { id: "c", assetId: asset.id, timelineStart: 0, sourceIn: 0, sourceOut: 180, speed: 1,
    audioLinked: true, transform: { x: 0.5, y: 0.5, scale: 0.5, opacity: 0.5 },
    animations: { entrance: { id: "entrance.fade", version: 1, durationFrames: 15 } } };
  project.assets = [asset];
  project.tracks = [{ id: "v", kind: "video", order: 0, muted: false, locked: false, clips: [clip] }];
  const design: CreatorDesign = { id: "00000000-0000-4000-8000-000000000001", name: "Two parts", layout: "vertical",
    regions: [{ entrance: { id: "entrance.slide-left", version: 1, durationFrames: 15 } }, {}] };
  const output: CanvasRenderingContext2D = Object.create(null);
  Object.assign(output, { clearRect: vi.fn(), save: vi.fn(), restore: vi.fn(), translate: vi.fn(), scale: vi.fn(),
    drawImage: vi.fn(), globalAlpha: 1 });
  const frame: CanvasRenderingContext2D = Object.create(null);
  Object.assign(frame, { clearRect: vi.fn(), drawImage: vi.fn(), globalAlpha: 1 });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
    return this.getAttribute("aria-label") ? output : frame;
  });
  const image = document.createElement("img");
  Object.defineProperties(image, { naturalWidth: { value: 400 }, naturalHeight: { value: 200 } });
  const clock = new PlayheadClock();
  clock.configure(project.settings.fps, 180);
  const ready = vi.fn();
  const original = structuredClone(project);
  const view = render(<RegionalClipPreview project={project} active={{ asset, clip, track: project.tracks[0]! }} clock={clock}
    design={design} source={() => image} onReady={ready} />);
  expect(output.clearRect).toHaveBeenCalledWith(0, 0, 640, 360);
  expect(output.globalAlpha).toBe(0.5);
  expect(output.translate).toHaveBeenNthCalledWith(1, -320, 180);
  expect(output.translate).toHaveBeenNthCalledWith(2, 400, 180);
  expect(ready).toHaveBeenCalledWith(true);
  vi.mocked(output.translate).mockClear();
  act(() => clock.seek(15));
  const halfway = vi.mocked(output.translate).mock.calls[0]![0];
  expect(halfway).toBeGreaterThan(-320);
  expect(halfway).toBeLessThan(240);
  vi.mocked(output.translate).mockClear();
  act(() => clock.seek(30));
  expect(output.translate).toHaveBeenNthCalledWith(1, 240, 180);
  expect(output.translate).toHaveBeenNthCalledWith(2, 400, 180);
  expect(project).toEqual(original);
  const snapshot = { version: 1 as const, name: "Snapshot", layout: "vertical" as const,
    regions: [{ entrance: { id: "entrance.slide-left" as const, version: 1 as const, durationPercent: 50 } }, {}] };
  view.rerender(<RegionalClipPreview project={project} active={{ asset, clip, track: project.tracks[0]! }} clock={clock}
    design={snapshot} source={() => image} onReady={ready} />);
  vi.mocked(output.translate).mockClear();
  act(() => clock.seek(15));
  const t = 15 / 89; // Legacy smoothstep over a 90-frame entrance.
  expect(vi.mocked(output.translate).mock.calls[0]![0]).toBeCloseTo(-320 + 560 * t * t * (3 - 2 * t));
  expect(screen.getByLabelText("Regional animation preview")).toBeDefined();
});

it("reports a rendering failure and restores the normal preview", () => {
  const project = createEmptyProject({ id: "p", name: "Fixture", fps: { num: 30, den: 1 }, width: 640, height: 360 });
  const asset: Asset = { id: "a", name: "Still", kind: "image", mediaMode: "reference", sourcePath: "fixture",
    contentHash: "fixture", durationFrames: 90, fps: null, width: 400, height: 200, hasAudio: false, proxyPath: null };
  const clip: Clip = { id: "c", assetId: asset.id, timelineStart: 0, sourceIn: 0, sourceOut: 90, speed: 1, audioLinked: true };
  project.tracks = [{ id: "v", kind: "video", order: 0, muted: false, locked: false, clips: [clip] }];
  const design: CreatorDesign = { id: "00000000-0000-4000-8000-000000000001", name: "Test", layout: "whole", regions: [{}] };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  const clock = new PlayheadClock();
  const ready = vi.fn();
  render(<RegionalClipPreview project={project} active={{ asset, clip, track: project.tracks[0]! }} clock={clock}
    design={design} source={() => document.createElement("img")} onReady={ready} />);
  expect(screen.getByRole("alert").textContent).toContain("normal preview is shown");
  expect(ready).toHaveBeenCalledWith(false);
});
