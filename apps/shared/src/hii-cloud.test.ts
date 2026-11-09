import { describe, expect, it } from 'vitest'

import { ishiiCloudUrl } from './hii-cloud'

describe('ishiiCloudUrl', () => {
  it('recognises production and staging agent hosts, nothing else', () => {
    expect(ishiiCloudUrl('https://ares-3009.agents.nousresearch.com')).toBe(true)
    expect(ishiiCloudUrl('https://ares--app.agents.staging-nousresearch.com/')).toBe(true)
    expect(ishiiCloudUrl('https://agents.nousresearch.com.evil.example')).toBe(false)
    expect(ishiiCloudUrl('https://my-box.tailnet.ts.net')).toBe(false)
    expect(ishiiCloudUrl('not a url')).toBe(false)
    expect(ishiiCloudUrl(undefined)).toBe(false)
  })
})
