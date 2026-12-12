import { useCallback, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { useTranslation } from "react-i18next";
import { getApiErrorMessage } from "@/lib/api-error";
import {
  convertPageToBase,
  createProperty,
  createRow,
  createView,
  deleteProperty,
  deleteRows,
  deleteView,
  getBaseInfo,
  listBases,
  reorderProperty,
  reorderRow,
  reorderView,
  updateProperty,
  updateRows,
  updateView,
} from "@/features/bases/services/base-service";
import type {
  BaseInfo,
  BaseProperty,
  BasePropertyType,
  BaseRow,
  BaseView,
  BaseViewConfig,
  BaseViewType,
  CellPatch,
} from "@/features/bases/types";

export const baseQueryKey = (pageId: string) => ["base", pageId];

/** Turns the empty page the editor is on into a base. */
export function useConvertPageToBaseMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      pageId,
      locale,
      viewType,
    }: {
      pageId: string;
      locale?: string;
      viewType?: BaseViewType;
    }) => convertPageToBase({ pageId, locale, viewType }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pages"] });
    },
  });
}

export function useBasesQuery() {
  return useQuery({
    queryKey: ["bases"],
    queryFn: () => listBases(),
    staleTime: 60_000,
  });
}

export function useBaseQuery(pageId: string) {
  return useQuery({
    queryKey: baseQueryKey(pageId),
    queryFn: () => getBaseInfo(pageId),
    enabled: !!pageId,
    staleTime: 30_000,
  });
}

type Placement = "before" | "after";

function insertNext<T extends { id: string }>(
  list: T[],
  item: T,
  targetId?: string,
  placement: Placement = "after",
): T[] {
  if (!targetId) return [...list, item];
  const index = list.findIndex((entry) => entry.id === targetId);
  if (index < 0) return [...list, item];
  const at = placement === "before" ? index : index + 1;
  return [...list.slice(0, at), item, ...list.slice(at)];
}

function moveNext<T extends { id: string }>(
  list: T[],
  id: string,
  targetId?: string,
  placement: Placement = "after",
): T[] {
  const item = list.find((entry) => entry.id === id);
  if (!item) return list;
  const rest = list.filter((entry) => entry.id !== id);
  return insertNext(rest, item, targetId, placement);
}

function patchRows(info: BaseInfo, patches: CellPatch[]): BaseInfo {
  const byRow = new Map(patches.map((patch) => [patch.rowId, patch.cells]));
  return {
    ...info,
    rows: info.rows.map((row) => {
      const cells = byRow.get(row.id);
      if (!cells) return row;
      const next = { ...row.cells };
      for (const [key, value] of Object.entries(cells)) {
        if (value === null || value === undefined || value === "") {
          delete next[key];
        } else {
          next[key] = value;
        }
      }
      return { ...row, cells: next };
    }),
  };
}

/**
 * Every write the grid makes. Each one shows its effect at once, sends the
 * request, and then lets the server's answer replace the local copy; a failed
 * request puts the previous copy back and says so.
 */
export function useBaseMutations(pageId: string) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const key = baseQueryKey(pageId);

  const run = useCallback(
    async <T,>(
      request: () => Promise<T>,
      optimistic?: (info: BaseInfo) => BaseInfo,
    ): Promise<T | undefined> => {
      const previous = queryClient.getQueryData<BaseInfo>(key);
      if (previous && optimistic) {
        queryClient.setQueryData<BaseInfo>(key, optimistic(previous));
      }
      try {
        return await request();
      } catch (err) {
        if (previous) queryClient.setQueryData(key, previous);
        notifications.show({
          message: getApiErrorMessage(err, t("Failed to update base")),
          color: "red",
        });
        return undefined;
      } finally {
        queryClient.invalidateQueries({ queryKey: key });
      }
    },
    [queryClient, key, t],
  );

  const updateCells = useCallback(
    (patches: CellPatch[]) =>
      run(
        () => updateRows({ pageId, updates: patches }),
        (info) => patchRows(info, patches),
      ),
    [run, pageId],
  );

  const updateCell = useCallback(
    (rowId: string, propertyId: string, value: unknown) =>
      updateCells([{ rowId, cells: { [propertyId]: value } }]),
    [updateCells],
  );

  const addRow = useCallback(
    async (opts?: {
      targetId?: string;
      position?: Placement;
      cells?: Record<string, unknown>;
    }): Promise<BaseRow | undefined> => {
      const tempId = `temp-${Math.random().toString(36).slice(2)}`;
      const now = new Date().toISOString();
      const placeholder: BaseRow = {
        id: tempId,
        pageId,
        cells: opts?.cells ?? {},
        position: "",
        creatorId: null,
        lastUpdatedById: null,
        createdAt: now,
        updatedAt: now,
      };
      const previous = queryClient.getQueryData<BaseInfo>(key);
      if (previous) {
        queryClient.setQueryData<BaseInfo>(key, {
          ...previous,
          rows: insertNext(
            previous.rows,
            placeholder,
            opts?.targetId,
            opts?.position,
          ),
        });
      }
      try {
        const row = await createRow({ pageId, ...opts });
        queryClient.setQueryData<BaseInfo>(key, (info) =>
          info
            ? {
                ...info,
                rows: info.rows.map((entry) =>
                  entry.id === tempId ? row : entry,
                ),
              }
            : info,
        );
        return row;
      } catch (err) {
        if (previous) queryClient.setQueryData(key, previous);
        notifications.show({
          message: getApiErrorMessage(err, t("Failed to add record")),
          color: "red",
        });
        return undefined;
      } finally {
        queryClient.invalidateQueries({ queryKey: key });
      }
    },
    [queryClient, key, pageId, t],
  );

  const removeRows = useCallback(
    (rowIds: string[]) =>
      run(
        () => deleteRows({ pageId, rowIds }),
        (info) => ({
          ...info,
          rows: info.rows.filter((row) => !rowIds.includes(row.id)),
        }),
      ),
    [run, pageId],
  );

  const moveRow = useCallback(
    (id: string, targetId?: string, position: Placement = "after") =>
      run(
        () => reorderRow({ pageId, id, targetId, position }),
        (info) => ({
          ...info,
          rows: moveNext(info.rows, id, targetId, position),
        }),
      ),
    [run, pageId],
  );

  const addProperty = useCallback(
    (input: {
      name: string;
      type: BasePropertyType;
      typeOptions?: Record<string, unknown> | null;
      targetId?: string;
      position?: Placement;
    }) => run(() => createProperty({ pageId, ...input })),
    [run, pageId],
  );

  const patchProperty = useCallback(
    (
      propertyId: string,
      patch: {
        name?: string;
        type?: BasePropertyType;
        typeOptions?: Record<string, unknown> | null;
        isPrimary?: true;
      },
    ) =>
      run(
        () => updateProperty({ pageId, propertyId, ...patch }),
        (info) => ({
          ...info,
          properties: info.properties.map((property) =>
            property.id === propertyId ? { ...property, ...patch } : property,
          ),
        }),
      ),
    [run, pageId],
  );

  const removeProperty = useCallback(
    (propertyId: string) =>
      run(
        () => deleteProperty({ pageId, propertyId }),
        (info) => ({
          ...info,
          properties: info.properties.filter(
            (property) => property.id !== propertyId,
          ),
          rows: info.rows.map((row) => {
            if (!(propertyId in row.cells)) return row;
            const cells = { ...row.cells };
            delete cells[propertyId];
            return { ...row, cells };
          }),
        }),
      ),
    [run, pageId],
  );

  const moveProperty = useCallback(
    (id: string, targetId?: string, position: Placement = "after") =>
      run(
        () => reorderProperty({ pageId, id, targetId, position }),
        (info) => ({
          ...info,
          properties: moveNext(info.properties, id, targetId, position),
        }),
      ),
    [run, pageId],
  );

  const addView = useCallback(
    (input: { name: string; type: BaseViewType; config?: BaseViewConfig }) =>
      run(() => createView({ pageId, ...input })),
    [run, pageId],
  );

  const patchView = useCallback(
    (
      viewId: string,
      patch: { name?: string; type?: BaseViewType; config?: BaseViewConfig },
    ) =>
      run(
        () => updateView({ pageId, viewId, ...patch }),
        (info) => ({
          ...info,
          views: info.views.map((view) =>
            view.id === viewId ? { ...view, ...patch } : view,
          ),
        }),
      ),
    [run, pageId],
  );

  const removeView = useCallback(
    (viewId: string) =>
      run(
        () => deleteView({ pageId, viewId }),
        (info) => ({
          ...info,
          views: info.views.filter((view) => view.id !== viewId),
        }),
      ),
    [run, pageId],
  );

  const moveView = useCallback(
    (id: string, targetId?: string, position: Placement = "after") =>
      run(
        () => reorderView({ pageId, id, targetId, position }),
        (info) => ({
          ...info,
          views: moveNext(info.views, id, targetId, position),
        }),
      ),
    [run, pageId],
  );

  return useMemo(
    () => ({
      updateCell,
      updateCells,
      addRow,
      removeRows,
      moveRow,
      addProperty,
      patchProperty,
      removeProperty,
      moveProperty,
      addView,
      patchView,
      removeView,
      moveView,
    }),
    [
      updateCell,
      updateCells,
      addRow,
      removeRows,
      moveRow,
      addProperty,
      patchProperty,
      removeProperty,
      moveProperty,
      addView,
      patchView,
      removeView,
      moveView,
    ],
  );
}

export type BaseMutations = ReturnType<typeof useBaseMutations>;
export type { BaseProperty, BaseView };
