import { getBlizzardApiBase, type AppConfig } from "../config.js";

const TOKEN_URL = "https://oauth.battle.net/token";
const NS_PARAM = (namespace: string) => `namespace=${encodeURIComponent(namespace)}`;
const LOCALE_PARAM = (locale: string) => `locale=${encodeURIComponent(locale)}`;

type TokenState = { accessToken: string; expiresAtMs: number } | null;

let tokenState: TokenState = null;

async function fetchWithBackoff(
  url: string,
  init: RequestInit,
  label: string
): Promise<Response> {
  let attempt = 0;
  const max = 4;
  for (;;) {
    const res = await fetch(url, init);
    if (res.status !== 429) return res;
    if (++attempt > max) {
      throw new Error(`${label}: HTTP 429 (rate limit) após ${max} retentativas`);
    }
    const retry = res.headers.get("Retry-After");
    const waitSec = retry ? parseInt(retry, 10) : 2 ** attempt;
    const sec = Number.isFinite(waitSec) && waitSec > 0 ? waitSec : 2 ** attempt;
    await new Promise((r) => setTimeout(r, Math.min(sec * 1000, 120_000)));
  }
}

export async function getClientCredentialsToken(config: {
  blizzardClientId: string;
  blizzardClientSecret: string;
}): Promise<string> {
  const now = Date.now();
  if (tokenState && now < tokenState.expiresAtMs - 60_000) {
    return tokenState.accessToken;
  }

  const body = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: config.blizzardClientId,
    client_secret: config.blizzardClientSecret,
  });

  const res = await fetchWithBackoff(
    TOKEN_URL,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    },
    "Blizzard token"
  );

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Falha ao obter token Blizzard: ${res.status} ${text.slice(0, 200)}`);
  }

  const data = (await res.json()) as { access_token: string; expires_in: number };
  const expiresIn = data.expires_in ?? 24 * 3600;
  tokenState = {
    accessToken: data.access_token,
    expiresAtMs: now + expiresIn * 1000,
  };
  return tokenState.accessToken;
}

export class BlizzardClient {
  constructor(
    private readonly config: AppConfig,
    private readonly apiBase: string
  ) {}

  private querySuffix(): string {
    return `${NS_PARAM(this.config.wowNamespace)}&${LOCALE_PARAM(this.config.locale)}`;
  }

  async getJson<T>(pathWithLeadingSlash: string): Promise<T> {
    const path =
      pathWithLeadingSlash + (pathWithLeadingSlash.includes("?") ? "&" : "?") + this.querySuffix();
    const url = this.apiBase + path;
    const token = await getClientCredentialsToken(this.config);
    const res = await fetchWithBackoff(
      url,
      { headers: { Authorization: `Bearer ${token}` } },
      `Blizzard ${pathWithLeadingSlash}`
    );

    if (!res.ok) {
      if (res.status === 401) tokenState = null;
      const text = await res.text();
      throw new Error(`Blizzard API ${res.status} ${pathWithLeadingSlash}: ${text.slice(0, 300)}`);
    }
    return res.json() as Promise<T>;
  }
}

export function makeBlizzardClient(config: AppConfig): BlizzardClient {
  return new BlizzardClient(config, getBlizzardApiBase(config.wowApiRegion));
}
