import { ref, watch } from 'vue'
import { isScheduledEntry, validateOptionOrder } from './optionOrderModel.js'
import { inquiryLimits, inquirySelectionLimit, selectionLimitMessage, buildInquiryItems, calculateOptionFee, createInitialInquiries, markBestQuotes, resolveInquiryBatch, validateInquiry } from './inquiryModel.js'

// Module lifetime keeps the prototype's inquiries and opening orders when switching menus.
// 演示编号只在创建询价时分配，筛选、排序、回价沿用同一编号。
let inquirySerial = 0
function nextInquiryNo(createdAt) {
  const beijing = new Date(Date.parse(createdAt) + 8 * 3600000)
  const stamp = beijing.toISOString().slice(0, 19).replace(/\D/g, '')
  return 'REQ' + stamp + String(++inquirySerial).padStart(4, '0')
}
const items = ref(createInitialInquiries().map(item => ({ ...item, inquiryNo: nextInquiryNo(item.createdAt) })))
const openingOrders = ref([])
// 期权独立演示资金，不以权益持仓市值代替账户余额；正式数据由期权资金接口提供。
const optionAccount = ref({ availableBalance: 0, accountBalance: -1847496.29 })
const pendingRequests = new Set()
let sequence = 0
export const REINQUIRY_DEMO_DELAY_MS = 5000

// 所有组合共用一个定时器。按本轮发起时间计算，午休和切换页面都不暂停。
function replyDeadline(item) {
  return Date.parse(item.createdAt) + inquiryLimits.replyTimeoutMs
}

function expireUnanswered() {
  const now = Date.now()
  const overdue = item => item.status === 'pending' && !item.quotes.length && replyDeadline(item) <= now
  if (!items.value.some(overdue)) return
  items.value = markBestQuotes(items.value.map(item => {
    if (!overdue(item)) return item
    pendingRequests.delete(item.id)
    return { ...item, status: 'empty', timedOut: true }
  }))
}

let replyTimer
function scheduleReplyTimeout() {
  clearTimeout(replyTimer)
  let next = Infinity
  for (const item of items.value) {
    if (item.status === 'pending' && !item.quotes.length) next = Math.min(next, replyDeadline(item))
  }
  if (!Number.isFinite(next)) return
  replyTimer = setTimeout(() => {
    if (Date.now() < next) scheduleReplyTimeout()
    else expireUnanswered()
  }, Math.max(0, next - Date.now()))
  replyTimer.unref?.()
}
watch(items, scheduleReplyTimeout, { immediate: true, flush: 'sync' })

function finishSmartBatch(batch) {
  const ids = new Set(batch.map(item => item.id))
  const feedback = new Map()
  for (const batchId of new Set(batch.map(item => item.batchId))) {
    const group = batch.filter(item => item.batchId === batchId)
    for (const entry of resolveInquiryBatch(group)) feedback.set(entry.id, entry)
  }
  batch.forEach((item, index) => {
    setTimeout(() => {
      expireUnanswered()
      const resolved = feedback.get(item.id)
      for (const quote of resolved.quotes) {
        quote.quotedAt = new Date().toISOString()
        quote.capacity = item.size
        quote.knockout = item.knockout === '无要求' ? (quote.knockout === '协商敲出' ? '协商敲出' : '5连板') : item.knockout
        quote.dividend = item.dividend === '无要求' ? '分红调整' : item.dividend
      }
      pendingRequests.delete(item.id)
      const finished = index === batch.length - 1
      const expiresAt = finished ? Date.now() + inquiryLimits.demoValidityMs : null
      items.value = markBestQuotes(items.value.map(entry => {
        if (!ids.has(entry.id)) return entry
        const current = entry.id === item.id && entry.status === 'pending' ? resolved : entry
        return finished && current.status === 'quoted' ? { ...current, expiresAt } : current
      }))
      if (finished) setTimeout(() => {
        items.value = markBestQuotes(items.value.map(entry =>
          ids.has(entry.id) && entry.status === 'quoted'
            ? { ...entry, status: 'expired', expiredAt: new Date(expiresAt).toISOString() }
            : entry))
      }, inquiryLimits.demoValidityMs)
    }, 1200 + index * 550)
  })
}

function finishBatch(batch, delay = 1200) {
  const ids = new Set(batch.map((item) => item.id))
  setTimeout(() => {
    expireUnanswered()
    const resolved = new Map(resolveInquiryBatch(batch).map((item) => [item.id, item]))
    items.value = markBestQuotes(items.value.map((item) => item.status === 'pending' ? resolved.get(item.id) || item : item))
    ids.forEach((id) => pendingRequests.delete(id))
  }, delay)
}

function signature(item) {
  return [item.account || 'TZS_T0', item.code, item.direction, item.size, item.tenor, item.strike, item.knockout, item.exercise, item.dividend, item.currency].join('|')
}

function submitInquiries(drafts) {
  if (!Array.isArray(drafts) || !drafts.length) throw new Error('请选择需要询价的标的')
  if (drafts[0].smartInquiry && new Set(drafts.map(draft => draft.code)).size > inquirySelectionLimit) {
    throw new Error(selectionLimitMessage('标的'))
  }
  // Prepare and validate every instrument before writing state or starting any timer.
  const batches = drafts.map((draft) => {
    const error = validateInquiry(draft)
    if (error) throw new Error(error)
    return buildInquiryItems(draft)
  })
  if (drafts[0].smartInquiry && batches.flat().length > inquiryLimits.combinations) {
    throw new Error(`请将询价组合减少到 ${inquiryLimits.combinations} 个以内`)
  }
  // 回填不写记录。提交时整组条件未改才替换原轮次，改过条件按新询价处理。
  const sourceIds = drafts[0].reinquirySourceIds
  if (sourceIds?.length) {
    const originals = items.value.filter(item => sourceIds.includes(item.id)).map(signature).sort()
    const submitted = batches.flat().map(signature).sort()
    if (originals.length === submitted.length && submitted.every((key, i) => key === originals[i])) {
      return reinquire(sourceIds)
    }
  }
  expireUnanswered()
  const pendingSignatures = new Set(items.value.filter((item) => item.status === 'pending').map(signature))
  const submittedSignatures = new Set()
  for (const item of batches.flat()) {
    const key = signature(item)
    if (pendingSignatures.has(key)) throw new Error('相同条件正在询价中，请等待报价')
    if (submittedSignatures.has(key)) throw new Error('相同条件请勿重复批量询价')
    submittedSignatures.add(key)
  }
  batches.forEach((batch) => {
    const request = ++sequence
    batch.forEach((item) => {
      item.id += `-${request}`
      item.batchId += `-${request}`
      item.inquiryRound = item.batchId
      item.inquiryNo = nextInquiryNo(item.createdAt)
      pendingRequests.add(item.id)
    })
  })
  const submitted = batches.flat()
  items.value = markBestQuotes([...submitted, ...items.value])
  if (drafts[0].smartInquiry) finishSmartBatch(submitted)
  else batches.forEach(batch => finishBatch(batch))
  return submitted
}

function submitInquiry(draft) {
  return submitInquiries([draft])
}

function reinquire(itemIds) {
  expireUnanswered()
  const requested = new Set(itemIds)
  if (items.value.some(item => item.smartInquiry && item.status === 'pending' && (requested.has(item.id) || requested.has(item.sourceInquiryId)))) {
    throw new Error('当前询价正在返回报价，请稍后重询')
  }
  const batch = items.value.filter((item) => requested.has(item.id))
  if (!batch.length) throw new Error('请选择可重询的记录')
  const unique = new Map()
  for (const item of [...batch].sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt))) {
    const key = signature(item)
    if (!unique.has(key)) unique.set(key, item)
  }
  const createdAt = new Date().toISOString(), request = ++sequence
  const inquiryRound = `REQUOTE-${Date.now()}-${request}`
  const refreshed = [...unique.values()].map(item => ({
    ...item, id: `${item.id}-R${request}`, batchId: `${item.batchId}-R${request}`,
    inquiryNo: nextInquiryNo(createdAt), inquiryRound, sourceInquiryId: item.id, status: 'pending', timedOut: false, createdAt,
    ...(item.smartInquiry ? { expiresAt: undefined, expiredAt: undefined } : {}),
    previousQuotes: item.quotes.map(quote => ({ ...quote })), quotes: [], quoteProgress: undefined,
  }))
  refreshed.forEach(item => pendingRequests.add(item.id))
  const codes = new Set(batch.filter(item => !item.smartInquiry).map(item => item.code))
  const previous = items.value.map(item => {
    if (!requested.has(item.id) && (item.smartInquiry || !codes.has(item.code) || !['pending', 'empty'].includes(item.status))) return item
    pendingRequests.delete(item.id)
    return { ...item, status: 'expired', expiredAt: createdAt }
  })
  items.value = markBestQuotes([...refreshed, ...previous])
  const smart = refreshed.filter(item => item.smartInquiry)
  const regular = refreshed.filter(item => !item.smartInquiry)
  if (smart.length) finishSmartBatch(smart)
  if (regular.length) finishBatch(regular, REINQUIRY_DEMO_DELAY_MS)
  return refreshed
}

function placeOrder(payload) {
  const { item, quote, entryMode, principal, limitPrice, executionTime, remark = '' } = payload
  const current = items.value.find((entry) => entry.id === item?.id)
  const currentQuote = current?.quotes.find((entry) => entry.id === quote?.id)
  if (current?.status !== 'quoted' || !currentQuote) throw new Error('当前报价不可下单，请重新询价')
  if (quote.rate !== currentQuote.rate || quote.capacity !== currentQuote.capacity || quote.quotedAt !== currentQuote.quotedAt) throw new Error('报价已更新，请刷新并重新选择报价')
  const error = validateOptionOrder({ ...payload, item: current, quote: currentQuote })
  if (error) throw new Error(error)
  const size = Number(principal)
  const submittedAt = new Date().toISOString()
  const id = `OPT-${Date.now()}-${++sequence}`
  const order = {
    id,
    orderNo: id,
    submittedAt,
    status: '待报',
    inquiryId: current.id,
    quoteId: currentQuote.id,
    code: current.code,
    name: current.name,
    market: current.market,
    account: current.account || 'TZS_T0',
    direction: current.direction,
    tenor: current.tenor,
    strike: current.strike,
    currency: current.currency,
    knockout: currentQuote.knockout,
    exercise: currentQuote.exercise,
    dividend: currentQuote.dividend,
    rate: currentQuote.rate,
    principal: size,
    optionFee: calculateOptionFee(size, currentQuote.rate),
    entryMode,
    limitPrice: entryMode === 'limit' ? Number(limitPrice) : null,
    executionTime: isScheduledEntry(entryMode) ? executionTime.slice() : null,
    participation: current.participation ?? 100,
    inquirySize: current.size,
    quotedAt: currentQuote.quotedAt,
    quoteCapacity: currentQuote.capacity,
    traderRemark: currentQuote.traderRemark || '',
    requiresTraderHandling: payload.requiresTraderHandling === true,
    remark: String(remark).trim(),
  }
  currentQuote.ordered = true
  openingOrders.value.unshift(order)
  return order
}

export function useOptionsInquiry() {
  return { items, openingOrders, optionAccount, submitInquiry, submitInquiries, reinquire, placeOrder }
}
