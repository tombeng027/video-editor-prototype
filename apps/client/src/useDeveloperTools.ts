import { useBooleanPreference } from "./useBooleanPreference.js";

const config = {
  key: "ve.developer-tools.v1", event: "ve-developer-tools-changed", defaultEnabled: false,
  invalidMessage: "The developer-tools setting is invalid. Tools are hidden; choose the setting again in Help.",
  readMessage: "The developer-tools setting could not be read. Tools are hidden; check local browser storage permissions.",
  writeMessage: "The developer-tools setting could not be saved. Your selection was not changed; check local browser storage permissions.",
};

export function useDeveloperTools() {
  return useBooleanPreference(config);
}
