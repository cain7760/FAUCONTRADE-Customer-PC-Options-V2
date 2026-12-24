<script setup>
import { computed, inject, onDeactivated, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Refresh, Search } from '@element-plus/icons-vue'
import BaseDialog from '../../components/BaseDialog.vue'
import DialogActions from '../../components/DialogActions.vue'
import SortHeader from '../../components/trading/SortHeader.vue'
import TradingDialogDetails from '../../components/trading/TradingDialogDetails.vue'
import TradingOperationColumn from '../../components/trading/TradingOperationColumn.vue'
import TradingTable from '../../components/trading/TradingTable.vue'
import { useDialogShortcuts } from '../../composables/useDialogShortcuts.js'
import { tradingTimeErrorKey } from '../../composables/useTradingTime.js'
import { closeDemoOptionPosition } from './optionPositionModel.js'

const props = defineProps({ paused: Boolean })
const rows = defineModel('rows', { type: Array, required: true })
const tradingTimeError = inject(tradingTimeErrorKey, () => '')
const confirmationUrl = row => import.meta.env.BASE_URL + row.confirmationPath
const detailPosition = ref(null)
const columns = [
  ['name', '标的名称', 160, 'instrument'],
  ['type', '期权类型', 76],
  ['tenor', '期限', 56],
  ['structure', '期权结构', 76],
  ['startDate', '起始日', 84],
  ['expiryDate', '到期日', 84],
  ['principal', '初始名义本金', 104, 'amount'],
  ['remainingPrincipal', '剩余名义本金', 104, 'amount'],
  ['strikeFactor', '行权价格系数', 104, 'percent'],
  ['participation', '参与率', 66, 'percent'],
  ['initialPrice', '期初价格', 76, 'amount'],
  ['strikePrice', '行权价格', 76, 'amount'],
  ['premiumRate', '期权费率', 76, 'percent'],
  ['breakEvenPrice', '盈亏平衡价', 88, 'amount'],
  ['marketPrice', '当前市价', 76, 'amount'],
  ['valuation', '期权估值', 92, 'amount'],
  ['rules', '交易规则', 166],
  ['currency', '结算币种', 76],
  ['contractStatus', '合约状态', 68],
]
const overviewKeys = ['tenor', 'structure', 'rules', 'currency']
const overviewColumns = columns.filter(([key]) => overviewKeys.includes(key))
const tableColumns = columns.filter(([key]) => key !== 'structure')
const defaultColumns = tableColumns.map(([key]) => key)
const columnOptions = tableColumns.map(([key, label]) => [key, label])
const visibleKeys = ref([...defaultColumns])
const visibleColumns = computed(() => visibleKeys.value.map(key => tableColumns.find(column => column[0] === key)))

const amountFormat = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const rateFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const formatInstrument = row => row.code ? `${row.name}（${row.code}）` : row.name
const isNumeric = format => format === 'amount' || format === 'percent'
function formatCell(row, key, format) {
  const value = row[key]
  if (value == null || value === '') return '--'
  if (format === 'instrument') return formatInstrument(row)
  if (format === 'amount') return amountFormat.format(value)
  if (format === 'percent') return `${rateFormat.format(value)}%`
  return value
}

const query = ref('')
const currency = ref('')
const startDate = ref('')
const expiryDate = ref('')
const applied = ref({ query: '', currency: '', startDate: '', expiryDate: '' })
const tableRefreshKey = ref(0)
const currencies = computed(() => [...new Set(rows.value.map(row => row.currency))])
const sort = ref({ key: '', direction: null })
function applyFilters() {
  applied.value = {
    query: query.value.trim().toLowerCase(),
    currency: currency.value,
    startDate: startDate.value,
    expiryDate: expiryDate.value,
  }
}
function resetFilters() {
  query.value = ''
  currency.value = ''
  startDate.value = ''
  expiryDate.value = ''
  sort.value = { key: '', direction: null }
  applyFilters()
}
function toggleSort(key) {
  const current = sort.value
  sort.value = { key, direction: current.key !== key || !current.direction ? 'ascending' : current.direction === 'ascending' ? 'descending' : null }
}
const sortedRows = computed(() => {
  const filtered = rows.value.filter(row =>
    (!applied.value.currency || row.currency === applied.value.currency)
    && (!applied.value.startDate || row.startDate === applied.value.startDate)
    && (!applied.value.expiryDate || row.expiryDate === applied.value.expiryDate)
    && `${row.name}${row.code}`.toLowerCase().includes(applied.value.query))
  const { key, direction } = sort.value
  if (!direction) return filtered
  const order = direction === 'ascending' ? 1 : -1
  return filtered.sort((a, b) => {
    const left = a[key]
    const right = b[key]
    const difference = typeof left === 'number' && typeof right === 'number'
      ? left - right
      : String(left ?? '').localeCompare(String(right ?? ''), 'zh-CN', { numeric: true })
    return difference * order
  })
})
const closePositionEnabled = false
const closingPosition = ref(null)
const closeAmount = ref()
const closeError = ref('')
const closeVisible = computed(() => !!closingPosition.value)
function openClose(row) {
  if (!closePositionEnabled || props.paused) return
  closingPosition.value = row
  closeAmount.value = row.remainingPrincipal
  closeError.value = ''
}
function cancelClose() { closingPosition.value = null }
function confirmClose() {
  if (!closingPosition.value || props.paused) return
  const message = tradingTimeError()
  if (message) { closeError.value = message; return }
  const updated = closeDemoOptionPosition(rows.value, closingPosition.value.id, closeAmount.value)
  if (!updated) { closeError.value = '请输入大于 0 且不超过剩余名义本金的金额'; return }
  rows.value = updated
  cancelClose()
  ElMessage.success('演示平仓成功')
}
useDialogShortcuts(closeVisible, { confirm: confirmClose, cancel: cancelClose, confirmOnInput: true, ignoreEnterFrom: 'button' })
onDeactivated(() => {
  cancelClose()
  detailPosition.value = null
})
</script>

<template>
  <div class="position-filters option-position-filters">
    <el-input v-model="query" class="option-position-search" :prefix-icon="Search" placeholder="代码 / 名称" aria-label="搜索期权持仓" clearable @keyup.enter="applyFilters" />
    <el-date-picker v-model="startDate" type="date" value-format="YYYY-MM-DD" format="YYYY-MM-DD" clearable
      class="option-position-date" placeholder="起始日" aria-label="起始日" placement="bottom-start" popper-class="variant-popper history-date-popper" />
    <el-date-picker v-model="expiryDate" type="date" value-format="YYYY-MM-DD" format="YYYY-MM-DD" clearable
      class="option-position-date" placeholder="到期日" aria-label="到期日" placement="bottom-start" popper-class="variant-popper history-date-popper" />
    <el-select v-model="currency" placeholder="结算币种" aria-label="结算币种筛选" popper-class="variant-popper" :offset="2">
      <el-option label="全部" value="" />
      <el-option v-for="code in currencies" :key="code" :label="code" :value="code" />
    </el-select>
    <el-button class="filter-query" @click="applyFilters">查询</el-button>
    <el-button link @click="resetFilters">重置</el-button>
    <div class="table-toolbar-actions">
      <el-tooltip content="刷新当前表格" placement="top">
        <button type="button" class="refresh-table" aria-label="刷新期权持仓" @click="tableRefreshKey++"><el-icon><Refresh /></el-icon></button>
      </el-tooltip>
    </div>
  </div>
  <TradingTable :key="tableRefreshKey" class="original-fields options-positions-table" :data="sortedRows" height="100%" :fit="false" row-key="id" empty-text="无匹配持仓，请调整或重置筛选" @row-dblclick="openClose">
    <el-table-column v-for="[key, label, width, format] in visibleColumns" :key="key" :prop="key" :label="label" :width="width" :fixed="key === 'name' ? 'left' : undefined"
      :align="isNumeric(format) ? 'right' : 'left'" :header-align="isNumeric(format) ? 'right' : 'left'"
      :class-name="{ name: 'option-position-name-column', contractStatus: 'option-contract-status-column' }[key]" show-overflow-tooltip>
      <template v-if="key !== 'name'" #header>
        <SortHeader :label="label" :numeric="isNumeric(format)" :direction="sort.key === key ? sort.direction : null" @sort="toggleSort(key)" />
      </template>
      <template #default="{ row }">
        <span v-if="key === 'contractStatus' && row.contractStatus" class="option-contract-status" :class="{ 'is-active': row.contractStatus === '存续' }">{{ row.contractStatus }}</span>
        <span v-else-if="key === 'type' && row.type === '香草看涨'" class="up">{{ row.type }}</span>
        <template v-else>{{ formatCell(row, key, format) }}</template>
      </template>
    </el-table-column>
    <TradingOperationColumn v-model="visibleKeys" :options="columnOptions" :defaults="defaultColumns" :width="closePositionEnabled ? 166 : 140">
      <template #default="{ row }">
        <div class="option-position-actions">
          <button type="button" class="trading-accent-action" :aria-label="`查看${row.name}期权详情`" @click.stop="detailPosition = row" @dblclick.stop>详情</button>
          <a v-if="row.confirmationPath" class="trading-accent-action option-position-confirmation-button" :href="confirmationUrl(row)"
            target="_blank" rel="noopener" :aria-label="`查看${row.name}交易确认书 PDF`" @dblclick.stop>交易确认书</a>
          <div v-if="closePositionEnabled" class="row-actions">
            <el-tooltip content="平仓" placement="top" :show-after="300" popper-class="variant-popper order-action-popper">
              <span class="operation-tooltip"><button type="button" class="position-close-action" aria-label="平仓" :disabled="paused" @click.stop="openClose(row)" @dblclick.stop>平</button></span>
            </el-tooltip>
          </div>
        </div>
      </template>
    </TradingOperationColumn>
  </TradingTable>
  <footer class="positions-footer"><span>显示 {{ sortedRows.length }} / {{ rows.length }} 条 · 演示数据</span></footer>
  <BaseDialog :model-value="!!detailPosition" title="期权持仓详情" width="min(650px, calc(100vw - 32px))" align-center append-to-body class="variant-confirm option-position-details" @update:model-value="value => !value && (detailPosition = null)">
    <section class="option-position-overview" v-if="detailPosition" aria-label="交易概览">
      <div class="option-position-identity">
        <strong>{{ detailPosition.name }}</strong>
        <span v-if="detailPosition.code">{{ [detailPosition.code, detailPosition.market].filter(Boolean).join('.') }}</span>
      </div>
      <dl class="option-position-overview-fields">
        <div v-for="[key, label, , format] in overviewColumns" :key="key">
          <dt>{{ label }}</dt>
          <dd><span :class="{ 'option-position-currency': key === 'currency' }">{{ formatCell(detailPosition, key, format) }}</span></dd>
        </div>
      </dl>
    </section>
    <TradingDialogDetails v-if="detailPosition" class="wrap-values" aria-label="完整期权详情">
      <el-descriptions-item label="交易确认书编号" :span="2">
        <span class="option-position-confirmation-details">
          <span>{{ detailPosition.confirmationNo }}</span>
          <a v-if="detailPosition.confirmationPath" :href="confirmationUrl(detailPosition)" target="_blank" rel="noopener">查看交易确认书</a>
        </span>
      </el-descriptions-item>
      <el-descriptions-item v-for="[key, label, , format] in columns" :key="key" :label="label">
        {{ formatCell(detailPosition, key, format) }}
      </el-descriptions-item>
    </TradingDialogDetails>
    <template #footer><DialogActions confirm-text="关闭[Esc]" :show-cancel="false" @confirm="detailPosition = null" /></template>
  </BaseDialog>
  <BaseDialog :model-value="closeVisible" title="期权平仓（演示）" width="400px" align-center append-to-body class="variant-confirm" :close-on-click-modal="false" :close-on-press-escape="false" @update:model-value="value => !value && cancelClose()">
    <template v-if="closingPosition">
      <p>{{ formatInstrument(closingPosition) }} · {{ closingPosition.structure }} {{ closingPosition.tenor }}</p>
      <p>剩余名义本金 {{ amountFormat.format(closingPosition.remainingPrincipal) }} {{ closingPosition.currency }}</p>
      <div class="option-position-close-amount">
        <label for="option-position-close-amount">平仓名义本金（{{ closingPosition.currency }}）</label>
        <el-input-number id="option-position-close-amount" v-model="closeAmount" :min="0" :max="closingPosition.remainingPrincipal" :precision="2" :controls="false" :disabled="paused" @change="closeError = ''" />
        <p v-if="closeError" class="option-position-close-error" role="alert">{{ closeError }}</p>
      </div>
    </template>
    <template #footer><DialogActions cancel-text="取消[Esc]" confirm-text="确认平仓[Enter]" :confirm-disabled="paused" @cancel="cancelClose" @confirm="confirmClose" /></template>
  </BaseDialog>
</template>

<style scoped>
.option-position-filters { flex-wrap: wrap; }
.option-position-filters > .option-position-search { width: 166px; }
.option-position-filters > .option-position-date { width: 132px; flex: 0 0 132px; }
.option-position-filters :deep(.option-position-date .el-input__prefix) { order: 1; }
.option-position-filters :deep(.option-position-date .el-input__prefix-inner > .el-input__icon) { margin: 0 0 0 8px; }
.option-position-filters :deep(.option-position-date .el-input__wrapper:has(.clear-icon) .el-input__prefix) { display: none; }
/* 与持仓筛选栏的水平内边距保持一致。 */
.options-positions-table.el-table :deep(.option-position-name-column > .cell) { padding-left: 12px; }
@media (max-width: 1250px) {
  .options-positions-table.el-table :deep(.option-position-name-column > .cell) { padding-left: 8px; }
}
.options-positions-table.el-table :deep(.option-contract-status-column > .cell) {
  padding-inline: 0;
  justify-content: center;
  text-align: center;
}
.options-positions-table :deep(.option-contract-status-column .sort-heading) { gap: 2px; }
.option-contract-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--el-text-color-secondary);
  font-weight: 500;
  white-space: nowrap;
}
.option-contract-status::before {
  width: 6px;
  height: 6px;
  flex: none;
  border-radius: 50%;
  background: currentColor;
  content: '';
}
.option-contract-status.is-active { color: var(--ft-color-down); }
.option-position-actions { display: flex; align-items: center; gap: 6px; white-space: nowrap; }
.option-position-actions > button.trading-accent-action { width: 40px; }
.option-position-actions .row-actions { flex: 0 0 20px; }
.option-position-confirmation-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 76px;
  text-decoration: none;
}
.option-position-confirmation-details {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: 12px;
}
.option-position-confirmation-details a {
  color: var(--el-color-primary);
  text-decoration: none;
  white-space: nowrap;
}
.option-position-confirmation-details a:hover,
.option-position-confirmation-details a:focus-visible { text-decoration: underline; }
:global(.option-position-details .el-dialog__body) { max-height: calc(100dvh - 170px); overflow-y: auto; }
.option-position-overview {
  display: grid;
  grid-template-columns: minmax(115px, 1fr) minmax(0, 2.8fr);
  align-items: center;
  gap: 16px;
  margin-bottom: 14px;
  padding: 14px;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  background: var(--el-fill-color-light);
}
.option-position-identity {
  display: grid;
  gap: 3px;
  min-width: 0;
  padding-inline-end: 12px;
  border-inline-end: 1px solid var(--el-border-color);
}
.option-position-identity strong {
  color: var(--el-text-color-primary);
  font-size: 16px;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.option-position-identity span, .option-position-overview-fields dt {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 18px;
}
.option-position-identity span { font-family: var(--ft-font-numeric); }
.option-position-overview-fields {
  display: grid;
  grid-template-columns: minmax(48px, .65fr) minmax(56px, .75fr) minmax(0, 2fr) minmax(48px, .65fr);
  gap: 12px;
  margin: 0;
}
.option-position-overview-fields dd {
  margin: 3px 0 0;
  text-align: start;
  color: var(--el-text-color-primary);
  font-size: 13px;
  line-height: 20px;
  overflow-wrap: anywhere;
}
.option-position-currency {
  display: inline-block;
  padding: 0 6px;
  border-radius: 3px;
  background: var(--el-fill-color);
}
@media (max-width: 600px) {
  .option-position-overview { grid-template-columns: 1fr; gap: 12px; }
  .option-position-identity {
    padding: 0 0 10px;
    border-inline-end: 0;
    border-bottom: 1px solid var(--el-border-color);
  }
  .option-position-overview-fields { grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); }
}
/* 自动布局的固定表头在滚动后仍应使用表头底色。 */
.options-positions-table :deep(th.el-table-fixed-column--left) {
  background-color: var(--el-table-header-bg-color);
}
.option-position-close-amount { display: grid; gap: 8px; }
.option-position-close-amount .el-input-number { width: 100%; }
.option-position-close-error { margin: 0; color: var(--el-color-danger); }
</style>
