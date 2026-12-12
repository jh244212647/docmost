import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { insertBaseEmbedBlock } from "@/features/editor/components/base-embed/insert-base-embed";
import CommandList from "./command-list";
import { getSuggestionItems } from "./menu-items";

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
vi.mock("@/features/editor/components/base-embed/insert-base-embed", () => ({
  insertBaseEmbedBlock: vi.fn(),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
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

const range = { from: 1, to: 2 };
const editor = { isDestroyed: false };

const renderItem = (query: string, name: RegExp) => {
  const command = vi.fn((item) => item.command({ editor, range }));
  const items = getSuggestionItems({ query });
  render(
    <MantineProvider>
      <CommandList
        items={items}
        command={command}
        editor={editor}
        range={range}
      />
    </MantineProvider>,
  );
  return { command, option: screen.getByRole("option", { name }) };
};

describe("slash menu base items", () => {
  it.each([
    { query: "kanban", name: /Kanban/, viewType: "kanban" },
    { query: "gantt", name: /Gantt/, viewType: "gantt" },
  ])("inserts a $viewType base from /$query", ({ query, name, viewType }) => {
    const { option } = renderItem(query, name);
    fireEvent.click(option);
    expect(insertBaseEmbedBlock).toHaveBeenCalledWith(editor, {
      range,
      viewType,
    });
  });

  it("inserts a grid base from /base", () => {
    const { option } = renderItem("base", /Base \(Inline\)/);
    fireEvent.click(option);
    expect(insertBaseEmbedBlock).toHaveBeenCalledWith(editor, { range });
  });
});
