import { useAtomValue } from "jotai";
import { userAtom } from "@/features/user/atoms/current-user-atom.ts";
import type {
  PageDensity,
  PageFontSize,
  PageTitleAlign,
  PageWidth,
} from "@/features/page/types/page.types.ts";

type PageViewSettings = {
  pageWidth?: PageWidth | null;
  pageDensity?: PageDensity | null;
  pageFontSize?: PageFontSize | null;
  titleAlign?: PageTitleAlign | null;
};

export type ResolvedPageView = {
  widthMode: PageWidth;
  density: "default" | PageDensity;
  fontSize: "default" | PageFontSize;
  titleAlign: PageTitleAlign;
};

/**
 * Resolves the effective view settings for a document.
 *
 * The document's own settings win. Pages that never set a width fall back to
 * the user's "Full page width" preference, so existing documents keep
 * behaving exactly as before.
 */
export function usePageViewSettings(
  page?: PageViewSettings | null,
): ResolvedPageView {
  const user = useAtomValue(userAtom);
  const fullPageWidth = user?.settings?.preferences?.fullPageWidth;

  return {
    widthMode: page?.pageWidth ?? (fullPageWidth ? "full" : "default"),
    density: page?.pageDensity ?? "default",
    fontSize: page?.pageFontSize ?? "default",
    titleAlign: page?.titleAlign ?? "left",
  };
}
