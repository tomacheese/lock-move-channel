import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { RegisterCommand } from '@/commands/register'
import { LockMoveChannelServer } from '@/server'
import {
  makeChannel,
  makeDiscord,
  makeGuild,
  makeInteraction,
  useTempServerDirectory,
} from '@/test-helpers'

function textChannel(id: string) {
  return {
    ...makeChannel(id, null, 0),
    isTextBased: () => true,
    isDMBased: () => false,
  }
}

function optionsReturning(channel: unknown) {
  return { getChannel: () => channel }
}

describe('RegisterCommand', () => {
  let cleanup: () => void
  const command = new RegisterCommand()

  beforeEach(() => {
    cleanup = useTempServerDirectory().cleanup
  })

  afterEach(() => {
    cleanup()
  })

  it('is only offered for unregistered guilds', async () => {
    const guild = makeGuild('600')
    expect(command.conditions(guild)).toBe(true)

    await new LockMoveChannelServer(guild).register(textChannel('9') as never)

    expect(command.conditions(guild)).toBe(false)
  })

  it('registers the guild with the selected notification channel', async () => {
    const guild = makeGuild('600', [makeChannel('1', null, 0)])
    const { discord, sendSuccess } = makeDiscord()
    const { interaction } = makeInteraction(guild, {
      options: optionsReturning(textChannel('9')),
    })

    await command.execute(discord, interaction)

    const server = new LockMoveChannelServer(guild)
    expect(server.isRegistered()).toBe(true)
    expect(server.isLocked()).toBe(true)
    expect(server.getPositions()).toEqual([
      { id: '1', parent: null, position: 0 },
    ])
    expect(sendSuccess).toHaveBeenCalledWith(
      interaction,
      expect.objectContaining({ title: '✅ 登録に成功' })
    )
  })

  it('falls back to the channel the command was run in', async () => {
    const guild = makeGuild('600')
    const { discord, sendSuccess } = makeDiscord()
    const { interaction } = makeInteraction(guild, {
      options: optionsReturning(null),
      channel: textChannel('7'),
    })

    await command.execute(discord, interaction)

    expect(sendSuccess).toHaveBeenCalledWith(
      interaction,
      expect.objectContaining({
        description: expect.stringContaining('<#7>') as string,
      })
    )
  })

  it('reports an error when no channel can be determined', async () => {
    const guild = makeGuild('600')
    const { discord, sendError, sendSuccess } = makeDiscord()
    const { interaction } = makeInteraction(guild, {
      options: optionsReturning(null),
      channel: null,
    })

    await command.execute(discord, interaction)

    expect(sendError).toHaveBeenCalledWith(interaction, {
      title: '❌ 登録に失敗',
      description: 'チャンネル情報の取得に失敗しました。',
    })
    expect(sendSuccess).not.toHaveBeenCalled()
    expect(new LockMoveChannelServer(guild).isRegistered()).toBe(false)
  })

  it('reports an error when the current channel is not a guild text channel', async () => {
    const guild = makeGuild('600')
    const { discord, sendError } = makeDiscord()
    const { interaction } = makeInteraction(guild, {
      options: optionsReturning(null),
      channel: { isTextBased: () => true, isDMBased: () => true },
    })

    await command.execute(discord, interaction)

    expect(sendError).toHaveBeenCalledWith(interaction, {
      title: '❌ 登録に失敗',
      description: 'サーバのテキストチャンネルを指定してください。',
    })
    expect(new LockMoveChannelServer(guild).isRegistered()).toBe(false)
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
