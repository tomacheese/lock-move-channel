import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UnregisterCommand } from '@/commands/unregister'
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

describe('UnregisterCommand', () => {
  let cleanup: () => void
  const guild = makeGuild('200', [makeChannel('1', null, 0)])
  const command = new UnregisterCommand()

  beforeEach(() => {
    cleanup = useTempServerDirectory().cleanup
  })

  afterEach(() => {
    AutoLockManager.instance.cancel(guild)
    fakeTimers.reset()
    cleanup()
  })

  it('is only offered for registered guilds', async () => {
    expect(command.conditions(guild)).toBe(false)

    await new LockMoveChannelServer(guild).register(
      makeChannel('9', null, 1) as never
    )

    expect(command.conditions(guild)).toBe(true)
  })

  it('removes the guild and reports success', async () => {
    await new LockMoveChannelServer(guild).register(
      makeChannel('9', null, 1) as never
    )
    const { discord, sendSuccess, sendError } = makeDiscord()
    const { interaction, deferReply } = makeInteraction(guild)

    await command.execute(discord, interaction)

    expect(deferReply).toHaveBeenCalledTimes(1)
    expect(new LockMoveChannelServer(guild).isRegistered()).toBe(false)
    expect(sendSuccess).toHaveBeenCalledWith(
      interaction,
      expect.objectContaining({ title: '✅ 登録解除に成功' })
    )
    expect(sendError).not.toHaveBeenCalled()
  })

  it('cancels a pending auto re-lock timer', async () => {
    const server = new LockMoveChannelServer(guild)
    await server.register(makeChannel('9', null, 1) as never)
    server.setLocked(false)
    const timerDiscord = makeDiscord()
    const timerRun = AutoLockManager.instance.set(
      guild,
      timerDiscord.discord,
      makeInteraction(guild).interaction
    )

    const { discord } = makeDiscord()
    await command.execute(discord, makeInteraction(guild).interaction)
    fakeTimers.resolveAll()
    await timerRun

    expect(timerDiscord.sendSuccess).not.toHaveBeenCalled()
    expect(timerDiscord.sendError).not.toHaveBeenCalled()
  })

  it('reports an error outside a guild', async () => {
    const { discord, sendSuccess, sendError } = makeDiscord()
    const { interaction } = makeInteraction(null)

    await command.execute(discord, interaction)

    expect(sendError).toHaveBeenCalledWith(
      interaction,
      expect.objectContaining({
        description: 'このコマンドはDiscordサーバ内でのみ実行できます。',
      })
    )
    expect(sendSuccess).not.toHaveBeenCalled()
  })
})
