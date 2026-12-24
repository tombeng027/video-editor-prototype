import { describe, expect, it, vi } from "vitest";
import { DeliveryReviewRequests } from "./deliveryReviewRequests.js";

const reply = (revision: number) => ({
  dialogId: "test", revision, token: String(revision), plan: { video: null, subtitles: [], issues: [] },
});

function delayed() {
  let resolve!: (value: ReturnType<typeof reply>) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<ReturnType<typeof reply>>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

describe("delivery review replies", () => {
  it("clears the previous token immediately and ignores both late success and late failure", async () => {
    const publish = vi.fn();
    const requests = new DeliveryReviewRequests("test", publish);
    await requests.refresh(async (_, revision) => reply(revision));
    const slow = delayed(), failed = delayed();
    const first = requests.refresh(() => slow.promise);
    expect(publish).toHaveBeenLastCalledWith({ status: "pending" });
    const second = requests.refresh(() => failed.promise);
    await requests.refresh(async (_, revision) => reply(revision));
    slow.resolve(reply(2));
    failed.reject(new Error("Expired"));
    await Promise.all([first, second]);
    expect(publish).toHaveBeenLastCalledWith({ status: "ready", review: reply(4) });
    expect(publish).toHaveBeenCalledTimes(6);
  });

  it("never restores stale results after a failure and permits a fresh retry", async () => {
    const publish = vi.fn();
    const requests = new DeliveryReviewRequests("test", publish);
    const slow = delayed();
    const first = requests.refresh(() => slow.promise);
    await requests.refresh(async () => reply(1));
    slow.resolve(reply(1));
    await first;
    expect(publish).toHaveBeenLastCalledWith({ status: "failed", error: expect.any(Error) });
    await requests.refresh(async (_, revision) => reply(revision));
    expect(publish).toHaveBeenLastCalledWith({ status: "ready", review: reply(3) });
  });

  it("discards replies after dismissal and does not issue more requests", async () => {
    const publish = vi.fn();
    const requests = new DeliveryReviewRequests("test", publish);
    const slow = delayed();
    const pending = requests.refresh(() => slow.promise);
    requests.close();
    slow.resolve(reply(1));
    await pending;
    const next = vi.fn();
    await requests.refresh(next);
    expect(next).not.toHaveBeenCalled();
    expect(publish).toHaveBeenCalledTimes(1);
  });
});
