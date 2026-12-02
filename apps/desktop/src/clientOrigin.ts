export const PRODUCTION_CLIENT_URL = "ve-app://editor/";

export function clientOrigin(clientUrl: string): string {
  const url = new URL(clientUrl);
  if (!url.username && !url.password) {
    if (url.protocol === "http:" || url.protocol === "https:") return url.origin;
    if (url.protocol === "ve-app:" && url.host === "editor") return "ve-app://editor";
  }
  throw new Error("Unsupported client origin.");
}
