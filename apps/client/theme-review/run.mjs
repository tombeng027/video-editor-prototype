// Local opt-in renderer checks. The only engine endpoint is the fixture below.
import { createServer } from "vite";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, URL } from "node:url";
import process from "node:process";

const root = fileURLToPath(new URL("../", import.meta.url));
const electron = createRequire(join(root, "../desktop/package.json"))("electron");
const output = mkdtempSync(join(tmpdir(), "ube-themes-"));
const photo = process.argv[2] ? readFileSync(resolve(process.argv[2])) : null;
const chart = '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720">' +
  ["#222", "#444", "#777", "#bbb", "#eee"].map((c,i) =>
    '<rect width="256" height="720" x="' + i * 256 + '" fill="' + c + '"/>').join("") + '</svg>';
const fixtures = {
  "/health": { ok: true, version: "test", components: ["engine", "ffmpeg"].map(name => ({ name, status: "ok" })) },
  "/projects/recent": { projects: [{ folder: "C:/sample", name: "First light", exists: true, openedAt: "" }] },
  "/projects/default-folder": { folder: "C:/sample" },
  "/animation-library": { version: 1, revision: 0, lastOperationId: null, designs: [{
    id: "00000000-0000-4000-8000-000000000025", name: "Four fades", layout: "quarters",
    regions: Array.from({ length: 4 }, () => ({ entrance: { id: "entrance.fade", version: 1, durationFrames: 15 } })),
  }] },
  "/project/proxies": { proxies: [] },
  "/project/media-status": { projectId: "p", offline: [] },
};
const server = await createServer({
  root, server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false },
  plugins: [{
    name: "isolated-theme-fixture",
    configureServer(dev) {
      dev.middlewares.use("/fixture", (req, res) => {
        const route = req.url.split("?")[0];
        if (route === "/animation-library" && req.method === "POST") {
          let text = "";
          req.setEncoding("utf8");
          req.on("data", chunk => { text += chunk; });
          req.on("end", () => {
            const write = JSON.parse(text);
            const previous = fixtures[route];
            if (write.expectedRevision !== previous.revision || write.designs.length !== previous.designs.length + 1) {
              res.statusCode = 409;
              return res.end("{}");
            }
            fixtures[route] = { version: 1, designs: write.designs, revision: previous.revision + 1,
              lastOperationId: write.operationId };
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify(fixtures[route]));
          });
          return;
        }
        if (route.startsWith("/media/")) {
          res.setHeader("Content-Type", photo ? "image/png" : "image/svg+xml");
          return res.end(photo ?? chart);
        }
        res.setHeader("Content-Type", "application/json");
        if (!Object.hasOwn(fixtures, route)) res.statusCode = 404;
        res.end(JSON.stringify(fixtures[route] ?? {}));
      });
    },
    transformIndexHtml() {
      return [{ tag: "script", injectTo: "head-prepend",
        children: `
          window.veDesktop={engine:{url:location.origin+"/fixture",token:"fixture"},
            readPreset:async()=>({status:"ready",candidate:{name:"Four fades",layout:"quarters",
              regions:Array.from({length:4},()=>({entrance:{id:"entrance.fade",version:1,durationFrames:15},
                effects:{entrance:{shake:25,tint:50},exit:{}}}))}}),
            setFrameMode:mode=>{window.frameMode=mode},
            getWindowPreference:async()=>({mode:"remember",width:1440,height:900}),
            setWindowPreference:async()=>false,pickFolder:async()=>null,pickMedia:async()=>[]};
          const observer=new MutationObserver(()=>{
            if(document.querySelector("#root main")){
              window.firstScheme=document.documentElement.style.colorScheme;
              const startup=document.querySelector('.studio-startup');
              if(startup) window.firstStartup=getComputedStyle(startup.parentElement).backgroundImage;
              observer.disconnect();
            }
          });
          observer.observe(document.documentElement,{childList:true,subtree:true});
        ` }];
    },
  }],
});
try {
  const { createEmptyProject } = await server.ssrLoadModule("/@fs/" + resolve(root, "../../packages/timeline-core/src/index.ts").replaceAll("\\", "/"));
  const project = createEmptyProject({ id: "p", name: "First light", fps: { num: 30, den: 1 }, width: 1920, height: 1080 });
  project.assets = ["Summit", "Dawn"].map((name, i) => ({
    id: "a" + i, name: name + ".png", kind: "image", mediaMode: "reference",
    sourcePath: "C:/sample/" + name + ".png", contentHash: "fixture" + i, durationFrames: 240,
    fps: null, width: 1920, height: 1080, hasAudio: false, proxyPath: null,
  }));
  project.tracks = [{ id: "v1", kind: "video", order: 0, muted: false, locked: false,
    clips: project.assets.map(({id},i) => ({ id: "c" + i, assetId: id, timelineStart: i * 120,
      sourceIn: 0, sourceOut: 120, speed: 1, audioLinked: true })) }];
  project.tracks[0].clips[0].regionalAnimation = {
    version: 1, layout: "whole", name: "Opening color",
    regions: [{ entrance: { id: "entrance.zoom", version: 1, durationPercent: 25 },
      effects: { entrance: { tint: 100, shake: 100 }, exit: {} } }],
  };
  const { newTextTrack, newTextClip } = await server.ssrLoadModule("/src/textOps.ts");
  project.textTracks = [{ ...newTextTrack(project, () => "t1"), locked: true, visible: false,
    clips: [{ ...newTextClip(project, 12, () => "title1"), text: "Opening title" }] }];
  fixtures["/project/open"] = { project, folder: "C:/sample", recoveredFromBackup: false };
  await server.listen();
  const env = { ...process.env, REVIEW_URL: server.resolvedUrls.local[0], REVIEW_DIR: output };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(electron, [join(root, "theme-review/check.cjs")], { env, stdio: "inherit", windowsHide: true });
  const code = await new Promise((done, reject) => {
    child.once("error", reject);
    child.once("exit", done);
  });
  if (code !== 0) throw new Error("Theme review failed");
  process.stdout.write("Theme checks passed. Captures: " + output + "\n");
} finally {
  await server.close();
}
