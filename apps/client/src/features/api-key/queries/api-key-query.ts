import {
  useMutation,
  useQuery,
  useQueryClient,
  UseQueryResult,
} from "@tanstack/react-query";
import {
  createApiKey,
  getApiKeys,
  revokeApiKey,
} from "@/features/api-key/services/api-key-service.ts";
import type {
  IApiKey,
  ICreateApiKey,
  ICreatedApiKey,
} from "@/features/api-key/types/api-key.types.ts";

const API_KEYS_KEY = ["api-keys"];

export function useApiKeysQuery(): UseQueryResult<IApiKey[], Error> {
  return useQuery({
    queryKey: API_KEYS_KEY,
    queryFn: getApiKeys,
  });
}

export function useCreateApiKeyMutation() {
  const queryClient = useQueryClient();
  return useMutation<ICreatedApiKey, Error, ICreateApiKey>({
    mutationFn: createApiKey,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: API_KEYS_KEY }),
  });
}

export function useRevokeApiKeyMutation() {
  const queryClient = useQueryClient();
  return useMutation<void, Error, string>({
    mutationFn: revokeApiKey,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: API_KEYS_KEY }),
  });
}
