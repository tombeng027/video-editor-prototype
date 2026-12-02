import { describe, expect, it } from "vitest";
import { safeErrorDetails } from "./safeError.js";

describe("safeErrorDetails", () => {
  it("keeps only allowlisted error classes and I/O codes", () => {
    const error = Object.assign(new TypeError("private C:\\Users\\Alice\\client.js"), {
      code: "EACCES",
      path: "C:\\Users\\Alice\\client.js",
    });
    expect(safeErrorDetails(error)).toEqual({ name: "TypeError", ioCode: "EACCES" });
    expect(JSON.stringify(safeErrorDetails(error))).not.toContain("C:\\Users\\Alice");
  });

  it("omits unrecognized error names and codes", () => {
    const error = Object.assign(new Error("private resource URL"), {
      name: "C:\\Private\\resource",
      code: "PRIVATE_CODE",
    });
    expect(safeErrorDetails(error)).toEqual({ name: "Error" });
  });
});
