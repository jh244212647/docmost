import { restoreLibraryItems } from "@excalidraw/excalidraw";
import type { LibraryItem } from "@excalidraw/excalidraw/types";
import { isAxiosError } from "axios";
import i18n from "@/i18n";
import {
  fetchWhiteboardLibrary,
  saveWhiteboardLibrary,
} from "./library/library-service";
import { starterLibraryItems } from "./library/starter-library";

type LibraryItems = any;

type LibraryPersistedData = {
  libraryItems: LibraryItems;
};

export interface LibraryPersistenceAdapter {
  load(metadata: { source: "load" | "save" }):
    | Promise<{ libraryItems: LibraryItems } | null>
    | {
    libraryItems: LibraryItems;
  }
    | null;

  save(libraryData: LibraryPersistedData): Promise<void> | void;
}

const LOCAL_STORAGE_KEY = "excalidrawLibrary";

function readLocalLibrary(): LibraryItem[] {
  try {
    const data = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (data) return restoreLibraryItems(
        JSON.parse(data).libraryItems ?? [],
        "unpublished",
      );
  } catch (e) {
    console.error("Error reading the Excalidraw library from localStorage", e);
  }
  return [];
}

function clearLocalLibrary() {
  try {
    localStorage.removeItem(LOCAL_STORAGE_KEY);
  } catch {
    // nothing to clear
  }
}

/** The library of one browser, as it was before the workspace shared one. */
export const localStorageLibraryAdapter: LibraryPersistenceAdapter = {
  async load() {
    try {
      const data = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (data) {
        return JSON.parse(data);
      }
    } catch (e) {
      console.error("Error downloading Excalidraw library from localStorage", e);
    }
    return null;
  },
  async save(libraryData) {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(libraryData));
    } catch (e) {
      console.error(
        "Error while saving library from Excalidraw to localStorage",
        e,
      );
    }
  },
};

const isConflict = (error: unknown) =>
  isAxiosError(error) && error.response?.status === 409;

/**
 * The editor's own shapes, followed by those of another library it does not
 * have yet. A shape that both hold stays as the editor has it, so that what
 * someone sees is what is saved.
 */
function withShapesOf(
  own: readonly LibraryItem[],
  other: readonly LibraryItem[],
): LibraryItem[] {
  const ids = new Set(own.map((item) => item.id));
  return [...own, ...other.filter((item) => !ids.has(item.id))];
}

/**
 * The library of the workspace. Its first use takes the built-in shapes and
 * whatever this browser held; while the server cannot be reached the browser's
 * own library stands in, so that work is never lost.
 */
export const teamLibraryAdapter: LibraryPersistenceAdapter = {
  async load({ source }) {
    try {
      const state = await fetchWhiteboardLibrary();
      if (state.seeded) return { libraryItems: state.library };

      // the workspace's first use: the built-in shapes and what this browser held
      const own = readLocalLibrary();
      let library = withShapesOf(own, starterLibraryItems(i18n.language));
      let version = state.version;
      try {
        await saveWhiteboardLibrary(library, version);
      } catch (error) {
        if (!isConflict(error)) throw error;
        // Someone else seeded the workspace first: this browser's shapes are
        // added to theirs, without a second copy of the built-in ones.
        const current = await fetchWhiteboardLibrary();
        library = withShapesOf(own, current.library);
        version = current.version;
        await saveWhiteboardLibrary(library, version);
      }
      clearLocalLibrary();
      return { libraryItems: library };
    } catch (error) {
      console.error("Could not load the workspace's shape library", error);
      return localStorageLibraryAdapter.load({ source });
    }
  },

  async save({ libraryItems }) {
    try {
      let state = await fetchWhiteboardLibrary();
      try {
        await saveWhiteboardLibrary(libraryItems, state.version);
      } catch (error) {
        if (!isConflict(error)) throw error;
        // Someone saved between the editor's own reconciliation and this
        // write: keep what they added, then write against their version.
        state = await fetchWhiteboardLibrary();
        await saveWhiteboardLibrary(
          withShapesOf(libraryItems, state.library),
          state.version,
        );
      }
    } catch (error) {
      console.error("Could not save the workspace's shape library", error);
      await localStorageLibraryAdapter.save({ libraryItems });
    }
  },
};
