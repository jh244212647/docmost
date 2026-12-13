import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { LibraryItem } from "@excalidraw/excalidraw/types";
import { stubTextMeasure } from "./canvas-text-stub";

vi.mock("@/i18n", () => ({ default: { language: "zh-CN" } }));
vi.mock("./library/library-service", () => ({
  fetchWhiteboardLibrary: vi.fn(),
  saveWhiteboardLibrary: vi.fn(),
}));

import {
  fetchWhiteboardLibrary,
  saveWhiteboardLibrary,
} from "./library/library-service";
import {
  localStorageLibraryAdapter,
  teamLibraryAdapter,
} from "./excalidraw-utils";

const fetchLibrary = vi.mocked(fetchWhiteboardLibrary);
const saveLibrary = vi.mocked(saveWhiteboardLibrary);

const shape = (id: string, elementId = `${id}-1`): LibraryItem =>
  ({
    id,
    status: "unpublished",
    created: 1,
    elements: [{ id: elementId, type: "rectangle" }],
  }) as unknown as LibraryItem;

const conflict = () =>
  Object.assign(new Error("conflict"), {
    isAxiosError: true,
    response: { status: 409 },
  });

beforeAll(() => {
  stubTextMeasure();
});

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("the workspace's shape library", () => {
  it("is the one the workspace already has", async () => {
    const library = [shape("a")];
    fetchLibrary.mockResolvedValue({ library, version: 4, seeded: true });

    await expect(teamLibraryAdapter.load({ source: "load" })).resolves.toEqual({
      libraryItems: library,
    });
    expect(saveLibrary).not.toHaveBeenCalled();
  });

  it("starts with the built-in shapes and what this browser held", async () => {
    localStorage.setItem(
      "excalidrawLibrary",
      JSON.stringify({ libraryItems: [shape("mine")] }),
    );
    fetchLibrary.mockResolvedValue({ library: [], version: 0, seeded: false });

    const loaded = (await teamLibraryAdapter.load({ source: "load" })) as {
      libraryItems: LibraryItem[];
    };
    const ids = loaded.libraryItems.map((item) => item.id);
    expect(ids[0]).toBe("mine");
    expect(ids).toContain("docmost-flow-process");
    expect(saveLibrary).toHaveBeenCalledWith(loaded.libraryItems, 0);
    expect(localStorage.getItem("excalidrawLibrary")).toBeNull();
  });

  it("adds this browser's shapes when someone else seeded the workspace first", async () => {
    localStorage.setItem(
      "excalidrawLibrary",
      JSON.stringify({ libraryItems: [shape("mine")] }),
    );
    fetchLibrary
      .mockResolvedValueOnce({ library: [], version: 0, seeded: false })
      .mockResolvedValueOnce({
        library: [shape("theirs")],
        version: 1,
        seeded: true,
      });
    saveLibrary.mockRejectedValueOnce(conflict());

    const loaded = (await teamLibraryAdapter.load({ source: "load" })) as {
      libraryItems: LibraryItem[];
    };
    expect(loaded.libraryItems.map((item) => item.id)).toEqual([
      "mine",
      "theirs",
    ]);
    const [saved, version] = saveLibrary.mock.lastCall!;
    expect(saved.map((item) => item.id)).toEqual(["mine", "theirs"]);
    expect(version).toBe(1);
    expect(localStorage.getItem("excalidrawLibrary")).toBeNull();
  });

  it("falls back to this browser's library when the workspace's cannot be read", async () => {
    localStorage.setItem(
      "excalidrawLibrary",
      JSON.stringify({ libraryItems: [shape("mine")] }),
    );
    fetchLibrary.mockRejectedValue(new Error("offline"));

    await expect(teamLibraryAdapter.load({ source: "load" })).resolves.toEqual({
      libraryItems: [shape("mine")],
    });
  });

  it("is written against the version that was read", async () => {
    fetchLibrary.mockResolvedValue({ library: [], version: 7, seeded: true });

    await teamLibraryAdapter.save({ libraryItems: [shape("a")] });
    expect(saveLibrary).toHaveBeenCalledTimes(1);
    expect(saveLibrary).toHaveBeenCalledWith([shape("a")], 7);
  });

  it("keeps what someone else added when they saved first", async () => {
    fetchLibrary
      .mockResolvedValueOnce({ library: [], version: 7, seeded: true })
      .mockResolvedValueOnce({
        library: [shape("theirs")],
        version: 8,
        seeded: true,
      });
    saveLibrary.mockRejectedValueOnce(conflict());

    await teamLibraryAdapter.save({ libraryItems: [shape("mine")] });
    expect(saveLibrary).toHaveBeenLastCalledWith(
      [shape("mine"), shape("theirs")],
      8,
    );
  });

  it("keeps a shape both sides changed as the editor has it", async () => {
    fetchLibrary
      .mockResolvedValueOnce({ library: [], version: 7, seeded: true })
      .mockResolvedValueOnce({
        library: [shape("a"), shape("b")],
        version: 8,
        seeded: true,
      });
    saveLibrary.mockRejectedValueOnce(conflict());

    await teamLibraryAdapter.save({
      libraryItems: [shape("a", "a-mine"), shape("c")],
    });
    const [saved, version] = saveLibrary.mock.lastCall!;
    expect(version).toBe(8);
    expect(saved.map((item) => item.id)).toEqual(["a", "c", "b"]);
    expect(saved[0].elements[0].id).toBe("a-mine");
  });

  it("falls back to this browser's library when it cannot be written", async () => {
    fetchLibrary.mockResolvedValue({ library: [], version: 7, seeded: true });
    saveLibrary.mockRejectedValue(new Error("offline"));

    await teamLibraryAdapter.save({ libraryItems: [shape("a")] });
    await expect(
      localStorageLibraryAdapter.load({ source: "load" }),
    ).resolves.toEqual({ libraryItems: [shape("a")] });
  });
});
