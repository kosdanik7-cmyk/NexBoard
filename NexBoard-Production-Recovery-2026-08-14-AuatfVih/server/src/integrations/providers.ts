import { ApiError } from "../utilities/errors.js";

export type IntegrationProvider = "google_drive" | "clickup" | "email" | "ai" | "transcription";

export interface OAuthProviderAdapter {
  authorizationUrl(state: string, redirectUri: string): Promise<string>;
  exchangeCode(code: string, redirectUri: string): Promise<{ accessToken: string; refreshToken?: string; expiresAt?: Date; scopes: string[] }>;
  refresh(refreshToken: string): Promise<{ accessToken: string; refreshToken?: string; expiresAt?: Date }>;
}

export interface AiProviderAdapter {
  complete(input: { model?: string; system?: string; prompt: string; maxTokens: number }): Promise<{ text: string; inputTokens: number; outputTokens: number; model: string }>;
}

export interface EmailProviderAdapter {
  send(input: { to: string; template: string; variables: Record<string, string>; idempotencyKey: string }): Promise<{ messageId: string }>;
}

export function unavailableProvider(name: IntegrationProvider): never {
  throw new ApiError(503, "PROVIDER_NOT_CONFIGURED", `${name} is not configured for this environment.`);
}
