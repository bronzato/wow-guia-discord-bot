import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { ConnectedRealmStatusType } from "../types/blizzard.js";

const VERSION = 1;

export type RealmPersistentState = {
  connectedRealmId: number;
  /** Ausente = ainda não gravámos nenhum poll bem-sucedido (primeira execução) */
  lastStatusType?: ConnectedRealmStatusType;
};

export type StateFile = {
  version: number;
  bySlug: Record<string, RealmPersistentState>;
};

export function emptyState(): StateFile {
  return { version: VERSION, bySlug: {} };
}

export async function loadState(filePath: string): Promise<StateFile> {
  try {
    const raw = await readFile(filePath, "utf-8");
    const parsed = JSON.parse(raw) as StateFile;
    if (parsed?.version !== VERSION || typeof parsed.bySlug !== "object" || !parsed.bySlug) {
      return emptyState();
    }
    return parsed;
  } catch (e) {
    const err = e as NodeJS.ErrnoException;
    if (err.code === "ENOENT") return emptyState();
    throw e;
  }
}

export async function saveState(filePath: string, state: StateFile): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  const data = JSON.stringify(state, null, 2);
  await writeFile(filePath, data, "utf-8");
}

export function getOrInitRealmEntry(
  state: StateFile,
  slug: string
): RealmPersistentState {
  if (!state.bySlug[slug]) {
    state.bySlug[slug] = { connectedRealmId: 0 };
  }
  return state.bySlug[slug]!;
}
