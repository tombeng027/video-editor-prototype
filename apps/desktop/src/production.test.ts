import path from "node:path";
import { describe, expect, it } from "vitest";
import { productionPaths, resolveClientFile } from "./production.js";

describe("production resources and data", () => {
  it("separates movable resources from a stable user profile and project home", () => {
    const appData = path.resolve("user", "AppData");
    const documents = path.resolve("user", "Documents");
    const first = productionPaths(path.resolve("extract-one"), appData, documents);
    const next = productionPaths(path.resolve("extract-two"), appData, documents);
    expect(next.profileDir).toBe(first.profileDir);
    expect(next.dataDir).toBe(path.join(first.profileDir, "engine"));
    expect(next.projectsDir).toBe(path.join(documents, "Ube Studio", "Projects"));
    expect(next.clientDir).not.toBe(first.clientDir);
    expect(next.engineDir).not.toBe(first.engineDir);
  });

  it("allows an absolute isolated profile but rejects relative/empty overrides", () => {
    const isolated = path.resolve("smoke-profile");
    expect(productionPaths("app", "data", "docs", isolated).profileDir).toBe(isolated);
    for (const invalid of ["", "relative"]) {
      expect(() => productionPaths("app", "data", "docs", invalid)).toThrow(/absolute path/);
    }
  });

  it("resolves built assets and rejects foreign origins, malformed URLs and escaped paths", () => {
    const root = path.resolve("release", "client");
    expect(resolveClientFile(root, "ve-app://editor/")).toBe(path.join(root, "index.html"));
    expect(resolveClientFile(root, "ve-app://editor/assets/main.js?v=1")).toBe(path.join(root, "assets", "main.js"));
    for (const url of [
      "ve-app://other/index.html", "https://editor/index.html", "file:///index.html",
      "ve-app://editor/%2e%2e%2fsecret", "ve-app://editor/..%5csecret",
      "ve-app://editor/C%3A/secret", "ve-app://editor/%00", "ve-app://editor/%zz", "invalid",
    ]) {
      expect(resolveClientFile(root, url), url).toBeUndefined();
    }
  });
});
