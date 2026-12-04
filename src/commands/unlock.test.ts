import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UnlockCommand } from '@/commands/unlock'
import { AutoLockManager } from '@/manager/auto-lock-manager'
import { LockMoveChannelServer } from '@/server'
import {
  fakeTimers,
  makeChannel,
  makeDiscord,
  makeGuild,
  makeInteraction,
  useTempServerDirectory,
} from '@/test-helpers'

vi.mock('node:timers/promises', async () => {
  const { fakeTimers } = await import('@/test-helpers')
  return { setTimeout: fakeTimers.setTimeout }
})

describe('UnlockCommand', () => {
  let cleanup: () => void
  const guild = makeGuild('400', [makeChannel('1', null, 0)])
  const command = new UnlockCommand()

  beforeEach(() => {
    cleanup = useTempServerDirectory().cleanup
  })

  afterEach(() => {
    AutoLockManager.instance.cancel(guild)
    fakeTimers.reset()
    cleanup()
  })

  async function registerLocked() {
    const server = new LockMoveChannelServer(guild)
    await server.register(makeChannel('9', null, 1) as never)
    return server
  }

  it('is only offered for registered and locked guilds', async () => {
    expect(command.conditions(guild)).toBe(false)

    const server = await registerLocked()
    expect(command.conditions(guild)).toBe(true)

    server.setLocked(false)
    expect(command.conditions(guild)).toBe(false)
  })

  it('unlocks and starts the auto re-lock timer', async () => {
    const server = await registerLocked()
    const { discord, sendSuccess } = makeDiscord()
    const { interaction } = makeInteraction(guild)

    await command.execute(discord, interaction)

    expect(server.isLocked()).toBe(false)
    expect(fakeTimers.pending).toHaveLength(1)
    expect(sendSuccess).toHaveBeenCalledWith(
      interaction,
      expect.objectContaining({ title: '🔓 ロック解除に成功' })
    )
  })

  it('still unlocks when the success notification fails', async () => {
    const server = await registerLocked()
    const { discord, sendSuccess } = makeDiscord()
    sendSuccess.mockRejectedValueOnce(new Error('discord is down'))

    await expect(
      command.execute(discord, makeInteraction(guild).interaction)
    ).resolves.toBeUndefined()

    expect(server.isLocked()).toBe(false)
  })

  it('reports an error when the guild is not locked', async () => {
    const server = await registerLocked()
    server.setLocked(false)
    const { discord, sendSuccess, sendError } = makeDiscord()
    const { interaction } = makeInteraction(guild)

    await command.execute(discord, interaction)

    expect(sendError).toHaveBeenCalledWith(interaction, {
      title: '❌ ロック解除に失敗',
      description: 'このサーバでは、チャンネル並び替えはロックされていません。',
    })
    expect(sendSuccess).not.toHaveBeenCalled()
    expect(fakeTimers.pending).toHaveLength(0)
  })

  it('reports an error outside a guild', async () => {
    const { discord, sendError } = makeDiscord()
    const { interaction } = makeInteraction(null)

    await command.execute(discord, interaction)

    expect(sendError).toHaveBeenCalledWith(
      interaction,
      expect.objectContaining({
        description: 'このコマンドはDiscordサーバ内でのみ実行できます。',
      })
    )
  })
})
