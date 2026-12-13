import { convertToExcalidrawElements } from "@excalidraw/excalidraw";
import type { LibraryItem } from "@excalidraw/excalidraw/types";
import type { TemplateElements } from "../templates";
import items from "./starter-library.json";

/**
 * The shapes a workspace starts with: flowchart, arrows, UML, lanes,
 * architecture and marks. Their ids are fixed, so a workspace that is filled
 * twice holds one copy of each.
 */
export function starterLibraryItems(language: string): LibraryItem[] {
  const english = !language.startsWith("zh");
  const now = Date.now();
  return items.map((item, index) => ({
    id: `docmost-${item.id}`,
    status: "unpublished" as const,
    name: english ? item.name.en : item.name.zh,
    created: now + index,
    elements: convertToExcalidrawElements(
      item.elements as unknown as TemplateElements,
    ),
  }));
}
