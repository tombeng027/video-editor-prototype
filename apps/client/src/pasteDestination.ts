// Capture this same ID for conflict confirmation. A stale selection must fail
// instead of silently redirecting the paste to the original track.
export function pasteDestinationId(selectedId: string | null, sourceId: string): string {
  return selectedId ?? sourceId;
}

export function resolvePasteDestination<T extends { id: string; locked: boolean }>(
  tracks: readonly T[],
  selectedId: string | null,
  sourceId: string,
  accepts?: (track: T) => boolean,
): { status: "ready"; track: T } | { status: "incompatible" } | { status: "locked" } {
  const id = pasteDestinationId(selectedId, sourceId);
  const track = tracks.find(candidate => candidate.id === id);
  if (!track || (accepts && !accepts(track))) return { status: "incompatible" };
  if (track.locked) return { status: "locked" };
  return { status: "ready", track };
}
