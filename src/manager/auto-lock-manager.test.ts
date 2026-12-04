import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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

describe('AutoLockManager', () => {
  let cleanup: () => void
  const guild = makeGuild('100', [makeChannel('1', null, 0)])
  const notifyChannel = makeChannel('9', null, 1) as never

  beforeEach(async () => {
    cleanup = useTempServerDirectory().cleanup
    const server = new LockMoveChannelServer(guild)
    await server.register(notifyChannel)
    server.setLocked(false)
  })

  afterEach(() => {
    AutoLockManager.instance.cancel(guild)
    fakeTimers.reset()
    cleanup()
  })

  it('locks the guild and notifies once when the timer elapses', async () => {
    const { discord, sendSuccess, sendError } = makeDiscord()
    const { interaction } = makeInteraction(guild)

    const running = AutoLockManager.instance.set(guild, discord, interaction)
    fakeTimers.resolveAll()
    await running

    expect(new LockMoveChannelServer(guild).isLocked()).toBe(true)
    expect(sendSuccess).toHaveBeenCalledTimes(1)
    expect(sendSuccess).toHaveBeenCalledWith(
      interaction,
      expect.objectContaining({ title: '🔐 再ロック完了' })
    )
    expect(sendError).not.toHaveBeenCalled()
  })

  it('still cancels the latest timer after a previous one was replaced', async () => {
    const { discord, sendSuccess, sendError } = makeDiscord()
    const first = makeInteraction(guild).interaction
    const second = makeInteraction(guild).interaction

    const firstRun = AutoLockManager.instance.set(guild, discord, first)
    const secondRun = AutoLockManager.instance.set(guild, discord, second)
    await firstRun

    AutoLockManager.instance.cancel(guild)
    fakeTimers.resolveAll()
    await secondRun

    expect(new LockMoveChannelServer(guild).isLocked()).toBe(false)
    expect(sendSuccess).not.toHaveBeenCalled()
    expect(sendError).not.toHaveBeenCalled()
  })

  it('does not report an error for a cancelled timer', async () => {
    const { discord, sendError } = makeDiscord()
    const { interaction } = makeInteraction(guild)

    const running = AutoLockManager.instance.set(guild, discord, interaction)
    AutoLockManager.instance.cancel(guild)
    await running

    expect(sendError).not.toHaveBeenCalled()
  })

  it('keeps the guild locked when the success notification fails', async () => {
    const { discord, sendSuccess, sendError } = makeDiscord()
    const { interaction } = makeInteraction(guild)
    sendSuccess.mockRejectedValueOnce(new Error('discord is down'))

    const running = AutoLockManager.instance.set(guild, discord, interaction)
    fakeTimers.resolveAll()
    await running

    expect(new LockMoveChannelServer(guild).isLocked()).toBe(true)
    expect(sendError).not.toHaveBeenCalled()
  })
})
