import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LockCommand } from '@/commands/lock'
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

describe('LockCommand', () => {
  let cleanup: () => void
  const guild = makeGuild('300', [makeChannel('1', null, 0)])
  const command = new LockCommand()

  beforeEach(() => {
    cleanup = useTempServerDirectory().cleanup
  })

  afterEach(() => {
    AutoLockManager.instance.cancel(guild)
    fakeTimers.reset()
    cleanup()
  })

  async function registerUnlocked() {
    const server = new LockMoveChannelServer(guild)
    await server.register(makeChannel('9', null, 1) as never)
    server.setLocked(false)
    return server
  }

  it('is only offered for registered and unlocked guilds', async () => {
    expect(command.conditions(guild)).toBe(false)

    const server = await registerUnlocked()
    expect(command.conditions(guild)).toBe(true)

    server.setLocked(true)
    expect(command.conditions(guild)).toBe(false)
  })

  it('locks, saves the positions and cancels the auto re-lock timer', async () => {
    const server = await registerUnlocked()
    const timerDiscord = makeDiscord()
    const timerRun = AutoLockManager.instance.set(
      guild,
      timerDiscord.discord,
      makeInteraction(guild).interaction
    )
    guild.channelList.push(makeChannel('2', null, 1))
    const { discord, sendSuccess } = makeDiscord()
    const { interaction } = makeInteraction(guild)

    await command.execute(discord, interaction)
    await timerRun

    expect(server.isLocked()).toBe(true)
    expect(server.getPositions().map((position) => position.id)).toEqual([
      '1',
      '2',
    ])
    expect(sendSuccess).toHaveBeenCalledWith(
      interaction,
      expect.objectContaining({ title: '🔐 ロックに成功' })
    )
    expect(timerDiscord.sendError).not.toHaveBeenCalled()
    guild.channelList.pop()
  })

  it('reports an error when the guild is already locked', async () => {
    const server = await registerUnlocked()
    server.setLocked(true)
    const { discord, sendSuccess, sendError } = makeDiscord()
    const { interaction } = makeInteraction(guild)

    await command.execute(discord, interaction)

    expect(sendError).toHaveBeenCalledWith(interaction, {
      title: '❌ ロックに失敗',
      description: '既にロックされています。',
    })
    expect(sendSuccess).not.toHaveBeenCalled()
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
