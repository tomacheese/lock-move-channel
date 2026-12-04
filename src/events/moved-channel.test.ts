import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MovedChannelEvent } from '@/events/moved-channel'
import { MovedChannelManager } from '@/manager/moved-channel-manager'
import { LockMoveChannelServer } from '@/server'
import {
  makeAbortError,
  makeChannel,
  makeGuild,
  useTempServerDirectory,
} from '@/test-helpers'
import type { FakeChannel } from '@/test-helpers'
import type { Discord } from '@/discord'

function snapshot(
  channel: FakeChannel,
  guild: unknown,
  rawPosition = channel.position
) {
  return {
    ...channel,
    guild,
    rawPosition,
    isDMBased: () => false,
  } as never
}

describe('MovedChannelEvent', () => {
  let cleanup: () => void
  const event = new MovedChannelEvent({} as unknown as Discord)

  beforeEach(() => {
    cleanup = useTempServerDirectory().cleanup
    MovedChannelManager.instance.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    cleanup()
  })

  async function setup() {
    const first = makeChannel('1', null, 0)
    const second = makeChannel('2', null, 1)
    const notify = Object.assign(makeChannel('9', null, 2), {
      isTextBased: () => true,
      send: vi.fn(() => Promise.resolve()),
    })
    const guild = makeGuild('1000', [first, second, notify])
    const server = new LockMoveChannelServer(guild)
    await server.register(notify as never)

    const before = snapshot(first, guild)
    first.position = 1
    const after = snapshot(first, guild, 1)
    return { guild, server, first, notify, before, after }
  }

  it('ignores DM channels', async () => {
    const dm = { isDMBased: () => true } as never

    await expect(event.execute(dm, dm)).resolves.toBeUndefined()
  })

  it('ignores guilds that are not registered', async () => {
    const { guild, first, before, after } = await setup()
    new LockMoveChannelServer(guild).unregister()

    await event.execute(before, after)

    expect(first.setPosition).not.toHaveBeenCalled()
  })

  it('ignores updates that change neither position nor parent', async () => {
    const { guild, server, first, before } = await setup()
    server.setLocked(false)
    const savedBefore = server.getPositions()

    await event.execute(before, snapshot(first, guild, 0))

    expect(server.getPositions()).toEqual(savedBefore)
  })

  it('saves the new order when the guild is unlocked', async () => {
    const { server, before, after } = await setup()
    server.setLocked(false)

    await event.execute(before, after)

    expect(server.getPositions()).toContainEqual({
      id: '1',
      parent: null,
      position: 1,
    })
  })

  it('treats a parent change alone as a move', async () => {
    const { guild, server, first } = await setup()
    server.setLocked(false)
    const before = snapshot(first, guild, 1)
    first.parentId = 'category'

    await event.execute(before, snapshot(first, guild, 1))

    expect(server.getPositions()).toContainEqual({
      id: '1',
      parent: 'category',
      position: 1,
    })
  })

  it('restores the saved order and notifies when the guild is locked', async () => {
    const { first, notify, before, after } = await setup()

    await event.execute(before, after)

    expect(first.setPosition).toHaveBeenCalledWith(0, {
      reason: 'Loaded channel position by lock-move-channel',
    })
    expect(notify.send).toHaveBeenCalledTimes(1)
    expect(notify.send).toHaveBeenCalledWith({
      embeds: [
        expect.objectContaining({
          title: '🔒 チャンネル移動検知',
          color: 0x00_ff_00,
        }),
      ],
    })
  })

  it('does not notify when the notification channel is gone', async () => {
    const { guild, notify, before, after } = await setup()
    guild.channelList = guild.channelList.filter(
      (channel) => channel.id !== '9'
    )

    await event.execute(before, after)

    expect(notify.send).not.toHaveBeenCalled()
  })

  it('swallows an already running restore', async () => {
    const { notify, before, after } = await setup()
    vi.spyOn(
      LockMoveChannelServer.prototype,
      'loadPositions'
    ).mockRejectedValue(new Error('Already loading.'))

    await expect(event.execute(before, after)).resolves.toBeUndefined()
    expect(notify.send).not.toHaveBeenCalled()
  })

  it('swallows an aborted restore', async () => {
    const { notify, before, after } = await setup()
    const abort = makeAbortError()
    vi.spyOn(
      LockMoveChannelServer.prototype,
      'loadPositions'
    ).mockRejectedValue(abort)

    await expect(event.execute(before, after)).resolves.toBeUndefined()
    expect(notify.send).not.toHaveBeenCalled()
  })

  it('does not throw when sending the notification fails', async () => {
    const { notify, before, after } = await setup()
    notify.send.mockRejectedValueOnce(new Error('Missing Access'))

    await expect(event.execute(before, after)).resolves.toBeUndefined()
    expect(notify.send).toHaveBeenCalledTimes(1)
  })
})
