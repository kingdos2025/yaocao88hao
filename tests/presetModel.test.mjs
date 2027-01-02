import assert from 'node:assert/strict'
import test from 'node:test'
import {
  GLOBAL_PROMPT_GROUP_ID,
  ST_GLOBAL_PROMPT_GROUP_ID,
  activeOrderGroup,
  groupLabel,
} from '../src/modules/SillyTavernTool/presets/presetModel.js'

test('activeOrderGroup prefers the standard SillyTavern global group', () => {
  const legacy = { character_id: GLOBAL_PROMPT_GROUP_ID, order: [{ identifier: 'legacy', enabled: true }] }
  const standard = { character_id: ST_GLOBAL_PROMPT_GROUP_ID, order: [{ identifier: 'standard', enabled: true }] }
  const selected = activeOrderGroup([legacy, standard])

  assert.equal(selected, standard)
  assert.equal(groupLabel(selected, 1), '全局默认顺序 (#100001)')
})

test('activeOrderGroup keeps compatibility with legacy #100000 groups', () => {
  const legacy = { character_id: GLOBAL_PROMPT_GROUP_ID, order: [] }
  const custom = { character_id: 42, order: [] }

  assert.equal(activeOrderGroup([legacy, custom]), legacy)
  assert.equal(groupLabel(legacy, 0), '全局默认顺序 (#100000)')
})

test('activeOrderGroup falls back to the first custom group', () => {
  const first = { character_id: 42, order: [] }
  const second = { character_id: 43, order: [] }

  assert.equal(activeOrderGroup([first, second]), first)
  assert.equal(groupLabel(first, 0), '角色专属顺序 (#42)')
  assert.equal(activeOrderGroup([]), null)
})
