import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LoadCommand } from '@/commands/load'
import { LockMoveChannelServer } from '@/server'
import {
  makeAbortError,
  makeChannel,
  makeDiscord,
  makeGuild,
  makeInteraction,
  useTempServerDirectory,
} from '@/test-helpers'

describe('LoadCommand', () => {
  let cleanup: () => void
  const command = new LoadCommand()

  beforeEach(() => {
    cleanup = useTempServerDirectory().cleanup
  })

  afterEach(() => {
    vi.restoreAllMocks()
    cleanup()
  })

  async function registerWithMovedChannel() {
    const moved = makeChannel('1', null, 0)
    const guild = makeGuild('700', [moved, makeChannel('2', null, 1)])
    await new LockMoveChannelServer(guild).register(
      makeChannel('9', null, 2) as never
    )
    moved.position = 1
    return { guild, moved }
  }

  it('restores the saved positions and reports success without re-registering commands', async () => {
    const { guild, moved } = await registerWithMovedChannel()
    const { discord, sendSuccess } = makeDiscord()
    const { interaction } = makeInteraction(guild)

    await command.execute(discord, interaction)

    expect(moved.setParent).toHaveBeenCalledWith(null, {
      lockPermissions: false,
      reason: 'Loaded channel position by lock-move-channel',
    })
    expect(moved.setPosition).toHaveBeenCalledWith(0, {
      reason: 'Loaded channel position by lock-move-channel',
    })
    expect(sendSuccess).toHaveBeenCalledWith(
      interaction,
      expect.objectContaining({ title: '✅ チャンネル並び替え完了' }),
      false
    )
  })

  it('reports an abort as a cancelled restore', async () => {
    const { guild } = await registerWithMovedChannel()
    const abort = makeAbortError()
    vi.spyOn(
      LockMoveChannelServer.prototype,
      'loadPositions'
    ).mockRejectedValue(abort)
    const { discord, sendError, sendSuccess } = makeDiscord()
    const { interaction } = makeInteraction(guild)

    await command.execute(discord, interaction)

    expect(sendError).toHaveBeenCalledWith(interaction, {
      title: '❌ チャンネル並び替え中止',
      description: 'チャンネル並び替えが中止されました。',
    })
    expect(sendSuccess).not.toHaveBeenCalled()
  })

  it('rethrows other restore errors', async () => {
    const { guild } = await registerWithMovedChannel()
    vi.spyOn(
      LockMoveChannelServer.prototype,
      'loadPositions'
    ).mockRejectedValue(new Error('Already loading.'))
    const { discord, sendError } = makeDiscord()

    await expect(
      command.execute(discord, makeInteraction(guild).interaction)
    ).rejects.toThrow('Already loading.')
    expect(sendError).not.toHaveBeenCalled()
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
