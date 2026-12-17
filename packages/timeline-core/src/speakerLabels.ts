import type { CaptionCue } from "@ve/schema";

export type SpeakerSuggestion = {
  /** First spelling for display, plus the original variants for review. */
  label: string;
  variants: string[];
  cueIds: string[];
};

export type SpeakerAnalysis = {
  suggestions: SpeakerSuggestion[];
  review: { cueId: string; labels: string[]; reason: "single" | "mixed" | "ambiguous" }[];
  unassigned: string[];
};

// Only consider prefixes with dialogue after them. Never strip markup or edit the cue.
const prefix = /^(?:[-–—]\s*)?(?:\[([^\]]{1,48})\]|\(([^)]{1,48})\)|([^:：]{1,48})[:：])\s*(?:[:：]\s*)?(.+)$/u;
const name = /^\p{L}[\p{L}\p{M}.'’-]*(?: +\p{L}[\p{L}\p{M}.'’-]*){0,3}$/u;
const metadata = /^(?:time|date|note|title|chapter|location|http|https|music|applause|laughter|laughs|sighs|silence|noise|sound|sfx|inaudible|crosstalk)\b/iu;
const keyOf = (label: string) => label.normalize("NFC").replace(/ +/g, " ").toLowerCase();

/**
 * Suggest groups for already parsed cues. Each ID occurs in exactly one bucket.
 * Recurrence is evidence for review, never proof of a speaker's identity.
 */
export function analyzeSpeakerLabels(cues: readonly CaptionCue[]): SpeakerAnalysis {
  const groups = new Map<string, SpeakerSuggestion>();
  const result: SpeakerAnalysis = { suggestions: [], review: [], unassigned: [] };
  for (const cue of cues) {
    const lines = cue.text.split(/\r?\n/).map(line => line.trim());
    const labels: string[] = [];
    let ambiguous = false;
    for (const [index, line] of lines.entries()) {
      const match = prefix.exec(line);
      if (!match) {
        if (index > 0 && /^[-–—]\s/u.test(line)) ambiguous = true;
        continue;
      }
      const label = (match[1] ?? match[2] ?? match[3]!).trim();
      const dialogue = match[4]!.trim();
      if (!dialogue || /^[:：]+$/u.test(dialogue) || metadata.test(label) || (!name.test(label) && !/^speaker +\d+$/i.test(label))) {
        ambiguous = true;
        continue;
      }
      if (index > 0 && !labels.length) ambiguous = true;
      // A second inline prefix may indicate a reply within the same cue.
      if (/(?:^|\s)(?:\p{L}[\p{L}\p{M}.'’-]{0,47}[:：]|speaker +\d+[:：]|\[[^\]]{1,48}\]|\([^)]{1,48}\))\s*\S/iu.test(dialogue)) ambiguous = true;
      labels.push(label);
    }
    if (!labels.length) {
      result.unassigned.push(cue.id);
      continue;
    }
    const label = labels[0]!;
    const key = keyOf(label);
    const mixed = labels.some(item => keyOf(item) !== key);
    if (mixed || ambiguous) {
      result.review.push({ cueId: cue.id, labels, reason: mixed ? "mixed" : "ambiguous" });
      continue;
    }
    const group = groups.get(key) ?? { label, variants: [], cueIds: [] };
    group.cueIds.push(cue.id);
    for (const spelling of labels) if (!group.variants.includes(spelling)) group.variants.push(spelling);
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    if (group.cueIds.length > 1) result.suggestions.push(group);
    else result.review.push({ cueId: group.cueIds[0]!, labels: group.variants, reason: "single" });
  }
  return result;
}
