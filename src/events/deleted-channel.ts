import { LockMoveChannelServer } from '../server'
import { BaseDiscordEvent } from '.'
import { Logger } from '@book000/node-utils'
import { DMChannel, NonThreadGuildBasedChannel } from 'discord.js'

/**
 * Saves the channel order when a channel is deleted
 */
export class DeletedChannelEvent extends BaseDiscordEvent<'channelDelete'> {
  readonly eventName = 'channelDelete'

  async execute(
    channel: DMChannel | NonThreadGuildBasedChannel
  ): Promise<void> {
    if (channel.isDMBased()) {
      return
    }
    const logger = Logger.configure(this.constructor.name + '.execute')
    const guild = channel.guild

    const server = new LockMoveChannelServer(guild)
    if (!server.isRegistered()) {
      return
    }

    await server.savePositions()
    logger.info(
      `✅ Deleted channel: ${guild.name} (${guild.id}) -> ${channel.name} (${channel.id}). Saved positions.`
    )
  }
}
