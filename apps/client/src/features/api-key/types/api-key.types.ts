export type ApiKeyScope = "read" | "write";

export interface IApiKey {
  id: string;
  name: string;
  scopes: string[];
  createdAt: string;
  expiresAt: string | null;
  lastUsedAt: string | null;
  creator: { id: string; name: string; email: string } | null;
}

export interface ICreateApiKey {
  name: string;
  scope: ApiKeyScope;
  expiresInDays: number;
}

export interface ICreatedApiKey {
  id: string;
  name: string;
  scopes: string[];
  createdAt: string;
  expiresAt: string | null;
  /** The key itself. Returned once, never stored. */
  token: string;
}
