import { config as loadEnv } from "dotenv";

loadEnv();

function requireEnv(name: string): string {
  const v = process.env[name];
  if (v == null || v === "") {
    throw new Error(`Variável de ambiente obrigatória em falta: ${name}`);
  }
  return v;
}

const MS_PER_MIN = 60_000;

export type AppConfig = {
  discordToken: string;
  /** Opcional: ID do servidor (Copiar ID no nome do servidor). Força obter o canal via guild. */
  discordGuildId: string | undefined;
  discordChannelId: string;
  blizzardClientId: string;
  blizzardClientSecret: string;
  /** Região da API (ex.: us — reinos BR/LA usam o cluster US) */
  wowApiRegion: string;
  /** Namespace dinâmico, ex.: dynamic-us */
  wowNamespace: string;
  locale: string;
  /** Slugs de reino em minúsculas, ex. azralon,gallywix */
  realmSlugs: string[];
  pollIntervalMs: number;
  stateFilePath: string;
};

function parseSlugs(raw: string): string[] {
  return raw
    .split(/[,;]\s*|\s+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export function loadConfig(): AppConfig {
  const wowApiRegion = (process.env.WOW_API_REGION ?? "us").toLowerCase();
  const customNs = process.env.WOW_NAMESPACE?.trim();
  const wowNamespace = customNs && customNs.length > 0 ? customNs : `dynamic-${wowApiRegion}`;

  const realmSource = requireEnv("REALM_SLUGS");
  const realmSlugs = parseSlugs(realmSource);
  if (realmSlugs.length === 0) {
    throw new Error("REALM_SLUGS deve conter pelo menos um slug (ex.: azralon,gallywix)");
  }

  const pollRaw = process.env.POLL_INTERVAL_MS;
  const pollIntervalMs = pollRaw
    ? Math.max(10_000, parseInt(pollRaw, 10) || 120_000)
    : 2 * MS_PER_MIN;

  const guildRaw = process.env.DISCORD_GUILD_ID?.trim();
  return {
    discordToken: requireEnv("DISCORD_TOKEN"),
    discordGuildId: guildRaw && guildRaw.length > 0 ? guildRaw : undefined,
    discordChannelId: requireEnv("DISCORD_CHANNEL_ID"),
    blizzardClientId: requireEnv("BLIZZARD_CLIENT_ID"),
    blizzardClientSecret: requireEnv("BLIZZARD_CLIENT_SECRET"),
    wowApiRegion,
    wowNamespace,
    locale: process.env.WOW_LOCALE?.trim() || "en_US",
    realmSlugs,
    pollIntervalMs,
    stateFilePath: process.env.STATE_FILE_PATH?.trim() || "data/realm-state.json",
  };
}

export function getBlizzardApiBase(region: string): string {
  return `https://${region.toLowerCase()}.api.blizzard.com`;
}
