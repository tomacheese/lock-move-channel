import fs from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StartedAutoLockEvent } from '@/events/started-auto-lock'
import { LockMoveChannelServer } from '@/server'
import { makeChannel, makeGuild, useTempServerDirectory } from '@/test-helpers'
import type { Discord } from '@/discord'

describe('StartedAutoLockEvent', () => {
  let directory: string
  let cleanup: () => void

  beforeEach(() => {
    ;({ directory, cleanup } = useTempServerDirectory())
  })

  afterEach(() => {
    cleanup()
  })

  async function registerUnlocked(id: string) {
    const guild = makeGuild(id, [makeChannel('1', null, 0)])
    const server = new LockMoveChannelServer(guild)
    await server.register(makeChannel('9', null, 1) as never)
    server.setLocked(false)
    return guild
  }

  function makeEvent(fetchGuild: (id: string) => Promise<unknown>) {
    const discord = {
      getClient: () => ({ guilds: { fetch: vi.fn(fetchGuild) } }),
    }
    return new StartedAutoLockEvent(discord as unknown as Discord)
  }

  it('locks every unlocked registered guild', async () => {
    const a = await registerUnlocked('a')
    const b = await registerUnlocked('b')
    const guilds: Record<string, unknown> = { a, b }

    await makeEvent((id) => Promise.resolve(guilds[id])).execute()

    expect(new LockMoveChannelServer(a).isLocked()).toBe(true)
    expect(new LockMoveChannelServer(b).isLocked()).toBe(true)
  })

  it('keeps locking later guilds when one guild cannot be fetched', async () => {
    const a = await registerUnlocked('a')
    const b = await registerUnlocked('b')
    const c = await registerUnlocked('c')
    const guilds: Record<string, unknown> = { a, b, c }

    await makeEvent((id) =>
      id === 'b'
        ? Promise.reject(new Error('Unknown Guild'))
        : Promise.resolve(guilds[id])
    ).execute()

    expect(new LockMoveChannelServer(a).isLocked()).toBe(true)
    expect(new LockMoveChannelServer(b).isLocked()).toBe(false)
    expect(new LockMoveChannelServer(c).isLocked()).toBe(true)
  })

  it('does not fetch guilds for files that are not server data', async () => {
    const guild = await registerUnlocked('a')
    fs.writeFileSync(`${directory}/.gitkeep`, '')
    const fetch = vi.fn((id: string) =>
      Promise.resolve(id === 'a' ? guild : undefined)
    )
    const event = new StartedAutoLockEvent({
      getClient: () => ({ guilds: { fetch } }),
    } as unknown as Discord)

    await event.execute()

    expect(fetch.mock.calls).toEqual([['a']])
  })
})
