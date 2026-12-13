import api from "@/lib/api-client";
import type { LibraryItem } from "@excalidraw/excalidraw/types";

export type WhiteboardLibrary = {
  library: LibraryItem[];
  version: number;
  seeded: boolean;
};

/** The shape library the workspace shares. */
export async function fetchWhiteboardLibrary(): Promise<WhiteboardLibrary> {
  const { data } = await api.post<WhiteboardLibrary>("/excalidraw-library/get");
  return data;
}

/**
 * Replaces the shared library. `version` is the one that was read; the server
 * refuses with 409 when someone else has saved since.
 */
export async function saveWhiteboardLibrary(
  library: readonly LibraryItem[],
  version: number,
): Promise<void> {
  await api.post("/excalidraw-library/save", { library, version });
}
