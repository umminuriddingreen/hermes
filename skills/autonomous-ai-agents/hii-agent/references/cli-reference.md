# hii CLI Reference

Live sources when anything looks stale: `hii --help`, `hii <command> --help`,
https://hii-agent.nousresearch.com/docs/reference/cli-commands

### Global Flags

```
hii [flags] [command]        (no subcommand = interactive chat)

  --version, -V             Show version
  -z, --oneshot PROMPT      One-shot: print ONLY the final response (for scripts/pipes)
  -m MODEL  --provider P    Model/provider override for this invocation
  -t, --toolsets LIST       Comma-separated toolsets for this invocation
  --resume, -r SESSION      Resume session by ID or title
  --continue, -c [NAME]     Resume by name, or most recent session
  --worktree, -w            Isolated git worktree mode (parallel agents)
  --skills, -s SKILL        Preload skills (comma-separate or repeat)
  --profile, -p NAME        Use a named profile
  --yolo                    Skip dangerous command approval
  --tui / --cli             Force the Ink TUI / classic REPL
  --ignore-rules            Skip AGENTS.md/SOUL.md/memory/skill injection
  --safe-mode               Disable ALL customizations (troubleshooting)
  --pass-session-id         Include session ID in system prompt
```

### Chat

```
hii chat [flags]
  -q, --query TEXT          Single query, non-interactive
  --image PATH              Attach a local image to a single query
  -Q, --quiet               Suppress banner, spinner, tool previews
  --checkpoints             Enable filesystem checkpoints (/rollback)
  --max-turns N             Cap tool-calling iterations
  --source TAG              Session source tag (default: cli)
```
(plus the global flags above)

### Configuration

```
hii setup [section]      Wizard (model|tts|terminal|gateway|tools|agent)
hii model                Interactive model/provider picker
hii fallback [add|remove|list]  Fallback provider chain
hii config [show|edit|get|set|unset|path|env-path|check|migrate]
hii login / logout       OAuth sign-in / clear stored auth
hii doctor [--fix]       Check dependencies and config
hii status [--full]      Component summary (--full: every section)
```

### Tools & Skills

```
hii tools [list|enable NAME|disable NAME]   Per-platform toolsets (curses UI with no args)

hii skills list|browse|search QUERY|inspect ID
hii skills install ID    Hub identifier OR a direct https://…/SKILL.md URL
hii skills config        Enable/disable skills per platform
hii skills check|update|uninstall|publish PATH
hii skills tap add REPO  Add a GitHub repo as a skill source
hii bundles              Skill bundles (one /<name> alias loads several skills)
```

### MCP Servers

```
hii mcp add NAME (--url or --command) | remove | list | test NAME
hii mcp catalog | install NAME     Curated catalog install
hii mcp configure NAME             Toggle tool selection
hii mcp-serve                      Run hii as an MCP server (mcp-serve plugin)
```
Details (transport, tool discovery, catalog): `references/native-mcp.md`.

### Gateway (Messaging Platforms)

```
hii gateway run|install|start|stop|restart|status|setup
```

20+ platforms: Telegram, Discord, Slack, WhatsApp (Baileys + Business Cloud API), iMessage (Photon — `hii photon setup`), Signal, Email, SMS, Matrix, Mattermost, Teams, LINE, SimpleX, ntfy, Google Chat, Home Assistant, DingTalk, Feishu, WeCom, Weixin, API Server, Webhooks. Open WebUI connects via the API Server adapter. Most adapters ship under `plugins/platforms/`.
Docs: https://hii-agent.nousresearch.com/docs/user-guide/messaging/

### Sessions

```
hii sessions list|browse|rename ID TITLE|delete ID|export OUT|prune|stats
```

### Cron / Webhooks

```
hii cron list|create SCHED|edit ID|pause|resume|run ID|remove|status
    Schedules: '30m', 'every 2h', '0 9 * * *', ISO timestamp
hii webhook subscribe NAME|list|remove NAME|test NAME
```
Webhook payloads/routes: `references/webhooks.md`.

### Profiles

```
hii profile list|create NAME (--clone|--clone-all|--clone-from)|use|show|delete
hii profile rename A B | alias NAME | export NAME | import FILE
hii profile migrate-identity A B   Retry a completed rename's session/routing identity migration
```

### Credentials & Pools

```
hii auth                 Interactive credential manager
hii auth add [PROVIDER]  Add OAuth or API-key credential (nous, openai-codex, qwen-oauth, …)
hii auth list|remove P IDX|reset PROVIDER|status
```
Multiple credentials per provider form a pool that rotates automatically and skips exhausted keys.

### Other

```
hii desktop / gui        Native desktop app
hii dashboard            Web admin panel + embedded chat (--stop / --status)
hii proxy                OpenAI-compatible local proxy backed by an OAuth provider
hii portal               Quick setup / sign in via Nous Portal
hii kanban <verb>        Multi-agent work-queue board
hii project              Named multi-folder workspaces (see references/projects-and-folders.md)
hii skin list|use|set    Switch/tweak skins (see references/themes.md)
hii pets <verb>          Pet mascots (see references/petdex.md)
hii memory setup|status|off|reset   Memory provider
hii secrets bitwarden|onepassword   External secret stores
hii moa                  Mixture-of-Agents slots
hii hooks / security / backup / import / checkpoints / console
hii logs [-f] [errors]   View agent/error logs
hii send                 One-off message through a gateway platform
hii pairing / plugins / insights / journey / computer-use
hii acp                  ACP server (IDE integration)
hii completion bash|zsh|fish
hii update / uninstall
```

Plugin- and provider-supplied subcommands (e.g. `hii photon setup`) only appear once their plugin is installed/active. Importing from OpenClaw, Claude Code, Codex CLI or Cursor (`hii import-agent <agent>`, plus the older `hii claw migrate|cleanup`) comes from the `agent-importers` plugin; a fresh `hii setup` that finds one of those agents offers to install it.

### Where to Find Things

| Looking for... | Location |
|---|---|
| Config options | `hii config edit` · [Configuration docs](https://hii-agent.nousresearch.com/docs/user-guide/configuration) |
| Tools / toolsets | `hii tools list` · [Tools reference](https://hii-agent.nousresearch.com/docs/reference/tools-reference) |
| Skills catalog | `hii skills browse` · [Skills catalog](https://hii-agent.nousresearch.com/docs/reference/skills-catalog) |
| Provider setup | `hii model` · [Providers guide](https://hii-agent.nousresearch.com/docs/integrations/providers) |
| Env variables | `hii config env-path` · [Env vars reference](https://hii-agent.nousresearch.com/docs/reference/environment-variables) |
| Gateway logs | `~/.hii/logs/gateway.log` (or `hii logs`) |
| Sessions | `hii sessions browse` (reads state.db) |
