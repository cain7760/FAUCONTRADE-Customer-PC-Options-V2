import test from 'node:test'
import assert from 'node:assert/strict'
import { buildInquiryItems, defaultDraft, refillInquiryDraft, resolveInquiryBatch } from './inquiryModel.js'
import { smartDraftToInquiryDrafts } from './smartInquiryParser.js'
import { groupInquiries } from './inquiryTable.js'
import { useOptionsInquiry } from './useOptionsInquiry.js'

const make = (draft, time) => buildInquiryItems({ ...defaultDraft(), ...draft }, undefined, time)

test('同一标的的不同轮次、期限和结构共用一组，筛选及规模排序只作用于该组', () => {
  const items = [
    ...make({ tenors: ['1M', '2M'] }, 1000),
    ...make({ size: 1000, strikes: [90] }, 2000),
    ...make({ code: '600030' }, 3000),
  ]
  const sorted = groupInquiries(items, true, {}, { '000001': 'descending' })
  assert.deepEqual(sorted.map(group => group.code), ['600030', '000001'])
  assert.deepEqual(sorted[1].rows.map(row => row.size), [1000, 500, 500])
  const [bank, other] = groupInquiries(items, false, { '000001': { tenor: '2M' } })
  assert.deepEqual(bank.options.tenor, ['1M', '2M'])
  assert.deepEqual(bank.items, [items[1]])
  assert.deepEqual(other.items, [items[3]])
})

test('多笔反馈分行显示，共用询价编号，批量操作按原询价去重', () => {
  const [item] = resolveInquiryBatch(make({ size: 500 }, 1000), 2000)
  item.inquiryNo = 'REQ1'
  item.quotes[0].capacity = 200
  const [group] = groupInquiries([item], true)
  assert.ok(group.rows.length > 1)
  assert.equal(group.rows.length, item.quotes.length)
  assert.equal(group.rows[0].feedback, 200)
  assert.ok(group.rows.every(row => row.size === 500 && row.reply === '已反馈' && row.inquiryNo === 'REQ1'))
  assert.deepEqual(group.items, [item])
})

test('单行重询保留旧记录，新编号在回价后保持不变', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.parse('2026-12-24T10:00:00+08:00') })
  const { items, submitInquiry } = useOptionsInquiry()
  const original = items.value
  context.after(() => { items.value = original })
  items.value = []
  const [first] = submitInquiry(defaultDraft())
  context.mock.timers.tick(10000)
  const draft = refillInquiryDraft([items.value[0]])
  assert.equal(items.value.length, 1)
  assert.equal(items.value[0].status, 'quoted')
  const [next] = submitInquiry({ ...draft, code: draft.codes[0] })
  assert.ok(first.inquiryNo && next.inquiryNo)
  assert.notEqual(next.inquiryNo, first.inquiryNo)
  assert.deepEqual(groupInquiries(items.value, true)[0].rows.map(row => row.reply), ['--', '已过期'])
  context.mock.timers.tick(10000)
  const groups = groupInquiries(items.value, true)
  assert.equal(groups.length, 1)
  assert.equal(groups[0].rows[0].reply, '已反馈')
  assert.deepEqual(groups[0].items.map(item => item.inquiryNo), [next.inquiryNo, first.inquiryNo])
})

test('状态筛选固定四项，已下单只影响对应回价，超时不计为拒绝', () => {
  const [item] = resolveInquiryBatch(make({}, 1000), 2000)
  item.quotes[0].ordered = true
  const [group] = groupInquiries([item], true, { '000001': { reply: '已下单' } })
  assert.deepEqual(group.options.reply, ['已反馈', '已下单', '已拒绝', '已过期'])
  assert.deepEqual(group.items[0].quotes, [item.quotes[0]])
  assert.equal(group.rows.length, 1)
  const empty = { ...item, status: 'empty', quotes: [] }
  const [results] = groupInquiries([empty, { ...empty, timedOut: true }], true)
  assert.deepEqual(results.rows.map(row => row.reply), ['已拒绝', '已过期'])
})

test('智能重询区分单组合和整轮，修改后提交不替换原组合', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.parse('2026-12-24T10:00:00+08:00') })
  const { items, submitInquiries } = useOptionsInquiry()
  const original = items.value
  context.after(() => { items.value = original })
  items.value = []
  const entries = submitInquiries([{ ...defaultDraft(), smartInquiry: true, currency: 'USD', size: 888,
    tenors: ['4M', '9M'], strikes: [96, 110], knockout: '主3创2', exercise: 'T+5' }])
  context.mock.timers.tick(10000)
  const single = refillInquiryDraft([entries[1]])
  assert.deepEqual(single.tenors, ['4M'])
  assert.deepEqual(single.strikes, [110])
  single.size = 100
  submitInquiries(smartDraftToInquiryDrafts(single))
  assert.equal(items.value.find(item => item.id === entries[1].id).status, 'quoted')
  const all = refillInquiryDraft(entries)
  assert.deepEqual(all.tenors, ['4M', '9M'])
  assert.deepEqual(all.strikes, [96, 110])
  assert.equal(all.size, 888)
  const added = submitInquiries(smartDraftToInquiryDrafts(all))
  assert.deepEqual(added.map(item => item.sourceInquiryId), entries.map(item => item.id))
})
