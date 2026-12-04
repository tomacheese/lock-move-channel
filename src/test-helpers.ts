import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { vi } from 'vitest'
import { Collection } from 'discord.js'
import type { ChatInputCommandInteraction, Guild } from 'discord.js'
import type { Discord } from '@/discord'

export interface FakeChannel {
  id: string
  name: string
  parentId: string | null
  position: number
  setParent: ReturnType<typeof vi.fn>
  setPosition: ReturnType<typeof vi.fn>
}

export function makeChannel(
  id: string,
  parentId: string | null,
  position: number
): FakeChannel {
  return {
    id,
    name: `channel-${id}`,
    parentId,
    position,
    setParent: vi.fn(() => Promise.resolve()),
    setPosition: vi.fn(() => Promise.resolve()),
  }
}

interface PendingTimer {
  resolve: () => void
}

/**
 * Creates the error the Node.js timers reject with when their signal aborts.
 */
export function makeAbortError(): Error {
  return new DOMException('The operation was aborted', 'AbortError')
}

/**
 * Stand-in for `setTimeout` of `node:timers/promises`: timers stay pending until
 * resolved by the test and reject with an `AbortError` when their signal aborts.
 */
export const fakeTimers = {
  pending: [] as PendingTimer[],
  setTimeout: (
    _delay: number,
    _value: unknown,
    options?: { signal?: AbortSignal }
  ): Promise<void> => {
    return new Promise<void>((resolve, reject) => {
      fakeTimers.pending.push({ resolve })
      options?.signal?.addEventListener('abort', () => {
        reject(makeAbortError())
      })
    })
  },
  resolveAll(): void {
    for (const timer of fakeTimers.pending.splice(0)) {
      timer.resolve()
    }
  },
  reset(): void {
    fakeTimers.pending.length = 0
  },
}

/**
 * Creates a temporary server data directory and points `BASE_SERVER_DIR` to it.
 * @returns The directory path and a cleanup function that restores the environment
 */
export function useTempServerDirectory(): {
  directory: string
  cleanup: () => void
} {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'lmc-test-'))
  const previous = process.env.BASE_SERVER_DIR
  process.env.BASE_SERVER_DIR = directory
  return {
    directory,
    cleanup: () => {
      if (previous === undefined) {
        delete process.env.BASE_SERVER_DIR
      } else {
        process.env.BASE_SERVER_DIR = previous
      }
      fs.rmSync(directory, { recursive: true, force: true })
    },
  }
}

/**
 * Creates a fake guild whose `fetch()` returns itself and whose channel list is `channels`.
 */
export function makeGuild(
  id: string,
  channels: FakeChannel[] = []
): Guild & { channelList: FakeChannel[] } {
  const guild = {
    id,
    name: `guild-${id}`,
    channelList: channels,
    channels: {
      fetch: vi.fn((channelId?: string) =>
        channelId === undefined
          ? Promise.resolve(
              new Collection(
                guild.channelList.map((channel) => [channel.id, channel])
              )
            )
          : Promise.resolve(
              guild.channelList.find((channel) => channel.id === channelId) ??
                null
            )
      ),
    },
    fetch: vi.fn(() => Promise.resolve(guild)),
  }
  return guild as unknown as Guild & { channelList: FakeChannel[] }
}

export interface FakeInteraction {
  interaction: ChatInputCommandInteraction
  deferReply: ReturnType<typeof vi.fn>
}

/**
 * @param guild - Guild the command runs in, or `null` for a DM
 * @param extra - Extra interaction properties (for example `options`, `channel`)
 */
export function makeInteraction(
  guild: Guild | null,
  extra: Record<string, unknown> = {}
): FakeInteraction {
  const deferReply = vi.fn(() => Promise.resolve())
  const interaction = {
    guild,
    deferred: false,
    deferReply,
    editReply: vi.fn(() => Promise.resolve()),
    ...extra,
  }
  return {
    interaction: interaction as unknown as ChatInputCommandInteraction,
    deferReply,
  }
}

/**
 * Creates a fake Discord client wrapper that records the notification calls.
 */
export function makeDiscord(): {
  discord: Discord
  sendSuccess: ReturnType<typeof vi.fn>
  sendError: ReturnType<typeof vi.fn>
} {
  const sendSuccess = vi.fn(() => Promise.resolve())
  const sendError = vi.fn(() => Promise.resolve())
  const discord = { sendSuccess, sendError }
  return { discord: discord as unknown as Discord, sendSuccess, sendError }
}
