import {
  Group,
  Center,
  Text,
} from "@mantine/core";
import { Spotlight } from "@mantine/spotlight";
import { Link } from "react-router-dom";
import { buildPageUrl } from "@/features/page/page.utils";
import { Tag } from "@/components/ui/tag";
import { getPageIcon } from "@/lib";
import { IPageSearch } from "@/features/search/types/search.types";
import DOMPurify from "dompurify";
import { useTranslation } from "react-i18next";
import { timeAgo } from "@/lib/time.ts";

interface SearchResultItemProps {
  result: IPageSearch;
  showSpace?: boolean;
}

// Spotlight hardcodes tabIndex={-1} after spreading props; a ref wins and
// React never writes -1 back because the prop value never changes
const makeActionTabbable = (el: HTMLElement | null) => {
  if (el) {
    el.tabIndex = 0;
  }
};

export function SearchResultItem({
  result: pageResult,
  showSpace,
}: SearchResultItemProps) {
  const { t } = useTranslation();

  return (
    <Spotlight.Action
      component={Link}
      ref={makeActionTabbable}
      //@ts-ignore
      to={buildPageUrl(
        pageResult.space.slug,
        pageResult.slugId,
        pageResult.title,
        undefined,
        pageResult.matchedText,
        pageResult.wholeWord
      )}
      style={{ userSelect: "none" }}
    >
      <Group wrap="nowrap" w="100%">
        <Center>{getPageIcon(pageResult?.icon)}</Center>

        <div style={{ flex: 1, minWidth: 0 }}>
          <Group justify="space-between" wrap="nowrap" gap="xs">
            <Text truncate>{pageResult.title || t("Untitled")}</Text>
            <Text size="xs" c="dimmed" style={{ flexShrink: 0 }}>
              {timeAgo(pageResult.updatedAt)}
            </Text>
          </Group>

          {showSpace && pageResult.space && (
            <Group justify="space-between" gap="xs">
              <Tag>{pageResult.space.name}</Tag>
              {pageResult.space.archivedAt && <Tag>{t("Archived")}</Tag>}
            </Group>
          )}

          {pageResult?.highlight && (
            <Text
              opacity={0.6}
              size="xs"
              dangerouslySetInnerHTML={{
                __html: DOMPurify.sanitize(pageResult.highlight, {
                  ALLOWED_TAGS: ["mark", "em", "strong", "b"],
                  ALLOWED_ATTR: [],
                }),
              }}
            />
          )}
        </div>
      </Group>
    </Spotlight.Action>
  );
}
