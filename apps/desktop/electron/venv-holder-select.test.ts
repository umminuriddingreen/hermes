import assert from 'node:assert/strict'

import { test } from 'vitest'

import { hasWindowsPathPrefix, isExternalVenvHolder, ishiiOwnedVenvDaemon } from './venv-holder-select'

const SCRIPTS = 'C:\\hii\\venv\\Scripts'

test('matches the hindsight daemon shim (exe under venv Scripts + hindsight cmdline)', () => {
  assert.equal(
    ishiiOwnedVenvDaemon(
      'C:\\hii\\venv\\Scripts\\pythonw.exe',
      'C:\\hii\\venv\\Scripts\\pythonw.exe -m hindsight_api.main --daemon --idle-timeout 300 --port 9177',
      SCRIPTS
    ),
    true
  )
})

test('Windows path prefix match is ordinal case-insensitive', () => {
  assert.equal(
    ishiiOwnedVenvDaemon(
      'c:\\hii\\venv\\scripts\\python.exe',
      'python.exe -m hindsight_api.main --daemon',
      'C:\\hii\\venv\\Scripts'
    ),
    true
  )
})

test('excludes external venv holders that are not the hindsight daemon', () => {
  // a user terminal running the hii CLI from the venv — must NOT be killed
  assert.equal(ishiiOwnedVenvDaemon('C:\\hii\\venv\\Scripts\\hii.exe', 'hii chat -q "hi"', SCRIPTS), false)
  // an unrelated python script using the venv interpreter
  assert.equal(
    ishiiOwnedVenvDaemon('C:\\hii\\venv\\Scripts\\python.exe', 'python C:\\tools\\import.py', SCRIPTS),
    false
  )
})

test('excludes exes outside the venv even when the cmdline mentions hindsight', () => {
  assert.equal(
    ishiiOwnedVenvDaemon('C:\\Other\\pythonw.exe', 'pythonw -m hindsight_api.main --daemon', SCRIPTS),
    false
  )
})

test('prefix boundary: sibling dirs (ScriptsX) do not match', () => {
  assert.equal(hasWindowsPathPrefix('C:\\hii\\venv\\ScriptsX\\python.exe', SCRIPTS), false)
  assert.equal(hasWindowsPathPrefix('C:\\hii\\venv\\Scripts\\python.exe', SCRIPTS), true)
})

test('null/undefined fields never match', () => {
  assert.equal(ishiiOwnedVenvDaemon(null, 'x', SCRIPTS), false)
  assert.equal(ishiiOwnedVenvDaemon('C:\\hii\\venv\\Scripts\\pythonw.exe', null, SCRIPTS), false)
  assert.equal(ishiiOwnedVenvDaemon(undefined, undefined, SCRIPTS), false)
})

// --- isExternalVenvHolder (#62311) ------------------------------------------

test('matches the autostart gateway shim (hii.exe under venv Scripts)', () => {
  assert.equal(
    isExternalVenvHolder(
      'C:\\hii\\venv\\Scripts\\hii.exe',
      '"C:\\hii\\venv\\Scripts\\hii.exe" gateway run --external-supervisor',
      SCRIPTS
    ),
    true
  )
})

test('matches the dashboard scheduled task (python -m hii_cli / -m hii)', () => {
  assert.equal(
    isExternalVenvHolder(
      'C:\\hii\\venv\\Scripts\\python.exe',
      '"C:\\hii\\venv\\Scripts\\python.exe" -m hii_cli.main dashboard',
      SCRIPTS
    ),
    true
  )
  assert.equal(
    isExternalVenvHolder('C:\\hii\\venv\\Scripts\\pythonw.exe', 'pythonw.exe -m hii serve', SCRIPTS),
    true
  )
})

test('never matches an unrelated process that merely borrows the venv interpreter', () => {
  // a user's own script running on the venv python — NOT hii, must NOT be killed
  assert.equal(
    isExternalVenvHolder('C:\\hii\\venv\\Scripts\\python.exe', 'python C:\\tools\\import.py', SCRIPTS),
    false
  )
  // hindsight daemon is selected by ishiiOwnedVenvDaemon, not here
  assert.equal(
    isExternalVenvHolder('C:\\hii\\venv\\Scripts\\pythonw.exe', 'pythonw -m hindsight_api.main --daemon', SCRIPTS),
    false
  )
})

test('never matches a process outside the venv, even with hii in the cmdline', () => {
  // an editor / shell whose command line mentions the install root (#62445 regression guard)
  assert.equal(
    isExternalVenvHolder('C:\\Windows\\System32\\cmd.exe', 'cmd /c cd C:\\hii\\venv\\Scripts && dir', SCRIPTS),
    false
  )
  assert.equal(isExternalVenvHolder('C:\\Other\\hii.exe', 'hii gateway run', SCRIPTS), false)
})

test('sibling-dir and boundary safety for the external selector', () => {
  assert.equal(isExternalVenvHolder('C:\\hii\\venv\\ScriptsX\\hii.exe', 'hii gateway run', SCRIPTS), false)
  assert.equal(isExternalVenvHolder(null, 'hii gateway run', SCRIPTS), false)
  assert.equal(isExternalVenvHolder('C:\\hii\\venv\\Scripts\\hii.exe', null, SCRIPTS), false)
})
