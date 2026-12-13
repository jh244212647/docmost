import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  baseQueryKey,
  type BaseMutations,
} from "@/features/bases/queries/base-query";
import type { BaseInfo, BaseRow, CellPatch } from "@/features/bases/types";

/**
 * Undo and redo for what is done to the records of a base: a cell that is
 * changed, a record that is added, records that are deleted. Every view
 * goes through the mutations this hook returns, so all of them can be
 * undone. The history lives as long as the base is open.
 */

type Entry =
  | { kind: "cells"; before: CellPatch[]; after: CellPatch[] }
  | {
      kind: "add";
      /** The records as they were created. */
      rows: BaseRow[];
      /** For each of them, the record that followed it, if any. */
      nextIds: Array<string | undefined>;
      /** For each of them, the id it has now. */
      ids: string[];
    }
  | {
      kind: "remove";
      rows: BaseRow[];
      nextIds: Array<string | undefined>;
      ids: string[];
    };

type RowEntry = Extract<Entry, { kind: "add" | "remove" }>;

/** Older steps than this are dropped. */
const MAX_ENTRIES = 100;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function useBaseHistory(pageId: string, mutations: BaseMutations) {
  const queryClient = useQueryClient();
  const past = useRef<Entry[]>([]);
  const future = useRef<Entry[]>([]);
  const running = useRef(false);
  // The stacks are refs, so that two quick steps never read the same one.
  const [, rerender] = useReducer((count: number) => count + 1, 0);

  useEffect(() => {
    past.current = [];
    future.current = [];
    rerender();
  }, [pageId]);

  /** The records as the client has them now, pending requests included. */
  const rowsNow = useCallback(
    (): BaseRow[] =>
      queryClient.getQueryData<BaseInfo>(baseQueryKey(pageId))?.rows ?? [],
    [queryClient, pageId],
  );

  const push = useCallback((entry: Entry) => {
    past.current = [...past.current.slice(-(MAX_ENTRIES - 1)), entry];
    future.current = [];
    rerender();
  }, []);

  /** Puts the records of an entry back, where they were. */
  const recreate = useCallback(
    async (entry: RowEntry) => {
      const ids: string[] = [];
      for (let index = 0; index < entry.rows.length; index += 1) {
        const nextId = entry.nextIds[index];
        const before = ids[index - 1] ?? nextId;
        const targetId =
          before && rowsNow().some((row) => row.id === before)
            ? before
            : undefined;
        const created = await mutations.addRow(
          targetId
            ? { cells: entry.rows[index].cells, targetId, position: "before" }
            : { cells: entry.rows[index].cells },
        );
        ids.push(created?.id ?? "");
      }
      return ids;
    },
    [mutations, rowsNow],
  );

  const apply = useCallback(
    async (entry: Entry, forward: boolean) => {
      if (entry.kind === "cells") {
        await mutations.updateCells(forward ? entry.after : entry.before);
        return;
      }
      if ((entry.kind === "add") === forward) {
        entry.ids = await recreate(entry);
      } else {
        await mutations.removeRows(entry.ids.filter(Boolean));
      }
    },
    [mutations, recreate],
  );

  const step = useCallback(
    async (forward: boolean) => {
      if (running.current) return;
      // An undo takes the last step of the past; a redo takes the first
      // step that was undone.
      const from = forward ? future : past;
      const to = forward ? past : future;
      const entry = from.current[from.current.length - 1];
      if (!entry) return;
      running.current = true;
      from.current = from.current.slice(0, -1);
      to.current = [...to.current, entry];
      rerender();
      try {
        await apply(entry, forward);
      } finally {
        running.current = false;
      }
    },
    [apply],
  );

  const undo = useCallback(() => step(false), [step]);
  const redo = useCallback(() => step(true), [step]);

  /** The same mutations, with what they do to the records remembered. */
  const tracked = useMemo<BaseMutations>(() => {
    const updateCells = (patches: CellPatch[]) => {
      const rows = rowsNow();
      const before: CellPatch[] = patches.map((patch) => {
        const row = rows.find((entry) => entry.id === patch.rowId);
        const cells: Record<string, unknown> = {};
        for (const key of Object.keys(patch.cells)) {
          cells[key] = row?.cells[key] ?? null;
        }
        return { rowId: patch.rowId, cells };
      });
      const changed = patches.some(
        (patch, index) => !same(patch.cells, before[index].cells),
      );
      const request = mutations.updateCells(patches);
      if (changed) push({ kind: "cells", before, after: patches });
      return request;
    };

    const updateCell = (rowId: string, propertyId: string, value: unknown) =>
      updateCells([{ rowId, cells: { [propertyId]: value } }]);

    const addRow: BaseMutations["addRow"] = async (opts) => {
      const rows = rowsNow();
      const row = await mutations.addRow(opts);
      if (!row) return row;
      const target = opts?.targetId
        ? rows.findIndex((entry) => entry.id === opts.targetId)
        : -1;
      const nextId =
        target < 0
          ? undefined
          : opts?.position === "before"
            ? opts.targetId
            : rows[target + 1]?.id;
      push({ kind: "add", rows: [row], nextIds: [nextId], ids: [row.id] });
      return row;
    };

    const removeRows = (rowIds: string[]) => {
      const rows = rowsNow();
      const removed = rows.filter((row) => rowIds.includes(row.id));
      const request = mutations.removeRows(rowIds);
      if (removed.length) {
        push({
          kind: "remove",
          rows: removed,
          nextIds: removed.map((row) => rows[rows.indexOf(row) + 1]?.id),
          ids: removed.map((row) => row.id),
        });
      }
      return request;
    };

    return { ...mutations, updateCells, updateCell, addRow, removeRows };
  }, [mutations, rowsNow, push]);

  return {
    mutations: tracked,
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
    undo,
    redo,
  };
}
