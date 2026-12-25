import { formatInquiryAmount, inquiryReplyStatus } from './inquiryModel.js'

export const inquiryColumns = [
  { key: 'structure', label: '期权结构', width: 86, filter: true },
  { key: 'tenor', label: '期限', width: 64, filter: true },
  { key: 'reply', label: '状态', width: 90, filter: true },
  { key: 'rate', label: '报价(%)', width: 84 },
  { key: 'feedback', label: '反馈量(万)', width: 96 },
  { key: 'rules', label: '交易规则', width: 140 },
  { key: 'currency', label: '币种', width: 70, filter: true },
  { key: 'remark', label: '备注', width: 74, align: 'left' },
  { key: 'size', label: '询价规模(万)', width: 102 },
  { key: 'inquiryNo', label: '询价编号', width: 176, align: 'left', filter: true },
]

const replyLabels = { quoted: '已反馈', ordered: '已下单', rejected: '已拒绝', expired: '已过期' }

export function replyLabel(item, quote) {
  if (item.status === 'pending') return '--'
  if (item.status === 'expired' || item.timedOut) return replyLabels.expired
  if (item.status === 'empty') return replyLabels.rejected
  return quote?.ordered ? replyLabels.ordered : replyLabels.quoted
}

export function formatInquiryValue(row, key) {
  const value = row[key]
  if (value == null) return '--'
  if (key === 'rate') return value + '%'
  if (key === 'feedback' || key === 'size') return formatInquiryAmount(value)
  return value
}

export function feedbackRows(item) {
  const quotes = item.status === 'quoted' && item.quotes.length ? item.quotes : [null]
  return quotes.map(quote => {
    const terms = quote || item
    return {
      id: quote?.id ?? item.id, item, quote,
      structure: item.strike + (item.direction === 'call' ? 'C' : 'P'),
      tenor: item.tenor, reply: replyLabel(item, quote),
      waiting: quote && inquiryReplyStatus(item) === 'pending',
      rate: quote?.rate, feedback: quote?.capacity,
      rules: [terms.knockout, terms.exercise, terms.dividend].join('/'),
      currency: item.currency, remark: quote?.traderRemark || item.remark || '--',
      size: item.size, inquiryNo: item.inquiryNo,
    }
  })
}

export function groupInquiries(items, latestFirst, filters = {}, sorts = {}) {
  const groups = new Map()
  for (const item of items) {
    const key = item.code
    if (!groups.has(key)) {
      groups.set(key, { code: key, name: item.name, market: item.market, updated: 0, items: [], options: {} })
    }
    const group = groups.get(key)
    group.updated = Math.max(group.updated, Date.parse(item.createdAt), ...item.quotes.map(q => Date.parse(q.quotedAt) || 0))
    group.items.push(item)
  }
  for (const group of groups.values()) {
    // 表头筛选在当前标的内生效，批量操作按询价组合去重，不按反馈条数计算。
    const active = Object.entries(filters[group.code] || {})
    const rows = group.items.flatMap(feedbackRows)
    for (const { key, filter } of inquiryColumns) {
      if (filter) group.options[key] = key === 'reply' ? Object.values(replyLabels) : [...new Set(rows.map(row => row[key]))]
    }
    group.rows = rows.filter(row => active.every(([key, value]) => row[key] === value))
    const direction = sorts[group.code]
    if (direction) group.rows.sort((a,b) => direction === 'ascending' ? a.size - b.size : b.size - a.size)
    group.items = [...new Set(group.rows.map(row => row.item))]
    // 同一询价的多条回价可分别下单，导出时仅包含筛选命中的回价。
    if (filters[group.code]?.reply) {
      const visible = new Set(group.rows.map(row => row.quote))
      group.items = group.items.map(item => item.status === 'quoted'
        ? { ...item, quotes: item.quotes.filter(quote => visible.has(quote)) }
        : item)
    }
  }
  return [...groups.values()].sort((a,b) => latestFirst ? b.updated - a.updated : a.code.localeCompare(b.code))
}
