import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { SaveCommand } from '@/commands/save'
import { LockMoveChannelServer } from '@/server'
import {
  makeChannel,
  makeDiscord,
  makeGuild,
  makeInteraction,
  useTempServerDirectory,
} from '@/test-helpers'

describe('SaveCommand', () => {
  let cleanup: () => void
  const command = new SaveCommand()

  beforeEach(() => {
    cleanup = useTempServerDirectory().cleanup
  })

  afterEach(() => {
    cleanup()
  })

  it('saves the current channel positions without re-registering commands', async () => {
    const guild = makeGuild('500', [makeChannel('1', null, 0)])
    const server = new LockMoveChannelServer(guild)
    await server.register(makeChannel('9', null, 1) as never)
    guild.channelList.push(makeChannel('2', 'p', 1))
    const { discord, sendSuccess } = makeDiscord()
    const { interaction } = makeInteraction(guild)

    await command.execute(discord, interaction)

    expect(server.getPositions()).toEqual([
      { id: '1', parent: null, position: 0 },
      { id: '2', parent: 'p', position: 1 },
    ])
    expect(sendSuccess).toHaveBeenCalledWith(
      interaction,
      expect.objectContaining({ title: '✅ チャンネル順番の保存に成功' }),
      false
    )
  })

  it('reports an error outside a guild', async () => {
    const { discord, sendError, sendSuccess } = makeDiscord()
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
