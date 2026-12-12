import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Editor } from "@tiptap/core";
import { EditorContent } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { TextSelection } from "@tiptap/pm/state";
import { MantineProvider } from "@mantine/core";
import { closePlusMenu, openPlusMenu, PlusMenu, plusMenuKey } from "./plus-menu";

vi.mock("@/main.tsx", async () => {
  const { QueryClient } = await import("@tanstack/react-query");
  return { queryClient: new QueryClient() };
});
vi.mock("@/i18n.ts", async () => {
  const { createInstance } = await import("i18next");
  const i18n = createInstance();
  await i18n.init({ lng: "en", resources: {} });
  return { default: i18n };
});
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

// The real list is for the whole editor; this is one item that puts a
// paragraph in, which is all the menu needs to be asked for.
vi.mock("@/features/editor/components/slash-menu/menu-items", () => ({
  default: ({ query }: { query: string }) => {
    if (query && !"tab".startsWith(query.toLowerCase())) return {};
    return {
      basic: [
        {
          title: "Table",
          description: "Insert a table.",
          searchTerms: ["table"],
          icon: () => null,
          command: ({ editor, range }: any) =>
            editor
              .chain()
              .deleteRange(range)
              .insertContent(paragraph("block"))
              .run(),
        },
      ],
    };
  },
  SLASH_MENU_GROUP_LABELS: { basic: "Basic" },
}));

beforeAll(() => {
  window.matchMedia ??= (media) =>
    ({
      media,
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }) as unknown as MediaQueryList;
  window.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView ??= () => {};
});

const paragraph = (text?: string) => ({
  type: "paragraph",
  ...(text ? { content: [{ type: "text", text }] } : {}),
});

let editor: Editor | null = null;
let element: HTMLElement | null = null;
let host: HTMLElement | null = null;
let root: Root | null = null;

// The menu is drawn by the editor's own React tree, so the editor is mounted
// the way the app mounts it.
const create = async () => {
  element = document.createElement("div");
  document.body.appendChild(element);
  editor = new Editor({
    element,
    extensions: [StarterKit, PlusMenu],
    content: {
      type: "doc",
      content: [paragraph("first"), paragraph(), paragraph()],
    },
  });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(
      <MantineProvider>
        <EditorContent editor={editor} />
      </MantineProvider>,
    );
  });
};

afterEach(async () => {
  await act(async () => root?.unmount());
  editor?.destroy();
  editor = null;
  element?.remove();
  element = null;
  host?.remove();
  host = null;
  root = null;
});

/** Where the second, empty paragraph's text starts. */
const LINE = 8;

const state = () => plusMenuKey.getState(editor!.view.state);
const text = () =>
  editor!.state.doc.textBetween(0, editor!.state.doc.content.size, "\n");
const menu = () => document.querySelector("#slash-command");
const type = (typed: string) =>
  editor!.view.dispatch(editor!.state.tr.insertText(typed));
const press = (key: string) => {
  const plugin = editor!.state.plugins.find((p) => p.spec.key === plusMenuKey)!;
  return plugin.props.handleKeyDown!.call(
    plugin,
    editor!.view,
    new KeyboardEvent("keydown", { key }),
  );
};
/** Lets the menu's deferred close run and React paint the menu. */
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

describe("the plus button's menu", () => {
  it("opens with nothing added to the document", async () => {
    await create();
    const before = text();

    openPlusMenu(editor!.view, LINE);
    await settle();

    expect(text()).toBe(before);
    expect(state()).toEqual({ from: LINE, to: LINE });
    expect(menu()).not.toBeNull();
  });

  it("filters on what is typed, and Escape takes that away again", async () => {
    await create();
    openPlusMenu(editor!.view, LINE);

    type("tab");
    await settle();
    expect(state()).toEqual({ from: LINE, to: LINE + 3 });
    expect(text()).toBe("first\ntab\n");
    expect(menu()!.textContent).toContain("Table");
    expect(menu()!.querySelector('[role="group"]')).not.toBeNull();

    expect(press("Escape")).toBe(true);
    expect(state()).toBeNull();
    expect(text()).toBe("first\n\n");
    expect(menu()).toBeNull();
  });

  it("takes the filter with it when it is closed", async () => {
    await create();
    openPlusMenu(editor!.view, LINE);
    type("tab");

    closePlusMenu(editor!.view);

    expect(state()).toBeNull();
    expect(text()).toBe("first\n\n");
    expect(menu()).toBeNull();
  });

  it("keeps what was typed when it is closed without discarding", async () => {
    await create();
    openPlusMenu(editor!.view, LINE);
    type("tab");

    closePlusMenu(editor!.view, false);

    expect(state()).toBeNull();
    expect(text()).toBe("first\ntab\n");
  });

  it("replaces the filter with the picked item", async () => {
    await create();
    openPlusMenu(editor!.view, LINE);
    type("tab");
    await settle();

    (menu()!.querySelector('[role="option"]') as HTMLElement).click();

    expect(state()).toBeNull();
    expect(menu()).toBeNull();
    expect(text()).toBe("first\nblock\n");
  });

  it("leaves a block that was inserted at the caret in place", async () => {
    await create();
    openPlusMenu(editor!.view, LINE);
    type("tab");

    // What picking an item does: the filter goes, a block takes its place.
    editor!
      .chain()
      .deleteRange({ from: LINE, to: LINE + 3 })
      .insertContent(paragraph("block"))
      .run();
    closePlusMenu(editor!.view);

    expect(state()).toBeNull();
    expect(text()).toBe("first\nblock\n");
  });

  it("closes and takes the filter when the caret goes to another line", async () => {
    await create();
    openPlusMenu(editor!.view, LINE);
    type("tab");

    editor!.view.dispatch(
      editor!.state.tr.setSelection(TextSelection.create(editor!.state.doc, 2)),
    );
    await settle();

    expect(state()).toBeNull();
    expect(text()).toBe("first\n\n");
    expect(menu()).toBeNull();
  });

  it("closes on a space and keeps the text", async () => {
    await create();
    openPlusMenu(editor!.view, LINE);

    type("x y");
    await settle();

    expect(state()).toBeNull();
    expect(text()).toBe("first\nx y\n");
    expect(menu()).toBeNull();
  });

  it("closes on Backspace with nothing typed, and lets Backspace do its work", async () => {
    await create();
    openPlusMenu(editor!.view, LINE);

    expect(press("Backspace")).toBe(false);
    expect(state()).toBeNull();
  });
});
