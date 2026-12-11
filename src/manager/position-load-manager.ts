import { LockMoveChannelServer } from '../server'
import {
  ChangedChannelPosition,
  MovedChannelManager,
} from './moved-channel-manager'

/**
 * Tracks in-progress channel position restores per guild.
 */
export class PositionLoadManager {
  private static readonly _instance = new PositionLoadManager()
  private loading = new Set<string>()

  // eslint-disable-next-line @typescript-eslint/no-empty-function
  private constructor() {}

  /**
   * Restores the saved channel positions of the given server.
   * Rejects if a restore is already running for it.
   */
  async load(server: LockMoveChannelServer): Promise<ChangedChannelPosition[]> {
    const id = server.id

    if (this.loading.has(id)) {
      throw new Error('Already loading.')
    }

    this.loading.add(id)
    try {
      return await this.run(server)
    } finally {
      this.loading.delete(id)
    }
  }

  private async run(
    server: LockMoveChannelServer
  ): Promise<ChangedChannelPosition[]> {
    const guild = await server.getGuild()
    const channels = await guild.channels.fetch()

    const movedChannelManager = MovedChannelManager.instance
    movedChannelManager.delete(guild)

    const positions = server.getPositions()

    for (const channel of channels.values()) {
      if (channel === null) {
        continue
      }

      const expectPosition = positions.find((p) => p.id === channel.id)
      if (!expectPosition) {
        continue
      }

      if (
        channel.parentId === expectPosition.parent &&
        channel.position === expectPosition.position
      ) {
        continue
      }

      await channel.setParent(expectPosition.parent, {
        lockPermissions: false,
        reason: 'Loaded channel position by lock-move-channel',
      })
      await channel.setPosition(expectPosition.position, {
        reason: 'Loaded channel position by lock-move-channel',
      })
    }

    return movedChannelManager.get(guild) ?? []
  }

  static get instance(): PositionLoadManager {
    return this._instance
  }
}
