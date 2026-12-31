import { contextBridge, ipcRenderer } from "electron";
import { decodeEngineArg } from "./engineArg.js";
import { IPC_EXPORT_PRESET, IPC_FRAME_MODE, IPC_PICK_FOLDER, IPC_PICK_MEDIA, IPC_READ_PRESET, IPC_REVEAL, IPC_WINDOW_PREFERENCE } from "./ipc.js";
import type { WindowPreference } from "@ve/schema";

// Minimal API: where the engine is, its session token, and native dialogs.
contextBridge.exposeInMainWorld("veDesktop", {
  engine: decodeEngineArg(process.argv),
  setFrameMode: (mode: "dark" | "light") => ipcRenderer.send(IPC_FRAME_MODE, mode),
  getWindowPreference: () => ipcRenderer.invoke(IPC_WINDOW_PREFERENCE),
  setWindowPreference: (value: WindowPreference) => ipcRenderer.invoke(IPC_WINDOW_PREFERENCE, value),
  pickFolder: (title: string): Promise<string | null> => ipcRenderer.invoke(IPC_PICK_FOLDER, title),
  pickMedia: (title: string): Promise<string[]> => ipcRenderer.invoke(IPC_PICK_MEDIA, title),
  exportPreset: (design: unknown) => ipcRenderer.invoke(IPC_EXPORT_PRESET, design),
  readPreset: () => ipcRenderer.invoke(IPC_READ_PRESET),
  revealInFolder: (file: string): Promise<void> => ipcRenderer.invoke(IPC_REVEAL, file),
});
