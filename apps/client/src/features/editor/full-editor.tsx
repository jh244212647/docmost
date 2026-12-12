import { EditorSpaceContext } from "@/features/editor/components/recently-updated/editor-space-context";
import classes from "@/features/editor/styles/editor.module.css";
import React, { useEffect, useMemo } from "react";
import { TitleEditor } from "@/features/editor/title-editor";
import PageEditor from "@/features/editor/page-editor";
import { useImageLinkNavigation } from "./components/image/use-image-link-navigation";
import {
  ActionIcon,
  Container,
  Divider,
  Group,
  Popover,
  Stack,
  Text,
  Tooltip,
  UnstyledButton,
} from "@mantine/core";
import { IconInfoCircle } from "@tabler/icons-react";
import { useAtom, useSetAtom } from "jotai";
import { userAtom } from "@/features/user/atoms/current-user-atom.ts";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import { UserProfilePopover } from "@/features/user/components/user-profile-popover";
import { usePageEditMode } from "@/features/user/hooks/use-page-edit-mode";
import { useTranslation } from "react-i18next";
import {
  IContributor,
  PageDensity,
  PageFontSize,
  PageTitleAlign,
  PageWidth,
} from "@/features/page/types/page.types.ts";
import { usePageViewSettings } from "@/features/page/hooks/use-page-view.ts";
import { PageSummary } from "@/features/editor/components/page-summary.tsx";
import { PageEditMode } from "@/features/user/types/user.types.ts";
import { useAsideTriggerProps } from "@/hooks/use-toggle-aside.tsx";
import { DeletedPageBanner } from "@/features/page/trash/components/deleted-page-banner.tsx";
import SpaceArchivedNotice from "@/features/space/components/space-archived-notice.tsx";
import { useGetSpaceBySlugQuery } from "@/features/space/queries/space-query.ts";
import clsx from "clsx";
import { currentPageEditModeAtom } from "@/features/editor/atoms/editor-atoms.ts";
import { EmptyPageGetStarted } from "@/features/editor/components/empty-page/empty-page-get-started";
import { AddCoverButton } from "@/features/page-cover/components/add-cover-button.tsx";
import { useTimeAgo } from "@/hooks/use-time-ago.tsx";
import { isToday, isYesterday } from "date-fns";

const MemoizedTitleEditor = React.memo(TitleEditor);
const MemoizedPageEditor = React.memo(PageEditor);
const MemoizedDeletedPageBanner = React.memo(DeletedPageBanner);

type PageUser = {
  id: string;
  name: string;
  avatarUrl: string;
};

// Module-level flag: survives component unmount/remount on page navigation,
// reset only on full page reload (i.e. a new app session).
let defaultEditModeApplied = false;

export interface FullEditorProps {
  pageId: string;
  slugId: string;
  title: string;
  content: string;
  spaceId: string;
  spaceSlug: string;
  editable: boolean;
  creator?: PageUser;
  contributors?: IContributor[];
  canComment?: boolean;
  hasCover?: boolean;
  showToolbar: boolean;
  pageWidth?: PageWidth | null;
  pageDensity?: PageDensity | null;
  pageFontSize?: PageFontSize | null;
  titleAlign?: PageTitleAlign | null;
  updatedAt?: Date | string;
  description?: string | null;
}

export function FullEditor({
  pageId,
  title,
  slugId,
  content,
  spaceId,
  spaceSlug,
  editable,
  creator,
  contributors,
  canComment,
  hasCover,
  showToolbar,
  pageWidth,
  pageDensity,
  pageFontSize,
  titleAlign,
  updatedAt,
  description,
}: FullEditorProps) {
  const { t } = useTranslation();
  const handleImageLink = useImageLinkNavigation();
  const [user] = useAtom(userAtom);
  const { data: space } = useGetSpaceBySlugQuery(spaceSlug);
  const { widthMode, density, fontSize, titleAlign: resolvedTitleAlign } =
    usePageViewSettings({
      pageWidth,
      pageDensity,
      pageFontSize,
      titleAlign,
    });
  const setCurrentPageEditMode = useSetAtom(currentPageEditModeAtom);
  const userPageEditMode =
    user?.settings?.preferences?.pageEditMode ?? PageEditMode.Edit;
  const { editMode } = usePageEditMode();
  const isEditMode = editMode === PageEditMode.Edit;

  // A3 is a real paper size, so printing an A3 document should use A3 sheets.
  useEffect(() => {
    if (widthMode !== "a3") return;
    const style = document.createElement("style");
    style.dataset.docmostPageSize = "a3";
    style.textContent =
      "@media print { @page { size: A3 portrait; margin: 15mm; } }";
    document.head.appendChild(style);
    return () => style.remove();
  }, [widthMode]);

  // Apply the user's saved preference only once on initial load, not on every
  // page navigation — so the mode sticks across navigations within a session.
  useEffect(() => {
    if (user && !defaultEditModeApplied) {
      setCurrentPageEditMode(userPageEditMode as PageEditMode);
      defaultEditModeApplied = true;
    }
  }, [user, userPageEditMode, setCurrentPageEditMode]);

  return (
    <Container
      fluid={widthMode === "full" || widthMode === "a3"}
      size={
        widthMode === "default" ? 860 : widthMode === "wide" ? 1120 : undefined
      }
      className={clsx(
        classes.editor,
        widthMode === "a3" && classes.editorPaper,
        widthMode === "a3" && classes.editorA3,
        density === "compact" && classes.densityCompact,
        density === "relaxed" && classes.densityRelaxed,
        fontSize === "small" && classes.fontSmall,
        fontSize === "large" && classes.fontLarge,
      )}
      data-title-align={resolvedTitleAlign}
    >
      {showToolbar && !hasCover && (
        <div className={classes.toolbarSpacer} aria-hidden />
      )}
      {space && <SpaceArchivedNotice space={space} />}
      <MemoizedDeletedPageBanner slugId={slugId} />
      <div className={classes.titleArea}>
        {editable && !hasCover && (
          <div className={clsx("print-hide", classes.coverRow)}>
            {isEditMode && (
              <AddCoverButton slugId={slugId} className={classes.addCover} />
            )}
          </div>
        )}
        <MemoizedTitleEditor
          pageId={pageId}
          slugId={slugId}
          title={title}
          spaceSlug={spaceSlug}
          editable={editable}
        />
      </div>
      <PageSummary
        pageId={pageId}
        description={description}
        editable={editable && isEditMode}
      />
      <PageByline
        creator={creator}
        contributors={contributors}
        updatedAt={updatedAt}
      />
      <div
        className={clsx(classes.documentBody, classes.documentReveal)}
        onClick={handleImageLink}
      >
        <EditorSpaceContext.Provider value={spaceId}>
          <MemoizedPageEditor
            pageId={pageId}
            editable={editable}
            content={content}
            canComment={canComment}
          />
        </EditorSpaceContext.Provider>
      </div>
      <EmptyPageGetStarted pageId={pageId} editable={editable && isEditMode} />
    </Container>
  );
}

type PageBylineProps = {
  creator?: PageUser;
  contributors?: IContributor[];
  updatedAt?: Date | string;
};

// The line under the title: who wrote the page and when it last changed.
function PageByline({
  creator,
  contributors,
  updatedAt,
}: PageBylineProps) {
  const { t } = useTranslation();
  const detailsTriggerProps = useAsideTriggerProps("details");
  // re-renders once a minute, so "today" turns into "yesterday" on its own
  const updatedAgo = useTimeAgo(updatedAt);
  const edited = useMemo(() => {
    if (!updatedAt) return "";
    const date = new Date(updatedAt);
    if (isToday(date)) return t("Edited today");
    if (isYesterday(date)) return t("Edited yesterday");
    return t("Edited {{time}}", { time: updatedAgo });
  }, [updatedAt, updatedAgo, t]);

  const otherContributors = (contributors ?? []).filter(
    (c) => c.id !== creator?.id,
  );

  return (
    <Group
      gap={8}
      className={clsx("print-hide", classes.byline, classes.documentReveal)}
    >
      {creator && (
        <Popover position="bottom-start" shadow="md" width={280} withArrow>
          <Popover.Target>
            <UnstyledButton
              aria-label={t("Created by {{name}}", { name: creator.name })}
              className={classes.bylineAuthor}
            >
              <Group gap={6} wrap="nowrap">
                <CustomAvatar
                  avatarUrl={creator.avatarUrl}
                  name={creator.name}
                  size={20}
                />
                <Text size="xs" c="dimmed" truncate="end">
                  {creator.name}
                </Text>
              </Group>
            </UnstyledButton>
          </Popover.Target>
          <Popover.Dropdown>
            <Stack gap="xs">
              {/* kept inside this dropdown so a click on the card doesn't close it */}
              <UserProfilePopover userId={creator.id} withinPortal={false}>
                <UnstyledButton className={classes.bylinePerson}>
                  <Group gap="sm" wrap="nowrap">
                    <CustomAvatar
                      avatarUrl={creator.avatarUrl}
                      name={creator.name}
                      size={36}
                    />
                    <div>
                      <Text size="sm" fw={500}>
                        {creator.name}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {otherContributors.length === 0
                          ? t("Owner, no contributors")
                          : t("Owner")}
                      </Text>
                    </div>
                  </Group>
                </UnstyledButton>
              </UserProfilePopover>

              {otherContributors.length > 0 && (
                <>
                  <Divider />
                  <Text size="xs" fw={500} c="dimmed">
                    {t("Contributors")}
                  </Text>
                  <Stack gap={0}>
                    {otherContributors.map((contributor) => (
                      <UserProfilePopover
                        key={contributor.id}
                        userId={contributor.id}
                        withinPortal={false}
                      >
                        <UnstyledButton className={classes.bylinePerson}>
                          <Group gap="sm" wrap="nowrap">
                            <CustomAvatar
                              avatarUrl={contributor.avatarUrl}
                              name={contributor.name}
                              size={28}
                            />
                            <Text size="sm">{contributor.name}</Text>
                          </Group>
                        </UnstyledButton>
                      </UserProfilePopover>
                    ))}
                  </Stack>
                </>
              )}
            </Stack>
          </Popover.Dropdown>
        </Popover>
      )}
      {creator && edited && <span className={classes.bylineDivider} aria-hidden />}
      {edited && (
        <Text size="xs" c="dimmed">
          {edited}
        </Text>
      )}
      <Tooltip label={t("Details")} withArrow openDelay={250}>
        <ActionIcon
          variant="subtle"
          color="gray"
          aria-label={t("Details")}
          {...detailsTriggerProps}
        >
          <IconInfoCircle size={18} stroke={1.5} />
        </ActionIcon>
      </Tooltip>
    </Group>
  );
}
