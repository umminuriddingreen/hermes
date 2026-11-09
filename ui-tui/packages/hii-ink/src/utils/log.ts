export function logError(error: unknown): void {
  if (!process.env.HII_INK_DEBUG_ERRORS) {
    return
  }

  console.error(error)
}
