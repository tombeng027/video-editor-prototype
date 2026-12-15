import { useBooleanPreference } from "./useBooleanPreference.js";

const config = {
  key: "ve.follow-playhead-default.v1", event: "ve-follow-default-changed", defaultEnabled: true,
  invalidMessage: "The follow-playhead default is invalid. Follow is on for new projects; choose the setting again in Settings.",
  readMessage: "The follow-playhead default could not be read. Follow is on for new projects; check local browser storage permissions.",
  writeMessage: "The follow-playhead default could not be saved. Your selection was not changed; check local browser storage permissions.",
};

export function useFollowPreference() {
  return useBooleanPreference(config);
}
