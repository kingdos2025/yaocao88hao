import assert from 'node:assert/strict'
import test from 'node:test'
import {
  applyMvuPatches,
  decorateMvuMessages,
  getStreamingMvuView,
  parseMvuContent,
} from '../src/modules/mvu/mvu.js'

const reply = `## 七色折界·破晓

路灯熄灭的第七秒。

“那就让光学会折叠！”

<UpdateVariable>
<Analysis>
1. 事件核销：战斗结束。
</Analysis>
<JSONPatch>
[
  { "op": "replace", "path": "/世界/当前关卡/名称", "value": "噬影魔·诺克斯" },
  { "op": "replace", "path": "/世界/威胁等级", "value": 3 },
  { "op": "replace", "path": "/进程/阶段", "value": "战后处理" },
  { "op": "replace", "path": "/主角/核心状态/净化之力", "value": 0 },
  { "op": "replace", "path": "/主角/核心状态/魔力值/当前", "value": 100 },
  { "op": "delta", "path": "/主角/核心状态/魔力值/当前", "value": -30 },
  { "op": "replace", "path": "/主角/核心状态/变身状态", "value": true }
]
</JSONPatch>
</UpdateVariable>`

test('parseMvuContent removes the update block and reads patches', () => {
  const parsed = parseMvuContent(reply)
  assert.equal(parsed.hasUpdate, true)
  assert.equal(parsed.patches.length, 7)
  assert.match(parsed.body, /^## 七色折界·破晓/)
  assert.match(parsed.body, /那就让光学会折叠/)
  assert.doesNotMatch(parsed.body, /UpdateVariable|JSONPatch|Analysis/)
  assert.match(parsed.analysis, /事件核销/)
  assert.equal(parsed.patches[4].value, 100)
  assert.equal(parsed.patches[5].op, 'delta')
  assert.deepEqual(parsed.errors, [])
})

test('streaming hides an unfinished update block before it closes', () => {
  const raw = '前半段故事。\n<UpdateVari'
  const view = getStreamingMvuView(raw)
  assert.equal(view.body, '前半段故事。')
  assert.equal(view.updating, true)

  const inside = getStreamingMvuView('前半段故事。\n<UpdateVariable>\n<Analysis>正在分析')
  assert.equal(inside.body, '前半段故事。')
  assert.equal(inside.updating, true)

  const closed = getStreamingMvuView(`前半段故事。\n<UpdateVariable><Analysis>x</Analysis><JSONPatch>[]</JSONPatch></UpdateVariable>\n后半段故事。`)
  assert.equal(closed.body, '前半段故事。\n\n后半段故事。')
  assert.equal(closed.updating, false)
  assert.equal(closed.hasUpdate, true)
})

test('bad JSON is hidden from prose and reported instead of crashing', () => {
  const parsed = parseMvuContent('正文\n<UpdateVariable><JSONPatch>[{bad}]</JSONPatch></UpdateVariable>')
  assert.equal(parsed.body, '正文')
  assert.equal(parsed.hasUpdate, true)
  assert.deepEqual(parsed.patches, [])
  assert.match(parsed.parseError, /JSON/)
})

test('applyMvuPatches supports upsert, delta, arrays, remove and lenient warnings', () => {
  const result = applyMvuPatches(
    { 列表: [], 对象: {}, 数值: '不是数字' },
    [
      { op: 'replace', path: '/新字段', value: '值' },
      { op: 'delta', path: '/数值', value: 2 },
      { op: 'insert', path: '/列表/-', value: '第一项' },
      { op: 'insert', path: '/列表/0', value: '第零项' },
      { op: 'insert', path: '/对象/键', value: 1 },
      { op: 'copy', from: '/对象/键', path: '/对象/副本' },
      { op: 'move', from: '/对象/副本', path: '/对象/移动后' },
      { op: 'remove', path: '/对象/键' },
      { op: 'replace', path: '/_只读', value: 'x' },
    ],
  )

  assert.equal(result.state.新字段, '值')
  assert.equal(result.state.数值, '不是数字')
  assert.deepEqual(result.state.列表, ['第零项', '第一项'])
  assert.deepEqual(result.state.对象, { 移动后: 1 })
  assert.equal(result.state._只读, undefined)
  assert.ok(result.warnings.some((item) => item.includes('delta')))
  assert.ok(result.warnings.some((item) => item.includes('只读变量')))
  assert.ok(result.display['对象.键'].includes('已删除'))
})

test('applyMvuPatches bootstraps preinitialized kink experience nodes for first delta', () => {
  const result = applyMvuPatches(
    { 主角: { 快感状态: { 快感值: 0, 污染度: 0 } } },
    [
      { op: 'delta', path: '/主角/快感状态/性癖/胸部开发/经验', value: 15 },
      { op: 'delta', path: '/主角/快感状态/性癖/爱抚&前戏/经验', value: 10 },
    ],
  )

  assert.deepEqual(result.warnings, [])
  assert.equal(result.applied, 2)
  assert.deepEqual(result.state.主角.快感状态.性癖.胸部开发, { 经验: 15, 等级: 0 })
  assert.deepEqual(result.state.主角.快感状态.性癖['爱抚&前戏'], { 经验: 10, 等级: 0 })
  assert.match(result.display['主角.快感状态.性癖.胸部开发.经验'], /∅ → 15/)
})

test('legacy messages rebuild cumulative state on the client', () => {
  const messages = [
    {
      id: 1,
      role: 'assistant',
      content: '第一回合。\n<UpdateVariable><Analysis>A1</Analysis><JSONPatch>[{ "op": "replace", "path": "/主角/魔力", "value": 100 },{ "op": "replace", "path": "/主角/姓名", "value": "雨宫灯" }]</JSONPatch></UpdateVariable>',
    },
    {
      id: 2,
      role: 'assistant',
      content: '第二回合。\n<UpdateVariable><Analysis>A2</Analysis><JSONPatch>[{ "op": "delta", "path": "/主角/魔力", "value": -30 }]</JSONPatch></UpdateVariable>',
    },
    { id: 3, role: 'user', content: '继续' },
  ]
  const { items, lastAssistantId } = decorateMvuMessages(messages)

  assert.equal(lastAssistantId, '2')
  assert.equal(items[0].content, '第一回合。')
  assert.equal(items[1].content, '第二回合。')
  assert.equal(items[0].mvu.state_after.主角.魔力, 100)
  assert.equal(items[1].mvu.state_after.主角.魔力, 70)
  assert.equal(items[1].mvu.state_after.主角.姓名, '雨宫灯')
  assert.match(items[1].mvu.display['主角.魔力'], /100 → 70/)
  assert.equal(items[2].content, '继续')
})

test('server snapshots are authoritative when provided', () => {
  const { items } = decorateMvuMessages([
    {
      id: 10,
      role: 'assistant',
      content: '只有正文',
      mvu: {
        has_update: true,
        state_after: { 主角: { 魔力: 999 } },
        patches: [{ op: 'delta', path: '/主角/魔力', value: -30 }],
        display: { '主角.魔力': '服务端结果' },
        analysis: '服务端分析',
        warnings: [],
      },
    },
  ])
  assert.equal(items[0].content, '只有正文')
  assert.equal(items[0].mvu.state_after.主角.魔力, 999)
  assert.equal(items[0].mvu.display['主角.魔力'], '服务端结果')
})

test('once state exists, a later reply without UpdateVariable keeps the status panel alive', () => {
  const { items, lastAssistantId } = decorateMvuMessages([
    { id: 1, role: 'assistant', content: '开场白。' },
    {
      id: 2,
      role: 'assistant',
      content: '第一轮。\n<UpdateVariable><JSONPatch>[{ "op": "replace", "path": "/主角/魔力", "value": 100 }]</JSONPatch></UpdateVariable>',
    },
    { id: 3, role: 'assistant', content: '第二轮正文，模型没有输出变量块。' },
  ])

  assert.equal(items[0].mvu, undefined)
  assert.equal(items[1].mvu.has_update, true)
  assert.equal(items[1].mvu.state_after.主角.魔力, 100)
  assert.equal(items[2].content, '第二轮正文，模型没有输出变量块。')
  assert.equal(items[2].mvu.has_update, false)
  assert.equal(items[2].mvu.carried_forward, true)
  assert.equal(items[2].mvu.state_after.主角.魔力, 100)
  assert.deepEqual(items[2].mvu.display, {})
  assert.equal(lastAssistantId, '3')
})
