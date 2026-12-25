import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse, compileScript } from '@vue/compiler-sfc'
import * as vue from 'vue'
import { entryModeLabels, validateOptionOrder } from './optionOrderModel.js'
import { calculateOptionFee, defaultDraft, inquiryClosedMessage, instruments, isInquiryTime } from './inquiryModel.js'
import { createDemoOptionPositions } from './optionPositionModel.js'
import { nonTradingTimeMessage } from '../../composables/useTradingTime.js'

function setupPage(availableBalance = 1000000) {
  const props = vue.reactive({ context: {
    systemRunning: vue.ref(true), tradingTimeMode: vue.ref('non-trading'),
    cnyExchangeRate: currency => ({ CNY: 1, HKD: 0.92, USD: 7.18 })[currency],
    toggleSystemStatus() {}, setTradingTimeMode() {},
  }, paused: false })
  const calls = [], messages = [], orders = []
  const imports = {
    ...vue, inject: () => () => props.context.tradingTimeMode === 'non-trading' ? nonTradingTimeMessage : '',
    tradingTimeErrorKey: 'test', BaseDialog: {}, DialogActions: {}, TradingTable: {}, SortHeader: {},
    TradingDialogDetails: {}, ColumnConfigPopover: {}, OutlineActionButton: {}, TradingStatusBar: {}, OptionInquiryForm: {}, SmartInquiryWindow: {},
    OptionInquiryRecords: {}, OptionPositionsTable: {}, createDemoOptionPositions, ReinquiryAnnotation: {}, OptionOrderTicket: {}, OptionDirectionBadge: {}, OptionsRecordFilters: {}, useDialogShortcuts() {},
    inquiryStatusLabel() {}, matchesInquiryFilter() {}, OptionOrderConfirmation: {}, entryModeLabels, validateOptionOrder, calculateOptionFee, inquiryClosedMessage, instruments, isInquiryTime,
    ElMessage: { warning: message => messages.push(message), success() {} },
    useOptionsInquiry: () => ({ items: vue.ref([]), openingOrders: vue.ref([]), optionAccount: vue.ref({availableBalance}),
      submitInquiries: () => { calls.push('inquiry'); return [{ code: '000001' }] },
      reinquire: () => { calls.push('reinquiry'); return [] },
      placeOrder: payload => { calls.push('order'); orders.push(payload); return { id: 'order-1' } },
    }),
  }
  const { descriptor } = parse(readFileSync(new URL('./OptionsTradingPage.vue', import.meta.url), 'utf8'))
  const script = compileScript(descriptor, { id: 'options-trading-time' }).content
  const component = new Function(...Object.keys(imports), script.replace(/^import .*$/gm, '').replace('export default', 'return'))(...Object.values(imports))
  return { page: component.setup(props, { expose() {} }), props, calls, messages, orders }
}
const payload = { entryMode: 'limit', limitPrice: 11.78, quote: { rate: 8, capacity: 1000 }, principal: 500, item: { currency: 'CNY', name: '平安银行' } }

test('行内重询在非受理时段也可回填，未提交不弹窗、不写记录', async () => {
  const { page, calls, messages } = setupPage()
  page.items.value = [{ id: 'other' }, { id: 'old', size: 500 }]
  let selected
  page.inquiryForm.value = { refill(item) { selected = item } }
  await page.requestReinquiry(['old'])
  assert.equal(selected, page.items.value[1])
  assert.equal(page.reinquiryVisible.value, false)
  assert.deepEqual(calls, [])
  assert.deepEqual(messages, [])
})

test('非交易时间阻止普通、批量、重询及下单，保留重询确认窗口和原数据', async () => {
  const { page, calls, messages } = setupPage()
  page.requestInquiry([defaultDraft()])
  await assert.rejects(page.requestBatchInquiry([]), { message: inquiryClosedMessage })
  page.requestReinquiry(['old'], true)
  assert.equal(page.reinquiryVisible.value, true)
  await page.confirmReinquiry()
  assert.equal(page.reinquiryVisible.value, true)
  await page.submitOrder(payload)
  assert.deepEqual(calls, [])
  assert.deepEqual(messages, [inquiryClosedMessage, inquiryClosedMessage, nonTradingTimeMessage])
})

test('交易时间恢复全部提交，下单确认期间切换非交易时间也不可写入委托', async () => {
  const { page, props, calls, messages, orders } = setupPage()
  props.context.tradingTimeMode = 'trading'
  const draft = { ...defaultDraft(), tenors: ['1M', '2M'], strikes: [90, 100] }
  page.requestInquiry([draft])
  assert.equal(page.inquiryConfirmationVisible.value, false)
  assert.deepEqual(calls, ['inquiry'])
  await page.requestBatchInquiry([])
  page.requestReinquiry(['old'], true); await page.confirmReinquiry()
  await page.submitOrder(payload)
  assert.deepEqual(calls, ['inquiry', 'inquiry', 'reinquiry'])
  assert.ok(page.orderSnapshot.value)
  await page.confirmOrder()
  assert.deepEqual(calls, ['inquiry', 'inquiry', 'reinquiry', 'order'])
  await page.submitOrder(payload)
  props.context.tradingTimeMode = 'non-trading'
  await page.confirmOrder()
  assert.equal(calls.filter(call => call === 'order').length, 1)
  assert.equal(messages.at(-1), nonTradingTimeMessage)
  assert.equal(page.submitting.value, false)
})


test('多标的询价仅在预览确认后提交，并在确认时复核交易时间', () => {
  const { page, props, calls, messages } = setupPage()
  props.context.tradingTimeMode = 'trading'
  const draft = defaultDraft()
  const drafts = [draft, { ...defaultDraft(), code: '600036' }]
  page.requestInquiry(drafts)
  draft.tenors.push('2M')
  assert.deepEqual(page.inquiryTerms.value.tenors, ['1M'])
  assert.deepEqual(calls, [])
  page.cancelInquiry()
  page.confirmInquiry()
  assert.deepEqual(calls, [])

  page.requestInquiry(drafts)
  props.context.tradingTimeMode = 'non-trading'
  page.confirmInquiry()
  assert.equal(messages.at(-1), inquiryClosedMessage)
  assert.equal(page.inquiryConfirmationVisible.value, true)
  assert.deepEqual(calls, [])

  props.context.tradingTimeMode = 'trading'
  page.confirmInquiry()
  page.confirmInquiry()
  assert.deepEqual(calls, ['inquiry'])
  assert.equal(page.inquiryConfirmationVisible.value, false)
})

test('下单预览快照与表单独立，返回不创建订单，重复确认不创建第二单', async () => {
  const { page, props, calls } = setupPage()
  props.context.tradingTimeMode = 'trading'
  const draft = structuredClone(payload)
  page.submitOrder(draft)
  draft.principal = 900
  assert.equal(page.orderSnapshot.value.principal, 500)
  assert.deepEqual(calls, [])
  page.orderSnapshot.value = null
  await page.confirmOrder()
  assert.deepEqual(calls, [])
  page.submitOrder(payload)
  await page.confirmOrder()
  await page.confirmOrder()
  assert.deepEqual(calls, ['order'])
  assert.equal(page.activeTab.value, 'inquiries')
  assert.equal(page.selectedOrderId.value, 'order-1')
})


test('资金不足先确认转交易员，取消不下单，继续只打开预览，最终提交保留处理标记', async () => {
  const { page, props, calls, orders } = setupPage(0)
  props.context.tradingTimeMode = 'trading'
  const draft = structuredClone(payload)
  page.submitOrder(draft)
  draft.principal = 900
  assert.equal(page.insufficientFundsSnapshot.value.principal, 500)
  assert.equal(page.orderSnapshot.value, null)
  page.cancelInsufficientFunds()
  await page.continueWithTrader()
  assert.deepEqual(calls, [])
  assert.equal(page.orderSnapshot.value, null)
  page.submitOrder(payload)
  const continuing = page.continueWithTrader()
  assert.equal(page.orderSnapshot.value, null)
  await continuing
  assert.equal(page.insufficientFundsVisible.value, false)
  assert.equal(page.orderSnapshot.value.requiresTraderHandling, true)
  assert.deepEqual(calls, [])
  await page.confirmOrder()
  assert.deepEqual(calls, ['order'])
  assert.equal(orders[0].requiresTraderHandling, true)
})

test('资金刚好覆盖期权费直接预览，外币期权费换算 CNY 比较', () => {
  const { page, props } = setupPage(400000)
  props.context.tradingTimeMode = 'trading'
  page.submitOrder(payload)
  assert.ok(page.orderSnapshot.value)
  assert.equal(page.insufficientFundsVisible.value, false)
  page.orderSnapshot.value = null
  page.submitOrder({...payload, item: {...payload.item, currency: 'USD'}})
  assert.equal(page.orderSnapshot.value, null)
  assert.equal(page.insufficientFundsVisible.value, true)
})

test('资金不足继续时仍检查交易时间，非交易时间不打开下单确认', async () => {
  const { page, props, calls, messages } = setupPage(0)
  props.context.tradingTimeMode = 'trading'
  page.submitOrder(payload)
  props.context.tradingTimeMode = 'non-trading'
  await page.continueWithTrader()
  assert.equal(page.orderSnapshot.value, null)
  assert.equal(page.insufficientFundsVisible.value, true)
  assert.equal(messages.at(-1), nonTradingTimeMessage)
  assert.deepEqual(calls, [])
})

test('默认按北京时间判断询价受理时段，覆盖午休和起止分钟', () => {
  for (const time of ['08:30', '11:30', '12:50', '15:00']) {
    assert.equal(isInquiryTime(null, new Date('2026-12-21T' + time + ':00+08:00')), true, time)
  }
  for (const time of ['08:29', '11:31', '12:49', '15:01']) {
    assert.equal(isInquiryTime(null, new Date('2026-12-21T' + time + ':00+08:00')), false, time)
  }
})
