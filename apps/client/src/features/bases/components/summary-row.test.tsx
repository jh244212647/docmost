import { MantineProvider } from "@mantine/core";
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BaseProperty, BaseRow, StatisticKind } from "@/features/bases/types";
import SummaryRow from "./summary-row";
import { makeContext } from "@/features/bases/utils/cells";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const property = (id: string, type: string, isPrimary = false) =>
  ({ id, name: id, type, isPrimary, typeOptions: null }) as unknown as BaseProperty;

const properties = [
  property("title", "text", true),
  property("status", "select"),
  property("budget", "number"),
];
const rows = [
  { id: "r1", cells: { title: "一" } },
  { id: "r2", cells: { title: "二" } },
] as unknown as BaseRow[];
const ctx = makeContext({ properties, rows });

let wrapper: HTMLDivElement;
const wrapperRef = { current: null } as { current: HTMLDivElement | null };

interface ShownCell {
  text: string;
  left: string;
  width: string;
}

function renderRow(
  region: { x: number; tx: number } | null,
  statistics: Record<string, StatisticKind> = { title: "count" },
) {
  render(
    <MantineProvider>
      <SummaryRow
        wrapperRef={wrapperRef}
        properties={properties}
        widths={[150, 150, 150]}
        markerWidth={60}
        freezeColumns={1}
        rows={rows}
        ctx={ctx}
        statistics={statistics}
        region={region}
        editable
        onChange={vi.fn()}
      />
    </MantineProvider>,
  );
  const cells = (layer: string): ShownCell[] =>
    Array.from(
      document.querySelectorAll<HTMLElement>(
        `[class*='${layer}'] [class*='summaryCell']`,
      ),
    ).map((cell) => ({
      text: cell.textContent,
      left: cell.style.left,
      width: cell.style.width,
    }));
  return {
    frozenWidth:
      document.querySelector<HTMLElement>("[class*='summaryFrozen']")?.style
        .width ?? null,
    frozen: cells("summaryFrozen"),
    scrolled: cells("summaryScrolled"),
  };
}

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  wrapper = document.createElement("div");
  Object.defineProperty(wrapper, "clientWidth", { value: 600 });
  document.body.appendChild(wrapper);
  wrapperRef.current = wrapper;
});

afterEach(() => {
  cleanup();
  wrapper.remove();
  wrapperRef.current = null;
});

describe("the summary row", () => {
  it("puts each field's summary under its column", () => {
    expect(renderRow({ x: 0, tx: 0 }, { title: "count", budget: "sum" })).toEqual({
      frozenWidth: "210px",
      frozen: [{ text: "Count2", left: "60px", width: "150px" }],
      scrolled: [
        { text: "", left: "210px", width: "150px" },
        { text: "Sum—", left: "360px", width: "150px" },
      ],
    });
  });

  it("has no cells until the grid says where it is scrolled to", () => {
    expect(renderRow(null)).toEqual({
      frozenWidth: null,
      frozen: [],
      scrolled: [],
    });
  });

  it("follows the grid sideways, and keeps the frozen column in place", () => {
    // Scrolled 50px: the second column starts 50px to the left.
    expect(renderRow({ x: 1, tx: -50 })).toEqual({
      frozenWidth: "210px",
      frozen: [{ text: "Count2", left: "60px", width: "150px" }],
      scrolled: [
        { text: "", left: "160px", width: "150px" },
        { text: "", left: "310px", width: "150px" },
      ],
    });
  });

  it("lets the columns that scroll under the frozen one pass beneath it", () => {
    // Scrolled to the last column: the second is under the first.
    const shown = renderRow({ x: 2, tx: 0 });
    expect(shown.frozen).toEqual([
      { text: "Count2", left: "60px", width: "150px" },
    ]);
    expect(shown.scrolled).toEqual([
      { text: "", left: "60px", width: "150px" },
      { text: "", left: "210px", width: "150px" },
    ]);
  });
});
