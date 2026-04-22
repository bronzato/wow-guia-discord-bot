import type { ConnectedRealmIndexResponse, ConnectedRealmResponse } from "../types/blizzard.js";
import type { BlizzardClient } from "./http.js";

const HREF_ID = /connected-realm\/(\d+)/;

/** Extrai id numérico do href do índice */
function idFromHref(href: string): number | null {
  const m = href.match(HREF_ID);
  return m ? parseInt(m[1], 10) : null;
}

/**
 * Para cada slug, encontra o connected realm id a percorrer o índice em lotes.
 * Para cedo quando todos os slugs forem resolvidos.
 */
export async function resolveSlugsToConnectedRealmIds(
  blizzard: BlizzardClient,
  slugs: string[]
): Promise<Map<string, number>> {
  const need = new Set(slugs.map((s) => s.toLowerCase()));
  const found = new Map<string, number>();

  const index = await blizzard.getJson<ConnectedRealmIndexResponse>(
    "/data/wow/connected-realm/index"
  );
  const ids: number[] = [];
  for (const c of index.connected_realms) {
    const id = idFromHref(c.href);
    if (id != null) ids.push(id);
  }

  const batch = 20;
  for (let i = 0; i < ids.length && need.size > 0; i += batch) {
    const chunk = ids.slice(i, i + batch);
    const results = await Promise.all(
      chunk.map((id) =>
        blizzard
          .getJson<ConnectedRealmResponse>(`/data/wow/connected-realm/${id}`)
          .catch((): null => null)
      )
    );

    for (const data of results) {
      if (!data?.realms) continue;
      for (const r of data.realms) {
        const slug = r.slug.toLowerCase();
        if (need.has(slug) && !found.has(slug)) {
          found.set(slug, data.id);
          need.delete(slug);
        }
      }
    }
  }

  if (need.size > 0) {
    throw new Error(
      `Não foi possível resolver o(s) reino(s): ${[...need].join(", ")}. Confirme os slugs (ex. azralon) e a região WOW_API_REGION/WOW_NAMESPACE.`
    );
  }
  return found;
}

export async function fetchConnectedRealm(
  blizzard: BlizzardClient,
  connectedRealmId: number
): Promise<ConnectedRealmResponse> {
  return blizzard.getJson<ConnectedRealmResponse>(`/data/wow/connected-realm/${connectedRealmId}`);
}

/** Nome a mostrar: primeiro reino do grupo ou o que corresponde ao slug. */
export function displayNameForSlug(data: ConnectedRealmResponse, slug: string): string {
  const s = slug.toLowerCase();
  const match = data.realms.find((r) => r.slug.toLowerCase() === s);
  return (match?.name ?? data.realms[0]?.name) ?? `Connected realm #${data.id}`;
}
