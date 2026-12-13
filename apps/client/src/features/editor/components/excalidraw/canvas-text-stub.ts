import { vi } from "vitest";

/**
 * jsdom has no canvas, and the drawing package measures the text of a label on
 * one. Tests that turn shapes into elements need this in place first; the
 * width it reports is not one a browser would give.
 */
export function stubTextMeasure() {
  const context = {
    font: "",
    measureText: (text: string) => ({ width: [...text].length * 8 }),
  };
  return vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue(context as never);
}
