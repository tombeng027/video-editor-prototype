import { AnimationLibraryWriteSchema, CreatorDesignSchema,
  type AnimationLibrary, type AnimationLibraryWrite, type CreatorDesign, type PresetCandidate } from "@ve/schema";

export type PendingImport = {
  candidate: PresetCandidate;
  design: CreatorDesign;
  operation: AnimationLibraryWrite;
};

// Keep uncertain writes across Motion Lab closes in the current renderer only.
const pending = new Map<string, PendingImport>();
export const pendingFor = (engineUrl: string) => pending.get(engineUrl) ?? null;
export function rememberImport(engineUrl: string, value: PendingImport | null) {
  if (value) pending.set(engineUrl, value);
  else pending.delete(engineUrl);
}

export function prepareImport(library: AnimationLibrary, candidate: PresetCandidate, name: string): PendingImport | null {
  const parsed = CreatorDesignSchema.safeParse({ ...candidate, name, id: crypto.randomUUID() });
  if (!parsed.success) return null;
  const operation = AnimationLibraryWriteSchema.safeParse({
    expectedRevision: library.revision, operationId: crypto.randomUUID(),
    designs: [...library.designs, parsed.data],
  });
  return operation.success ? { candidate, design: parsed.data, operation: operation.data } : null;
}

function matches(left: CreatorDesign, right: CreatorDesign) {
  const normalized = CreatorDesignSchema.safeParse(left);
  return normalized.success && JSON.stringify(normalized.data) === JSON.stringify(right);
}

export function unchangedImportBase(library: AnimationLibrary, attempt: PendingImport) {
  const { operation } = attempt;
  return library.revision === operation.expectedRevision &&
    library.designs.length === operation.designs.length - 1 &&
    library.designs.every((item, i) => matches(item, operation.designs[i]!));
}

export function confirmedImport(library: AnimationLibrary, attempt: PendingImport) {
  const { operation, design } = attempt;
  if (library.revision <= operation.expectedRevision) return undefined;
  // A subsequent edit may have replaced lastOperationId. At the immediate
  // next revision the operation must still be ours.
  if (library.revision === operation.expectedRevision + 1 && library.lastOperationId !== operation.operationId) return undefined;
  return library.designs.find(item => item.id === design.id && matches(item, design));
}
