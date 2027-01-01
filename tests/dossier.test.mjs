import assert from 'node:assert/strict'
import test from 'node:test'
import { buildMvuDossier } from '../src/modules/mvu/dossier.js'

const battleState = {
  世界: {
    当前关卡: {
      名称: '噬影魔·诺克斯',
      Boss基础强度: 78,
      Boss韧性值: 0,
      战斗类型: '魔物',
      核心主题: ['魔力吸收', '暗影分裂'],
    },
    威胁等级: 3,
  },
  进程: { 阶段: '战后处理' },
  系统状态: { 主角创建完毕: true, 世界解析完成: true, 幕间回合计数: 1 },
  主角: {
    基本信息: {
      姓名: '雨宫灯',
      年龄: 20,
      魔法少女名: 'Lumina Azure（露米娜）',
      身份: '澄海市雨夜里的魔法少女',
      性格: '表面冷静，实际上很逞强',
    },
    核心状态: {
      变身状态: true,
      当前战斗姿态: '非战斗',
      净化之力: 0,
      魔力值: { 当前: 70, 最大: 100 },
    },
    战斗临时: { 当前战斗日志: '必杀终结！|噬影魔·诺克斯被七色折界净解|T:ULT' },
    生理状态: { 当前生理动态: '魔力燃尽，指尖残留细小明灭的虹光' },
  },
}

const dossierState = {
  主角: {
    核心人设: {
      年龄: '16岁',
      基础强度: 50,
      身份: '私立樱丘高中一年级学生',
      性格: '表面乖巧内心吐槽旺盛',
    },
    社会影响: {
      '里世界 · 魔法少女': {
        知名度: 0,
        风评: 0,
        评语: '街头偶尔流传的樱色身影',
        传闻: '"听说夜里有个樱色魔法少女，弱得像刚发芽"',
      },
      '表世界 · 日常身份': {
        风评: 0,
        评语: '私立樱丘高中里安静乖巧的普通女生',
      },
    },
    魔法契约: {
      武装: '花绫长鞭「春恋」',
      变身服: '樱粉薄纱短裙',
      核心能力: '缠花结界',
      代表色: '樱粉色',
      使魔: { 名称: '白兔', 性格: '毒舌傲娇', 关系: '契约使魔与搭档' },
    },
    相貌与身材: {
      身高: '158cm',
      体脂: '18%',
      三围: 'B86(D)/W56/H85',
      脸型: '柔美鹅蛋脸',
    },
    私密特征: { 敏感度: '标准偏敏感，耳后与腰侧是弱点' },
    服装与部位: { 全部位: '完好' },
    生涯统计: { 总高潮: 0, 总胜场: 0, 总战败: 0 },
    性癖开发: [],
    遭遇名录: [],
    诞下子嗣: [],
    世界情报档案: { 基础设定: '无任何特殊设定。' },
  },
  人物关系: {
    白兔: { 关系: '使魔 / 搭档', 好感度: 95, 状态: '毒舌但黏人' },
  },
}

test('battle-card state is grouped into readable dossier tabs', () => {
  const dossier = buildMvuDossier(
    {
      state_after: battleState,
      display: { '进程.阶段': '战斗中 → 战后处理', '主角.核心状态.魔力值.当前': '100 → 70（-30）' },
      analysis: '战斗结束，进入战后处理。',
      patches: [{ op: 'replace', path: '/进程/阶段', value: '战后处理' }],
    },
    '魔法少女是不会败北恶堕的吧！',
  )

  assert.equal(dossier.name, '雨宫灯')
  assert.equal(dossier.alias, 'Lumina Azure（露米娜）')
  assert.equal(dossier.stage, '战后处理')
  assert.deepEqual(dossier.tabs.map((tab) => tab.id), ['profile', 'body', 'status', 'records', 'relations', 'world'])
  assert.ok(dossier.quickStats.some((item) => item.label === '魔力值' && item.value === '70 / 100'))

  const profile = dossier.tabs.find((tab) => tab.id === 'profile')
  const core = profile.sections.find((section) => section.key === '基本信息')
  assert.equal(core.title, '核心人设')
  assert.equal(core.value['姓名'], undefined)
  assert.equal(core.value['年龄'], 20)
  assert.equal(core.value['魔法少女名'], 'Lumina Azure（露米娜）')

  const bodyKeys = dossier.tabs.find((tab) => tab.id === 'body').sections.map((section) => section.key)
  assert.deepEqual(bodyKeys, ['生理状态'])

  const status = dossier.tabs.find((tab) => tab.id === 'status')
  const statusKeys = status.sections.map((section) => section.key)
  assert.ok(statusKeys.includes('核心状态'))
  assert.ok(statusKeys.includes('战斗临时'))
  assert.ok(statusKeys.includes('系统状态'))
  const system = status.sections.find((section) => section.key === '系统状态')
  assert.equal(system.value['主角创建完毕'], undefined)
  assert.equal(Object.keys(system.value).length, 1)
  // 进程只有阶段时不再重复成区，阶段已经在摘要和档案头中展示。
  assert.ok(!statusKeys.includes('进程'))

  const world = dossier.tabs.find((tab) => tab.id === 'world')
  assert.equal(world.sections[0].title, '世界情报档案')
  assert.equal(world.sections[0].value['当前关卡']['名称'], '噬影魔·诺克斯')

  const relations = dossier.tabs.find((tab) => tab.id === 'relations')
  assert.deepEqual(relations.sections, [])
  const records = dossier.tabs.find((tab) => tab.id === 'records')
  assert.deepEqual(records.sections, [])
  assert.equal(dossier.display['主角.核心状态.魔力值.当前'], '100 → 70（-30）')
})

test('rich dossier-card state maps into profile, body, records, relations and world tabs', () => {
  const dossier = buildMvuDossier({ state_after: dossierState, display: {}, analysis: '', patches: [] }, '神代同学')

  const sectionKeys = (tabId) => (dossier.tabs.find((tab) => tab.id === tabId)?.sections || []).map((section) => section.key)

  assert.deepEqual(sectionKeys('profile'), ['核心人设', '社会影响', '魔法契约'])
  assert.deepEqual(sectionKeys('body'), ['相貌与身材', '私密特征', '服装与部位'])
  assert.deepEqual(sectionKeys('records'), ['生涯统计', '性癖开发', '遭遇名录', '诞下子嗣'])
  assert.deepEqual(sectionKeys('relations'), ['人物关系'])
  assert.deepEqual(sectionKeys('world'), ['世界情报档案'])
  assert.ok(!dossier.tabs.some((tab) => tab.id === 'status'))

  const profile = dossier.tabs.find((tab) => tab.id === 'profile')
  assert.equal(profile.sections.find((section) => section.key === '社会影响').value['里世界 · 魔法少女']['知名度'], 0)
  assert.equal(profile.sections.find((section) => section.key === '魔法契约').value['代表色'], '樱粉色')
  assert.equal(dossier.name, '神代同学')
})
