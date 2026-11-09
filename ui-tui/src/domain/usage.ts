import type { Usage } from '@hii/shared/gateway-events'

export { usageFromTick } from '@hii/shared/usage-tick'

export const ZERO: Usage = { calls: 0, input: 0, output: 0, total: 0 }
