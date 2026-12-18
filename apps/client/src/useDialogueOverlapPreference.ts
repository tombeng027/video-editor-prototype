import { useBooleanPreference } from "./useBooleanPreference.js";

const config = {
  key: "ve.show-dialogue-overlaps.v1",
  event: "ve-dialogue-overlaps-changed",
  defaultEnabled: true,
  invalidMessage: "The saved overlap preference is invalid. Dialogue overlaps are visible.",
  readMessage: "Could not read the overlap preference. Dialogue overlaps are visible.",
  writeMessage: "Could not save the overlap preference. Your setting is unchanged. Check local storage permissions.",
};

export function useDialogueOverlapPreference() {
  return useBooleanPreference(config);
}
