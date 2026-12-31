import { prepareTrial, type MotionTrial, type TrialTarget } from "./motionTrial.js";
import { useMemo, useState } from "react";
import { CREATOR_LAYOUTS, POP_DEFAULT, POP_MAX, bounceSample, popSample } from "@ve/schema";
import { AnimatedPiece, SamplePicture } from "./AnimationSample.js";
import { Modal } from "./Modal.js";
import { SAMPLE_FRAMES, useMotionSample } from "./useMotionSample.js";

const bounceBounds = { left: 0.225, top: 0.225, width: 0.55, height: 0.55 };

export type MotionSampleKind = "Pop" | "Bounce";

export function MotionSampleDialog({ kind, onClose, target, onTrial }: {
  kind: MotionSampleKind; onClose: () => void; target?: TrialTarget | undefined; onTrial: (trial: MotionTrial) => void;
}) {
  const bounce = kind === "Bounce";
  const [bounciness, setBounciness] = useState(50);
  const [amount, setAmount] = useState(bounce ? 20 : POP_DEFAULT);
  const { frame, seek, playing, toggle, loop, setLoop, rate, setRate, replayEntrance } = useMotionSample();
  const preview = useMemo(() => {
    // Leave headroom for the full 40% drop even at the smallest window.
    if (kind === "Bounce") {
      const { left: x, top: y, width, height } = bounceBounds;
      const { sample, rebounds } = bounceSample(SAMPLE_FRAMES, amount, bounceBounds, bounciness);
      return { region: { x, y, width, height }, sample, rebounds, inspect: 0 };
    }
    const region = { x: 0.125, y: 0.125, width: 0.75, height: 0.75 };
    const { points, sample } = popSample(SAMPLE_FRAMES, amount);
    return { region, sample, inspect: points[1].frame, exit: points[3].frame };
  }, [kind, amount, bounciness]);
  const trial = useMemo<MotionTrial>(() => ({ kind: "trial", name: kind, amount, bounciness }), [kind, amount, bounciness]);
  const fits = useMemo(() => target && prepareTrial(trial, target), [trial, target]);
  const { transform } = preview.sample(frame);
  const label = bounce ? "Drop height" : "Overshoot";
  const value = bounce
    ? Math.round((0.5 - transform.y) / preview.region.height * 100) + "% above rest"
    : Math.round(transform.scale * 100) + "% of resting size";
  return <Modal label={kind + " sample"} dismissible onClose={onClose}>
    <div className="preset-review">
      <h2>{kind}</h2>
      <p className="muted">{bounce ? "Entrance only. Height follows the picture’s size." : "Entrance and reversed exit on a sample picture."} No project or library changes.</p>
      <div className="animation-sample" role="img" aria-label={kind + " preview"}>
        <AnimatedPiece region={preview.region} frame={frame} sample={preview.sample}>
          <SamplePicture region={CREATOR_LAYOUTS.whole[0]!} />
        </AnimatedPiece>
      </div>
      <label>{label} ({amount}%)
        <input aria-label={label} type="range" min={0} max={bounce ? 40 : POP_MAX} value={amount}
          data-hint={bounce ? "Starting height as a percentage of the picture height." : "How far the picture grows past its resting size."}
          onChange={e => { setAmount(Number(e.target.value)); seek(preview.inspect); replayEntrance.current = true; }} />
      </label>
      {bounce && <label>Bounciness ({bounciness}%) · {preview.rebounds} {preview.rebounds === 1 ? "rebound" : "rebounds"}
        <input aria-label="Bounciness" type="range" min={0} max={100} value={bounciness}
          data-hint="Higher values add more rebounds and increase their height. Zero stops at the first landing."
          onChange={e => {
            const next = Number(e.target.value);
            setBounciness(next);
            seek(bounceSample(SAMPLE_FRAMES, amount, bounceBounds, next).inspect);
            replayEntrance.current = true;
          }} />
      </label>}
      <span>Frame {frame} of {SAMPLE_FRAMES - 1} · {value}</span>
      <input type="range" aria-label={kind + " frame"} min={0} max={SAMPLE_FRAMES - 1}
        value={frame} onChange={e => seek(Number(e.target.value))} />
      <div className="row" style={{ flexWrap: "wrap" }}>
        <button data-modal-initial-focus className="primary" onClick={toggle}>{playing ? "Pause" : "Play"}</button>
        <button onClick={() => seek(0)}>Start</button>
        {preview.exit !== undefined && <button onClick={() => seek(preview.exit!)}>Exit</button>}
        <button aria-pressed={loop} onClick={() => setLoop(!loop)}>Loop</button>
        <select aria-label={kind + " speed"} value={rate} onChange={e => setRate(Number(e.target.value))}>
          {[0.25, 0.5, 1, 2].map(speed => <option key={speed} value={speed}>{speed}×</option>)}
        </select>
        {target && <button disabled={!fits} onClick={() => onTrial(trial)}>Try on selected clip</button>}
        <button onClick={onClose}>Close</button>
      </div>
      {!target ? <p>Select a video or image on the timeline to try this motion.</p> :
        !fits ? <p>This clip is too short for the current motion.</p> :
        <p>Trying this replaces motion in preview only. Press Play in the editor.</p>}
    </div>
  </Modal>;
}
