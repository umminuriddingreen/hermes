/**
 * The Webapp tab is served BY a hii Cloud agent (its own origin is the
 * agent). Cloud then owns every update: the app itself comes from that agent.
 * Kept free of the session store so low-level modules (notifications, the
 * settings manifest) can ask it without an import cycle.
 */

import { ishiiCloudUrl } from '@hii/shared'

import { isBrowserHostedDesktop } from '@/lib/platform'

export function servedByhiiCloud(): boolean {
  return typeof window !== 'undefined' && isBrowserHostedDesktop() && ishiiCloudUrl(window.location.origin)
}
