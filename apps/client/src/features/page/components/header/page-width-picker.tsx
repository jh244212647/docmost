import { UnstyledButton } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useTranslation } from "react-i18next";
import {
  usePageQuery,
  useUpdatePageMutation,
} from "@/features/page/queries/page-query.ts";
import { usePageViewSettings } from "@/features/page/hooks/use-page-view.ts";
import type { PageWidth } from "@/features/page/types/page.types.ts";
import classes from "./page-width-picker.module.css";

const WIDTHS: { value: PageWidth; label: string }[] = [
  { value: "default", label: "Standard width" },
  { value: "wide", label: "Wide" },
  { value: "a3", label: "A3 paper" },
  { value: "full", label: "Fit to screen" },
];

interface PageWidthPickerProps {
  pageId: string;
  /** Called after a width is chosen, so the menu it sits in can close. */
  onChange?: () => void;
}

/**
 * The document's column width, as four tiles: a small page whose lines show
 * how wide the text column is. Lives in the page actions menu, as the
 * "Page width" submenu.
 */
export function PageWidthPicker({ pageId, onChange }: PageWidthPickerProps) {
  const { t } = useTranslation();
  const { data: page } = usePageQuery({ pageId });
  const updatePage = useUpdatePageMutation();
  const { widthMode } = usePageViewSettings(page);

  const update = (pageWidth: PageWidth) => {
    if (!page || pageWidth === widthMode) {
      onChange?.();
      return;
    }
    updatePage.mutate(
      { pageId: page.id, pageWidth },
      {
        onSuccess: () => onChange?.(),
        onError: () =>
          notifications.show({
            message: t("Failed to update page settings"),
            color: "red",
          }),
      },
    );
  };

  return (
    <div className={classes.tiles} role="group" aria-label={t("Page width")}>
      {WIDTHS.map((item) => (
        <UnstyledButton
          key={item.value}
          className={classes.tile}
          data-active={widthMode === item.value || undefined}
          aria-pressed={widthMode === item.value}
          onClick={() => update(item.value)}
        >
          <span className={classes.thumb} data-width={item.value} aria-hidden>
            <i />
            <i />
            <i />
          </span>
          <span>{t(item.label)}</span>
        </UnstyledButton>
      ))}
    </div>
  );
}
