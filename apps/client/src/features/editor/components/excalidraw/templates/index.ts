import { convertToExcalidrawElements } from "@excalidraw/excalidraw";

/** What a template file holds: a skeleton that becomes real elements when it is used. */
export type TemplateElements = NonNullable<
  Parameters<typeof convertToExcalidrawElements>[0]
>;

export type BoardTemplate = {
  id: string;
  category: string;
  elements: TemplateElements;
};

/** The sections of the template library, in the order they are listed. */
export const boardTemplateCategories = [
  "flow",
  "uml",
  "arch",
  "mind",
  "project",
  "org",
] as const;

const files = import.meta.glob<{ default: BoardTemplate }>("./*.json", {
  eager: true,
});

export const boardTemplates: BoardTemplate[] = Object.values(files)
  .map((file) => file.default)
  .sort(
    (a, b) =>
      boardTemplateCategories.indexOf(a.category as never) -
      boardTemplateCategories.indexOf(b.category as never),
  );
