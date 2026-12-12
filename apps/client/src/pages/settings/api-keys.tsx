import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Code,
  CopyButton,
  Group,
  Modal,
  SegmentedControl,
  Select,
  Stack,
  Table,
  Text,
  TextInput,
  Tooltip,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  IconCheck,
  IconCopy,
  IconInfoCircle,
  IconKey,
  IconPlus,
  IconTrash,
} from "@tabler/icons-react";
import SettingsTitle from "@/components/settings/settings-title.tsx";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import { EmptyState } from "@/components/ui/empty-state.tsx";
import useUserRole from "@/hooks/use-user-role.tsx";
import { formatLocalized, useDateFnsLocale } from "@/lib/date-locale.ts";
import {
  useApiKeysQuery,
  useCreateApiKeyMutation,
  useRevokeApiKeyMutation,
} from "@/features/api-key/queries/api-key-query.ts";
import type {
  ApiKeyScope,
  IApiKey,
  ICreatedApiKey,
} from "@/features/api-key/types/api-key.types.ts";

const EXPIRY_OPTIONS = ["30", "90", "365"] as const;

export default function ApiKeys() {
  const { t } = useTranslation();
  const locale = useDateFnsLocale();
  const { isAdmin } = useUserRole();
  const { data: apiKeys, isLoading } = useApiKeysQuery();
  const createKey = useCreateApiKeyMutation();
  const revokeKey = useRevokeApiKeyMutation();

  const [createOpened, setCreateOpened] = useState(false);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [scope, setScope] = useState<ApiKeyScope>("read");
  const [expiresInDays, setExpiresInDays] = useState<string>("90");
  const [created, setCreated] = useState<ICreatedApiKey | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<IApiKey | null>(null);

  const formatDate = (value: string | null) =>
    value ? formatLocalized(value, "MMM d, yyyy", "PP", locale) : t("Never");

  const openCreate = () => {
    setName("");
    setNameError(null);
    setScope("read");
    setExpiresInDays("90");
    setCreateOpened(true);
  };

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError(t("Enter a descriptive token name"));
      return;
    }
    try {
      const key = await createKey.mutateAsync({
        name: trimmed,
        scope,
        expiresInDays: Number(expiresInDays),
      });
      setCreateOpened(false);
      setCreated(key);
    } catch {
      notifications.show({
        color: "red",
        message: t("Failed to create API key"),
      });
    }
  };

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    try {
      await revokeKey.mutateAsync(revokeTarget.id);
      setRevokeTarget(null);
      notifications.show({ message: t("Revoked successfully") });
    } catch {
      notifications.show({
        color: "red",
        message: t("Failed to revoke API key"),
      });
    }
  };

  return (
    <>
      <DocumentTitle title={t("API keys")} />
      <SettingsTitle title={t("API keys")} />

      <Group justify="space-between" align="flex-start" mb="md" wrap="nowrap">
        <Alert
          variant="light"
          color="blue"
          icon={<IconInfoCircle />}
          style={{ flex: 1 }}
        >
          {t(
            "API keys act with the permissions of the user who created them",
          )}
          {isAdmin && (
            <Text size="sm" mt={4}>
              {t("Manage API keys for all users in the workspace")}
            </Text>
          )}
        </Alert>
        <Button leftSection={<IconPlus size={16} />} onClick={openCreate}>
          {t("Create API key")}
        </Button>
      </Group>

      {!isLoading && apiKeys?.length === 0 ? (
        <EmptyState icon={IconKey} title={t("No API keys found")} />
      ) : (
        <Table.ScrollContainer minWidth={640}>
          <Table>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t("Name")}</Table.Th>
                <Table.Th>{t("Scope")}</Table.Th>
                {isAdmin && <Table.Th>{t("Created by")}</Table.Th>}
                <Table.Th>{t("Created at")}</Table.Th>
                <Table.Th>{t("Last used")}</Table.Th>
                <Table.Th>{t("Expires")}</Table.Th>
                <Table.Th aria-label={t("Action")} />
              </Table.Tr>
            </Table.Thead>

            <Table.Tbody>
              {apiKeys?.map((apiKey) => {
                const expired =
                  !!apiKey.expiresAt &&
                  new Date(apiKey.expiresAt).getTime() <= Date.now();
                return (
                  <Table.Tr key={apiKey.id}>
                    <Table.Td>
                      <Text size="sm" fw={500}>
                        {apiKey.name}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Badge
                        variant="light"
                        color={apiKey.scopes.includes("write") ? "orange" : "gray"}
                      >
                        {apiKey.scopes.includes("write")
                          ? t("Read and write")
                          : t("Read-only")}
                      </Badge>
                    </Table.Td>
                    {isAdmin && (
                      <Table.Td>
                        <Text size="sm">{apiKey.creator?.name ?? "—"}</Text>
                      </Table.Td>
                    )}
                    <Table.Td>
                      <Text size="sm">{formatDate(apiKey.createdAt)}</Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm">{formatDate(apiKey.lastUsedAt)}</Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm" c={expired ? "red" : undefined}>
                        {formatDate(apiKey.expiresAt)}
                        {expired && ` (${t("Expired")})`}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Tooltip label={t("Revoke")} openDelay={250} withArrow>
                        <ActionIcon
                          variant="subtle"
                          color="red"
                          aria-label={t("Revoke")}
                          onClick={() => setRevokeTarget(apiKey)}
                        >
                          <IconTrash size={16} />
                        </ActionIcon>
                      </Tooltip>
                    </Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}

      <Modal
        opened={createOpened}
        onClose={() => setCreateOpened(false)}
        title={t("Create API key")}
        size="md"
      >
        <Stack gap="sm">
          <TextInput
            label={t("Name")}
            placeholder={t("Enter a descriptive token name")}
            value={name}
            onChange={(event) => {
              setName(event.currentTarget.value);
              setNameError(null);
            }}
            error={nameError}
            maxLength={100}
            data-autofocus
          />

          <div>
            <Text size="sm" fw={500} mb={4}>
              {t("Scope")}
            </Text>
            <SegmentedControl
              fullWidth
              value={scope}
              onChange={(value) => setScope(value as ApiKeyScope)}
              data={[
                { label: t("Read-only"), value: "read" },
                { label: t("Read and write"), value: "write" },
              ]}
            />
            <Text size="xs" c="dimmed" mt={4}>
              {scope === "read"
                ? t("Read-only keys can read pages but cannot change anything.")
                : t(
                    "Read and write keys can create and change pages, with your permissions.",
                  )}
            </Text>
          </div>

          <Select
            label={t("Expiration")}
            value={expiresInDays}
            onChange={(value) => value && setExpiresInDays(value)}
            allowDeselect={false}
            data={EXPIRY_OPTIONS.map((days) => ({
              value: days,
              label: days === "365" ? t("1 year") : t("{{days}} days", { days }),
            }))}
          />

          <Group justify="flex-end" mt="sm">
            <Button variant="default" onClick={() => setCreateOpened(false)}>
              {t("Cancel")}
            </Button>
            <Button loading={createKey.isPending} onClick={handleCreate}>
              {t("Create")}
            </Button>
          </Group>
        </Stack>
      </Modal>

      <Modal
        opened={!!created}
        onClose={() => setCreated(null)}
        title={t("API key")}
        size="md"
      >
        {created && (
          <Stack gap="sm">
            <Alert variant="light" color="yellow" icon={<IconInfoCircle />}>
              {t("Copy this key now. It is shown only once.")}
            </Alert>
            <Code
              block
              style={{ wordBreak: "break-all", whiteSpace: "pre-wrap" }}
            >
              {created.token}
            </Code>
            <Text size="sm" c="dimmed">
              {t("Use it as a bearer token: Authorization: Bearer <key>")}
            </Text>
            <Group justify="flex-end">
              <CopyButton value={created.token}>
                {({ copied, copy }) => (
                  <Button
                    variant="default"
                    leftSection={
                      copied ? <IconCheck size={16} /> : <IconCopy size={16} />
                    }
                    onClick={copy}
                  >
                    {copied ? t("Copied") : t("Copy")}
                  </Button>
                )}
              </CopyButton>
              <Button onClick={() => setCreated(null)}>{t("Confirm")}</Button>
            </Group>
          </Stack>
        )}
      </Modal>

      <Modal
        opened={!!revokeTarget}
        onClose={() => setRevokeTarget(null)}
        title={t("Revoke")}
        size="md"
      >
        <Stack gap="sm">
          <Text size="sm">
            {t(
              "This action cannot be undone. Any applications using this API key will stop working.",
            )}
          </Text>
          {revokeTarget && (
            <Text size="sm" fw={500}>
              {revokeTarget.name}
            </Text>
          )}
          <Group justify="flex-end" mt="sm">
            <Button variant="default" onClick={() => setRevokeTarget(null)}>
              {t("Cancel")}
            </Button>
            <Button
              color="red"
              loading={revokeKey.isPending}
              onClick={handleRevoke}
            >
              {t("Revoke")}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  );
}
