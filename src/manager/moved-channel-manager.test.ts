import { beforeEach, describe, expect, it } from 'vitest'
import { MovedChannelManager } from '@/manager/moved-channel-manager'
import { makeChannel, makeGuild } from '@/test-helpers'

describe('MovedChannelManager', () => {
  const manager = MovedChannelManager.instance
  const guild = makeGuild('800')

  beforeEach(() => {
    manager.clear()
  })

  it('returns null for a guild without moved channels', () => {
    expect(manager.get(guild)).toBeNull()
  })

  it('records a moved channel', () => {
    manager.add(guild, {
      channel: makeChannel('1', 'a', 2) as never,
      oldParent: 'a',
      oldPosition: 2,
      newParent: 'b',
      newPosition: 5,
    })

    expect(manager.get(guild)).toEqual([
      {
        id: '1',
        name: 'channel-1',
        oldParent: 'a',
        oldPosition: 2,
        newParent: 'b',
        newPosition: 5,
      },
    ])
  })

  it('keeps the original position when the same channel moves again', () => {
    const channel = makeChannel('1', 'a', 2) as never
    manager.add(guild, {
      channel,
      oldParent: 'a',
      oldPosition: 2,
      newParent: 'b',
      newPosition: 5,
    })
    manager.add(guild, {
      channel,
      oldParent: 'b',
      oldPosition: 5,
      newParent: 'c',
      newPosition: 7,
    })

    expect(manager.get(guild)).toEqual([
      {
        id: '1',
        name: 'channel-1',
        oldParent: 'a',
        oldPosition: 2,
        newParent: 'c',
        newPosition: 7,
      },
    ])
  })

  it('deletes one guild and clears all guilds', () => {
    const other = makeGuild('801')
    const detail = {
      channel: makeChannel('1', null, 0) as never,
      oldParent: null,
      oldPosition: 0,
      newParent: null,
      newPosition: 1,
    }
    manager.add(guild, detail)
    manager.add(other, detail)

    manager.delete(guild)
    expect(manager.get(guild)).toBeNull()
    expect(manager.get(other)).not.toBeNull()

    manager.clear()
    expect(manager.get(other)).toBeNull()
  })
})
