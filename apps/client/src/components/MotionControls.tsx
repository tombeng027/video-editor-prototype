import { CLIP_ANIMATION_OPTIONS, POP_MAX, SlideDirectionSchema, ZoomEasingSchema, motionSettings,
  popOvershoot, slideDirection, zoomEndpoint, type ClipAnimations } from "@ve/schema";

type Phase = "entrance" | "exit";
type Item = ClipAnimations[Phase];
const easingNames = { smoothstep: "Ease in-out", linear: "Linear", "ease-in": "Ease in", "ease-out": "Ease out" };
const directions = { "top-left": "↖ Top left", top: "↑ Top", "top-right": "↗ Top right", left: "← Left",
  right: "→ Right", "bottom-left": "↙ Bottom left", bottom: "↓ Bottom", "bottom-right": "↘ Bottom right" };

export function optionId(item: Item) {
  if (!item) return "none";
  if (item.id === "exit.shrink") return "exit.zoom";
  if (slideDirection(item.id)) return item.id.startsWith("entrance.") ? "entrance.slide" : "exit.slide";
  return item.id;
}

export function readMotion(item: Item) {
  return {
    easing: item?.version === 2 ? item.easing ?? "smoothstep" : "smoothstep" as const,
    direction: item && "direction" in item ? item.direction : slideDirection(item?.id) ?? "left",
    distance: String(item && "distancePercent" in item ? item.distancePercent : 100),
    opacity: String(item && "opacityPercent" in item ? item.opacityPercent : 0),
    scale: String(zoomEndpoint(item)), overshoot: String(popOvershoot(item)),
  };
}
type Values = ReturnType<typeof readMotion>;
const numeric = (value: string) => value.trim() ? Number(value) : NaN;
export function configuredSettings(id: string, values: Values, original?: Item) {
  const easing = values.easing === "smoothstep" ? {} : { easing: values.easing };
  const field = id.endsWith(".zoom") ? { scalePercent: numeric(values.scale) }
    : id.endsWith(".pop") ? { overshootPercent: numeric(values.overshoot) }
    : id.endsWith(".fade") ? { opacityPercent: numeric(values.opacity) }
    : { distancePercent: numeric(values.distance), direction: values.direction };
  const settings = { id, version: 2, ...field, ...easing };
  if (original && optionId(original) === id) {
    const prior = readMotion(original);
    const unchanged = id.endsWith(".zoom") ? values.scale === prior.scale
      : id.endsWith(".pop") ? values.overshoot === prior.overshoot
      : id.endsWith(".fade") ? values.opacity === prior.opacity
      : values.distance === prior.distance && values.direction === prior.direction;
    if (unchanged && prior.easing === values.easing) return motionSettings(original);
  }
  // The original fade is exactly a smooth transition to or from transparent.
  if (id.endsWith(".fade") && values.easing === "smoothstep" && numeric(values.opacity) === 0) return { id, version: 1 };
  return settings;
}

export function describeMotion(item: Item) {
  if (!item) return "None";
  const id = optionId(item);
  const name = CLIP_ANIMATION_OPTIONS.find(option => option.id === id)?.name ?? id;
  if (item.id === "entrance.bounce") return name + " · " + item.heightPercent + "% drop · " + item.bounciness + "% bounciness";
  const v = readMotion(item);
  const amount = id.endsWith(".slide") ? directions[v.direction] + " · " + v.distance + "% travel"
    : id.endsWith(".zoom") ? v.scale + "% scale" : id.endsWith(".pop") ? v.overshoot + "% overshoot" : v.opacity + "% opacity";
  return [name, amount, easingNames[v.easing]].join(" · ");
}

export function MotionControls({ id, phase, values, onChange, slider }: {
  id: string; phase: Phase; values: Values; onChange: (next: Values) => void;
  slider?: (label: string, value: string, max: number, change: (next: string) => void) => React.ReactNode;
}) {
  const entrance = phase === "entrance";
  const label = entrance ? "Entrance" : "Exit";
  const end = entrance ? "Starting" : "Ending";
  const field = id.endsWith(".slide") ? "distance" : id.endsWith(".fade") ? "opacity" : id.endsWith(".pop") ? "overshoot" : "scale";
  const text = field === "scale" ? end + " scale (%)" : field === "opacity" ? end + " opacity (%)"
    : label + (field === "distance" ? " distance (%)" : " overshoot (%)");
  const max = field === "overshoot" ? POP_MAX : 100;
  const change = (value: string) => onChange({ ...values, [field]: value });
  return <>
    {field === "distance" && <label>{entrance ? "Slide from" : "Slide to"}
      <select value={values.direction} onChange={e => onChange({ ...values, direction: SlideDirectionSchema.parse(e.target.value) })}>
        {SlideDirectionSchema.options.map(key => <option key={key} value={key}>{directions[key]}</option>)}
      </select>
    </label>}
    {slider ? slider(text, values[field], max, change) :
      <label>{text} {values[field]}<input type="range" min={0} max={max} aria-label={text}
        value={values[field]} onChange={e => change(e.target.value)} /></label>}
    <p className="muted">{field === "distance" ? "100% moves fully offscreen. 0% stays in place."
      : field === "opacity" ? "100% keeps the edited opacity. 0% is transparent."
      : field === "overshoot" ? "Extra growth above the edited size."
      : Number(values.scale) === 100 ? "100% keeps the edited size. No scale change." : "At 0% the picture disappears."}</p>
    <label>{label} easing<select value={values.easing}
      onChange={e => onChange({ ...values, easing: ZoomEasingSchema.parse(e.target.value) })}>
      {ZoomEasingSchema.options.map(key => <option key={key} value={key}>{easingNames[key]}</option>)}
    </select></label>
  </>;
}
