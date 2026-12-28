import type { Rational } from "@ve/schema";

export type Scheduler = {
  now(): number;
  request(callback: () => void): number;
  cancel(handle: number): void;
};

export const browserScheduler: Scheduler = {
  now: () => performance.now(),
  request: (cb) => requestAnimationFrame(cb),
  cancel: (h) => cancelAnimationFrame(h),
};

type Listener = () => void;
type AdvanceGuard = (from: number, to: number) => number;

/**
 * The single playhead clock. Lives outside React state: only the playhead, the
 * timecode and the preview subscribe, so playback never re-renders the editor.
 * `position` is fractional timeline frames.
 */
export class PlayheadClock {
  private pos = 0;
  private isPlaying = false;
  private rateValue = 1;
  private fps: Rational = { num: 30, den: 1 };
  private duration = 0;
  private lastTime = 0;
  // Land on a ready cut, then include the unused project frames in the next tick.
  private deferredFrames = 0;
  private handle: number | null = null;
  private holds = new Set<symbol>();
  private starts = new Set<symbol>();
  private advanceGuards = new Set<AdvanceGuard>();
  private tickListeners = new Set<Listener>();
  private playRequests = new Set<Listener>();
  private stateListeners = new Set<Listener>();

  constructor(private scheduler: Scheduler = browserScheduler) {}

  get position(): number {
    return this.pos;
  }
  get frame(): number {
    return Math.floor(this.pos);
  }
  get playing(): boolean {
    return this.isPlaying;
  }
  get buffering(): boolean {
    return this.holds.size > 0;
  }
  get starting(): boolean {
    return this.starts.size > 0;
  }
  get rate(): number {
    return this.rateValue;
  }
  get length(): number {
    return this.duration;
  }

  configure(fps: Rational, duration: number): void {
    this.deferredFrames = 0;
    this.fps = fps;
    this.duration = Math.max(0, duration);
    if (this.pos > this.duration) this.pos = this.duration;
    if (this.isPlaying && this.pos >= this.duration) this.pause();
    else this.emitTick();
  }

  seek(frame: number): void {
    this.deferredFrames = 0;
    this.pos = Math.min(Math.max(0, frame), this.duration);
    this.emitTick();
  }

  stepFrame(direction: -1 | 1): void {
    this.pause();
    this.seek(Math.min(this.frame + direction, Math.max(0, this.duration - 1)));
  }

  play(): void {
    if (this.isPlaying || this.duration <= 0) return;
    if (this.pos >= this.duration) this.pos = 0;
    this.isPlaying = true;
    this.lastTime = this.scheduler.now();
    this.playRequests.forEach(listener => listener());
    this.schedule();
    this.emitState();
    this.emitTick();
  }

  pause(): void {
    if (!this.isPlaying) return;
    this.isPlaying = false;
    this.cancelScheduled();
    this.emitState();
    this.emitTick();
  }

  hold(owner: symbol): void {
    if (this.holds.has(owner)) return;
    const changed = !this.buffering;
    this.holds.add(owner);
    this.cancelScheduled();
    if (changed) this.emitState();
  }

  release(owner: symbol): void {
    if (!this.holds.delete(owner) || this.buffering) return;
    this.resumeScheduled();
    this.emitState();
  }

  startPending(owner: symbol): void {
    const changed = !this.starting;
    this.starts.add(owner);
    this.cancelScheduled();
    if (changed) this.emitState();
  }

  startFinished(owner: symbol): void {
    if (!this.starts.delete(owner)) return;
    if (!this.starts.size) {
      this.resumeScheduled();
      this.emitState();
    }
  }

  // Before media receives playing state. Resuming a hold never repeats preparation.
  onPlayRequest(listener: Listener): () => void {
    this.playRequests.add(listener);
    return () => this.playRequests.delete(listener);
  }

  onAdvance(guard: AdvanceGuard): () => void {
    this.advanceGuards.add(guard);
    return () => this.advanceGuards.delete(guard);
  }

  toggle(): void {
    if (this.isPlaying) this.pause();
    else this.play();
  }

  setRate(rate: number): void {
    this.rateValue = rate;
    this.emitState();
    this.emitTick();
  }

  onTick(listener: Listener): () => void {
    this.tickListeners.add(listener);
    return () => this.tickListeners.delete(listener);
  }

  /** Fires when playback intent, media barriers or the rate changes. */
  onState(listener: Listener): () => void {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  }

  dispose(): void {
    this.cancelScheduled();
    this.isPlaying = false;
    this.holds.clear();
    this.starts.clear();
    this.advanceGuards.clear();
    this.tickListeners.clear();
    this.playRequests.clear();
    this.stateListeners.clear();
  }

  private schedule(): void {
    if (this.handle !== null || !this.isPlaying || this.buffering || this.starts.size) return;
    this.handle = this.scheduler.request(() => this.step());
  }

  private cancelScheduled(): void {
    this.deferredFrames = 0;
    if (this.handle !== null) this.scheduler.cancel(this.handle);
    this.handle = null;
  }

  private resumeScheduled(): void {
    if (!this.isPlaying || this.buffering || this.starts.size) return;
    this.lastTime = this.scheduler.now();
    this.schedule();
  }

  private step(): void {
    this.handle = null;
    if (!this.isPlaying || this.buffering || this.starts.size) return;
    const now = this.scheduler.now();
    const seconds = Math.max(0, now - this.lastTime) / 1000;
    this.lastTime = now;
    const previous = this.pos;
    const elapsedTarget = previous + this.deferredFrames + seconds * (this.fps.num / this.fps.den) * this.rateValue;
    let target = elapsedTarget;
    this.advanceGuards.forEach((guard) => { target = Math.min(target, Math.max(previous, guard(previous, target))); });
    // Guards can acquire a blocking hold before returning the boundary.
    this.deferredFrames = this.isPlaying && !this.buffering && !this.starting ? elapsedTarget - target : 0;
    this.pos = target;
    if (this.pos >= this.duration) {
      this.pos = this.duration;
      this.pause();
      return;
    }
    this.emitTick();
    this.schedule();
  }

  private emitTick(): void {
    this.tickListeners.forEach((l) => l());
  }

  private emitState(): void {
    this.stateListeners.forEach((l) => l());
  }
}
