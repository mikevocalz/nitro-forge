import { createNitroHost, type DocumentHandle, type EngineHost } from "@nitro-forge/ignition";
import { useEditorDoc as useHostEditorDoc } from "@nitro-forge/studio-workspace/editor-doc";

export type { EditorDoc } from "@nitro-forge/studio-workspace/editor-doc";

let sharedHost: EngineHost | undefined;

/** Lazily create the app-wide Nitro host (one Forge HybridObject per app). */
export function getHost(): EngineHost {
  sharedHost ??= createNitroHost();
  return sharedHost;
}

/** Opens a document on the app-wide Nitro host. */
export const useEditorDoc = (open: (host: EngineHost) => Promise<{ handle: DocumentHandle }>) =>
  useHostEditorDoc(getHost, open);
