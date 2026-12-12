import { useState } from "react";
import type { ReactNode } from "react";
import { useParams } from "react-router-dom";
import {
  ActionIcon,
  Popover,
  Tooltip,
  UnstyledButton,
  useMantineColorScheme,
} from "@mantine/core";
import {
  IconAdjustments,
  IconAlignCenter,
  IconAlignLeft,
  IconAlignRight,
  IconBaselineDensityLarge,
  IconBaselineDensityMedium,
  IconBaselineDensitySmall,
  IconDeviceDesktop,
  IconLetterASmall,
  IconMoon,
  IconSun,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { notifications } from "@mantine/notifications";
import { extractPageSlugId } from "@/lib";
import {
  usePageQuery,
  useUpdatePageMutation,
} from "@/features/page/queries/page-query.ts";
import { usePageViewSettings } from "@/features/page/hooks/use-page-view.ts";
import type {
  PageDensity,
  PageFontSize,
  PageTitleAlign,
} from "@/features/page/types/page.types.ts";
import classes from "./page-settings-panel.module.css";

type Tile<T extends string> = { value: T; label: string; icon: ReactNode };

const TITLE_ALIGNS: Tile<PageTitleAlign>[] = [
  { value: "left", label: "Left", icon: <IconAlignLeft size={18} /> },
  { value: "center", label: "Center", icon: <IconAlignCenter size={18} /> },
  { value: "right", label: "Right", icon: <IconAlignRight size={18} /> },
];

const DENSITIES: Tile<"default" | PageDensity>[] = [
  {
    value: "compact",
    label: "Compact",
    icon: <IconBaselineDensitySmall size={18} />,
  },
  {
    value: "default",
    label: "Default",
    icon: <IconBaselineDensityMedium size={18} />,
  },
  {
    value: "relaxed",
    label: "Relaxed",
    icon: <IconBaselineDensityLarge size={18} />,
  },
];

const FONT_SIZES: Tile<"default" | PageFontSize>[] = [
  { value: "small", label: "Small", icon: <IconLetterASmall size={18} /> },
  { value: "default", label: "Default", icon: <span style={{ fontSize: 15, fontWeight: 600 }}>A</span> },
  { value: "large", label: "Large", icon: <span style={{ fontSize: 19, fontWeight: 600 }}>A</span> },
];

const SCHEMES: Tile<"light" | "dark" | "auto">[] = [
  { value: "light", label: "Light", icon: <IconSun size={18} /> },
  { value: "dark", label: "Dark", icon: <IconMoon size={18} /> },
  { value: "auto", label: "System", icon: <IconDeviceDesktop size={18} /> },
];

interface PageSettingsPanelProps {
  readOnly?: boolean;
}

/**
 * Page settings: the per-document view options (title alignment, text
 * density, font size) plus the reader's own colour scheme. The page width has
 * its own submenu in the page actions menu.
 */
export function PageSettingsPanel({ readOnly }: PageSettingsPanelProps) {
  const { t } = useTranslation();
  const { pageSlug } = useParams();
  const { data: page } = usePageQuery({
    pageId: extractPageSlugId(pageSlug),
  });
  const updatePage = useUpdatePageMutation();
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const [opened, setOpened] = useState(false);

  const view = usePageViewSettings(page);

  if (page?.isBase) return null;

  const update = (data: {
    pageDensity?: PageDensity | null;
    pageFontSize?: PageFontSize | null;
    titleAlign?: PageTitleAlign | null;
  }) => {
    if (!page) return;
    updatePage.mutate(
      { pageId: page.id, ...data },
      {
        onError: () =>
          notifications.show({
            message: t("Failed to update page settings"),
            color: "red",
          }),
      },
    );
  };

  const tile = <T extends string>(
    item: Tile<T>,
    active: boolean,
    onClick: () => void,
    disabled?: boolean,
  ) => (
    <UnstyledButton
      key={item.value}
      className={classes.tile}
      data-active={active || undefined}
      data-disabled={disabled || undefined}
      aria-pressed={active}
      onClick={disabled ? undefined : onClick}
    >
      <span aria-hidden="true" style={{ display: "inline-flex" }}>
        {item.icon}
      </span>
      <span>{t(item.label)}</span>
    </UnstyledButton>
  );

  return (
    <Popover
      width={260}
      position="bottom-end"
      opened={opened}
      onChange={setOpened}
      shadow="md"
      withinPortal
    >
      <Popover.Target>
        <Tooltip label={t("Page settings")} openDelay={250} withArrow>
          <ActionIcon
            variant="subtle"
            color="dark"
            aria-label={t("Page settings")}
            onClick={() => setOpened((value) => !value)}
          >
            <IconAdjustments size={20} />
          </ActionIcon>
        </Tooltip>
      </Popover.Target>

      <Popover.Dropdown className={classes.panel}>
        <div className={classes.section}>
          <div className={classes.label}>{t("Title alignment")}</div>
          <div className={classes.tiles}>
            {TITLE_ALIGNS.map((item) =>
              tile(
                item,
                view.titleAlign === item.value,
                () =>
                  update({
                    titleAlign: item.value === "left" ? null : item.value,
                  }),
                readOnly,
              ),
            )}
          </div>
        </div>

        <div className={classes.section}>
          <div className={classes.label}>{t("Text density")}</div>
          <div className={classes.tiles}>
            {DENSITIES.map((item) =>
              tile(
                item,
                view.density === item.value,
                () =>
                  update({
                    pageDensity: item.value === "default" ? null : item.value,
                  }),
                readOnly,
              ),
            )}
          </div>
        </div>

        <div className={classes.section}>
          <div className={classes.label}>{t("Font size")}</div>
          <div className={classes.tiles}>
            {FONT_SIZES.map((item) =>
              tile(
                item,
                view.fontSize === item.value,
                () =>
                  update({
                    pageFontSize: item.value === "default" ? null : item.value,
                  }),
                readOnly,
              ),
            )}
          </div>
        </div>

        <div className={classes.section}>
          <div className={classes.label}>{t("Appearance")}</div>
          <div className={classes.tiles}>
            {SCHEMES.map((item) =>
              tile(item, colorScheme === item.value, () =>
                setColorScheme(item.value),
              ),
            )}
          </div>
        </div>
      </Popover.Dropdown>
    </Popover>
  );
}
