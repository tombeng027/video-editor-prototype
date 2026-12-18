import assert from "node:assert/strict";
import process from "node:process";
import { openDialogueChannel } from "../../../engine/src/dialogueChannel.ts";
import { measureDialogueDelivery } from "../../../engine/src/dialogueMeasurement.ts";
import { checkComposition } from "./composition.mjs";
import { checkConversion, checkStream } from "./stream.mjs";

const mode = process.argv[2];
const worker = openDialogueChannel();
const controller = new globalThis.AbortController();
const burned = Array.from({ length: 65 }, (_, i) => ({
  kind: "dialogue", trackId: "speaker", id: String(i), start: i, end: i + 2,
  text: i === 1 ? "もうすぐ着きます。\n我们马上就到了。" : "Malapit na tayo,\nsandali lang!",
}));
const plan = {
  video: { width: 1080, height: 1920, totalFrames: 66, fps: { num: 30, den: 1 }, burned },
  issues: [], subtitles: [],
};
async function check() {
  if (mode === "stream") {
    await checkStream(plan, worker);
    return;
  }
  if (mode === "compose" || mode === "image-loss") {
    await checkComposition(plan, worker, mode === "image-loss");
    return;
  }
  let batches = 0;
  const pending = measureDialogueDelivery(plan, {
    ...worker,
    measure(request, signal) {
      const reply = worker.measure(request, signal);
      if (++batches === 2 && mode === "cancel") controller.abort(new Error("Cancelled"));
      return reply;
    },
  }, {
    signal: controller.signal, maxActiveBytes: 2_000_000, timeoutMs: 10000, assertCurrent() {},
  });
  if (mode !== "ok" && mode !== "conversion") {
    await assert.rejects(pending, mode === "cancel" ? /Cancelled/ : /disconnected/);
    assert.equal(batches, 2);
    return;
  }
  const result = await pending;
  assert.equal(batches, 2);
  assert.equal(result.ok, true);
  assert.equal(result.events.length, 67);
  assert.equal(result.events[0].add[0].height, 149);
  assert.equal(result.events[1].add[0].top, 1380);
  assert.equal(result.events.at(-1).remove[0].cue.id, "64");
  if (mode === "conversion") await checkConversion(worker);
}
// An unresolved promise alone does not keep the child alive after disconnect.
process.exitCode = 1;
check().then(() => { process.exitCode = 0; }).catch(error => {
  process.stderr.write(String(error) + "\n");
  process.exitCode = 1;
}).finally(worker.close);
