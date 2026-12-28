import type { PlayheadClock } from "./clock.js";

// Trial limits for standalone conservative preview only.
const LOOKAHEAD_SECONDS = 0.25;
const MAX_WAIT_MS = 300;

export class PreviewStartup {
  private owner = Symbol("optional preview startup");
  private probes = new Map<string, () => boolean>();
  private pending?: { position: number; keys: string[]; timer: ReturnType<typeof setTimeout> } | undefined;

  constructor(private clock: PlayheadClock) {}

  watch(key: string, done: () => boolean) {
    this.probes.set(key, done);
    return () => {
      if (this.probes.get(key) === done) this.probes.delete(key);
    };
  }

  begin(items: { key: string; frame: number }[], fps: number) {
    const position = this.clock.position;
    const first = Math.min(...items.filter(item => item.frame > position).map(item => item.frame));
    if (first > position + fps * this.clock.rate * LOOKAHEAD_SECONDS) return;
    const keys = items.filter(item => item.frame === first).map(item => item.key);
    if (keys.every(key => this.probes.get(key)?.())) return;
    this.pending = { position, keys, timer: setTimeout(this.cancel, MAX_WAIT_MS) };
    this.clock.hold(this.owner);
  }

  check = () => {
    const request = this.pending;
    if (request && (!this.clock.playing || request.position !== this.clock.position ||
      request.keys.every(key => this.probes.get(key)?.()))) this.cancel();
  };

  cancel = () => {
    if (!this.pending) return;
    clearTimeout(this.pending.timer);
    this.pending = undefined;
    this.clock.release(this.owner);
  };
}
