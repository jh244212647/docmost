import { beforeAll, describe, expect, it, vi } from "vitest";
import { stubTextMeasure } from "../canvas-text-stub";
import { starterLibraryItems } from "./starter-library";

beforeAll(() => {
  stubTextMeasure();
});

describe("the starter shape library", () => {
  it("holds every shape once, and every shape becomes elements", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const items = starterLibraryItems("zh-CN");
    const ids = items.map((item) => item.id);

    expect(items.length).toBeGreaterThan(20);
    expect(new Set(ids).size).toBe(ids.length);
    for (const item of items) {
      expect(item.elements.length).toBeGreaterThan(0);
      expect(item.status).toBe("unpublished");
      expect(item.name).toBeTruthy();
    }
    // a shape that refers to an element which is not there is reported here
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it("names its shapes in the language of the app, with the same ids", () => {
    const zh = starterLibraryItems("zh-CN");
    const en = starterLibraryItems("en-US");
    expect(zh.map((item) => item.id)).toEqual(en.map((item) => item.id));
    expect(zh[0].name).toBe("处理");
    expect(en[0].name).toBe("Process");
  });
});
