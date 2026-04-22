import { Client, GatewayIntentBits, type SendableChannels } from "discord.js";
import { loadConfig } from "./config.js";
import { makeBlizzardClient } from "./blizzard/http.js";
import { loadState, saveState } from "./state/store.js";
import { ensureRealmIds, runPollIteration } from "./pollLoop.js";

function logDiscoveredGuilds(client: Client): void {
  const guilds = [...client.guilds.cache.values()];
  if (guilds.length === 0) {
    console.warn(
      "Aviso: o bot ainda não está em nenhum servidor. Cria a URL de convite (OAuth2) e adiciona o bot a um Discord."
    );
    return;
  }
  console.log(
    "Servidores onde o bot está:",
    guilds.map((g) => `${g.name} (id: ${g.id})`).join(" · ")
  );
}

function describeDiscordApiError(
  e: { code?: number; message?: string },
  config: { discordChannelId: string; discordGuildId: string | undefined }
): void {
  if (e.code === 50001) {
    console.error(
      `Erro 50001 (Missing Access) ao abrir o canal \`${config.discordChannelId}\`.\n` +
        (config.discordGuildId
          ? `Estás a usar DISCORD_GUILD_ID=\`${config.discordGuildId}\` — o canal TEM de pertencer a esse servidor.\n`
          : "Se tiveres dúvida, define DISCORD_GUILD_ID (ID do servidor) no .env e confirma que o id do canal é desse mesmo servidor.\n") +
        "Vê a lista «Servidores onde o bot está» em cima: o teu guild tem de aparecer aí.\n" +
        "1) ID no .env = **canal de texto** ou **anúncios** (direito no #canal > Copiar identificador do canal), " +
        "não o id do servidor, DM, nem tópico (usa o # principal).\n" +
        "2) O bot tem de ter sido convidado a **esse** servidor. Se o nome não aparece na lista, gera a URL OAuth2 (scope: bot) e adiciona-o.\n" +
        "3) Canal/categoria privados: dá ao **@bot** *Ver canal* e *Enviar mensagens* (ou ajusta a categoria).\n"
    );
    return;
  }
  if (e.code === 10003) {
    console.error(
      "Erro 10003 (canal desconhecido) — DISCORD_CHANNEL_ID inexistente neste contexto, ou o canal não pertence ao DISCORD_GUILD_ID."
    );
    return;
  }
  if (e.code === 10004) {
    console.error(
      "Erro 10004 (servidor desconhecido) — DISCORD_GUILD_ID errado, ou o bot ainda não foi adicionado a esse Discord."
    );
    return;
  }
}

async function resolvePostableChannel(
  client: Client,
  config: {
    discordChannelId: string;
    discordGuildId: string | undefined;
  }
): Promise<SendableChannels> {
  const id = config.discordChannelId;
  if (config.discordGuildId) {
    const guild = await client.guilds.fetch(config.discordGuildId);
    return (await guild.channels.fetch(id)) as SendableChannels;
  }
  return (await client.channels.fetch(id)) as SendableChannels;
}

async function run(): Promise<void> {
  const config = loadConfig();
  const blizzard = makeBlizzardClient(config);
  const state = await loadState(config.stateFilePath);

  const client = new Client({
    intents: [GatewayIntentBits.Guilds],
  });

  client.once("clientReady", async (c) => {
    console.log(`Discord ligado como ${c.user.tag}`);
    logDiscoveredGuilds(c);

    let ch: SendableChannels;
    try {
      ch = await resolvePostableChannel(client, config);
    } catch (e: unknown) {
      const err = e as { code?: number; message?: string };
      if (err.code === 50001 || err.code === 10003 || err.code === 10004) {
        describeDiscordApiError(err, config);
        process.exit(1);
        return;
      }
      throw e;
    }

    if (!ch.isSendable()) {
      console.error(
        `O canal \`${config.discordChannelId}\` não é um canal no qual o bot possa enviar mensagens (tipo de canal ou permissões). ` +
          "Usa #texto ou #anúncios com permissão de Enviar mensagens."
      );
      process.exit(1);
      return;
    }

    try {
      await ensureRealmIds(blizzard, config, state);
      await saveState(config.stateFilePath, state);
      console.log("Reinos resolvidos na API:", config.realmSlugs.join(", "));
    } catch (e) {
      console.error("Falha ao resolver reinos (Blizzard):", e);
      process.exit(1);
    }

    const tick = async () => {
      try {
        await runPollIteration(blizzard, config, state, ch);
      } catch (e) {
        console.error("[poll] erro inesperado:", e);
      }
    };

    await tick();
    setInterval(tick, config.pollIntervalMs);
    console.log(`Polling a cada ${config.pollIntervalMs} ms`);
  });

  await client.login(config.discordToken);
}

void run().catch((e) => {
  console.error(e);
  process.exit(1);
});
