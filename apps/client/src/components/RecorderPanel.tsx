import { useEffect, useState } from "react";
import type { createDiagnosticRecorder } from "../diagnosticRecorder.js";
import { Modal } from "./Modal.js";

type Recorder = ReturnType<typeof createDiagnosticRecorder>;
export type RecorderControls = {
  recorder: Recorder;
  start: () => void;
  mark: () => void;
  stop: () => void;
};

export function RecordingStatus({ recorder, stop, mark }: RecorderControls) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => {
      const status = recorder.status();
      if (!status.recording) stop();
      else setSeconds(Math.floor(status.elapsed / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [recorder, stop]);
  return <div className="recording-status">
    <strong>● Recording {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</strong>
    <button onClick={mark}>Add marker</button>
    <button onClick={stop} aria-label="Stop recording">Stop</button>
  </div>;
}

function Review({ recorder }: { recorder: Recorder }) {
  const [summary] = useState(() => recorder.review());
  const [feedback, setFeedback] = useState("");
  const { dropped, expired, invalid, fault } = recorder.status();
  async function copy() {
    try {
      await navigator.clipboard.writeText(summary);
      setFeedback("Summary copied.");
    } catch {
      setFeedback("Could not copy. Select the summary and copy it manually.");
    }
  }
  return <>
    {fault && <p role="alert">Capture stopped unexpectedly. Review the remaining events.</p>}
    {(dropped + invalid > 0) && <p role="status">Incomplete history. Dropped {dropped}, expired bookmarks {expired}, invalid events {invalid}.</p>}
    <p>Review before sharing. The first line contains session settings. Each following line is one event with elapsed milliseconds and timeline frame.</p>
    <textarea readOnly rows={4} aria-label="Diagnostic summary" value={summary} />
    <button onClick={() => void copy()}>Copy summary</button>
    <span role="status">{feedback}</span>
  </>;
}

function EventCount({ recorder }: { recorder: Recorder }) {
  const [count, setCount] = useState(() => recorder.status().count);
  useEffect(() => {
    const timer = setInterval(() => setCount(recorder.status().count), 500);
    return () => clearInterval(timer);
  }, [recorder]);
  return <span>Events retained: {count}</span>;
}

export function RecorderPanel({ recorder, start, stop, mark }: RecorderControls) {
  const [confirm, setConfirm] = useState(false);
  const { recording, hasReport, fault } = recorder.status();
  return <div className="recorder-panel">
    {recording ? <>
      <button onClick={mark}>Add marker</button>
      <button onClick={stop}>Stop and review</button>
      <EventCount recorder={recorder} />
    </> : hasReport ? <>
      {confirm ? <>
        <span>Discard this recording?</span>
        <button onClick={() => { recorder.clear(); setConfirm(false); }}>Confirm clear</button>
        <button onClick={() => setConfirm(false)}>Keep recording data</button>
      </> : <button onClick={() => setConfirm(true)}>Clear recording</button>}
      <Review recorder={recorder} />
    </> : <>
      <button onClick={start}>Start recording</button>
      {fault && <span role="alert">Recording could not start.</span>}
    </>}
    <p>Development preview. Records starting settings, manual markers, clip selections, animation submissions and results,
      play/pause, completed timeline scrubs, media waits, starts, timeouts and retries.
      A play event means playback was requested. Custom design contents, other edits and continuous frames are omitted.
      Closing the dock keeps recording. Hiding developer tools stops it. Reloading or quitting loses the session. Nothing is uploaded.</p>
  </div>;
}

export function RecorderExit({ recorder, stay, leave }: { recorder: Recorder; stay: () => void; leave: () => void }) {
  return <Modal label="Review recording" dismissible onClose={stay}>
    <div className="recorder-panel">
      <h2>Review recording</h2>
      <p>Recording has stopped. Leaving this project discards the local recording.</p>
      <button onClick={stay}>Stay in project</button>
      <button onClick={leave}>Discard and leave</button>
      <Review recorder={recorder} />
    </div>
  </Modal>;
}
