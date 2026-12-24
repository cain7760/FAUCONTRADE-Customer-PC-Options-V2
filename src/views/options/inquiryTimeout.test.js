import test from 'node:test'
import assert from 'node:assert/strict'
import { buildInquiryItems, createInitialInquiries, defaultDraft, inquiryStatusLabel } from './inquiryModel.js'
import { useOptionsInquiry } from './useOptionsInquiry.js'

const twoHours = 7200000
function setup(context) {
  context.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.parse('2026-12-21T11:00:00+08:00') })
  const store = useOptionsInquiry()
  const original = store.items.value
  context.after(() => { store.items.value = original })
  store.items.value = createInitialInquiries()
  return store
}

test('从各组合发起时起满两小时自动变为暂无报价，跨午休保留已有报价和失效状态', context => {
  const { items, submitInquiry } = setup(context)
  const prior = items.value.filter(item => item.status !== 'pending')
  const draft = defaultDraft()
  const [pending] = buildInquiryItems(draft)
  items.value = [...items.value, pending]
  const statuses = () => items.value.filter(item => item.code === '600030').map(item => item.status)
  context.mock.timers.tick(twoHours - 3 * 60000 - 1)
  assert.deepEqual(statuses(), ['pending', 'pending'])
  context.mock.timers.tick(1)
  assert.deepEqual(statuses(), ['empty', 'empty'])
  assert.equal(items.value.at(-1).status, 'pending')
  context.mock.timers.tick(3 * 60000)
  assert.equal(inquiryStatusLabel(items.value.at(-1)), '暂无报价')
  assert.deepEqual(items.value.filter(item => prior.some(entry => entry.id === item.id)), prior)
  assert.equal(submitInquiry(draft)[0].status, 'pending')
})

test('重询独立计时，休眠两小时后迟到的普通和智能回价不能覆盖暂无报价', context => {
  const { items, reinquire, submitInquiry } = setup(context)
  const old = items.value.find(item => item.status === 'pending')
  const [fresh] = reinquire([old.id])
  const [smart] = submitInquiry({ ...defaultDraft(), smartInquiry: true })
  const status = record => items.value.find(item => item.id === record.id).status
  assert.equal(Date.parse(fresh.createdAt), Date.now())
  context.mock.timers.setTime(Date.now() + twoHours)
  context.mock.timers.tick(0)
  assert.equal(status(old), 'expired')
  assert.equal(status(fresh), 'empty')
  assert.equal(status(smart), 'empty')
})
