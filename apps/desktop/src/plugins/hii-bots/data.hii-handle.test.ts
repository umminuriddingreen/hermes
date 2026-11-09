/**
 * @hii belongs to the default bot only while its source has no real
 * (pre-reservation) `hii` profile. With one, the roster shows exactly one
 * @hii — the real profile — and the default answers to @default, so a
 * typed @hii reaches the same profile the backend's message_agent does.
 */

import { describe, expect, it, vi } from 'vitest'

import { botHandle, botMentionTag, claimDefaultHandles, mergeMultiSourceRoster, resolveRosterMentions } from './data'
import { previewKind } from './row-helpers'
import type { RosterRow } from './types'

vi.mock('@hii/plugin-sdk', async () => {
  const { atom } = await import('nanostores')

  return { atom, host: {}, queryClient: undefined, useQuery: vi.fn(), useValue: vi.fn() }
})

vi.mock('./shared', () => ({ getPluginCtx: () => null, ID: 'hii-bots' }))

function roster(names: string[]): RosterRow[] {
  const local = { profiles: names.map(name => ({ name })) }

  // What Electron's buildAgentRoster reports for a single local source: bare-name handles.
  const union = {
    agents: names.map(profile => ({
      connectionId: 'local',
      connectionKind: 'local' as const,
      connectionLabel: 'This device',
      handle: profile,
      profile,
      targetProfile: profile
    })),
    primaryConnectionId: 'local'
  }

  return mergeMultiSourceRoster(local, union, 'local').profiles as RosterRow[]
}

describe('the @hii handle', () => {
  it.each([
    [['default', 'researcher'], 'default'],
    [['default', 'hii', 'researcher'], 'hii']
  ])('roster %j shows one @hii and a typed @hii reaches %s', (names, owner) => {
    const rows = roster(names)
    const handles = rows.map(row => botHandle(row.name, row))

    expect(handles.filter(handle => handle === 'hii')).toHaveLength(1)
    expect(rows.map(row => botMentionTag(row)).filter(tag => tag === 'hii')).toHaveLength(1)
    expect(resolveRosterMentions('@hii ping', rows, { name: 'researcher' }).map(row => row.name)).toEqual([owner])
  })

  it('names the default @default once a real hii profile holds the handle', () => {
    const rows = roster(['default', 'hii', 'researcher'])
    const byName = Object.fromEntries(rows.map(row => [row.name, botHandle(row.name, row)]))

    expect(byName).toEqual({ default: 'default', hii: 'hii', researcher: 'researcher' })
    expect(resolveRosterMentions('@default ping', rows, { name: 'researcher' }).map(row => row.name)).toEqual(['default'])
  })

  it('keeps each source separate: a remote hii profile does not rename the local default', () => {
    const rows = claimDefaultHandles<Partial<RosterRow>>([
      { connectionId: 'local', name: 'default' },
      { connectionId: 'mini', name: 'default' },
      { connectionId: 'mini', name: 'hii' }
    ])

    expect(rows.map(row => botHandle(String(row.name), row))).toEqual(['hii', 'default', 'hii'])
  })

  it("never lets a source's stale 'hii' handle on its default answer @hii", () => {
    // An older backend labels its default @hii even beside a real hii profile.
    const rows = claimDefaultHandles<RosterRow>([
      { connectionId: 'mini', handle: 'hii', name: 'default', remoteSource: true },
      { connectionId: 'mini', handle: 'hii', name: 'hii', remoteSource: true },
      { connectionId: 'local', name: 'researcher' }
    ])

    expect(resolveRosterMentions('@hii ping', rows, { name: 'researcher' }).map(row => row.name)).toEqual(['hii'])
  })

  it('names a DM sender in a row preview by its roster handle', () => {
    const rows = claimDefaultHandles<RosterRow>(
      ['default', 'hii', 'researcher'].map(name => ({ connectionId: 'local', name }))
    )

    const sender = (name: string, list: RosterRow[]) =>
      previewKind(`Message from 🤖 ${name} (@x): hi`, list, 'local').fromBot

    expect([sender('default', rows), sender('hii', rows)]).toEqual(['default', 'hii'])
    // No real hii profile: the default is still @hii (#89484).
    expect(sender('default', claimDefaultHandles<RosterRow>([{ connectionId: 'local', name: 'default' }]))).toBe(
      'hii'
    )
  })
})
