import api from "@/lib/api-client";
import type {
  IApiKey,
  ICreateApiKey,
  ICreatedApiKey,
} from "@/features/api-key/types/api-key.types.ts";

export async function getApiKeys(): Promise<IApiKey[]> {
  const req = await api.post<any>("/api-keys");
  return req.data?.items ?? [];
}

export async function createApiKey(
  data: ICreateApiKey,
): Promise<ICreatedApiKey> {
  const req = await api.post<any>("/api-keys/create", data);
  return req.data;
}

export async function revokeApiKey(apiKeyId: string): Promise<void> {
  await api.post("/api-keys/revoke", { apiKeyId });
}
