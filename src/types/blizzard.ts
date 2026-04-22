/** Resposta parcial: índice de connected realms */
export type ConnectedRealmIndexResponse = {
  connected_realms: { href: string }[];
};

/** Reino no grupo connected-realm (API retail) */
export type ConnectedRealmEntry = {
  id: number;
  slug: string;
  name: string;
};

export type ConnectedRealmStatusType = "UP" | "DOWN";

/** Detalhe de connected realm */
export type ConnectedRealmResponse = {
  id: number;
  has_queue: boolean;
  status: {
    type: ConnectedRealmStatusType;
    name?: string;
  };
  realms: ConnectedRealmEntry[];
};
