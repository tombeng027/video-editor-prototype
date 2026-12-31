import { useBooleanPreference } from "./useBooleanPreference.js";

const config = {
  key: "ve.show-tooltips.v1", event: "ve-show-tooltips-changed", defaultEnabled: true,
  invalidMessage: "The tooltip setting was invalid. Tooltips are on by default.",
  readMessage: "Could not read the tooltip setting. Tooltips are on by default.",
  writeMessage: "Could not save the tooltip setting. Your previous choice is unchanged.",
};

export function useTooltipPreference() {
  return useBooleanPreference(config);
}
