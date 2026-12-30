import { useId, type ReactNode } from "react";
import type { CreatorRegion, prepareRegionEffects } from "@ve/schema";

export function SamplePicture({ region }: { region: CreatorRegion }) {
  return <svg className="motion-reference" viewBox={`${region.x * 400} ${region.y * 225} ${region.width * 400} ${region.height * 225}`}
    preserveAspectRatio="none" aria-hidden="true">
    <rect width="400" height="225" fill="#a5d7ed" />
    <circle cx="298" cy="54" r="29" fill="#f7cf71" />
    <path d="M0 166 L96 70 L191 166 L264 99 L400 190 V225 H0 Z" fill="#547d89" />
    <path d="M0 190 Q97 145 197 190 T400 181 V225 H0 Z" fill="#47795f" />
    <path d="M0 211 Q120 177 230 211 T400 201 V225 H0 Z" fill="#285943" />
    <text x="20" y="34" fill="#25364b" fontSize="19" fontWeight="bold">SAMPLE PREVIEW</text>
  </svg>;
}

export function AnimatedPiece({ region, sample, frame, experiment, children }: {
  region: CreatorRegion;
  sample: ReturnType<typeof prepareRegionEffects>["sample"];
  frame: number;
  experiment?: boolean;
  children: ReactNode;
}) {
  const filterId = "motion-tint-" + useId().replace(/:/g, "");
  const base = { x: region.x + region.width / 2, y: region.y + region.height / 2 };
  const { transform: transformed, tint } = sample(frame);
  return <div className="animation-sample-piece" style={{
    left: `${region.x * 100}%`, top: `${region.y * 100}%`, width: `${region.width * 100}%`, height: `${region.height * 100}%`,
    opacity: transformed.opacity,
    transform: `translate(${(transformed.x - base.x) / region.width * 100}%, ${(transformed.y - base.y) / region.height * 100}%) scale(${transformed.scale})`,
    filter: tint ? `url(#${filterId})` : undefined,
  }}>{(experiment || tint > 0) && <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute", width: 0, height: 0 }}>
      <filter id={`${filterId}`} colorInterpolationFilters="sRGB">
        <feColorMatrix type="matrix" values={`${1 - tint} 0 0 0 ${tint} 0 ${1 - tint} 0 0 0 0 0 ${1 - tint} 0 0 0 0 0 1 0`} />
      </filter>
    </svg>}{children}</div>;
}
