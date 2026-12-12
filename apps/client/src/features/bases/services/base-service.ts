import api from "@/lib/api-client";
import type {
  BaseInfo,
  BaseProperty,
  BasePropertyType,
  BaseRow,
  BaseShare,
  BaseSummary,
  BaseView,
  BaseViewConfig,
  BaseViewType,
  CellPatch,
  PublicForm,
} from "@/features/bases/types";

export async function createBase(input: {
  parentPageId?: string;
  spaceId?: string;
  title?: string;
  locale?: string;
  /** The view the new base opens with. */
  viewType?: BaseViewType;
}): Promise<{ id: string; slugId: string }> {
  const res = await api.post<{ id: string; slugId: string }>(
    "/bases/create",
    input,
  );
  return res.data;
}

export async function convertPageToBase(input: {
  pageId: string;
  locale?: string;
  /** The view the converted page opens with. */
  viewType?: BaseViewType;
}): Promise<{ id: string; slugId: string }> {
  const res = await api.post<{ id: string; slugId: string }>(
    "/bases/convert",
    input,
  );
  return res.data;
}

export async function getBaseInfo(pageId: string): Promise<BaseInfo> {
  const res = await api.post<BaseInfo>("/bases/info", { pageId });
  return res.data;
}

/** The bases the user may open, for a relation field to point at. */
export async function listBases(): Promise<BaseSummary[]> {
  const res = await api.post<BaseSummary[]>("/bases/list");
  return res.data;
}

export async function createProperty(input: {
  pageId: string;
  name: string;
  type: BasePropertyType;
  typeOptions?: Record<string, unknown> | null;
  targetId?: string;
  position?: "before" | "after";
}): Promise<BaseProperty> {
  const res = await api.post<BaseProperty>("/bases/properties/create", input);
  return res.data;
}

export async function updateProperty(input: {
  pageId: string;
  propertyId: string;
  name?: string;
  type?: BasePropertyType;
  typeOptions?: Record<string, unknown> | null;
  isPrimary?: true;
}): Promise<BaseProperty> {
  const res = await api.post<BaseProperty>("/bases/properties/update", input);
  return res.data;
}

export async function deleteProperty(input: {
  pageId: string;
  propertyId: string;
}): Promise<{ id: string }> {
  const res = await api.post<{ id: string }>(
    "/bases/properties/delete",
    input,
  );
  return res.data;
}

export async function reorderProperty(input: {
  pageId: string;
  id: string;
  targetId?: string;
  position?: "before" | "after";
}): Promise<{ id: string; position: string }> {
  const res = await api.post<{ id: string; position: string }>(
    "/bases/properties/reorder",
    input,
  );
  return res.data;
}

export async function createRow(input: {
  pageId: string;
  cells?: Record<string, unknown>;
  targetId?: string;
  position?: "before" | "after";
}): Promise<BaseRow> {
  const res = await api.post<BaseRow>("/bases/rows/create", input);
  return res.data;
}

export async function updateRow(input: {
  pageId: string;
  rowId: string;
  cells: Record<string, unknown>;
}): Promise<BaseRow> {
  const res = await api.post<BaseRow>("/bases/rows/update", input);
  return res.data;
}

export async function updateRows(input: {
  pageId: string;
  updates: CellPatch[];
}): Promise<BaseRow[]> {
  const res = await api.post<BaseRow[]>("/bases/rows/update-many", input);
  return res.data;
}

export async function deleteRows(input: {
  pageId: string;
  rowIds: string[];
}): Promise<{ count: number }> {
  const res = await api.post<{ count: number }>("/bases/rows/delete", input);
  return res.data;
}

export async function reorderRow(input: {
  pageId: string;
  id: string;
  targetId?: string;
  position?: "before" | "after";
}): Promise<{ id: string; position: string }> {
  const res = await api.post<{ id: string; position: string }>(
    "/bases/rows/reorder",
    input,
  );
  return res.data;
}

export async function createView(input: {
  pageId: string;
  name: string;
  type: BaseViewType;
  config?: BaseViewConfig;
}): Promise<BaseView> {
  const res = await api.post<BaseView>("/bases/views/create", input);
  return res.data;
}

export async function updateView(input: {
  pageId: string;
  viewId: string;
  name?: string;
  type?: BaseViewType;
  config?: BaseViewConfig;
}): Promise<BaseView> {
  const res = await api.post<BaseView>("/bases/views/update", input);
  return res.data;
}

export async function deleteView(input: {
  pageId: string;
  viewId: string;
}): Promise<{ id: string }> {
  const res = await api.post<{ id: string }>("/bases/views/delete", input);
  return res.data;
}

export async function reorderView(input: {
  pageId: string;
  id: string;
  targetId?: string;
  position?: "before" | "after";
}): Promise<{ id: string; position: string }> {
  const res = await api.post<{ id: string; position: string }>(
    "/bases/views/reorder",
    input,
  );
  return res.data;
}

export async function listShares(pageId: string): Promise<BaseShare[]> {
  const res = await api.post<BaseShare[]>("/bases/shares/list", { pageId });
  return res.data;
}

export async function createShare(input: {
  pageId: string;
  viewId: string;
}): Promise<BaseShare> {
  const res = await api.post<BaseShare>("/bases/shares/create", input);
  return res.data;
}

export async function deleteShare(input: {
  pageId: string;
  shareId: string;
}): Promise<{ id: string }> {
  const res = await api.post<{ id: string }>("/bases/shares/delete", input);
  return res.data;
}

/** A shared form, for whoever opens its link. */
export async function getPublicForm(key: string): Promise<PublicForm> {
  const res = await api.post<PublicForm>("/bases/public/info", { key });
  return res.data;
}

export async function submitPublicForm(
  key: string,
  cells: Record<string, unknown>,
): Promise<{ ok: boolean }> {
  const res = await api.post<{ ok: boolean }>("/bases/public/submit", {
    key,
    cells,
  });
  return res.data;
}
