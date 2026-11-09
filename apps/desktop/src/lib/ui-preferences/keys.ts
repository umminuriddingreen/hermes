/**
 * Which persisted keys are machine-level UI preferences (#145213).
 *
 * Only these leave localStorage for the machine's shared store, so native
 * Desktop and every browser that opens this machine's Webapp show the same
 * choices. Scoped families keep their scope inside the key name (a
 * `….profile.<name>` or per-connection suffix): only the location changes.
 *
 * Deliberately NOT here (they stay in this browser/window):
 * - credentials, grants and connection config: gateway registry, custom model
 *   endpoints, plugin decisions and preview-script grants, embed permissions;
 * - per-window or per-device runtime state: layout tree, open tiles and tabs,
 *   last route/session, scroll, zoom, pet and popout geometry, keep-awake;
 * - drafts, queues, journals and caches: composer queue, in-flight turns,
 *   pending/prepared submissions, previews, pricing, backend skin cache, the
 *   "provider configured" onboarding cache (each backend answers that itself);
 * - one-off notices: butterbar, update and real-profile prompts.
 */

const SHARED_KEYS: ReadonlySet<string> = new Set([
  // Appearance.
  'hii-desktop-theme-v2',
  'hii-desktop-mode-v1',
  'hii-desktop-profile-themes-v1',
  'hii-desktop-profile-modes-v1',
  'hii-desktop-user-themes-v1',
  'hii.desktop.backdrop.v1',
  'hii.desktop.chat-text-scale.v1',
  'hii.desktop.interfaceMode.v1',
  'hii.desktop.textDirection',
  'hii.desktop.translucency.v2',
  'hii.desktop.user-bubble-transparency.v1',
  // Sessions sidebar and profile rail.
  'hii.desktop.agentsGroupedByWorkspace',
  'hii.desktop.profileColors',
  'hii.desktop.profileOrder',
  'hii.desktop.profileRailVisible',
  'hii.desktop.sessionListDensity',
  'hii.desktop.sessionOrder',
  'hii.desktop.sessionOrder.manual',
  'hii.desktop.showAllProfiles',
  'hii.desktop.sidebarAgentsGrouped.allProfiles',
  'hii.desktop.sidebarCardRows',
  'hii.desktop.sidebarGrouping',
  'hii.desktop.sidebarGrouping.allProfiles',
  'hii.desktop.sidebarRowMeta',
  'hii.desktop.sidebarShowAllSessions',
  'hii.desktop.sidebarShowArchived',
  'hii.desktop.sidebarSortKey',
  // Status bar.
  'hii.desktop.statusbarHidden.v2',
  'hii.desktop.statusbarVisible.v2',
  // Transcript and tools.
  'hii.desktop.hideThreadTimeline',
  'hii.desktop.reasoning.collapsedByDefault',
  'hii.desktop.toolView.hideCodeDiffs',
  'hii.desktop.toolView.technical',
  // Shell, panes and behaviour.
  'hii.desktop.alwaysExternalLinks.v1',
  'hii.desktop.capabilities.catalogCardView',
  'hii.desktop.composerPopout.enabled',
  'hii.desktop.composerPopout.gesturesEnabled',
  'hii.desktop.files.showIgnored',
  'hii.desktop.keybinds',
  'hii.desktop.layoutPresets.v2',
  'hii.desktop.panesFlipped',
  'hii.desktop.tabStripDefault',
  'hii.desktop.titlebarAppActions',
  // Guidance: what the user already skipped, saw or dismissed does not come
  // back in every new browser or origin (#145600).
  'hii-onboarding-skipped-v1',
  'hii.desktop.tips.last.v1',
  'hii.desktop.tips.next.v1',
  'hii.desktop.tips.retired.v1',
  'hii.desktop.tips.rotation.v1',
  'hii.desktop.tips.shownAt.v1',
  'hii.desktop.tours.v1',
  // Sound and media.
  'hii.desktop.autoSpeakReplies',
  'hii.desktop.completionSoundVariantId',
  'hii.desktop.hapticsMuted',
  'hii.desktop.videoPlaybackSpeed',
  // Model picker.
  'hii.desktop.collapsed-providers',
  'hii.desktop.favorite-models',
  // visible-models is a diff against known-models: they only make sense together.
  'hii.desktop.known-models',
  'hii.desktop.model-presets',
  'hii.desktop.visible-models'
])

/** Families whose scope rides in the key suffix (gateway aliases/order/collapsed). */
const SHARED_PREFIXES: readonly string[] = ['hii.desktop.sidebar.gatewayGroups.v1.']

export function isSharedPreferenceKey(key: string): boolean {
  return SHARED_KEYS.has(key) || SHARED_PREFIXES.some(prefix => key.startsWith(prefix))
}
