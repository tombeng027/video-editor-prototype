// Only the desktop shell and the renderer need to agree on the frame colors.
export const windowColors = {
  dark: { bg: "#0e111a", pane: "#191d29", text: "#f4f4ff" },
  light: { bg: "#edf0f7", pane: "#ffffff", text: "#202237" },
} as const;

export function titleBarColors(mode: keyof typeof windowColors) {
  const { pane, text } = windowColors[mode];
  return { color: pane, symbolColor: text, height: 44 };
}
