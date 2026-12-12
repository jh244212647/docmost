import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GridCellKind,
  type GridCell,
  type NumberCell,
  type ProvideEditorComponent,
  type TextCell,
  type Theme,
} from "@glideapps/glide-data-grid";
import {
  inPlaceEditor,
  IN_PLACE_BLOOM,
  NumberCellEditor,
  TextCellEditor,
} from "./grid-cells";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const target = { x: 100, y: 200, width: 150, height: 32 };

function textCell(data: string, allowWrapping?: boolean): TextCell {
  return {
    kind: GridCellKind.Text,
    data,
    displayData: data,
    allowOverlay: true,
    allowWrapping,
  };
}

function numberCell(data: number | undefined, displayData?: string): NumberCell {
  return {
    kind: GridCellKind.Number,
    data,
    displayData: displayData ?? (data === undefined ? "" : String(data)),
    allowOverlay: true,
  };
}

function renderEditor(
  editor: ProvideEditorComponent<GridCell>,
  value: GridCell,
  extra: { isHighlighted?: boolean; initialValue?: string } = {},
) {
  const onChange = vi.fn();
  const Editor = editor;
  render(
    <Editor
      value={value}
      onChange={onChange}
      onFinishedEditing={vi.fn()}
      isHighlighted={extra.isHighlighted ?? false}
      initialValue={extra.initialValue}
      target={target}
      forceEditMode={false}
      theme={{} as Theme}
    />,
  );
  return onChange;
}

afterEach(cleanup);

describe("the editor of a text cell", () => {
  it("is an input that holds the cell's text and has the focus", () => {
    renderEditor(TextCellEditor, textCell("短标题"));
    const input = screen.getByRole("textbox") as HTMLInputElement;
    expect(input.tagName).toBe("INPUT");
    expect(input.value).toBe("短标题");
    expect(document.activeElement).toBe(input);
    // Enter or a double click opens it with the caret after the text.
    expect(input.selectionStart).toBe(3);
    expect(input.selectionEnd).toBe(3);
  });

  it("is the cell's own box", () => {
    renderEditor(TextCellEditor, textCell("短标题"));
    const input = screen.getByRole("textbox") as HTMLInputElement;
    // The grid's bounds for a cell include its right and bottom border.
    expect(input.style.width).toBe("149px");
    expect(input.style.height).toBe("31px");
  });

  it("selects the text when the editor was opened by typing", () => {
    renderEditor(TextCellEditor, textCell("短标题"), { isHighlighted: true });
    const input = screen.getByRole("textbox") as HTMLInputElement;
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe(3);
  });

  it("reports what is typed as the cell's new text", () => {
    const onChange = renderEditor(TextCellEditor, textCell("短标题"));
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "新标题" },
    });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0]).toMatchObject({
      kind: GridCellKind.Text,
      data: "新标题",
    });
  });

  it("is a wrapping textarea for a long text field", () => {
    renderEditor(TextCellEditor, textCell("第一行", true));
    const input = screen.getByRole("textbox") as HTMLTextAreaElement;
    expect(input.tagName).toBe("TEXTAREA");
    expect(input.value).toBe("第一行");
  });

  it("is nothing for a cell that holds no text", () => {
    renderEditor(TextCellEditor, numberCell(1));
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});

describe("the editor of a number cell", () => {
  it("shows the number as the cell shows it and reports what is typed", () => {
    const onChange = renderEditor(NumberCellEditor, numberCell(12345.67, "12,345.67"));
    const input = screen.getByRole("textbox") as HTMLInputElement;
    expect(input.value).toBe("12,345.67");
    fireEvent.change(input, { target: { value: "1,234" } });
    expect(onChange.mock.calls[0][0]).toMatchObject({
      kind: GridCellKind.Number,
      data: 1234,
    });
  });

  it("shows what was typed when the editor was opened by typing", () => {
    renderEditor(NumberCellEditor, numberCell(5, "12,346"), {
      initialValue: "5",
    });
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("5");
  });

  it("clears the number when the input is emptied", () => {
    const onChange = renderEditor(NumberCellEditor, numberCell(7));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: " " } });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0]).toMatchObject({
      kind: GridCellKind.Number,
      data: undefined,
    });
  });

  it("keeps the number while what is typed is not one yet", () => {
    const onChange = renderEditor(NumberCellEditor, numberCell(7));
    const input = screen.getByRole("textbox") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "-" } });
    fireEvent.change(input, { target: { value: "7a" } });
    expect(onChange).not.toHaveBeenCalled();
    expect(input.value).toBe("7a");
  });

  it("is nothing for a cell that holds no number", () => {
    renderEditor(NumberCellEditor, textCell("x"));
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});

describe("what the grid is given for a cell that is edited in place", () => {
  it("is the editor, without the overlay's frame", () => {
    expect(inPlaceEditor(TextCellEditor)).toEqual({
      editor: TextCellEditor,
      disablePadding: true,
      disableStyling: true,
      styleOverride: {
        maxWidth: "none",
        maxHeight: "none",
        padding: 0,
        borderRadius: 0,
        boxShadow: "none",
        background: "transparent",
      },
    });
  });

  it("does not grow the overlay past the cell", () => {
    expect(IN_PLACE_BLOOM).toEqual([0, 0]);
  });
});
