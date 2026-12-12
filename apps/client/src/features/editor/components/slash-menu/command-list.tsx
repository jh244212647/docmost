import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  SlashMenuGroupedItemsType,
  SlashMenuItemType,
} from "@/features/editor/components/slash-menu/types";
import {
  Paper,
  ScrollArea,
  Text,
  Tooltip,
  UnstyledButton,
  VisuallyHidden,
} from "@mantine/core";
import classes from "./slash-menu.module.css";
import clsx from "clsx";
import { useTranslation } from "react-i18next";
import { SLASH_MENU_GROUP_LABELS } from "./menu-items";

// The blocks a writer reaches for first, shown as a grid of icons above the
// list while nothing has been typed after the "/".
const GRID_TITLES = [
  "Heading 1",
  "Heading 2",
  "Heading 3",
  "Numbered list",
  "Bullet list",
  "To-do list",
  "Code",
  "Quote",
  "2 Columns",
  "Divider",
  "Toggle block",
];
const GRID_COLUMNS = 6;

const CommandList = ({
  items,
  command,
  editor,
  range,
  query,
}: {
  items: SlashMenuGroupedItemsType;
  command: any;
  editor: any;
  range: any;
  query?: string;
}) => {
  const { t } = useTranslation();
  const [selectedIndex, setSelectedIndex] = useState(0);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [countAnnouncement, setCountAnnouncement] = useState("");
  const [selectionAnnouncement, setSelectionAnnouncement] = useState("");
  // the grid column the selection came down from, to return to it
  const gridColumn = useRef(0);

  // What was typed to filter the list. The slash menu's range spans its "/"
  // as well, the plus button's menu has no trigger character, so the query
  // is read from the prop and the range is only there for the commands.
  const hasQuery = (query ?? "").length > 0;

  // The order everything is rendered and stepped through in: the grid first,
  // then the groups. The grid is only there while nothing has been typed.
  const { gridItems, listGroups, ordered } = useMemo(() => {
    const all = Object.values(items).flat();
    if (hasQuery) {
      return { gridItems: [] as SlashMenuItemType[], listGroups: items, ordered: all };
    }

    const grid = GRID_TITLES.map((title) =>
      all.find((item) => item.title === title),
    ).filter((item): item is SlashMenuItemType => !!item);
    const inGrid = new Set(grid);
    const rest: SlashMenuGroupedItemsType = {};
    for (const [group, groupItems] of Object.entries(items)) {
      const left = groupItems.filter((item) => !inGrid.has(item));
      if (left.length) rest[group] = left;
    }

    return {
      gridItems: grid,
      listGroups: rest,
      ordered: [...grid, ...Object.values(rest).flat()],
    };
  }, [items, hasQuery]);

  const selectItem = useCallback(
    (index: number) => {
      const item = ordered[index];
      if (item) {
        command(item);
      }
    },
    [command, ordered],
  );

  // In the grid the arrow keys move a row or a cell at a time; in the list
  // they move one item, wrapping around.
  const step = useCallback(
    (index: number, direction: 1 | -1, sideways = false) => {
      const total = ordered.length;
      const gridCount = gridItems.length;
      if (total === 0) return 0;

      if (index < gridCount) {
        if (sideways) {
          const next = index + direction;
          return next >= 0 && next < gridCount ? next : index;
        }
        if (direction === 1) {
          gridColumn.current = index % GRID_COLUMNS;
          const next = index + GRID_COLUMNS;
          if (next < gridCount) return next;
          return gridCount < total ? gridCount : index;
        }
        const next = index - GRID_COLUMNS;
        if (next >= 0) return next;
        return total - 1;
      }

      if (direction === -1 && index === gridCount && gridCount > 0) {
        const lastRow = Math.floor((gridCount - 1) / GRID_COLUMNS) * GRID_COLUMNS;
        return Math.min(lastRow + gridColumn.current, gridCount - 1);
      }

      return (index + direction + total) % total;
    },
    [ordered, gridItems],
  );

  useEffect(() => {
    const navigationKeys = [
      "ArrowUp",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
      "Enter",
    ];
    const onKeyDown = (e: KeyboardEvent) => {
      if (editor.isDestroyed) return;
      if (!navigationKeys.includes(e.key)) return;

      // Left and right stay with the editor (they move the caret, which
      // narrows the search) unless a grid cell is selected.
      const inGrid = selectedIndex < gridItems.length;
      if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !inGrid) return;

      e.preventDefault();

      if (e.key === "ArrowUp") {
        setSelectedIndex((index) => step(index, -1));
        return true;
      }

      if (e.key === "ArrowDown") {
        setSelectedIndex((index) => step(index, 1));
        return true;
      }

      if (e.key === "ArrowLeft") {
        setSelectedIndex((index) => step(index, -1, true));
        return true;
      }

      if (e.key === "ArrowRight") {
        setSelectedIndex((index) => step(index, 1, true));
        return true;
      }

      if (e.key === "Enter") {
        selectItem(selectedIndex);
        return true;
      }
      return false;
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [editor, gridItems, selectedIndex, setSelectedIndex, selectItem, step]);

  // The list's first item is selected by default, as it always was: "/" then
  // Enter still leaves a plain paragraph behind.
  useEffect(() => {
    setSelectedIndex(gridItems.length);
  }, [ordered, gridItems.length]);

  useEffect(() => {
    if (ordered.length === 0) {
      setCountAnnouncement("");
      return;
    }
    setCountAnnouncement(
      t("{{count}} command available", { count: ordered.length }),
    );
  }, [ordered.length, t]);

  useEffect(() => {
    const item = ordered[selectedIndex];
    if (!item) {
      setSelectionAnnouncement("");
      return;
    }
    setSelectionAnnouncement(`${t(item.title)}, ${t(item.description)}`);
  }, [selectedIndex, ordered, t]);

  // Keep the selected item in view by scrolling the list alone. scrollIntoView
  // scrolls every ancestor, the page included, and the page must not move
  // because a menu opened.
  useEffect(() => {
    const viewport = viewportRef.current;
    const item = viewport?.querySelector(`[data-item-index="${selectedIndex}"]`);
    if (!viewport || !item) return;

    const box = item.getBoundingClientRect();
    const frame = viewport.getBoundingClientRect();
    if (box.top < frame.top) {
      viewport.scrollTop -= frame.top - box.top;
    } else if (box.bottom > frame.bottom) {
      viewport.scrollTop += box.bottom - frame.bottom;
    }
  }, [selectedIndex]);

  const renderItem = (
    item: SlashMenuItemType,
    index: number,
    variant: "grid" | "row",
    group?: string,
  ) => {
    const title = t(item.title);
    // a grid cell shows only an icon, so its name goes in the tooltip
    const tooltip = variant === "grid" ? title : null;

    return (
      <Tooltip
        key={item.title}
        label={tooltip}
        disabled={!tooltip}
        position="right"
        openDelay={300}
      >
        <UnstyledButton
          data-item-index={index}
          id={`slash-command-option-${index}`}
          role="option"
          aria-label={variant === "grid" ? title : undefined}
          aria-selected={index === selectedIndex}
          onClick={() => selectItem(index)}
          className={clsx(
            variant === "grid" ? classes.gridBtn : classes.menuBtn,
            { [classes.selectedItem]: index === selectedIndex },
          )}
        >
          <span
            className={classes.icon}
            data-group={group}
            aria-hidden="true"
          >
            <item.icon size={variant === "grid" ? 20 : 18} stroke={1.6} />
          </span>

          {variant === "row" && (
            <Text size="sm" truncate="end" style={{ flex: 1 }}>
              {title}
            </Text>
          )}
        </UnstyledButton>
      </Tooltip>
    );
  };

  return ordered.length > 0 ? (
    <Paper
      id="slash-command"
      shadow="md"
      p={6}
      withBorder
      role="listbox"
      aria-label={t("Slash commands")}
      aria-activedescendant={`slash-command-option-${selectedIndex}`}
    >
      <VisuallyHidden role="status" aria-live="polite" aria-atomic="true">
        {countAnnouncement}
      </VisuallyHidden>
      <VisuallyHidden role="status" aria-live="polite" aria-atomic="true">
        {selectionAnnouncement}
      </VisuallyHidden>
      <ScrollArea
        viewportRef={viewportRef}
        h="min(420px, 62vh)"
        w={270}
        scrollbarSize={8}
        overscrollBehavior="contain"
      >
        {gridItems.length > 0 && (
          <div role="group" aria-label={t("Basic")}>
            <Text size="xs" c="dimmed" className={classes.groupLabel}>
              {t("Basic")}
            </Text>
            <div className={classes.grid}>
              {gridItems.map((item, index) =>
                renderItem(item, index, "grid", "basic"),
              )}
            </div>
          </div>
        )}
        {(() => {
          let index = gridItems.length - 1;
          return Object.entries(listGroups).map(([group, groupItems]) => (
            <div key={group} role="group" aria-label={t(SLASH_MENU_GROUP_LABELS[group] ?? group)}>
              <Text size="xs" c="dimmed" className={classes.groupLabel}>
                {t(SLASH_MENU_GROUP_LABELS[group] ?? group)}
              </Text>
              {groupItems.map((item: SlashMenuItemType) => {
                index += 1;
                return renderItem(item, index, "row", group);
              })}
            </div>
          ));
        })()}
      </ScrollArea>
    </Paper>
  ) : null;
};

export default CommandList;
