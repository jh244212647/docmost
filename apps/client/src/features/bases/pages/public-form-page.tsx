import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Center, Loader, Text } from "@mantine/core";
import {
  getPublicForm,
  submitPublicForm,
} from "@/features/bases/services/base-service";
import FormBody from "@/features/bases/components/form-body";
import classes from "@/features/bases/styles/views.module.css";

/**
 * A shared form, for whoever opens its link. It shows the form and nothing
 * of the base behind it.
 */
export default function PublicFormPage() {
  const { t } = useTranslation();
  const { key } = useParams<{ key: string }>();

  const form = useQuery({
    queryKey: ["public-form", key],
    queryFn: () => getPublicForm(key!),
    enabled: !!key,
    retry: false,
  });

  if (form.isLoading) {
    return (
      <Center h="100vh">
        <Loader size="sm" />
      </Center>
    );
  }

  if (form.isError || !form.data) {
    return (
      <Center h="100vh">
        <Text size="sm" c="dimmed">
          {t("This form is not available.")}
        </Text>
      </Center>
    );
  }

  return (
    <div className={classes.publicForm}>
      <FormBody
        form={form.data}
        onSubmit={(cells) => submitPublicForm(key!, cells).then(() => undefined)}
      />
    </div>
  );
}
