<script setup>
import { computed } from 'vue'
import { money, number, price as formatPrice } from '../variantData'
import TradingHistoryDialog from '../../../components/trading/TradingHistoryDialog.vue'

const props = defineProps({ modelValue: Boolean, record: Object })
const emit = defineEmits(['update:modelValue'])
const recordTime = computed(() => props.record?.orderTime || `${props.record?.positionDate || '2026-09-18'} 09:30:00`)
const directionLabel = computed(() => props.record?.side === 'sell' ? '卖出' : '买入')
const openCloseLabel = computed(() => props.record?.openClose === '平' ? '平仓' : '开仓')
const orderPrice = computed(() => props.record?.price === null || props.record?.price === undefined ? '市价' : formatPrice(props.record.price, props.record.market))
const isAmountOrder = computed(() => props.record?.inputAmount !== null && props.record?.inputAmount !== undefined)
const orderValue = computed(() => isAmountOrder.value ? `${money(props.record.inputAmount)} CNY` : `${number(props.record?.quantity || 0)} 股`)

function offsetTime(time, seconds) {
  const date = new Date(String(time).replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return time
  date.setSeconds(date.getSeconds() + seconds)
  const pad = value => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}
function statusRecord(row, time) {
  const status = row.status || '待报'
  if (status === '全成') return { operator: '系统', time, type: status, content: `订单已全部成交，成交数量 ${number(row.filledQuantity || row.quantity)} 股。` }
  if (status === '部成') return { operator: '系统', time, type: status, content: `订单已部分成交，成交数量 ${number(row.filledQuantity || 0)} 股。` }
  if (status === '部撤' || status === '撤单') return { operator: '当前账户', time, type: status, content: row.feedback || '订单撤单结果已确认。' }
  if (status === '拒单') return { operator: '交易员', time, type: status, content: row.traderRemark || row.feedback || '订单未获通过。' }
  return { operator: '交易员', time, type: status, content: row.feedback || `订单状态更新为${status}。` }
}
function historyOperator(label) {
  if (String(label).includes('客户')) return '客户'
  if (String(label).includes('审批')) return '审批人'
  return '交易员'
}
const records = computed(() => {
  const row = props.record
  if (!row) return []
  if (Array.isArray(row.history) && row.history.length) {
    return row.history
      .map(item => ({ operator: historyOperator(item.label), time: item.at || recordTime.value, type: item.label || '状态更新', content: item.detail || '订单状态已更新。' }))
      .sort((a, b) => b.time.localeCompare(a.time))
  }
  const entries = [{ operator: '当前账户', time: recordTime.value, type: '下单', content: `提交${directionLabel.value}${openCloseLabel.value}${row.type === 'market' ? '市价' : '限价'}订单：${orderValue.value}。` }]
  let offset = 45
  if (row.orderType === '手工单') {
    entries.push({ operator: '交易员', time: offsetTime(recordTime.value, offset), type: '受理', content: '已接收手工单，等待交易员处理。' })
    offset += 45
  }
  entries.push(statusRecord(row, offsetTime(recordTime.value, offset)))
  if (row.convertedToManualAt) entries.push({ operator: '当前账户', time: row.convertedToManualAt, type: '转手工单', content: row.orderRemark ? `已转为手工单；下单备注：${row.orderRemark}` : '被拒绝系统单已转为手工单，等待交易员处理。' })
  return entries.sort((a, b) => b.time.localeCompare(a.time))
})
</script>

<template>
  <TradingHistoryDialog :model-value="modelValue" :record-key="record?.id" :records="records"
    :export-name="`${record?.orderNo || record?.code || '订单'}-历史记录`" @update:model-value="emit('update:modelValue', $event)">
    <template v-if="record" #summary>
      <div class="history-instrument"><strong>{{ record.name }}</strong><span>（{{ record.code }}.{{ record.market }}）</span><b :class="record.side === 'sell' ? 'is-sell' : 'is-buy'">{{ directionLabel }} · {{ openCloseLabel }}</b></div>
      <dl class="history-order-metrics"><div><dt>下单账户</dt><dd>{{ record.account }}</dd></div><div><dt>订单类型</dt><dd>{{ record.orderType || '--' }}</dd></div><div><dt>执行算法</dt><dd>{{ record.algorithm || '--' }}</dd></div><div><dt>订单价格</dt><dd>{{ orderPrice }}</dd></div><div><dt>{{ isAmountOrder ? '订单金额' : '订单数量' }}</dt><dd>{{ orderValue }}</dd></div><div><dt>币种</dt><dd>CNY</dd></div></dl>
    </template>
  </TradingHistoryDialog>
</template>
