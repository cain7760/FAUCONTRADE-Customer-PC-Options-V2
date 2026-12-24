import test from 'node:test'
import assert from 'node:assert/strict'
import { useOptionsInquiry } from './useOptionsInquiry.js'
import { buildInquiryItems, createInitialInquiries, defaultDraft, inquiryLimits, inquiryRuleFields, instruments, validateInquiry } from './inquiryModel.js'
import { parseSmartInquiry, smartDraftToInquiryDrafts } from './smartInquiryParser.js'

test('智能询价的同名港股和期限限制不改变普通询价与初始报价', () => {
  assert.equal(instruments.some(item => item.code === '02318'), false)
  const [draft] = smartDraftToInquiryDrafts(parseSmartInquiry('港股中国平安 500万 1M 100C').draft)
  assert.equal(buildInquiryItems(draft)[0].currency, 'HKD')
  assert.equal(validateInquiry({ ...defaultDraft(), tenors: ['0.5M'] }), '')
  assert.match(validateInquiry({ ...draft, tenors: ['0.5M'] }), /期限/)
  const [first] = createInitialInquiries()
  assert.equal(first.currency, 'CNY')
  assert.deepEqual(first.quotes.map(q => [q.capacity, q.knockout, q.dividend]), [
    [1000, '主3创2', '分红不调整'], [2000, '协商敲出', '分红调整初价'], [1500, '3连板', '分红调整'],
  ])
})

test('逐组合回价、同轮统一到期、重询与无价状态分别处理', context => {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 10000 })
  const { items, submitInquiries, reinquire } = useOptionsInquiry()
  const before = items.value
  context.after(() => { items.value = before })
  const { draft } = parseSmartInquiry('茅台和腾讯 500万 1M 100C')
  const drafts = smartDraftToInquiryDrafts(draft)
  const [first, second] = submitInquiries(drafts)
  const find = record => items.value.find(item => item.id === record.id)
  assert.throws(() => submitInquiries(drafts), /正在询价/)
  context.mock.timers.tick(1200)
  assert.equal(find(first).status, 'quoted')
  assert.equal(find(first).expiresAt, undefined)
  assert.equal(find(second).status, 'pending')
  context.mock.timers.tick(550)
  assert.equal(find(second).currency, 'HKD')
  assert.equal(find(first).expiresAt, Date.now() + inquiryLimits.demoValidityMs)
  assert.equal(find(first).expiresAt, find(second).expiresAt)
  for (const quote of find(first).quotes) {
    assert.equal(quote.capacity, draft.size)
    assert.ok(inquiryRuleFields.every(rule => rule.options.includes(quote[rule.key])))
  }
  const [next] = reinquire([first.id])
  assert.equal(find(first).status, 'expired')
  assert.equal(find(next).status, 'pending')
  context.mock.timers.tick(1200)
  assert.equal(find(next).status, 'quoted')
  context.mock.timers.tick(inquiryLimits.demoValidityMs - 1200)
  assert.equal(find(next).status, 'quoted')
  assert.equal(find(second).status, 'expired')
  context.mock.timers.tick(1200)
  assert.equal(find(next).status, 'expired')
  const [empty] = submitInquiries(smartDraftToInquiryDrafts(parseSmartInquiry('万科 500万 1M 100C').draft))
  context.mock.timers.tick(1200)
  assert.equal(find(empty).status, 'empty')
  assert.ok(!find(empty).expiresAt)
})
