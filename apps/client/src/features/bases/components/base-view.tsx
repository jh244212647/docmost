import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import clsx from "clsx";
import {
  useBaseMutations,
  useBaseQuery,
} from "@/features/bases/queries/base-query";
import type { IPage } from "@/features/page/types/page.types";
import { DeletedPageBanner } from "@/features/page/trash/components/deleted-page-banner";
import BaseToolbar from "@/features/bases/components/base-toolbar";
import { BaseTableSkeleton } from "@/features/bases/components/base-table-skeleton";
import { RecordDrawer } from "@/features/bases/components/record-drawer";
import { ToolbarRightSlotProvider, ToolbarSlotProvider } from "@/features/bases/components/toolbar-slot";
import { StatisticsBar } from "@/features/bases/components/view-panels";
import { applyView } from "@/features/bases/utils/view-engine";
import { useBaseContext } from "@/features/bases/hooks/use-base-context";
import { useBaseHistory } from "@/features/bases/hooks/use-base-history";
import classes from "@/features/bases/styles/base.module.css";
import viewClasses from "@/features/bases/styles/views.module.css";

const TableView = lazy(
  () => import("@/features/bases/components/table-view"),
);
const KanbanView = lazy(
  () => import("@/features/bases/components/kanban-view"),
);
const GanttView = lazy(() => import("@/features/bases/components/gantt-view"));
const GalleryView = lazy(
  () => import("@/features/bases/components/gallery-view"),
);
const CalendarView = lazy(
  () => import("@/features/bases/components/calendar-view"),
);
const FormView = lazy(() => import("@/features/bases/components/form-view"));
const DashboardView = lazy(
  () => import("@/features/bases/components/dashboard-view"),
);

type BaseViewProps = {
  pageId: string;
  /** Inside a document or a space home page: a fixed height, no title. */
  embedded?: boolean;
  editable?: boolean;
  titleSlot?: React.ReactNode;
  loadingTitleSlot?: React.ReactNode;
};

/** The base as a page of its own. */
export function BasePageView({
  page,
  editable,
  titleSlot,
  loadingTitleSlot,
}: {
  page: IPage;
  editable?: boolean;
  titleSlot?: React.ReactNode;
  loadingTitleSlot?: React.ReactNode;
}) {
  // A trashed base shows the banner only; its data is not loaded.
  if (page.deletedAt) {
    return (
      <div>
        {titleSlot}
        <DeletedPageBanner slugId={page.slugId} />
      </div>
    );
  }

  return (
    <BaseView
      pageId={page.id}
      editable={editable}
      titleSlot={titleSlot}
      loadingTitleSlot={loadingTitleSlot}
    />
  );
}

export function BaseView({
  pageId,
  embedded = false,
  editable = false,
  titleSlot,
  loadingTitleSlot,
}: BaseViewProps) {
  const { t } = useTranslation();
  const { data, isLoading, isError } = useBaseQuery(pageId);
  const rawMutations = useBaseMutations(pageId);
  const history = useBaseHistory(pageId, rawMutations);
  // What the views and the toolbar write through: the same mutations, with
  // each change to the records remembered so it can be undone.
  const mutations = history.mutations;
  const ctx = useBaseContext(data);
  // The view being looked at is in the page's address, so a reload, a link
  // or the back button lands on the same view.
  const [activeViewId, setActiveViewId] = useState<string | null>(() =>
    embedded ? null : new URLSearchParams(window.location.search).get("view"),
  );
  const [searchOpen, setSearchOpen] = useState(false);
  // The place in the toolbar the view being shown puts its own controls in.
  const [toolbarSlot, setToolbarSlot] = useState<HTMLDivElement | null>(null);
  const [toolbarRightSlot, setToolbarRightSlot] =
    useState<HTMLDivElement | null>(null);

  const rootClassName = clsx(
    classes.root,
    embedded && classes.embedded,
    embedded && viewClasses.embedded,
  );
  const [openRowId, setOpenRowId] = useState<string | null>(null);

  const activeView = useMemo(
    () =>
      data?.views.find((view) => view.id === activeViewId) ?? data?.views[0],
    [data, activeViewId],
  );
  // What the view shows: the records that pass its filters, in its order.
  const rows = useMemo(
    () =>
      data && activeView && ctx
        ? applyView(data.rows, data.properties, activeView.config, ctx)
        : [],
    [data, activeView, ctx],
  );

  const canEdit = editable && data?.permissions.canEdit === true;
  const { undo, redo } = history;

  // Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z (or Ctrl+Y) step through the changes to
  // the records. In a text field the keys keep their usual meaning.
  const onKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement> | KeyboardEvent) => {
      if (!canEdit || !(event.metaKey || event.ctrlKey)) return;
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, [contenteditable='true']")) return;
      event.preventDefault();
      if (key === "y" || event.shiftKey) void redo();
      else void undo();
    },
    [canEdit, undo, redo],
  );

  // A base that is the page itself answers the keys wherever the focus is in
  // the page; one inside a document only while the focus is in the base.
  useEffect(() => {
    if (embedded || !canEdit) return;
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [embedded, canEdit, onKeyDown]);

  if (isLoading) {
    return (
      <div className={rootClassName}>
        {loadingTitleSlot ?? titleSlot}
        <BaseTableSkeleton />
      </div>
    );
  }

  if (isError || !data || !ctx) {
    return <div className={classes.state}>{t("Failed to load base")}</div>;
  }

  if (!activeView) {
    return <div className={classes.state}>{t("This base has no views")}</div>;
  }

  const openRow = openRowId
    ? (data.rows.find((row) => row.id === openRowId) ?? null)
    : null;

  const viewProps = {
    properties: data.properties,
    rows,
    view: activeView,
    editable: canEdit,
    mutations,
    ctx,
    onOpenRecord: setOpenRowId,
  };

  let content: React.ReactNode;
  if (activeView.type === "table") {
    content = (
      <TableView
        {...viewProps}
        searchOpen={searchOpen}
        onSearchClose={() => setSearchOpen(false)}
      />
    );
  } else if (activeView.type === "kanban") {
    content = <KanbanView {...viewProps} />;
  } else if (activeView.type === "dashboard") {
    content = <DashboardView {...viewProps} />;
  } else if (activeView.type === "gantt") {
    content = <GanttView {...viewProps} />;
  } else if (activeView.type === "gallery") {
    content = <GalleryView {...viewProps} />;
  } else if (activeView.type === "calendar") {
    content = <CalendarView {...viewProps} />;
  } else if (activeView.type === "form") {
    content = (
      <FormView
        properties={data.properties}
        view={activeView}
        editable={canEdit}
        mutations={mutations}
      />
    );
  } else {
    content = (
      <div className={classes.state}>
        {t("This view type is not available yet")}
      </div>
    );
  }

  return (
    <div className={rootClassName} onKeyDown={onKeyDown}>
      {titleSlot && <div className={classes.titleSlot}>{titleSlot}</div>}
      <ToolbarSlotProvider value={toolbarSlot}>
        <ToolbarRightSlotProvider value={toolbarRightSlot}>
        <BaseToolbar
          views={data.views}
          activeView={activeView}
          properties={data.properties}
          onSelectView={(viewId) => {
            setActiveViewId(viewId);
            setSearchOpen(false);
            if (!embedded) {
              const url = new URL(window.location.href);
              url.searchParams.set("view", viewId);
              window.history.replaceState(null, "", url);
            }
          }}
          editable={canEdit}
          mutations={mutations}
          ctx={ctx}
          searchOpen={searchOpen}
          onToggleSearch={() => setSearchOpen((open) => !open)}
          slotRef={setToolbarSlot}
          rightSlotRef={setToolbarRightSlot}
          canUndo={history.canUndo}
          canRedo={history.canRedo}
          onUndo={() => void history.undo()}
          onRedo={() => void history.redo()}
        />
        <Suspense fallback={<BaseTableSkeleton />}>{content}</Suspense>
        </ToolbarRightSlotProvider>
      </ToolbarSlotProvider>
      <StatisticsBar rows={rows} hidden={activeView.type === "dashboard"} />
      <RecordDrawer
        row={openRow}
        properties={data.properties}
        editable={canEdit}
        mutations={mutations}
        ctx={ctx}
        onClose={() => setOpenRowId(null)}
      />
    </div>
  );
}
