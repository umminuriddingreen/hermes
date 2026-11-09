import { contextBridge, ipcRenderer, webFrame, webUtils } from 'electron'

import type { DesktopProfileRoute } from './desktop-profile'
import type { HudModifierApi, HudModifierStatus } from './hud-modifier-types'
import { customWindowControlsEnabled } from './window-controls'

// Which translucency the OS can back. Asked synchronously because the renderer
// needs it before its first paint, and answered by main because deciding it
// needs `os.release()` — a sandboxed preload may only require electron, events,
// timers and url, so importing node:os here throws before contextBridge runs
// and takes the ENTIRE bridge down with it (window.hiiDesktop undefined =>
// "Desktop IPC bridge is unavailable"). No reply means no glass, which degrades
// to an ordinary opaque window rather than a page thinned over nothing.
const translucencySupport = ipcRenderer.sendSync('hii:translucency:support')
const hudWindowing = ipcRenderer.sendSync('hii:hud:windowing')
const hudNativeDrag = hudWindowing?.nativeDrag === true

const launchFlags: { localModels?: boolean; assumeFreshInstall?: boolean } | undefined =
  ipcRenderer.sendSync('hii:feature-flags')

// Local, sanitized skin payload for the first renderer theme paint. This does
// not wait on `gateway.ready`, so an unreachable remote primary cannot force
// the built-in palette over the skin configured on this machine.
const localSkin = ipcRenderer.sendSync('hii:skin:local')

// This machine's UI preferences store (#145213), read before the first paint so
// a preference set in another window or in this machine's Webapp paints at once.
const uiPreferencesSnapshot = ipcRenderer.sendSync('hii:ui-preferences:snapshot')

import { unwrapExpectedNotFound } from './api-expected-404'

contextBridge.exposeInMainWorld('hiiDesktop', {
  glassSupported: translucencySupport?.glass === true,
  translucencySupported: translucencySupport?.translucency === true,
  // Launch-flag fact: the app was started with --local, so the renderer may
  // show the local-models surfaces. Static for the window's lifetime.
  localModelsEnabled: launchFlags?.localModels === true,
  // Dev-only launch fact: an unpackaged app started with --fresh-install, so
  // onboarding treats this launch as a fresh install. Always false when packaged.
  assumeFreshInstall: launchFlags?.assumeFreshInstall === true,
  localSkin: localSkin && typeof localSkin === 'object' ? localSkin : null,
  uiPreferences: {
    snapshot: uiPreferencesSnapshot && typeof uiPreferencesSnapshot === 'object' ? uiPreferencesSnapshot : null,
    read: () => ipcRenderer.invoke('hii:ui-preferences:read'),
    write: payload => ipcRenderer.invoke('hii:ui-preferences:write', payload),
    onChanged: callback => {
      const listener = (_event, snapshot) => callback(snapshot)
      ipcRenderer.on('hii:ui-preferences:changed', listener)

      return () => ipcRenderer.removeListener('hii:ui-preferences:changed', listener)
    }
  },
  getConnection: (profile, opts) => ipcRenderer.invoke('hii:connection', profile, opts),
  // Loopback origin that hosts YouTube's player for the file:// renderer.
  getEmbedHostOrigin: () => ipcRenderer.invoke('hii:embed-host:origin'),
  // Registry-scoped backend resolution: { connectionId, profile } → descriptor.
  getConnectionFor: payload => ipcRenderer.invoke('hii:connection:for', payload),
  getProfileRoutes: profiles => ipcRenderer.invoke('hii:plugin-profile-routes', profiles),
  revalidateConnection: () => ipcRenderer.invoke('hii:connection:revalidate'),
  getGatewayWsUrl: profile => ipcRenderer.invoke('hii:gateway:ws-url', profile),
  // Registry-scoped fresh WS URL: { connectionId, profile } → result shape of
  // getGatewayWsUrl, minted against that connection's backend.
  getGatewayWsUrlFor: payload => ipcRenderer.invoke('hii:gateway:ws-url-for', payload),
  // { connectionId, profile, pluginId, path } → one-use local plugin socket URL, null, or { refused: 'permission' }.
  getPluginWsUrl: payload => ipcRenderer.invoke('hii:plugin:ws-url', payload),
  // Union agent roster across every registered connection.
  getAgentRoster: () => ipcRenderer.invoke('hii:agents:roster'),
  openSessionWindow: (sessionId, opts) => ipcRenderer.invoke('hii:window:openSession', sessionId, opts),
  openSessionInTerminal: (sessionId, opts) => ipcRenderer.invoke('hii:window:openInTerminal', sessionId, opts),
  openWindow: (options?: DesktopProfileRoute) => ipcRenderer.invoke('hii:window:openInstance', options),
  openBrowserWindow: tabId => ipcRenderer.invoke('hii:window:openBrowser', tabId),
  windowRelay: {
    send: payload => ipcRenderer.send('hii:window:relay', payload),
    onMessage: callback => {
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on('hii:window:relay', listener)

      return () => ipcRenderer.removeListener('hii:window:relay', listener)
    }
  },
  onBrowserPopoutClosed: callback => {
    const listener = (_event, tabId) => callback(tabId)
    ipcRenderer.on('hii:browser-popout:closed', listener)

    return () => ipcRenderer.removeListener('hii:browser-popout:closed', listener)
  },
  claimAmbientCue: key => ipcRenderer.invoke('hii:ambient:claim', key),
  windowControls: {
    custom: customWindowControlsEnabled(),
    minimize: () => ipcRenderer.send('hii:window-control', 'minimize'),
    toggleMaximize: () => ipcRenderer.send('hii:window-control', 'toggle-maximize'),
    close: () => ipcRenderer.send('hii:window-control', 'close')
  },
  wakeIndicator: {
    getState: () => ipcRenderer.invoke('hii:wake-indicator:get'),
    setState: state => ipcRenderer.send('hii:wake-indicator:set', state),
    onState: callback => {
      const listener = (_event, state) => callback(state)
      ipcRenderer.on('hii:wake-indicator:state', listener)

      return () => ipcRenderer.removeListener('hii:wake-indicator:state', listener)
    }
  },
  chatOnboarding: {
    size: mode => ipcRenderer.send('hii:window:size', mode)
  },
  petOverlay: {
    // Main renderer → main process: window lifecycle + drag. `request` is
    // `{ bounds, screen }`; resolves with the screen bounds it actually used.
    open: request => ipcRenderer.invoke('hii:pet-overlay:open', request),
    close: () => ipcRenderer.invoke('hii:pet-overlay:close'),
    setBounds: bounds => ipcRenderer.send('hii:pet-overlay:set-bounds', bounds),
    setIgnoreMouse: ignore => ipcRenderer.send('hii:pet-overlay:ignore-mouse', ignore),
    // Flip the overlay focusable (and focus it) while the composer needs keys.
    setFocusable: focusable => ipcRenderer.send('hii:pet-overlay:set-focusable', focusable),
    // Main renderer → overlay (forwarded by main): push the latest pet state.
    pushState: payload => ipcRenderer.send('hii:pet-overlay:state', payload),
    // Overlay → main renderer (forwarded by main): pop back in / composer submit.
    control: payload => ipcRenderer.send('hii:pet-overlay:control', payload),
    // Overlay subscribes to state pushes.
    onState: callback => {
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on('hii:pet-overlay:state', listener)

      return () => ipcRenderer.removeListener('hii:pet-overlay:state', listener)
    },
    // Main renderer subscribes to overlay control messages.
    onControl: callback => {
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on('hii:pet-overlay:control', listener)

      return () => ipcRenderer.removeListener('hii:pet-overlay:control', listener)
    }
  },
  // HUD mode: the chrome-free floating chat. A full app renderer (own gateway)
  // sized as a floating bar, so it mounts the real composer. Main owns the
  // window; `onChanged` keeps every window's toggle truthful.
  hud: {
    nativeDrag: hudNativeDrag,
    windowing: {
      clientPlacement: hudWindowing?.clientPlacement !== false,
      controlDrag: hudWindowing?.controlDrag === true,
      nativeDrag: hudNativeDrag,
      solid: hudWindowing?.solid === true,
      workspaceTransfer: hudWindowing?.workspaceTransfer === true
    },
    open: request => ipcRenderer.invoke('hii:hud:open', request),
    close: () => ipcRenderer.invoke('hii:hud:close'),
    setIgnoreMouse: ignore => ipcRenderer.send('hii:hud:ignore-mouse', ignore),
    beginMove: () => ipcRenderer.send('hii:hud:begin-move'),
    endMove: () => ipcRenderer.send('hii:hud:end-move'),
    moveBy: delta => ipcRenderer.send('hii:hud:move-by', delta),
    setWorkspaceTransfer: transferring => ipcRenderer.send('hii:hud:workspace-transfer', transferring),
    setBounds: bounds => ipcRenderer.send('hii:hud:set-bounds', bounds),
    resetLayout: () => ipcRenderer.invoke('hii:hud:reset-layout'),
    // Whether the band covers the window below the bar. Main pairs it with the
    // user's translucency setting to decide the native frost (macOS vibrancy /
    // Windows 11 DWM backdrop) — see hudFrostFor.
    setFrost: showing => ipcRenderer.invoke('hii:hud:frost', showing),
    // The HUD tells main which session it is on; main hands that back to the
    // app window when the HUD closes, so the app can re-home onto it.
    setSession: sessionId => ipcRenderer.send('hii:hud:session', sessionId),
    onGoto: callback => {
      const listener = (_event, sessionId) => callback(sessionId)
      ipcRenderer.on('hii:hud:goto', listener)

      return () => ipcRenderer.removeListener('hii:hud:goto', listener)
    },
    onChanged: callback => {
      const listener = (_event, state) => callback(state)
      ipcRenderer.on('hii:hud:changed', listener)

      return () => ipcRenderer.removeListener('hii:hud:changed', listener)
    },
    // Linux only, and silent elsewhere: where the cursor is, in page
    // coordinates, or null when it has left the window. Stands in for the
    // mousemove that `setIgnoreMouseEvents(true, { forward: true })` delivers on
    // macOS and Windows but not here.
    onCursor: callback => {
      const listener = (_event, point) => callback(point)
      ipcRenderer.on('hii:hud:cursor', listener)

      return () => ipcRenderer.removeListener('hii:hud:cursor', listener)
    },
    // Main's game-overlay watch: whether a fullscreen app (a game) is under
    // the HUD, so the renderer can step back to the low-opacity overlay
    // treatment while one owns the screen.
    onGameOverlay: callback => {
      const listener = (_event, state) => callback(state)
      ipcRenderer.on('hii:hud:game-overlay', listener)

      return () => ipcRenderer.removeListener('hii:hud:game-overlay', listener)
    }
  },
  hudModifier: {
    getSettings: () => ipcRenderer.invoke('hii:hud-modifier:settings:get'),
    setEnabled: enabled => ipcRenderer.invoke('hii:hud-modifier:settings:set', enabled),
    openPermissionSettings: () => ipcRenderer.invoke('hii:hud-modifier:permission'),
    onStatus: callback => {
      const listener = (_event: Electron.IpcRendererEvent, status: HudModifierStatus) => callback(status)
      ipcRenderer.on('hii:hud-modifier:status', listener)

      return () => ipcRenderer.removeListener('hii:hud-modifier:status', listener)
    }
  } satisfies HudModifierApi,
  // macOS native screenshot gesture; captures require a main-issued request.
  screenshot:
    process.platform === 'darwin'
      ? {
          getSettings: () => ipcRenderer.invoke('hii:screenshot:settings:get'),
          setEnabled: enabled => ipcRenderer.invoke('hii:screenshot:settings:set', enabled),
          openPermissionSettings: kind => ipcRenderer.invoke('hii:screenshot:permission', kind),
          capture: requestId => ipcRenderer.invoke('hii:screenshot:capture', requestId),
          onStatus: callback => {
            const listener = (_event, status) => callback(status)
            ipcRenderer.on('hii:screenshot:status', listener)

            return () => ipcRenderer.removeListener('hii:screenshot:status', listener)
          },
          onRequest: callback => {
            const channel = 'hii:screenshot:request'
            const listener = (_event, requestId) => callback(requestId)

            if (ipcRenderer.listenerCount(channel) === 0) {
              ipcRenderer.send('hii:screenshot:subscribe', true)
            }

            ipcRenderer.on(channel, listener)

            return () => {
              ipcRenderer.removeListener(channel, listener)

              if (ipcRenderer.listenerCount(channel) === 0) {
                ipcRenderer.send('hii:screenshot:subscribe', false)
              }
            }
          }
        }
      : undefined,
  // Quick Entry: the global-hotkey mini composer window. Main owns the OS
  // shortcut + the persisted preference; the quick window only captures text
  // and hands it back, and the primary renderer submits it through the normal
  // prompt path.
  quickEntry: {
    getSettings: () => ipcRenderer.invoke('hii:quick-entry:settings:get'),
    setSettings: patch => ipcRenderer.invoke('hii:quick-entry:settings:set', patch),
    // Invoke returns the delivery result so the draft is not lost (#85590).
    submit: payload => ipcRenderer.invoke('hii:quick-entry:submit', payload),
    // Main cannot invoke the primary renderer, so it receives this ack (#85590).
    ackSubmit: (correlationId, result) => ipcRenderer.send('hii:quick-entry:ack', { correlationId, result }),
    dismiss: () => ipcRenderer.send('hii:quick-entry:dismiss'),
    // Primary renderer → main → quick window: gateway connection state + the
    // recent-session options the target picker offers. Main caches the latest
    // payload so a freshly spawned quick window starts from truth.
    pushState: payload => ipcRenderer.send('hii:quick-entry:state', payload),
    // Quick window subscribes to those pushes.
    onState: callback => {
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on('hii:quick-entry:state', listener)

      return () => ipcRenderer.removeListener('hii:quick-entry:state', listener)
    },
    // Main → primary renderer: a submit captured by the quick window.
    onSubmit: callback => {
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on('hii:quick-entry:submit', listener)

      return () => ipcRenderer.removeListener('hii:quick-entry:submit', listener)
    },
    // Main → quick window: you were just summoned (reset draft + refocus).
    onShown: callback => {
      const listener = () => callback()
      ipcRenderer.on('hii:quick-entry:shown', listener)

      return () => ipcRenderer.removeListener('hii:quick-entry:shown', listener)
    },
    // Main → quick window: the outcome of a submit whose relay already timed
    // out. Delivery is now KNOWN — reconcile the unknown state instead of
    // leaving the user to resend a prompt that may already be delivered.
    onLateResult: callback => {
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on('hii:quick-entry:late-result', listener)

      return () => ipcRenderer.removeListener('hii:quick-entry:late-result', listener)
    }
  },
  getBootProgress: () => ipcRenderer.invoke('hii:boot-progress:get'),
  getConnectionConfig: profile => ipcRenderer.invoke('hii:connection-config:get', profile),
  saveConnectionConfig: payload => ipcRenderer.invoke('hii:connection-config:save', payload),
  applyConnectionConfig: payload => ipcRenderer.invoke('hii:connection-config:apply', payload),
  testConnectionConfig: payload => ipcRenderer.invoke('hii:connection-config:test', payload),
  // Opt-in OS-keychain encryption for stored gateway secrets (default off —
  // see secret-storage-policy.ts). get never touches the OS keychain.
  getSecretStorageEncryption: () => ipcRenderer.invoke('hii:secret-storage:get'),
  setSecretStorageEncryption: (on: boolean) => ipcRenderer.invoke('hii:secret-storage:set', on),
  // v2 multi-connection registry: named agent sources (local / remote / cloud / ssh).
  connections: {
    list: () => ipcRenderer.invoke('hii:connections:list'),
    save: payload => ipcRenderer.invoke('hii:connections:save', payload),
    remove: id => ipcRenderer.invoke('hii:connections:remove', id),
    setPrimary: id => ipcRenderer.invoke('hii:connections:set-primary', id),
    setLaunchMode: mode => ipcRenderer.invoke('hii:connections:set-launch-mode', mode),
    setLastUsed: id => ipcRenderer.invoke('hii:connections:set-last-used', id),
    test: id => ipcRenderer.invoke('hii:connections:test', id),
    updateManaged: id => ipcRenderer.invoke('hii:connections:update-managed', id),
    // Fan out `hii update` to every eligible registered connection.
    // Optional excludeIds skips rows the caller updates through another path.
    updateAll: options => ipcRenderer.invoke('hii:connections:update-all', options),
    // Registry lifecycle push (main → renderer): a connection was removed or
    // materially edited, so secondaries scoped to it must be disposed (and,
    // for edits, re-dialed at the new target).
    onChanged: callback => {
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on('hii:connections:changed', listener)

      return () => ipcRenderer.removeListener('hii:connections:changed', listener)
    }
  },
  sshConfigHosts: () => ipcRenderer.invoke('hii:ssh-config:hosts'),
  sshResolveHost: host => ipcRenderer.invoke('hii:ssh-config:resolve', host),
  probeConnectionConfig: remoteUrl => ipcRenderer.invoke('hii:connection-config:probe', remoteUrl),
  // `options` lets a registry-editor draft sign in BEFORE it is saved: the
  // main process settles the draft's connection id up front so the login
  // window writes into the per-connection cookie jar the saved entry will
  // read (not the legacy shared jar an unsaved URL would fall back to).
  oauthLoginConnectionConfig: (remoteUrl, options) =>
    ipcRenderer.invoke('hii:connection-config:oauth-login', remoteUrl, options),
  oauthLogoutConnectionConfig: remoteUrl => ipcRenderer.invoke('hii:connection-config:oauth-logout', remoteUrl),
  // hii Cloud: one portal login powers discovery + silent per-agent sign-in
  // (cloud-auto-discovery Phase 3).
  cloud: {
    status: () => ipcRenderer.invoke('hii:cloud:status'),
    login: () => ipcRenderer.invoke('hii:cloud:login'),
    logout: () => ipcRenderer.invoke('hii:cloud:logout'),
    discover: org => ipcRenderer.invoke('hii:cloud:discover', org),
    agentSignIn: dashboardUrl => ipcRenderer.invoke('hii:cloud:agent-sign-in', dashboardUrl)
  },
  profile: {
    getDefault: () => ipcRenderer.invoke('hii:profile:default:get'),
    setDefault: (route: DesktopProfileRoute) => ipcRenderer.invoke('hii:profile:default:set', route),
    onDefaultChanged: (callback: (route: DesktopProfileRoute | null) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, route: DesktopProfileRoute | null) => callback(route)
      ipcRenderer.on('hii:profile:default:changed', listener)

      return () => ipcRenderer.removeListener('hii:profile:default:changed', listener)
    },
    get: () => ipcRenderer.invoke('hii:profile:get'),
    remember: name => ipcRenderer.invoke('hii:profile:remember', name),
    importConnections: (record: Record<string, string>) =>
      ipcRenderer.invoke('hii:profile:connections:import', record),
    rememberConnection: (connectionId: string, profile: string) =>
      ipcRenderer.invoke('hii:profile:connections:remember', connectionId, profile),
    set: name => ipcRenderer.invoke('hii:profile:set', name)
  },
  // The handler resolves an expected 404 with a sentinel instead of rejecting
  // (Electron logs a stack for every rejected invoke). Turn it back into the
  // rejection the renderer expects — see electron/api-expected-404.ts.
  api: request => ipcRenderer.invoke('hii:api', request).then(unwrapExpectedNotFound),
  notify: payload => ipcRenderer.invoke('hii:notify', payload),
  claimStartupLatency: () => ipcRenderer.invoke('hii:startup-latency:claim'),
  requestMicrophoneAccess: () => ipcRenderer.invoke('hii:requestMicrophoneAccess'),
  readWindowBelow: () => ipcRenderer.invoke('hii:window:readBelow'),
  readFileDataUrl: filePath => ipcRenderer.invoke('hii:readFileDataUrl', filePath),
  readFileDataUrlForAttach: filePath => ipcRenderer.invoke('hii:readFileDataUrlForAttach', filePath),
  dataUrlReadMax: {
    get: () => ipcRenderer.invoke('hii:data-url-read-max:get'),
    set: maxMb => ipcRenderer.invoke('hii:data-url-read-max:set', maxMb)
  },
  readFileText: filePath => ipcRenderer.invoke('hii:readFileText', filePath),
  readPluginSource: (filePath: string) => ipcRenderer.invoke('hii:readPluginSource', filePath),
  selectPaths: options => ipcRenderer.invoke('hii:selectPaths', options),
  selectSavePath: options => ipcRenderer.invoke('hii:selectSavePath', options),
  saveTextFileAs: request => ipcRenderer.invoke('hii:saveTextFileAs', request),
  writeClipboard: text => ipcRenderer.invoke('hii:writeClipboard', text),
  readClipboard: () => ipcRenderer.invoke('hii:readClipboard'),
  saveGatewayFile: payload => ipcRenderer.invoke('hii:saveGatewayFile', payload),
  saveImageFromUrl: url => ipcRenderer.invoke('hii:saveImageFromUrl', url),
  contextMenuEdit: command => ipcRenderer.invoke('hii:context-menu:edit', command),
  contextMenuCopyImage: () => ipcRenderer.invoke('hii:context-menu:copy-image'),
  contextMenuSpellcheck: action => ipcRenderer.invoke('hii:context-menu:spellcheck', action),
  contextMenuGuestAddWord: payload => ipcRenderer.invoke('hii:context-menu:guest-add-word', payload),
  spellcheckDictionary: (op, word) => ipcRenderer.invoke('hii:spellcheck:dictionary', { op, word }),
  onContextMenuSpellcheck: callback => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('hii:context-menu-spellcheck', listener)

    return () => ipcRenderer.removeListener('hii:context-menu-spellcheck', listener)
  },
  saveImageBuffer: (data, ext, name) => ipcRenderer.invoke('hii:saveImageBuffer', { data, ext, name }),
  capturePreview: payload => ipcRenderer.invoke('hii:capturePreview', payload),
  savePastedText: text => ipcRenderer.invoke('hii:savePastedText', { text }),
  saveClipboardImage: () => ipcRenderer.invoke('hii:saveClipboardImage'),
  getPathForFile: file => {
    try {
      return webUtils.getPathForFile(file) || ''
    } catch {
      return ''
    }
  },
  normalizePreviewTarget: (target, baseDir) => ipcRenderer.invoke('hii:normalizePreviewTarget', target, baseDir),
  watchPreviewFile: url => ipcRenderer.invoke('hii:watchPreviewFile', url),
  watchDirectory: dir => ipcRenderer.invoke('hii:watchDirectory', dir),
  stopPreviewFileWatch: id => ipcRenderer.invoke('hii:stopPreviewFileWatch', id),
  setActiveWork: payload => ipcRenderer.send('hii:active-work', payload),
  scheduleStreamWorkWake: (token, delayMs) => ipcRenderer.send('hii:stream-work-wake', { token, delayMs }),
  onStreamWorkWake: callback => {
    const listener = (_event, token) => callback(token)
    ipcRenderer.on('hii:stream-work-ready', listener)

    return () => ipcRenderer.removeListener('hii:stream-work-ready', listener)
  },
  setTitleBarTheme: payload => ipcRenderer.send('hii:titlebar-theme', payload),
  setNativeTheme: mode => ipcRenderer.send('hii:native-theme', mode),
  setTranslucency: payload => ipcRenderer.send('hii:translucency', payload),
  setKeepAwake: mode => ipcRenderer.send('hii:keep-awake', mode),
  // Once per computer, after a timed sleep interrupted a turn with keep-awake off.
  onKeepAwakeOffer: callback => {
    const listener = () => callback()
    ipcRenderer.on('hii:keep-awake-offer', listener)

    return () => ipcRenderer.removeListener('hii:keep-awake-offer', listener)
  },
  minimizeToTray: {
    get: () => ipcRenderer.invoke('hii:minimize-to-tray:get'),
    set: on => ipcRenderer.invoke('hii:minimize-to-tray:set', on),
    onChanged: callback => {
      const listener = (_event, status) => callback(status)
      ipcRenderer.on('hii:minimize-to-tray:changed', listener)

      return () => ipcRenderer.removeListener('hii:minimize-to-tray:changed', listener)
    }
  },
  setDisableF12: blocked => ipcRenderer.send('hii:devtools:disable-f12', blocked),
  setF12ShortcutActive: active => ipcRenderer.send('hii:f12ShortcutActive', Boolean(active)),
  onF12Shortcut: callback => {
    const listener = (_event, input) => callback(input)
    ipcRenderer.on('hii:f12-shortcut', listener)

    return () => ipcRenderer.removeListener('hii:f12-shortcut', listener)
  },
  setPreviewShortcutActive: active => ipcRenderer.send('hii:previewShortcutActive', Boolean(active)),
  setPreviewGuestHidden: (webContentsId, hidden) =>
    ipcRenderer.send('hii:preview-guest-hidden', { webContentsId, hidden: Boolean(hidden) }),
  beginPreviewGuestActivity: webContentsId => ipcRenderer.invoke('hii:preview-guest-activity:begin', webContentsId),
  endPreviewGuestActivity: token => ipcRenderer.invoke('hii:preview-guest-activity:end', token),
  executePreviewGuestScript: (token, code) => ipcRenderer.invoke('hii:preview-guest-activity:script', token, code),
  syncPreviewSignins: request => ipcRenderer.invoke('hii:preview-signins:sync', request),
  migratePreviewSigninsForProfile: (request: { oldProfile: string; newProfile: string }) =>
    ipcRenderer.invoke('hii:preview-signins:profile-renamed', request),
  dropPreviewSigninsForProfile: (request: { profile: string }) =>
    ipcRenderer.invoke('hii:preview-signins:profile-deleted', request),
  openExternal: url => ipcRenderer.invoke('hii:openExternal', url),
  freeTierChallenge: {
    // Load the account service's challenge page in a hidden window (revealed
    // only if the page asks for the human). Resolves with how it ended.
    run: request => ipcRenderer.invoke('hii:freeTierChallenge:run', request)
  },
  mcpOauth: {
    // One-shot loopback listener for MCP OAuth against remote backends: bind
    // on this machine, hand redirectUri to mcp.servers.oauth.start, then wait
    // for the provider redirect and relay code/state via oauth.callback.
    listen: () => ipcRenderer.invoke('hii:mcp-oauth:listen'),
    wait: (id, timeoutMs) => ipcRenderer.invoke('hii:mcp-oauth:wait', id, timeoutMs),
    cancel: id => ipcRenderer.invoke('hii:mcp-oauth:cancel', id)
  },
  openPreviewInBrowser: url => ipcRenderer.invoke('hii:openPreviewInBrowser', url),
  reachPreviewUrl: url => ipcRenderer.invoke('hii:preview:reach', url),
  setActiveConnectionRoute: route => ipcRenderer.send('hii:connection:active-route', route),
  fetchLinkTitle: url => ipcRenderer.invoke('hii:fetchLinkTitle', url),
  resolveFavicon: url => ipcRenderer.invoke('hii:resolveFavicon', url),
  sanitizeWorkspaceCwd: cwd => ipcRenderer.invoke('hii:workspace:sanitize', cwd),
  settings: {
    getDefaultProjectDir: () => ipcRenderer.invoke('hii:setting:defaultProjectDir:get'),
    setDefaultProjectDir: dir => ipcRenderer.invoke('hii:setting:defaultProjectDir:set', dir),
    pickDefaultProjectDir: () => ipcRenderer.invoke('hii:setting:defaultProjectDir:pick')
  },
  preparedSubmissions: {
    read: () => ipcRenderer.invoke('hii:prepared-submissions:read'),
    update: (key, entry) => ipcRenderer.invoke('hii:prepared-submissions:update', key, entry),
    compareAndSet: (key, expected, entry) =>
      ipcRenderer.invoke('hii:prepared-submissions:compare-and-set', key, expected, entry)
  },
  zoom: {
    // Current zoom of this window, as { level, percent }.
    get: () => ipcRenderer.invoke('hii:zoom:get'),
    // Synchronous zoom factor (1 = 100%). Coordinate math needs it in the
    // same tick as the event it converts, so no IPC round-trip here.
    factor: () => webFrame.getZoomFactor(),
    setPercent: percent => ipcRenderer.send('hii:zoom:set-percent', percent),
    // Fires on every zoom change, including the Ctrl/Cmd +/-/0 shortcuts,
    // so the settings UI can stay in sync with the keyboard.
    onChanged: callback => {
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on('hii:zoom:changed', listener)

      return () => ipcRenderer.removeListener('hii:zoom:changed', listener)
    }
  },
  revealLogs: () => ipcRenderer.invoke('hii:logs:reveal'),
  getRecentLogs: () => ipcRenderer.invoke('hii:logs:recent'),
  // Fire-and-forget: persists a renderer error-boundary catch (with component
  // stack) to desktop.log so crashes survive the window (#79428).
  reportRendererError: report => ipcRenderer.send('hii:logs:renderer-error', report),
  logLine: (line: string): void => ipcRenderer.send('hii:logs:renderer-line', line),
  readDir: dirPath => ipcRenderer.invoke('hii:fs:readDir', dirPath),
  gitRoot: startPath => ipcRenderer.invoke('hii:fs:gitRoot', startPath),
  revealPath: targetPath => ipcRenderer.invoke('hii:fs:reveal', targetPath),
  openDir: dirPath => ipcRenderer.invoke('hii:fs:openDir', dirPath),
  desktopPluginsRoot: () => ipcRenderer.invoke('hii:fs:desktopPluginsRoot'),
  reconcileDesktopPlugins: async () => (await ipcRenderer.invoke('hii:fs:reconcileDesktopPlugins')).published,
  reconcileDesktopPluginsReport: () => ipcRenderer.invoke('hii:fs:reconcileDesktopPlugins'),
  logsRoot: (profile?: string) => ipcRenderer.invoke('hii:fs:logsRoot', profile),
  renamePath: (targetPath, newName) => ipcRenderer.invoke('hii:fs:rename', targetPath, newName),
  writeTextFile: (filePath, content) => ipcRenderer.invoke('hii:fs:writeText', filePath, content),
  trashPath: targetPath => ipcRenderer.invoke('hii:fs:trash', targetPath),
  pluginFiles: {
    request: (pluginId, labels) => ipcRenderer.invoke('hii:pluginFiles:request', pluginId, labels),
    grants: pluginId => ipcRenderer.invoke('hii:pluginFiles:grants', pluginId),
    revoke: (pluginId, folderId) => ipcRenderer.invoke('hii:pluginFiles:revoke', pluginId, folderId),
    op: (pluginId, request) => ipcRenderer.invoke('hii:pluginFiles:op', pluginId, request),
    onChanged: callback => {
      const listener = (_event, change) => callback(change)
      ipcRenderer.on('hii:pluginFiles:changed', listener)

      return () => ipcRenderer.removeListener('hii:pluginFiles:changed', listener)
    }
  },
  git: {
    worktreeList: repoPath => ipcRenderer.invoke('hii:git:worktreeList', repoPath),
    worktreeAdd: (repoPath, options) => ipcRenderer.invoke('hii:git:worktreeAdd', repoPath, options),
    worktreeRemove: (repoPath, worktreePath, options) =>
      ipcRenderer.invoke('hii:git:worktreeRemove', repoPath, worktreePath, options),
    branchSwitch: (repoPath, branch) => ipcRenderer.invoke('hii:git:branchSwitch', repoPath, branch),
    branchList: repoPath => ipcRenderer.invoke('hii:git:branchList', repoPath),
    baseBranchList: repoPath => ipcRenderer.invoke('hii:git:baseBranchList', repoPath),
    repoStatus: repoPath => ipcRenderer.invoke('hii:git:repoStatus', repoPath),
    fileDiff: (repoPath, filePath) => ipcRenderer.invoke('hii:git:fileDiff', repoPath, filePath),
    scanRepos: (roots, options) => ipcRenderer.invoke('hii:git:scanRepos', roots, options),
    review: {
      list: (repoPath, scope, baseRef) => ipcRenderer.invoke('hii:git:review:list', repoPath, scope, baseRef),
      diff: (repoPath, filePath, scope, baseRef, staged) =>
        ipcRenderer.invoke('hii:git:review:diff', repoPath, filePath, scope, baseRef, staged),
      stage: (repoPath, filePath) => ipcRenderer.invoke('hii:git:review:stage', repoPath, filePath),
      unstage: (repoPath, filePath) => ipcRenderer.invoke('hii:git:review:unstage', repoPath, filePath),
      revert: (repoPath, filePath) => ipcRenderer.invoke('hii:git:review:revert', repoPath, filePath),
      revParse: (repoPath, ref) => ipcRenderer.invoke('hii:git:review:revParse', repoPath, ref),
      commit: (repoPath, message, push) => ipcRenderer.invoke('hii:git:review:commit', repoPath, message, push),
      commitContext: repoPath => ipcRenderer.invoke('hii:git:review:commitContext', repoPath),
      push: repoPath => ipcRenderer.invoke('hii:git:review:push', repoPath),
      shipInfo: repoPath => ipcRenderer.invoke('hii:git:review:shipInfo', repoPath),
      prList: (repoPath, branches, numbers) =>
        ipcRenderer.invoke('hii:git:review:prList', repoPath, branches, numbers),
      createPr: repoPath => ipcRenderer.invoke('hii:git:review:createPr', repoPath)
    }
  },
  terminal: {
    attach: id => ipcRenderer.invoke('hii:terminal:attach', id),
    cwd: id => ipcRenderer.invoke('hii:terminal:cwd', id),
    dispose: id => ipcRenderer.invoke('hii:terminal:dispose', id),
    resize: (id, size) => ipcRenderer.invoke('hii:terminal:resize', id, size),
    start: options => ipcRenderer.invoke('hii:terminal:start', options),
    write: (id, data) => ipcRenderer.invoke('hii:terminal:write', id, data),
    onData: (id, callback) => {
      const channel = `hii:terminal:${id}:data`
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on(channel, listener)

      return () => ipcRenderer.removeListener(channel, listener)
    },
    onExit: (id, callback) => {
      const channel = `hii:terminal:${id}:exit`
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on(channel, listener)

      return () => ipcRenderer.removeListener(channel, listener)
    }
  },
  onClosePreviewRequested: callback => {
    const listener = () => callback()
    ipcRenderer.on('hii:close-preview-requested', listener)

    return () => ipcRenderer.removeListener('hii:close-preview-requested', listener)
  },
  onPreviewNav: callback => {
    const listener = (_event, command) => callback(command)
    ipcRenderer.on('hii:preview-nav', listener)

    return () => ipcRenderer.removeListener('hii:preview-nav', listener)
  },
  onOpenFolderRequested: callback => {
    const listener = () => callback()
    ipcRenderer.on('hii:open-folder-requested', listener)

    return () => ipcRenderer.removeListener('hii:open-folder-requested', listener)
  },
  onOpenUpdatesRequested: callback => {
    const listener = () => callback()
    ipcRenderer.on('hii:open-updates', listener)

    return () => ipcRenderer.removeListener('hii:open-updates', listener)
  },
  onDeepLink: callback => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('hii:deep-link', listener)

    return () => ipcRenderer.removeListener('hii:deep-link', listener)
  },
  signalDeepLinkReady: () => ipcRenderer.invoke('hii:deep-link-ready'),
  probePluginRepo: payload => ipcRenderer.invoke('hii:plugin:probe', payload),
  installDesktopPlugin: payload => ipcRenderer.invoke('hii:plugin:installDesktop', payload),
  removeDesktopPlugin: payload => ipcRenderer.invoke('hii:plugin:removeDesktop', payload),
  onWindowStateChanged: callback => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('hii:window-state-changed', listener)

    return () => ipcRenderer.removeListener('hii:window-state-changed', listener)
  },
  onFocusSession: callback => {
    const listener = (_event, sessionId) => callback(sessionId)
    ipcRenderer.on('hii:focus-session', listener)

    return () => ipcRenderer.removeListener('hii:focus-session', listener)
  },
  onNotificationAction: callback => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('hii:notification-action', listener)

    return () => ipcRenderer.removeListener('hii:notification-action', listener)
  },
  onNotificationActivate: callback => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('hii:notification-activate', listener)

    return () => ipcRenderer.removeListener('hii:notification-activate', listener)
  },
  onExternalOpenFailed: callback => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('hii:external-open-failed', listener)

    return () => ipcRenderer.removeListener('hii:external-open-failed', listener)
  },
  onPreviewFileChanged: callback => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('hii:preview-file-changed', listener)

    return () => ipcRenderer.removeListener('hii:preview-file-changed', listener)
  },
  onBackendExit: callback => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('hii:backend-exit', listener)

    return () => ipcRenderer.removeListener('hii:backend-exit', listener)
  },
  // Soft gateway-mode apply finished tearing down the primary backend. Renderer
  // should wipe session lists + re-dial without a window reload.
  onConnectionApplied: callback => {
    const listener = () => callback()
    ipcRenderer.on('hii:connection:applied', listener)

    return () => ipcRenderer.removeListener('hii:connection:applied', listener)
  },
  onPowerResume: callback => {
    const listener = () => callback()
    ipcRenderer.on('hii:power-resume', listener)

    return () => ipcRenderer.removeListener('hii:power-resume', listener)
  },
  // AC ↔ battery transitions; renderers slow their backstop polls on battery.
  getOnBattery: () => ipcRenderer.invoke('hii:power-battery:get'),
  onBatteryChanged: callback => {
    const listener = (_event, onBattery) => callback(Boolean(onBattery))
    ipcRenderer.on('hii:power-battery', listener)

    return () => ipcRenderer.removeListener('hii:power-battery', listener)
  },
  onBootProgress: callback => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('hii:boot-progress', listener)

    return () => ipcRenderer.removeListener('hii:boot-progress', listener)
  },
  // First-launch bootstrap progress -- emitted by the install.ps1 stage
  // runner in main.ts (apps/desktop/electron/bootstrap-runner.ts).
  // Renderer's install overlay subscribes to live events and queries the
  // current snapshot via getBootstrapState() to recover after a devtools
  // reload mid-bootstrap.
  getBootstrapState: () => ipcRenderer.invoke('hii:bootstrap:get'),
  probeLocalBackend: () => ipcRenderer.invoke('hii:local-backend:probe'),
  continueBootstrapLocal: () => ipcRenderer.invoke('hii:bootstrap:continue-local'),
  recycleBackend: profile => ipcRenderer.invoke('hii:backend:recycle', profile),
  resetBootstrap: () => ipcRenderer.invoke('hii:bootstrap:reset'),
  updateHold: {
    recheck: () => ipcRenderer.invoke('hii:update-hold:recheck'),
    quit: () => ipcRenderer.invoke('hii:update-hold:quit'),
    startAnyway: (request: { holdId: string; confirmed: true }) =>
      ipcRenderer.invoke('hii:update-hold:start-anyway', request)
  },
  repairBootstrap: () => ipcRenderer.invoke('hii:bootstrap:repair'),
  cancelBootstrap: () => ipcRenderer.invoke('hii:bootstrap:cancel'),
  onBootstrapEvent: callback => {
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('hii:bootstrap:event', listener)

    return () => ipcRenderer.removeListener('hii:bootstrap:event', listener)
  },
  getVersion: (scope?: { connectionId?: string; profile?: string }) => ipcRenderer.invoke('hii:version', scope),
  relaunchApp: () => ipcRenderer.invoke('hii:app:relaunch'),
  getMachineProfile: () => ipcRenderer.invoke('hii:machine:profile'),
  getRemoteDisplayReason: () => ipcRenderer.invoke('hii:get-remote-display-reason'),
  uninstall: {
    summary: () => ipcRenderer.invoke('hii:uninstall:summary'),
    run: mode => ipcRenderer.invoke('hii:uninstall:run', { mode }),
    openAppsSettings: () => ipcRenderer.invoke('hii:uninstall:openAppsSettings')
  },
  updates: {
    check: opts => ipcRenderer.invoke('hii:updates:check', opts),
    apply: opts => ipcRenderer.invoke('hii:updates:apply', opts),
    setChannel: name => ipcRenderer.invoke('hii:updates:channel:set', name),
    onProgress: callback => {
      const listener = (_event, payload) => callback(payload)
      ipcRenderer.on('hii:updates:progress', listener)

      return () => ipcRenderer.removeListener('hii:updates:progress', listener)
    },
    takePendingRun: () => ipcRenderer.invoke('hii:updates:metric:take'),
    ackPendingRun: sent => ipcRenderer.invoke('hii:updates:metric:ack', sent),
    onPendingRun: callback => {
      const listener = () => callback()
      ipcRenderer.on('hii:updates:metric:pending', listener)

      return () => ipcRenderer.removeListener('hii:updates:metric:pending', listener)
    }
  },
  desktopMetrics: {
    setEnabled: (on, profile) => ipcRenderer.invoke('hii:desktop-metrics:set-enabled', on, profile),
    takeRendererCrashes: () => ipcRenderer.invoke('hii:desktop-metrics:crash:take'),
    ackRendererCrashes: sent => ipcRenderer.invoke('hii:desktop-metrics:crash:ack', sent)
  },
  themes: {
    fetchMarketplace: id => ipcRenderer.invoke('hii:vscode-theme:fetch', id),
    searchMarketplace: query => ipcRenderer.invoke('hii:vscode-theme:search', query)
  },
  // Find-in-page (Ctrl/Cmd+F): delegates to Electron's
  // webContents.findInPage on the IPC sender's window so a Cmd+F pressed
  // in a secondary session window searches THAT window, not the primary.
  // `onFoundInPage` returns the unsubscribe fn; the renderer wires it via
  // `initFindInPageListener` in store/find-in-page.ts and tears it down
  // when the FindBar unmounts.
  findInPage: (query, options) => ipcRenderer.invoke('hii:find-in-page', query, options),
  stopFindInPage: () => ipcRenderer.invoke('hii:stop-find-in-page'),
  onFoundInPage: callback => {
    const listener = (_event, result) => callback(result)
    ipcRenderer.on('hii:found-in-page', listener)

    return () => ipcRenderer.removeListener('hii:found-in-page', listener)
  },
  // Main-process `before-input-event` forwards Ctrl/Cmd+F here so renderer
  // can open the FindBar even when the GTK compositor has already grabbed
  // the chord at the windowing layer (#81727).
  onOpenFindBarRequested: callback => {
    const listener = () => callback()
    ipcRenderer.on('hii:open-find-bar', listener)

    return () => ipcRenderer.removeListener('hii:open-find-bar', listener)
  }
})
