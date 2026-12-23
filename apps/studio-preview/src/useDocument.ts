import type { DocumentHandle, EngineHost } from "@nitro-forge/ignition";
import { useEditorDoc as useHostEditorDoc } from "@nitro-forge/studio-workspace/editor-doc";
import { browserHost } from "./host";

export type { EditorDoc } from "@nitro-forge/studio-workspace/editor-doc";

const getHost = () => browserHost;

/** Opens a document on the browser host. */
export const useEditorDoc = (open: (host: EngineHost) => Promise<{ handle: DocumentHandle }>) =>
  useHostEditorDoc(getHost, open);
