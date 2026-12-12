import { useParams } from "react-router-dom";
import { Container, Stack, Text, Title } from "@mantine/core";
import { IconTable } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { BasePageView } from "@/features/bases/components/base-view";
import { BaseTableSkeleton } from "@/features/bases/components/base-table-skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { usePageQuery } from "@/features/page/queries/page-query";
import { getPageTitle } from "@/features/page/page.utils";

export default function BasePage() {
  const { pageId } = useParams<{ pageId: string }>();
  const { t } = useTranslation();
  const { data: page, isLoading, isError } = usePageQuery({ pageId });

  if (!pageId) {
    return (
      <Stack align="center" p="xl">
        <Text c="dimmed">{t("No base ID provided")}</Text>
      </Stack>
    );
  }

  if (isLoading) return <BaseTableSkeleton />;

  if (isError || !page?.isBase) {
    return <EmptyState icon={IconTable} title={t("Failed to load base")} />;
  }

  const title = (
    <Title order={3} mb="xs">
      {page.icon ? `${page.icon} ` : ""}
      {getPageTitle(page.title, true, t)}
    </Title>
  );

  return (
    <Container
      fluid
      p="md"
      style={{
        height:
          "calc(100vh - 60px - var(--announcement-banners-height, 0px))",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <BasePageView
        page={page}
        editable={page.permissions?.canEdit ?? false}
        titleSlot={title}
        loadingTitleSlot={title}
      />
    </Container>
  );
}
