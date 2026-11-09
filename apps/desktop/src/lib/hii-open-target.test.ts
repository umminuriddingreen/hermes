import { describe, expect, it } from 'vitest'

import {
  normalizehiiOpenString,
  pathFromhiiDeepLink,
  pathFromOpenDeepLink,
  resolvehiiOpenPath
} from './hii-open-target'

describe('normalizehiiOpenString', () => {
  it('accepts hash-router paths and strips a leading hash', () => {
    expect(normalizehiiOpenString('/index-network/intent/1')).toBe('/index-network/intent/1')
    expect(normalizehiiOpenString('#/index-network/intent/1')).toBe('/index-network/intent/1')
  })

  it('maps plugin-scoped hii:// deep links to the same path', () => {
    expect(normalizehiiOpenString('hii://index-network/intent/1')).toBe('/index-network/intent/1')
    expect(normalizehiiOpenString('hii://index-network/intent/1?focus=true')).toBe(
      '/index-network/intent/1?focus=true'
    )
  })

  it('maps hii://open/… deep links by stripping the open host', () => {
    expect(normalizehiiOpenString('hii://open/index-network/intent/1')).toBe('/index-network/intent/1')
    expect(normalizehiiOpenString('hii://open/settings/plugins')).toBe('/settings/plugins')
  })

  it('rejects reserved hii kinds and unsafe paths', () => {
    expect(normalizehiiOpenString('hii://blueprint/morning-brief')).toBeNull()
    expect(normalizehiiOpenString('hii://plugin/install')).toBeNull()
    expect(normalizehiiOpenString('https://example.com/x')).toBeNull()
    expect(normalizehiiOpenString('/../etc/passwd')).toBeNull()
    expect(normalizehiiOpenString('index-network')).toBeNull()
  })
})

describe('resolvehiiOpenPath', () => {
  it('merges structured path + params', () => {
    expect(resolvehiiOpenPath({ path: '/index-network/intent/1', params: { focus: 'true' } })).toBe(
      '/index-network/intent/1?focus=true'
    )
  })

  it('resolves href the same as a bare string', () => {
    expect(resolvehiiOpenPath({ href: 'hii://index-network/intent/1' })).toBe('/index-network/intent/1')
  })
})

describe('pathFromhiiDeepLink', () => {
  it('builds the navigate path from a plugin-scoped deep-link payload', () => {
    expect(pathFromhiiDeepLink('index-network', 'intent/1')).toBe('/index-network/intent/1')
  })

  it('builds the navigate path from hii://open/… payloads', () => {
    expect(pathFromOpenDeepLink('index-network/intent/1')).toBe('/index-network/intent/1')
    expect(pathFromhiiDeepLink('open', 'agent/42')).toBe('/agent/42')
  })

  it('ignores reserved kinds', () => {
    expect(pathFromhiiDeepLink('blueprint', 'morning-brief')).toBeNull()
    expect(pathFromhiiDeepLink('plugin', 'install')).toBeNull()
  })
})
