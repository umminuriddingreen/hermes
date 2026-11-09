import { describe, expect, it } from 'vitest'

import { commandLineIshiiRuntime } from './hii-process'

// HX003: process identity comes from a whole argv TOKEN, never an argv substring.
describe('commandLineIshiiRuntime (HX003 token matching)', () => {
  it('matches a real hii gateway command line', () => {
    expect(commandLineIshiiRuntime('hii\0gateway\0run')).toBe(true)
    expect(commandLineIshiiRuntime('hii gateway run')).toBe(true)
    expect(commandLineIshiiRuntime('hii --profile work gateway run')).toBe(true)
  })

  it('matches a hii launched by an interpreter (basename of a path token)', () => {
    expect(commandLineIshiiRuntime('/venv/bin/python\0/venv/bin/hii\0gateway\0run')).toBe(true)
    expect(commandLineIshiiRuntime('C:\\hii\\hii.exe gateway run')).toBe(true)
  })

  // The bug this replaces: a bare `.includes('hii')` matched any of these.
  it('does NOT match an unrelated process whose path merely contains "hii"', () => {
    expect(commandLineIshiiRuntime('vim /home/user/hii-notes.txt')).toBe(false)
    expect(commandLineIshiiRuntime('/opt/hiibrew/bin/tool --run')).toBe(false)
    expect(commandLineIshiiRuntime('node /srv/hii-dashboard/server.js')).toBe(false)
    expect(commandLineIshiiRuntime('cat ~/.hii/config.yaml')).toBe(false)
  })

  // G2 (#150283): the real unmanaged-gateway launch is `python -m hii_cli.main … gateway
  // run`, which the executable-basename-only matcher REJECTED — so findRunningGatewayProfiles
  // missed a live gateway at first launch / profile repair. Mirror the canonical Python matcher
  // (gateway.status.looks_like_gateway_command_line): recognize the module entry point, by argv
  // TOKENS not a substring, carrying the gateway subcommand.
  it('matches a module-launched gateway (python -m hii_cli.main … gateway run)', () => {
    expect(commandLineIshiiRuntime('python\0-m\0hii_cli.main\0-p\0x\0gateway\0run')).toBe(true)
    expect(commandLineIshiiRuntime('python -m hii_cli.main -p x gateway run')).toBe(true)
    expect(commandLineIshiiRuntime('/venv/bin/python /venv/lib/hii_cli/main.py gateway run')).toBe(true)
    expect(commandLineIshiiRuntime('python -m hii_cli.main --profile work gateway run')).toBe(true)
  })

  it('does NOT match a module entry without the gateway subcommand, nor an unrelated hii-tool path', () => {
    // A hii_cli.main invocation that is not a gateway (e.g. `chat`) is not a running gateway.
    expect(commandLineIshiiRuntime('python -m hii_cli.main chat')).toBe(false)
    // HX003: no substring; an unrelated tool whose path contains "hii" is never a runtime.
    expect(commandLineIshiiRuntime('/opt/hii-tool/foo gateway run')).toBe(false)
    // `-p gateway` is a profile value, not a subcommand.
    expect(commandLineIshiiRuntime('python -m hii_cli.main -p gateway chat')).toBe(false)
  })
})
