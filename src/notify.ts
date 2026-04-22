import { EmbedBuilder, type SendableChannels } from "discord.js";
import type { ConnectedRealmStatusType } from "./types/blizzard.js";

const STATUS_URL = "https://status.blizzard.com/";

export function buildStatusEmbed(
  displayName: string,
  realmSlug: string,
  from: ConnectedRealmStatusType,
  to: ConnectedRealmStatusType
): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(0x00ff88)
    .setTitle("Reino de WoW de volta a online")
    .setDescription(
      `**${displayName}** \`(${realmSlug})\` passou de **${from}** → **${to}**.\n\n` +
        `Status da Blizzard: [status.blizzard.com](${STATUS_URL})`
    )
    .setTimestamp(new Date());
}

export async function sendRealmBackOnline(
  channel: SendableChannels,
  displayName: string,
  realmSlug: string,
  from: ConnectedRealmStatusType,
  to: ConnectedRealmStatusType
): Promise<void> {
  const embed = buildStatusEmbed(displayName, realmSlug, from, to);
  await channel.send({ embeds: [embed] });
}
