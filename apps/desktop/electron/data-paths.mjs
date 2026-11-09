// data-paths.mjs — the pure path-resolution core, shared by the desktop app
// (via data-paths.ts, a typed re-export) and the CI smoke driver (which runs
// under Node's type-stripping and therefore cannot import the app's
// extensionless TypeScript directly). No Electron imports here; only node:path.
//
// data-paths.ts re-exports these names and adds the TypeScript-facing
// `hiiHomeOptions` interface. Keep the two in lockstep: every behavior in
// this file is exercised by data-paths.test.ts through the re-export.

import path from 'node:path'

/** A HII_HOME rooted inside a `profiles/` directory names the profile's
 * parent (the home), not the profile directory itself. */
function normalizehiiHomeRoot(hiiHome, pathModule) {
  if (!hiiHome) {
    return hiiHome
  }
  const resolved = pathModule.resolve(String(hiiHome))
  const parent = pathModule.dirname(resolved)
  if (pathModule.basename(parent).toLowerCase() === 'profiles') {
    return pathModule.dirname(parent)
  }
  return resolved
}

export function platformDefaulthiiHome(home, env = process.env, platform = process.platform) {
  const suffix = env.HII_DATA_DIR_SUFFIX || ''
  if (platform === 'win32') {
    const base = (env.LOCALAPPDATA || '').trim() || path.win32.join(home, 'AppData', 'Local')
    return path.win32.join(base, 'hii') + suffix
  }
  return path.posix.join(home, '.hii') + suffix
}

export function resolveDesktopUserData(defaultPath, env = process.env) {
  return env.HII_DESKTOP_USER_DATA_DIR
    ? path.resolve(env.HII_DESKTOP_USER_DATA_DIR)
    : defaultPath + (env.HII_DATA_DIR_SUFFIX || '')
}

export function resolveDesktophiiHome({ home, env = process.env, platform = process.platform, directoryExists = () => false, readWindowsHome = () => null }) {
  const paths = platform === 'win32' ? path.win32 : path.posix
  if (env.HII_HOME) {
    return normalizehiiHomeRoot(env.HII_HOME, paths)
  }
  // Fresh-install rehearsals must not touch the real hii home.
  if (env.HII_DESKTOP_USER_DATA_DIR) {
    return paths.join(paths.resolve(env.HII_DESKTOP_USER_DATA_DIR), 'hii-home')
  }
  if (platform === 'win32' && env.HII_HOME === undefined) {
    // Explorer can miss setx changes. An explicit empty value opts out of that fallback.
    const registryHome = readWindowsHome()
    if (registryHome) {
      return normalizehiiHomeRoot(registryHome, paths)
    }
  }
  const defaultHome = platformDefaulthiiHome(home, env, platform)
  // Keep the legacy migration for ordinary installs, not isolated suffix runs.
  if (platform === 'win32' && !env.HII_DATA_DIR_SUFFIX) {
    const legacy = paths.join(home, '.hii')
    if (!directoryExists(defaultHome) && directoryExists(legacy)) {
      return legacy
    }
  }
  return defaultHome
}
