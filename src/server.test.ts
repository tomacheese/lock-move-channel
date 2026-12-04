import fs from 'node:fs'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { LockMoveChannelServer } from '@/server'
import { makeChannel, makeGuild, useTempServerDirectory } from '@/test-helpers'

describe('LockMoveChannelServer', () => {
  let directory: string
  let cleanup: () => void
  const notifyChannel = makeChannel('9', null, 9) as never

  beforeEach(() => {
    ;({ directory, cleanup } = useTempServerDirectory())
  })

  afterEach(() => {
    cleanup()
  })

  it('registers locked with the current channel positions', async () => {
    const guild = makeGuild('1', [makeChannel('10', 'p', 3)])
    const server = new LockMoveChannelServer(guild)

    await server.register(notifyChannel)

    expect(server.isRegistered()).toBe(true)
    expect(server.isLocked()).toBe(true)
    expect(server.getPositions()).toEqual([
      { id: '10', parent: 'p', position: 3 },
    ])
  })

  it('refuses to register twice', async () => {
    const server = new LockMoveChannelServer(makeGuild('1'))
    await server.register(notifyChannel)

    await expect(server.register(notifyChannel)).rejects.toThrow(
      'Server is already registered.'
    )
  })

  it('changes the lock state and refuses a no-op change', async () => {
    const server = new LockMoveChannelServer(makeGuild('1'))
    await server.register(notifyChannel)

    server.setLocked(false)
    expect(server.isLocked()).toBe(false)
    expect(() => {
      server.setLocked(false)
    }).toThrow('Server is already locked.')
  })

  it('saves the latest positions', async () => {
    const guild = makeGuild('1', [makeChannel('10', null, 0)])
    const server = new LockMoveChannelServer(guild)
    await server.register(notifyChannel)

    guild.channelList.push(makeChannel('11', null, 1))
    await server.savePositions()

    expect(server.getPositions().map((position) => position.id)).toEqual([
      '10',
      '11',
    ])
  })

  it('throws for an unregistered server', () => {
    const server = new LockMoveChannelServer(makeGuild('1'))

    expect(() => {
      server.isLocked()
    }).toThrow('Server is not registered.')
    expect(() => {
      server.unregister()
    }).toThrow('Server is not registered.')
    expect(() => {
      server.getPositions()
    }).toThrow('Server is not registered.')
  })

  it('lists only server data files as server ids', async () => {
    await new LockMoveChannelServer(makeGuild('1')).register(notifyChannel)
    await new LockMoveChannelServer(makeGuild('2')).register(notifyChannel)
    fs.writeFileSync(`${directory}/.gitkeep`, '')

    expect(
      LockMoveChannelServer.getServerIds().toSorted((a, b) =>
        a.localeCompare(b)
      )
    ).toEqual(['1', '2'])
  })
})
