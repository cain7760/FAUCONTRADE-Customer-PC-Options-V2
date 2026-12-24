<script setup>
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { ArrowDown, Search } from '@element-plus/icons-vue'
import SortHeader from '../../components/trading/SortHeader.vue'
import TradingOperationColumn from '../../components/trading/TradingOperationColumn.vue'
import TradingTable from '../../components/trading/TradingTable.vue'
import { money, price, signedMoney } from '../equity/variantData.js'
import { prepareClosedOptionConfirmationDownload, saveConfirmationDownload } from './confirmationDownload.js'
import { demoClosedOptions } from './demoClosedOptions.js'

const columnDefinitions = [
  ['name', '标的名称', 152],
  ['type', '期权类型', 88],
  ['tenor', '期限', 72],
  ['structure', '期权结构', 80],
  ['startDate', '起始日', 88],
  ['expiryDate', '到期日', 88],
  ['closeDate', '平仓日', 88],
  ['paymentDate', '结算支付日', 100],
  ['closedPrincipal', '平仓名义本金', 100],
  ['initialPrice', '期初价格', 74],
  ['closePrice', '平仓价格', 74],
  ['settlementAmount', '平仓结算金额', 102],
  ['netPnl', '净收益', 88],
  ['paymentStatus', '结算支付状态', 106],
]
const columnOptions = columnDefinitions.map(([key, label]) => [key, label])
const columnDefaults = columnOptions.map(([key]) => key)
const visibleColumnKeys = ref([...columnDefaults])
const columnsByKey = new Map(columnDefinitions.map(column => [column[0], column]))
const columns = computed(() => visibleColumnKeys.value.map(key => columnsByKey.get(key)))
const columnClasses = {
  name: 'closed-option-name-column',
  tenor: 'table-numeric',
  structure: 'table-numeric',
}
const formatters = {
  closedPrincipal: money,
  initialPrice: price,
  closePrice: price,
  settlementAmount: money,
  netPnl: signedMoney,
}
const paymentStatusClass = { 已支付: 'is-success', 待支付: 'is-exception' }
const dateFilters = [
  ['startDate', '开仓日'],
  ['expiryDate', '到期日'],
  ['closeDate', '平仓日'],
]
const defaultFilters = { symbol: '', startDate: '', expiryDate: '', closeDate: '', paymentStatus: '' }
const filters = ref({ ...defaultFilters })
const appliedFilters = ref(defaultFilters)
const paymentStatuses = [...new Set(demoClosedOptions.map(row => row.paymentStatus))]
const downloading = ref(false)
const sort = ref({ key: '', direction: null })
const rows = computed(() => {
  const { key, direction } = sort.value
  const { symbol, paymentStatus } = appliedFilters.value
  const matches = demoClosedOptions.filter(row =>
    (!symbol || `${row.name}${row.code}`.toLowerCase().includes(symbol))
    && dateFilters.every(([key]) => !appliedFilters.value[key] || row[key] === appliedFilters.value[key])
    && (!paymentStatus || row.paymentStatus === paymentStatus))
  if (!direction) return matches
  return matches.sort((a, b) => {
    const left = a[key]
    const right = b[key]
    const comparison = typeof left === 'number' && typeof right === 'number'
      ? left - right
      : String(left ?? '').localeCompare(String(right ?? ''), 'zh-CN', { numeric: true })
    return direction === 'ascending' ? comparison : -comparison
  })
})

function applyFilters() {
  appliedFilters.value = { ...filters.value, symbol: filters.value.symbol.trim().toLowerCase() }
}

function resetFilters() {
  filters.value = { ...defaultFilters }
  applyFilters()
}

function toggleSort(key) {
  const current = sort.value
  sort.value = {
    key,
    direction: current.key !== key || !current.direction ? 'ascending' : current.direction === 'ascending' ? 'descending' : null,
  }
}

async function downloadConfirmation(row, kind) {
  if (downloading.value) return
  downloading.value = true
  try {
    const download = await prepareClosedOptionConfirmationDownload(row, kind, { baseUrl: import.meta.env.BASE_URL })
    saveConfirmationDownload(download)
  } catch (error) {
    ElMessage.error(error.message || '确认书下载失败，请重试')
  } finally {
    downloading.value = false
  }
}

function formatCell(row, key) {
  const value = row[key]
  if (value == null || value === '') return '--'
  return formatters[key]?.(value, row.market) ?? value
}
</script>

<template>
  <div class="order-filters closed-option-filters" role="group" aria-label="已了结期权查询">
    <el-input v-model="filters.symbol" class="order-symbol-filter" :prefix-icon="Search" placeholder="标的名称 / 代码"
      aria-label="搜索已了结期权标的" clearable @keyup.enter="applyFilters" />
    <el-date-picker v-for="[key, label] in dateFilters" :key="key" v-model="filters[key]" type="date"
      value-format="YYYY-MM-DD" format="YYYY-MM-DD" :placeholder="label" :aria-label="label" clearable
      class="closed-option-date-filter" placement="bottom-start" popper-class="variant-popper history-date-popper" />
    <el-select v-model="filters.paymentStatus" class="order-filter-optional closed-option-payment-filter" placeholder="结算支付状态"
      aria-label="结算支付状态筛选" popper-class="variant-popper" :offset="2">
      <el-option label="全部支付状态" value="" />
      <el-option v-for="status in paymentStatuses" :key="status" :label="status" :value="status" />
    </el-select>
    <el-button class="filter-query" @click="applyFilters">查询</el-button>
    <el-button link @click="resetFilters">重置</el-button>
  </div>
  <TradingTable :data="rows" class="original-fields closed-options-table" row-key="id" height="100%" table-layout="fixed"
    aria-label="已了结期权" empty-text="暂无已了结期权">
    <el-table-column v-for="[key, label, width] in columns" :key="key" :prop="key" :label="label" :min-width="width"
      :fixed="key === 'name' ? 'left' : undefined" :align="formatters[key] ? 'right' : 'left'"
      :class-name="columnClasses[key]">
      <template #header>
        <SortHeader v-if="key !== 'name'" :label="label" :numeric="!!formatters[key]" :direction="sort.key === key ? sort.direction : null"
          @sort="toggleSort(key)" />
        <span v-else>{{ label }}</span>
      </template>
      <template #default="{ row }">
        <template v-if="key === 'name'">{{ row.name }}（{{ row.code }}）</template>
        <span v-else-if="key === 'paymentStatus'" class="order-status" :class="paymentStatusClass[row.paymentStatus]">{{ row.paymentStatus }}</span>
        <span v-else-if="key === 'netPnl'" :class="{ up: row.netPnl > 0, down: row.netPnl < 0 }">{{ formatCell(row, key) }}</span>
        <template v-else>{{ formatCell(row, key) }}</template>
      </template>
    </el-table-column>
    <el-table-column v-if="!columns.length" :min-width="1" />
    <TradingOperationColumn v-model="visibleColumnKeys" :options="columnOptions" :defaults="columnDefaults">
      <template #default="{ row }">
        <el-dropdown trigger="click" placement="bottom-end" popper-class="variant-nav-popper closed-option-download-popper" :show-arrow="false" :disabled="downloading"
          @command="kind => downloadConfirmation(row, kind)">
          <button type="button" class="trading-accent-action closed-option-download" :aria-label="`下载${row.name}确认书`" :disabled="downloading">
            下载<el-icon aria-hidden="true"><ArrowDown /></el-icon>
          </button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="opening" :disabled="!row.confirmations?.opening">下载开仓确认书</el-dropdown-item>
              <el-dropdown-item command="closing" :disabled="!row.confirmations?.closing?.length">下载平仓确认书</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </template>
    </TradingOperationColumn>
  </TradingTable>
  <footer class="positions-footer">共 {{ rows.length }} 条 · 演示数据</footer>
</template>

<style scoped>
.closed-options-table.el-table :deep(td.operation-column button.closed-option-download.trading-accent-action) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  width: 52px;
  margin-left: -4px;
  padding-left: 4px;
}
:global(.closed-option-download-popper .el-dropdown-menu__item) {
  font-size: 12px;
}
:global(.closed-option-download-popper .el-dropdown-menu__item.is-disabled) {
  color: var(--el-disabled-text-color);
}

.order-filters.closed-option-filters {
  flex-wrap: wrap;
}
.closed-option-filters :deep(.closed-option-date-filter) {
  flex: 0 0 132px;
  width: 132px;
}
.closed-option-filters :deep(.closed-option-date-filter .el-input__wrapper) {
  height: 28px;
}
.closed-option-filters :deep(.closed-option-date-filter .el-input__prefix) {
  order: 1;
}
.closed-option-filters :deep(.closed-option-date-filter .el-input__prefix-inner > .el-input__icon) {
  margin: 0 0 0 8px;
}
.closed-option-filters :deep(.closed-option-date-filter .el-input__wrapper:has(.clear-icon) .el-input__prefix) {
  display: none;
}
.closed-option-payment-filter {
  flex: 0 0 132px;
}
/* 固定布局使用表格计算出的列宽作为滚动范围。 */
.closed-options-table.el-table :deep(.el-scrollbar__view) {
  min-width: 0;
}
.closed-options-table.el-table :deep(.closed-option-name-column > .cell) {
  padding-left: 12px;
}
</style>
