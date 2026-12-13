import { beforeAll, describe, expect, it, vi } from "vitest";
import { convertToExcalidrawElements } from "@excalidraw/excalidraw";
import { stubTextMeasure } from "../canvas-text-stub";
import { boardTemplateCategories, boardTemplates } from "./index";

beforeAll(() => {
  stubTextMeasure();
});

describe("the whiteboard templates", () => {
  it("cover every section, in the order of the sections", () => {
    const sections = boardTemplates.map((template) => template.category);
    expect(new Set(sections)).toEqual(new Set(boardTemplateCategories));
    expect(sections).toEqual(
      [...sections].sort(
        (a, b) =>
          boardTemplateCategories.indexOf(a as never) -
          boardTemplateCategories.indexOf(b as never),
      ),
    );
  });

  it("become elements with ids of their own, and nothing missing", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const template of boardTemplates) {
      const elements = convertToExcalidrawElements(template.elements);
      const ids = elements.map((element) => element.id);
      expect(elements.length).toBeGreaterThan(0);
      expect(new Set(ids).size).toBe(ids.length);
      expect(
        elements.every((element) => element.x >= 0 && element.y >= 0),
      ).toBe(true);
      // an arrow that points at a shape which is not there is reported here
      expect(error).not.toHaveBeenCalled();
      error.mockClear();
    }
    error.mockRestore();
  });

  it("join their shapes with arrows that follow them", () => {
    const flow = boardTemplates.find(
      (template) => template.id === "flow-basic",
    )!;
    const elements = convertToExcalidrawElements(flow.elements);
    type Arrow = Extract<(typeof elements)[number], { type: "arrow" }>;
    const byId = new Map(elements.map((element) => [element.id, element]));
    const arrows = elements.filter(
      (element): element is Arrow => element.type === "arrow",
    );
    const bound = arrows.filter((arrow) => {
      const start = arrow.startBinding?.elementId;
      const end = arrow.endBinding?.elementId;
      if (!start || !end) return false;
      // both the shape and the arrow have to know of each other
      return [start, end].every((id) =>
        byId
          .get(id)
          ?.boundElements?.some((bound) => bound.id === arrow.id),
      );
    });
    expect(bound.length).toBeGreaterThanOrEqual(5);
  });
});
