import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useComputedColorScheme } from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  CompactSelection,
  DataEditor,
  emptyGridSelection,
  GridCellKind,
  type CellClickedEventArgs,
  type DataEditorRef,
  type EditableGridCell,
  type GridCell,
  type GridColumn,
  type GridMouseEventArgs,
  type GridSelection,
  type HeaderClickedEventArgs,
  type Item,
  type ProvideEditorCallback,
  type ProvideEditorComponent,
  type Rectangle,
  type RowGroupingOptions,
} from "@glideapps/glide-data-grid";
import "@glideapps/glide-data-grid/dist/index.css";
import type { BaseMutations } from "@/features/bases/queries/base-query";
import type {
  BaseChoice,
  BaseProperty,
  BaseRow,
  BaseView,
} from "@/features/bases/types";
import {
  getChoiceSolid,
  getChoices,
  nextChoiceColor,
} from "@/features/bases/utils/colors";
import {
  getFieldWidth,
  getRowHeight,
  getVisibleProperties,
  makeChoiceId,
} from "@/features/bases/utils/format";
import {
  cellValue,
  formulaCell,
  isReadOnlyType,
  type BaseContext,
} from "@/features/bases/utils/cells";
import {
  canGroupBy,
  cellColors,
  groupRows,
  type RowGroup,
} from "@/features/bases/utils/view-engine";
import {
  baseRenderers,
  dropdownOverlayStyle,
  editedValue,
  EMPTY_TEXT_CELL,
  FIELD_ICONS,
  getGridTheme,
  groupHeaderCell,
  HEADER_ICONS,
  hoverCellColor,
  inPlaceEditor,
  IN_PLACE_BLOOM,
  makeDateEditor,
  makePersonEditor,
  makeRelationEditor,
  makeSelectEditor,
  NumberCellEditor,
  parseTextValue,
  TextCellEditor,
  toGridCell,
  type CheckboxCellData,
  type DateCellData,
  type SelectCellData,
} from "@/features/bases/utils/grid-cells";
import {
  AddFieldPopover,
  FieldPopover,
  RowPopover,
  type Anchor,
} from "@/features/bases/components/field-popover";
import SummaryRow from "@/features/bases/components/summary-row";
import { ensurePortal } from "@/features/bases/utils/grid-portal";
import classes from "@/features/bases/styles/base.module.css";

const ADD_COLUMN_ID = "__add__";

/** How tall the header row of a group is, whatever the records' rows are. */
const GROUP_ROW_HEIGHT = 32;

type MenuState =
  | { kind: "field"; propertyId: string; anchor: Anchor }
  | { kind: "add"; anchor: Anchor }
  | { kind: "row"; rowId: string; anchor: Anchor };

/** A row of the grid: a record, or the header of a group of records. */
type GridRow =
  | { kind: "group"; group: RowGroup }
  | { kind: "row"; row: BaseRow };

interface TableViewProps {
  properties: BaseProperty[];
  rows: BaseRow[];
  view: BaseView;
  editable: boolean;
  mutations: BaseMutations;
  ctx: BaseContext;
  searchOpen: boolean;
  onSearchClose: () => void;
  onOpenRecord: (rowId: string) => void;
}

export default function TableView({
  properties,
  rows,
  view,
  editable,
  mutations,
  ctx,
  searchOpen,
  onSearchClose,
  onOpenRecord,
}: TableViewProps) {
  const { t } = useTranslation();
  const colorScheme = useComputedColorScheme("light");
  const dark = colorScheme === "dark";
  const wrapperRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<DataEditorRef>(null);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [widths, setWidths] = useState<Record<string, number>>({});
  // The cell under the pointer, which gets a background of its own.
  const [hovered, setHovered] = useState<{ x: number; y: number } | null>(null);
  // Controlled, because the handler below needs to know the selected cell.
  const [gridSelection, setGridSelection] =
    useState<GridSelection>(emptyGridSelection);

  const {
    updateCell,
    updateCells,
    addRow,
    removeRows,
    moveRow,
    addProperty,
    patchProperty,
    moveProperty,
    patchView,
  } = mutations;

  useEffect(() => {
    ensurePortal();
  }, []);

  const visible = useMemo(
    () => getVisibleProperties(properties, view.config),
    [properties, view.config],
  );
  const theme = useMemo(() => getGridTheme(dark), [dark]);
  const rowHeight = getRowHeight(view.config);

  const columnWidths = useMemo(
    () =>
      visible.map(
        (property) =>
          widths[property.id] ?? getFieldWidth(property, view.config),
      ),
    [visible, widths, view.config],
  );

  const columns = useMemo<GridColumn[]>(() => {
    const cols: GridColumn[] = visible.map((property, index) => ({
      id: property.id,
      title: property.name,
      width: columnWidths[index],
      icon: FIELD_ICONS[property.type],
      // The caret at the header's right edge, which opens the field menu.
      hasMenu: editable,
    }));
    if (editable) cols.push({ id: ADD_COLUMN_ID, title: "+", width: 80 });
    return cols;
  }, [visible, columnWidths, editable]);

  // ───────────────────────────── grouping ─────────────────────────────

  const groupBy = view.config.table?.groupBy;
  const collapsed = useMemo(
    () => view.config.table?.collapsed ?? [],
    [view.config.table?.collapsed],
  );
  const groupProperty = useMemo(
    () =>
      properties.find(
        (property) => property.id === groupBy && canGroupBy(property),
      ),
    [properties, groupBy],
  );

  /** The records in the order the grid shows them, with a header per group. */
  const gridRows = useMemo<GridRow[]>(() => {
    if (!groupProperty) return rows.map((row) => ({ kind: "row", row }));
    const list: GridRow[] = [];
    // The groups of the records, not those of the field: a group without
    // records is not shown.
    for (const group of groupRows(rows, groupProperty, ctx)) {
      if (!group.rows.length) continue;
      list.push({ kind: "group", group });
      if (collapsed.includes(group.key)) continue;
      for (const row of group.rows) list.push({ kind: "row", row });
    }
    return list;
  }, [rows, groupProperty, collapsed, ctx]);

  const rowAt = useCallback(
    (index: number): BaseRow | undefined => {
      const entry = gridRows[index];
      return entry?.kind === "row" ? entry.row : undefined;
    },
    [gridRows],
  );

  const rowGrouping = useMemo<RowGroupingOptions | undefined>(() => {
    if (!groupProperty) return undefined;
    // A group's header row is a row like any other: the cell's own
    // background and the grid's lines. It keeps its height whatever the
    // height of the records' rows is.
    const groupBg = dark ? "#131416" : "#ffffff";
    return {
      groups: gridRows.flatMap((entry, index) =>
        entry.kind === "group" ? [{ headerIndex: index, isCollapsed: false }] : [],
      ),
      height: GROUP_ROW_HEIGHT,
      // A header is not a cell to select; a click on it folds the group.
      navigationBehavior: "block",
      selectionBehavior: "block-spanning",
      themeOverride: {
        bgCell: groupBg,
        borderColor: theme.borderColor,
        horizontalBorderColor: theme.horizontalBorderColor,
      },
    };
  }, [groupProperty, gridRows, dark, theme]);

  const toggleGroup = useCallback(
    (key: string) => {
      const next = collapsed.includes(key)
        ? collapsed.filter((entry) => entry !== key)
        : [...collapsed, key];
      void patchView(view.id, {
        config: {
          ...view.config,
          table: { ...view.config.table, groupBy, collapsed: next },
        },
      });
    },
    [collapsed, patchView, view, groupBy],
  );

  // ───────────────────────────── cells ─────────────────────────────

  const hoverBackground = hoverCellColor(dark);

  const getCellContent = useCallback(
    (cell: Item): GridCell => {
      const entry = gridRows[cell[1]];
      if (!entry) return EMPTY_TEXT_CELL;

      if (entry.kind === "group") {
        // Every column of the row, the "+" column included, is part of the
        // one cell that spans the row.
        const { group } = entry;
        return groupHeaderCell(
          {
            label: group.key === "" ? t("No value") : group.label,
            count: group.rows.length,
            countLabel: t("{{count}} records", { count: group.rows.length }),
            color: group.color,
            firstWidth: columnWidths[0],
            collapsed: collapsed.includes(group.key),
            dark,
            first: cell[0] === 0,
          },
          columns.length - 1,
        );
      }

      const property = visible[cell[0]];
      if (!property) return EMPTY_TEXT_CELL;

      const value = cellValue(entry.row, property, ctx);
      const gridCell = toGridCell(property, value, {
        editable,
        dark,
        users: ctx.users,
        relations: ctx.relations,
        formula:
          property.type === "formula"
            ? formulaCell(entry.row, property, ctx)
            : undefined,
      });
      // A colour rule paints the cell; the cell under the pointer is
      // painted over it.
      const colors = cellColors(view.config.colorRules, property, value);
      const hoveredCell = hovered?.x === cell[0] && hovered?.y === cell[1];
      if (!colors && !hoveredCell) return gridCell;
      return {
        ...gridCell,
        themeOverride: {
          ...gridCell.themeOverride,
          ...(colors?.bg ? { bgCell: getChoiceSolid(colors.bg, dark) } : {}),
          ...(colors?.text ? { textDark: getChoiceSolid(colors.text, dark) } : {}),
          ...(hoveredCell ? { bgCell: hoverBackground } : {}),
        },
      };
    },
    [
      visible,
      gridRows,
      columnWidths,
      view.config.colorRules,
      collapsed,
      editable,
      dark,
      hovered,
      hoverBackground,
      ctx,
      t,
    ],
  );

  const onItemHovered = useCallback((args: GridMouseEventArgs) => {
    const next =
      args.kind === "cell" ? { x: args.location[0], y: args.location[1] } : null;
    setHovered((current) =>
      current && next && current.x === next.x && current.y === next.y
        ? current
        : next,
    );
  }, []);

  const onCellClicked = useCallback(
    (cell: Item) => {
      const entry = gridRows[cell[1]];
      if (entry?.kind === "group") toggleGroup(entry.group.key);
    },
    [gridRows, toggleGroup],
  );

  const onCellEdited = useCallback(
    (cell: Item, newValue: EditableGridCell) => {
      const property = visible[cell[0]];
      const row = rowAt(cell[1]);
      if (!property || !row || isReadOnlyType(property.type)) return;
      void updateCell(row.id, property.id, editedValue(property, newValue));
    },
    [visible, rowAt, updateCell],
  );

  const createChoice = useCallback(
    async (propertyId: string, name: string): Promise<BaseChoice | undefined> => {
      const property = properties.find((entry) => entry.id === propertyId);
      if (!property) return undefined;
      const choices = getChoices(property.typeOptions);
      const choice: BaseChoice = {
        id: makeChoiceId(),
        name,
        color: nextChoiceColor(choices),
      };
      const updated = await patchProperty(propertyId, {
        typeOptions: { ...property.typeOptions, choices: [...choices, choice] },
      });
      if (!updated) return undefined;
      return (
        getChoices(updated.typeOptions).find(
          (entry) => entry.name.toLowerCase() === name.toLowerCase(),
        ) ?? choice
      );
    },
    [properties, patchProperty],
  );

  const SelectEditor = useMemo(
    () => makeSelectEditor(createChoice),
    [createChoice],
  );
  const DateEditor = useMemo(() => makeDateEditor(), []);
  const PersonEditor = useMemo(() => makePersonEditor(), []);
  const RelationEditor = useMemo(() => makeRelationEditor(), []);

  const provideEditor = useCallback<ProvideEditorCallback<GridCell>>(
    (cell) => {
      // Text, links and numbers are edited in the cell itself.
      const inPlace = (editor: ProvideEditorComponent<GridCell>) =>
        inPlaceEditor(editor);
      if (cell.kind === GridCellKind.Text || cell.kind === GridCellKind.Uri) {
        return inPlace(TextCellEditor);
      }
      if (cell.kind === GridCellKind.Number) {
        return inPlace(NumberCellEditor);
      }

      if (cell.kind !== GridCellKind.Custom) return undefined;
      const data = cell.data as
        | SelectCellData
        | DateCellData
        | CheckboxCellData
        | { kind?: string };
      // A checkbox is toggled by clicking it or pressing Enter or Space.
      if (data.kind === "checkbox") return undefined;
      const editor = (
        data.kind === "date"
          ? DateEditor
          : data.kind === "person"
            ? PersonEditor
            : data.kind === "relation"
              ? RelationEditor
              : SelectEditor
      ) as ProvideEditorComponent<GridCell>;
      return {
        editor,
        disablePadding: true,
        styleOverride: dropdownOverlayStyle(dark),
      };
    },
    [SelectEditor, DateEditor, PersonEditor, RelationEditor, dark],
  );

  const toAnchor = useCallback((bounds: Rectangle): Anchor => {
    const wrapper = wrapperRef.current?.getBoundingClientRect();
    return {
      left: bounds.x - (wrapper?.left ?? 0),
      top: bounds.y - (wrapper?.top ?? 0),
      width: bounds.width,
      height: bounds.height,
    };
  }, []);

  const onHeaderClicked = useCallback(
    (colIndex: number, event: HeaderClickedEventArgs) => {
      if (!editable) return;
      // The click selects the whole column; the menu is what it is for.
      setGridSelection((previous) => ({
        ...previous,
        columns: CompactSelection.empty(),
      }));
      const anchor = toAnchor(event.bounds);
      const property = visible[colIndex];
      setMenu(
        property
          ? { kind: "field", propertyId: property.id, anchor }
          : { kind: "add", anchor },
      );
    },
    [editable, visible, toAnchor],
  );

  const onHeaderMenuClick = useCallback(
    (colIndex: number, bounds: Rectangle) => {
      if (!editable) return;
      const property = visible[colIndex];
      if (property) {
        setMenu({ kind: "field", propertyId: property.id, anchor: toAnchor(bounds) });
      }
    },
    [editable, visible, toAnchor],
  );

  // Custom header icons and the header menu click: the grid takes them at
  // runtime, its types do not list them.
  const gridExtras = useMemo(
    () => ({ headerIcons: HEADER_ICONS, onHeaderMenuClick }),
    [onHeaderMenuClick],
  );

  const onCellContextMenu = useCallback(
    (cell: Item, event: CellClickedEventArgs) => {
      if (!editable) return;
      const row = rowAt(cell[1]);
      if (!row) return;
      event.preventDefault();
      setMenu({ kind: "row", rowId: row.id, anchor: toAnchor(event.bounds) });
    },
    [editable, rowAt, toAnchor],
  );

  const onPaste = useCallback(
    (target: Item, values: readonly (readonly string[])[]): boolean => {
      if (!editable) return false;
      const patches = new Map<string, Record<string, unknown>>();
      const created = new Map<string, BaseChoice[]>();

      for (let r = 0; r < values.length; r += 1) {
        const row = rowAt(target[1] + r);
        if (!row) break;
        for (let c = 0; c < values[r].length; c += 1) {
          const property = visible[target[0] + c];
          if (!property) break;
          // A formula and the fields the server fills in take no input.
          if (isReadOnlyType(property.type)) continue;
          const text = values[r][c];
          let parsed = parseTextValue(property, text, ctx);

          if (parsed.missingChoices.length) {
            const choices = [
              ...getChoices(property.typeOptions),
              ...(created.get(property.id) ?? []),
            ];
            const added: BaseChoice[] = [];
            for (const name of parsed.missingChoices) {
              if (
                choices.some(
                  (choice) => choice.name.toLowerCase() === name.toLowerCase(),
                )
              ) {
                continue;
              }
              const choice: BaseChoice = {
                id: makeChoiceId(),
                name,
                color: nextChoiceColor(choices),
              };
              choices.push(choice);
              added.push(choice);
            }
            if (added.length) {
              created.set(property.id, [
                ...(created.get(property.id) ?? []),
                ...added,
              ]);
            }
            parsed = parseTextValue(
              { ...property, typeOptions: { ...property.typeOptions, choices } },
              text,
              ctx,
            );
          }

          const cells = patches.get(row.id) ?? {};
          cells[property.id] = parsed.value;
          patches.set(row.id, cells);
        }
      }

      for (const [propertyId, added] of created) {
        const property = visible.find((entry) => entry.id === propertyId);
        if (!property) continue;
        void patchProperty(propertyId, {
          typeOptions: {
            ...property.typeOptions,
            choices: [...getChoices(property.typeOptions), ...added],
          },
        });
      }

      if (patches.size) {
        void updateCells(
          [...patches].map(([rowId, cells]) => ({ rowId, cells })),
        );
      }
      return true;
    },
    [editable, rowAt, visible, ctx, patchProperty, updateCells],
  );

  const onDelete = useCallback(
    (selection: GridSelection): boolean => {
      if (!editable) return false;

      if (selection.rows.length > 0) {
        const rowIds: string[] = [];
        for (const index of selection.rows) {
          const row = rowAt(index);
          if (row) rowIds.push(row.id);
        }
        if (!rowIds.length) return false;
        void removeRows(rowIds);
        return true;
      }

      const current = selection.current;
      if (!current) return false;
      const { cell, range } = current;
      const patches = new Map<string, Record<string, unknown>>();
      for (let r = range.y; r < range.y + range.height; r += 1) {
        const row = rowAt(r);
        if (!row) break;
        for (let c = range.x; c < range.x + range.width; c += 1) {
          const property = visible[c];
          if (!property) break;
          if (isReadOnlyType(property.type)) continue;
          const cells = patches.get(row.id) ?? {};
          cells[property.id] = null;
          patches.set(row.id, cells);
        }
      }
      if (!patches.size) return false;
      void updateCells(
        [...patches].map(([rowId, cells]) => ({ rowId, cells })),
      );
      return true;
    },
    [editable, rowAt, visible, removeRows, updateCells],
  );

  const onColumnResize = useCallback((column: GridColumn, newSize: number) => {
    if (!column.id) return;
    setWidths((previous) => ({ ...previous, [column.id!]: newSize }));
  }, []);

  const onColumnResizeEnd = useCallback(
    (column: GridColumn, newSize: number) => {
      const id = column.id;
      if (!id || id === ADD_COLUMN_ID) return;
      setWidths((previous) => {
        const next = { ...previous };
        delete next[id];
        return next;
      });
      void patchView(view.id, {
        config: {
          ...view.config,
          fields: {
            ...view.config.fields,
            [id]: { ...view.config.fields?.[id], width: newSize },
          },
        },
      });
    },
    [patchView, view],
  );

  const onColumnMoved = useCallback(
    (startIndex: number, endIndex: number) => {
      const moved = visible[startIndex];
      const target = visible[endIndex];
      if (!moved || !target || moved.id === target.id) return;
      void moveProperty(
        moved.id,
        target.id,
        startIndex < endIndex ? "after" : "before",
      );
    },
    [visible, moveProperty],
  );

  const onRowMoved = useCallback(
    (startIndex: number, endIndex: number) => {
      const moved = rowAt(startIndex);
      const target = rowAt(endIndex);
      if (!moved || !target || moved.id === target.id) return;
      void moveRow(
        moved.id,
        target.id,
        startIndex < endIndex ? "after" : "before",
      );
    },
    [rowAt, moveRow],
  );

  /**
   * An input method sends its first key as keyCode 229, which the grid does
   * not treat as typing, so the cell would never open. Enter does open it.
   * Enter and Space toggle a checkbox, which has no editor.
   */
  const onKeyDownCapture = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const cell = gridSelection.current?.cell;
      const property = cell ? visible[cell[0]] : undefined;
      const row = cell ? rowAt(cell[1]) : undefined;
      const target = event.target as HTMLElement;

      if (
        editable &&
        property?.type === "checkbox" &&
        row &&
        (event.key === " " || event.key === "Enter") &&
        target.tagName !== "INPUT" &&
        target.tagName !== "TEXTAREA"
      ) {
        event.preventDefault();
        event.stopPropagation();
        void updateCell(row.id, property.id, row.cells[property.id] !== true);
        return;
      }

      if (event.keyCode !== 229 && event.key !== "Process") return;
      if (!editable) return;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") return;
      if (!cell || !property || isReadOnlyType(property.type)) return;
      const canvas = wrapperRef.current?.querySelector<HTMLCanvasElement>(
        '[data-testid="data-grid-canvas"]',
      );
      canvas?.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          code: "Enter",
          keyCode: 13,
          which: 13,
          bubbles: true,
          cancelable: true,
        }),
      );
    },
    [editable, visible, rowAt, gridSelection, updateCell],
  );

  const rowMarkers = useMemo(
    () => ({
      kind: "both" as const,
      checkboxStyle: "square" as const,
      width: 60,
      startIndex: 1,
    }),
    [],
  );

  // The row that adds a record: a "+" under the first field.
  const trailingRowOptions = useMemo(
    () => (editable ? { sticky: true } : undefined),
    [editable],
  );

  const fieldProperty =
    menu?.kind === "field"
      ? properties.find((property) => property.id === menu.propertyId)
      : undefined;

  // Where the grid is scrolled to, which the summary row under it follows.
  const [region, setRegion] = useState<{ x: number; tx: number } | null>(null);

  return (
    <div
      className={classes.gridWrapper}
      ref={wrapperRef}
      onKeyDownCapture={onKeyDownCapture}
    >
      <div
        className={classes.gridArea}
        onMouseLeave={() => setHovered(null)}
      >
        <DataEditor
          ref={gridRef}
          columns={columns}
          rows={gridRows.length}
          getCellContent={getCellContent}
          getCellsForSelection
          onCellEdited={onCellEdited}
          onPaste={onPaste}
          onDelete={onDelete}
          onColumnResize={onColumnResize}
          onColumnResizeEnd={onColumnResizeEnd}
          onColumnMoved={editable ? onColumnMoved : undefined}
          onRowMoved={editable ? onRowMoved : undefined}
          onRowAppended={editable ? () => void addRow() : undefined}
          onHeaderClicked={onHeaderClicked}
          {...gridExtras}
          gridSelection={gridSelection}
          onGridSelectionChange={(next) =>
            // A selected column would paint its header in the accent colour;
            // the header of the column with the active cell is enough.
            setGridSelection({ ...next, columns: CompactSelection.empty() })
          }
          onVisibleRegionChanged={(next, tx) =>
            setRegion((current) =>
              current && current.x === next.x && current.tx === tx
                ? current
                : { x: next.x, tx },
            )
          }
          onCellContextMenu={onCellContextMenu}
          onCellClicked={onCellClicked}
          onItemHovered={onItemHovered}
          trailingRowOptions={trailingRowOptions}
          rowMarkers={rowMarkers}
          rowSelect="multi"
          freezeColumns={1}
          rowHeight={rowHeight}
          headerHeight={36}
          theme={theme}
          customRenderers={baseRenderers}
          provideEditor={provideEditor}
          editorBloom={IN_PLACE_BLOOM}
          rowGrouping={rowGrouping}
          showSearch={searchOpen}
          onSearchClose={onSearchClose}
          width="100%"
          height="100%"
        />
      </div>

      <SummaryRow
        wrapperRef={wrapperRef}
        properties={visible}
        widths={columnWidths}
        markerWidth={rowMarkers.width}
        freezeColumns={1}
        rows={rows}
        ctx={ctx}
        statistics={view.config.statistics ?? {}}
        region={region}
        editable={editable}
        onChange={(statistics) =>
          void patchView(view.id, { config: { ...view.config, statistics } })
        }
      />

      {menu?.kind === "field" && fieldProperty && (
        <FieldPopover
          property={fieldProperty}
          anchor={menu.anchor}
          existingNames={properties.map((property) => property.name)}
          pageId={view.pageId}
          ctx={ctx}
          onClose={() => setMenu(null)}
          mutations={mutations}
          onInserted={(created, anchor) =>
            setMenu({ kind: "field", propertyId: created.id, anchor })
          }
        />
      )}

      {menu?.kind === "add" && (
        <AddFieldPopover
          anchor={menu.anchor}
          existingNames={properties.map((property) => property.name)}
          pageId={view.pageId}
          onClose={() => setMenu(null)}
          mutations={mutations}
          onCreated={(created, anchor) =>
            setMenu({ kind: "field", propertyId: created.id, anchor })
          }
        />
      )}

      {menu?.kind === "row" && (
        <RowPopover
          anchor={menu.anchor}
          onClose={() => setMenu(null)}
          onOpen={() => onOpenRecord(menu.rowId)}
          onInsertAbove={() =>
            void addRow({ targetId: menu.rowId, position: "before" })
          }
          onInsertBelow={() =>
            void addRow({ targetId: menu.rowId, position: "after" })
          }
          onDelete={() => void removeRows([menu.rowId])}
        />
      )}
    </div>
  );
}

export { ADD_COLUMN_ID };
