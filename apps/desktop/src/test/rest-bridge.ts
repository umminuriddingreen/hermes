import { vi } from 'vitest'

import type { hiiApiRequest } from '@/global'

/** Install a fake `window.hiiDesktop.api`, the preload bridge every REST helper sends through. */
export function installRestBridge(answer: (request: hiiApiRequest) => object) {
  const api = vi.fn(async (request: hiiApiRequest) => answer(request))

  Object.defineProperty(window, 'hiiDesktop', { configurable: true, value: { api } })

  return api
}
