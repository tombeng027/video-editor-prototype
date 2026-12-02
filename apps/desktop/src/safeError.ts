const errorNames = new Set(["Error", "TypeError", "RangeError", "SyntaxError", "ReferenceError", "AggregateError"]);
const ioCodes = new Set([
  "EACCES", "EPERM", "ENOENT", "ENOTDIR", "EISDIR", "EEXIST", "ENOSPC", "EROFS", "EIO", "EMFILE", "ENFILE",
  "EBUSY", "EXDEV", "ETIMEDOUT", "ECONNREFUSED", "ECONNRESET", "ENOTFOUND",
]);

export function safeErrorDetails(error: unknown): { name: string; ioCode?: string } {
  const name = error instanceof Error && errorNames.has(error.name) ? error.name : "Error";
  const ioCode = error instanceof Error && "code" in error && typeof error.code === "string" && ioCodes.has(error.code)
    ? error.code
    : undefined;
  return { name, ...(ioCode ? { ioCode } : {}) };
}
