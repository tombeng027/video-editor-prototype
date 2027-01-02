import path from "node:path";
import { clientOrigin, PRODUCTION_CLIENT_URL } from "./clientOrigin.js";

export function productionPaths(appPath: string, appDataDir: string, documentsDir: string, profileOverride?: string) {
  if (profileOverride !== undefined && !path.isAbsolute(profileOverride)) {
    throw new Error("VE_ALPHA_PROFILE_DIR must be an absolute path.");
  }
  const profileDir = profileOverride ?? path.join(appDataDir, "VideoEditorAlpha");
  return {
    profileDir,
    dataDir: path.join(profileDir, "engine"),
    projectsDir: path.join(documentsDir, "Ube Studio", "Projects"),
    engineDir: path.join(appPath, "engine"),
    clientDir: path.join(appPath, "client"),
  };
}

export function resolveClientFile(clientDir: string, requestUrl: string): string | undefined {
  try {
    if (clientOrigin(requestUrl) !== clientOrigin(PRODUCTION_CLIENT_URL)) return undefined;
    const pathname = decodeURIComponent(new URL(requestUrl).pathname);
    if (/[\\:\0]/.test(pathname)) return undefined;
    const file = path.resolve(clientDir, `.${pathname === "/" ? "/index.html" : pathname}`);
    const relative = path.relative(clientDir, file);
    if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) return undefined;
    return file;
  } catch {
    // Malformed URLs/percent escapes are invalid resource requests, not app files.
    return undefined;
  }
}
