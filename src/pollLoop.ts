import type { SendableChannels } from "discord.js";
import {
  displayNameForSlug,
  fetchConnectedRealm,
  resolveSlugsToConnectedRealmIds,
} from "./blizzard/resolveRealms.js";
import type { BlizzardClient } from "./blizzard/http.js";
import { getOrInitRealmEntry, saveState, type StateFile } from "./state/store.js";
import { sendRealmBackOnline } from "./notify.js";
import type { AppConfig } from "./config.js";
import type { ConnectedRealmStatusType } from "./types/blizzard.js";

function isStatusType(x: string | undefined): x is ConnectedRealmStatusType {
  return x === "UP" || x === "DOWN";
}

export async function ensureRealmIds(
  blizzard: BlizzardClient,
  config: AppConfig,
  state: StateFile
): Promise<void> {
  const missing: string[] = [];
  for (const slug of config.realmSlugs) {
    const e = getOrInitRealmEntry(state, slug);
    if (!e.connectedRealmId) missing.push(slug);
  }
  if (missing.length === 0) return;

  const map = await resolveSlugsToConnectedRealmIds(blizzard, missing);
  for (const slug of missing) {
    const id = map.get(slug);
    if (id != null) {
      getOrInitRealmEntry(state, slug).connectedRealmId = id;
    }
  }
}

/**
 * Uma iteração: obtém status, compara, notifica se !=UP -> UP, grava estado.
 * Em falha de API, não actualiza o estado.
 */
export async function runPollIteration(
  blizzard: BlizzardClient,
  config: AppConfig,
  state: StateFile,
  channel: SendableChannels
): Promise<void> {
  for (const slug of config.realmSlugs) {
    const entry = getOrInitRealmEntry(state, slug);
    if (!entry.connectedRealmId) {
      console.error(`[poll] reino ${slug} sem connectedRealmId — reexecutar resolução`);
      continue;
    }

    let data: Awaited<ReturnType<typeof fetchConnectedRealm>>;
    try {
      data = await fetchConnectedRealm(blizzard, entry.connectedRealmId);
    } catch (e) {
      console.error(`[poll] falha a obter reino ${slug}:`, e);
      continue;
    }

    const st = data.status?.type;
    if (!isStatusType(st)) {
      console.error(`[poll] status inesperado para ${slug}:`, data.status);
      continue;
    }

    const displayName = displayNameForSlug(data, slug);
    const previous = entry.lastStatusType;

    if (previous !== undefined && previous !== "UP" && st === "UP") {
      await sendRealmBackOnline(channel, displayName, slug, previous, st);
    }

    entry.lastStatusType = st;
  }
  await saveState(config.stateFilePath, state);
}
