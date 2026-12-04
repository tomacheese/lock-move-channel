import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { PositionLoadManager } from '@/manager/position-load-manager'
import { LockMoveChannelServer } from '@/server'
import { makeChannel, makeGuild, useTempServerDirectory } from '@/test-helpers'

describe('PositionLoadManager', () => {
  let cleanup: () => void
  const manager = PositionLoadManager.instance

  beforeEach(() => {
    cleanup = useTempServerDirectory().cleanup
  })

  afterEach(() => {
    cleanup()
  })

  async function registerServer() {
    const stay = makeChannel('1', null, 0)
    const moved = makeChannel('2', 'cat', 1)
    const unsaved = makeChannel('3', null, 2)
    const guild = makeGuild('900', [stay, moved])
    const server = new LockMoveChannelServer(guild)
    await server.register(makeChannel('9', null, 3) as never)

    moved.parentId = 'other'
    moved.position = 4
    guild.channelList.push(unsaved)
    return { server, guild, stay, moved, unsaved }
  }

  it('moves only channels that differ from the saved positions', async () => {
    const { server, stay, moved, unsaved } = await registerServer()

    await manager.load(server)

    expect(stay.setParent).not.toHaveBeenCalled()
    expect(stay.setPosition).not.toHaveBeenCalled()
    expect(unsaved.setParent).not.toHaveBeenCalled()
    expect(moved.setParent).toHaveBeenCalledWith('cat', {
      lockPermissions: false,
      reason: 'Loaded channel position by lock-move-channel',
    })
    expect(moved.setPosition).toHaveBeenCalledWith(1, {
      reason: 'Loaded channel position by lock-move-channel',
    })
    expect(moved.setParent.mock.invocationCallOrder[0]).toBeLessThan(
      moved.setPosition.mock.invocationCallOrder[0]
    )
  })

  it('rejects a concurrent load for the same server', async () => {
    const { server } = await registerServer()

    const first = manager.load(server)

    await expect(manager.load(server)).rejects.toThrow('Already loading.')
    await first
  })

  it('allows loading again after a successful load', async () => {
    const { server } = await registerServer()

    await manager.load(server)

    await expect(manager.load(server)).resolves.toEqual([])
  })

  it('allows loading again after a failed load', async () => {
    const { server, moved } = await registerServer()
    moved.setParent.mockRejectedValueOnce(new Error('Missing Permissions'))

    await expect(manager.load(server)).rejects.toThrow('Missing Permissions')

    await expect(manager.load(server)).resolves.toEqual([])
  })
})
