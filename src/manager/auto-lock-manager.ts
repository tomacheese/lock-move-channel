import { ChatInputCommandInteraction, Guild } from 'discord.js'
import { setTimeout } from 'node:timers/promises'
import { LockMoveChannelServer } from '../server'
import { Logger } from '@book000/node-utils'
import { Discord } from '../discord'

/**
 * Manages the automatic re-lock timer (a fixed delay after unlock).
 */
export class AutoLockManager {
  private static readonly _instance = new AutoLockManager()
  private lockController = new Map<string, AbortController>()

  private readonly seconds = 5 * 60

  // eslint-disable-next-line @typescript-eslint/no-empty-function
  private constructor() {}

  async set(
    guild: Guild,
    discord: Discord,
    interaction: ChatInputCommandInteraction
  ): Promise<void> {
    const id = guild.id

    if (this.lockController.has(id)) this.cancel(guild)

    const abortController = new AbortController()
    this.lockController.set(id, abortController)
    try {
      await setTimeout(this.seconds * 1000, null, {
        signal: abortController.signal,
      })
      this.release(id, abortController)
      const server = new LockMoveChannelServer(guild)
      server.setLocked(true)
      try {
        await server.savePositions()
        await discord.sendSuccess(interaction, {
          title: '🔐 再ロック完了',
          description: '5分経過したため、チャンネル並び替えをロックしました。',
        })
        const logger = Logger.configure(this.constructor.name + '.set')
        logger.info(`✅ Auto Locked: ${guild.name} (${guild.id})`)
      } catch (error) {
        const logger = Logger.configure(this.constructor.name + '.set')
        logger.error('❌ Auto Lock Error', error as Error)
      }
    } catch (error) {
      const logger = Logger.configure(this.constructor.name + '.set')
      if ((error as Error).name === 'AbortError') {
        logger.info(`⏹️ Auto Lock cancelled: ${guild.name} (${guild.id})`)
        return
      }

      logger.error('❌ Auto Lock Error', error as Error)
      await discord.sendError(interaction, {
        title: '❌ 再ロックに失敗',
        description: `エラーが発生したため、再ロック処理に失敗しました。\n\nErrorName: ${(error as Error).name}\nErrorMessage: ${(error as Error).message}`,
      })
    } finally {
      this.release(id, abortController)
    }
  }

  /**
   * Removes the controller of a finished timer, unless a newer timer has
   * already replaced it.
   */
  private release(id: string, abortController: AbortController): void {
    if (this.lockController.get(id) === abortController) {
      this.lockController.delete(id)
    }
  }

  cancel(guild: Guild): void {
    const id = guild.id
    const controller = this.lockController.get(id)
    if (!controller) {
      return
    }
    controller.abort()
    this.lockController.delete(id)
  }

  static get instance(): AutoLockManager {
    return this._instance
  }
}
