<script setup>
import { computed, ref, watch } from 'vue'
import { ArrowDown, ArrowRight, Clock } from '@element-plus/icons-vue'
import expandAllIcon from '../../assets/icons/expand-all-fill.svg'
import collapseAllIcon from '../../assets/icons/collapse-all-fill.svg'
import TradingTable from '../../components/trading/TradingTable.vue'
import OutlineActionButton from '../../components/OutlineActionButton.vue'
import TradingOperationColumn from '../../components/trading/TradingOperationColumn.vue'
import SortHeader from '../../components/trading/SortHeader.vue'
import ColumnConfigPopover from '../../components/trading/ColumnConfigPopover.vue'
import { formatInquiryDateTime } from './inquiryRecords.js'
import { inquiryStatusLabel, inquiryReplyLabels, inquiryReplyStatus, quoteIsBest, inquiryRoundKey } from './inquiryModel.js'
const props = defineProps({ items: { type: Array, required: true }, onlyBest: Boolean, latestFirst: Boolean, paused: Boolean, orderEntryEnabled: Boolean, historical: Boolean })
const emit = defineEmits(['order', 'reinquire'])
const table = ref(null)
const selectionWidth = 30
const structureMinWidth = 152
function onScroll({scrollTop}) { const wrap = table.value?.$el?.querySelector('.el-scrollbar__wrap'); if (wrap && scrollTop + wrap.clientHeight >= wrap.scrollHeight - 100) loadMore() }
const selected = ref([]), collapsed = ref([]), sort = ref({ key: '', direction: null })
const selectedItems = computed(() => props.items.filter(item => selected.value.includes(inquiryRoundKey(item))))
const columnOptions = [['structure','结构 / 期限'],['rate','报价(%)'],['knockout','敲出规则'],['exercise','最快行权日'],['dividend','分红规则'],['capacity','参考名义本金(万)'],['currency','结算币种']]
const requiredColumns = ['structure', 'rate']
const defaults = columnOptions.map(([key]) => key), visible = ref([...defaults])
const groups = computed(() => {
  const result = new Map()
  for (const item of props.items) {
    const key = inquiryRoundKey(item)
    const group = result.get(key) || { key, createdAt: item.createdAt, code: item.code, name: item.name, market: item.market, items: [], updated: 0 }
    group.items.push(item)
    group.updated = Math.max(group.updated, new Date(item.createdAt).getTime(), ...item.quotes.map(q => new Date(q.quotedAt).getTime()))
    result.set(key, group)
  }
  return [...result.values()].sort((a,b) => props.latestFirst ? b.updated - a.updated : a.code.localeCompare(b.code))
})
watch(groups, value => { selected.value = selected.value.filter(code => value.some(group => group.key === code)) })
const allCollapsed = computed(() => groups.value.length > 0 && groups.value.every(group => collapsed.value.includes(group.key)))
function toggleAllGroups() { collapsed.value = allCollapsed.value ? [] : groups.value.map(group => group.key) }
const allSelected = computed(() => groups.value.length > 0 && selected.value.length === groups.value.length)
const loadedRows = ref(50)
function loadMore() { loadedRows.value += 50 }
watch(() => props.items, () => { loadedRows.value = 50 })
const columns = computed(() => {
  const ordered = visible.value.map(key => columnOptions.find(([id]) => id === key)).filter(Boolean)
  return [...ordered.filter(([key]) => key === 'structure'), ...ordered.filter(([key]) => key !== 'structure')]
})
const stateAnchor = computed(() => columns.value.find(([key]) => key !== 'structure')?.[0])
const fixedLeftMinWidth = computed(() => {
  const selection = props.historical ? 0 : selectionWidth
  return selection + (visible.value.includes('structure') ? structureMinWidth : 0)
})
const rows = computed(() => groups.value.flatMap(group => {
  const header = { id: `group-${group.key}`, group, kind: 'group' }
  if (collapsed.value.includes(group.key)) return [header]
  const children = group.items.flatMap(item => {
    let quotes = item.status === 'quoted' ? item.quotes.filter(quote => !props.onlyBest || quoteIsBest(item, quote)) : []
    if (sort.value.direction) quotes = [...quotes].sort((a,b) => (Number(a[sort.value.key]) - Number(b[sort.value.key])) * (sort.value.direction === 'ascending' ? 1 : -1))
    const replyStatus = inquiryReplyStatus(item)
    const stateRow = { id: item.id, item, replyStatus, kind: 'state' }
    if (item.status !== 'quoted') return [stateRow]
    const quoteRows = quotes.map(quote => ({ id: quote.id, item, quote, replyStatus, kind: 'quote' }))
    return replyStatus !== 'complete' ? [...quoteRows, stateRow] : quoteRows
  })
  return [header, ...children]
}).slice(0, loadedRows.value))
const format = value => Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 })
const inquirySizes = group => [...new Set(group.items.map(item => item.size))].map(size => `${format(size)}万`).join(' / ')
const time = value => new Date(value).toLocaleTimeString('zh-CN', { hour12: false })
function toggleGroup(code) { collapsed.value = collapsed.value.includes(code) ? collapsed.value.filter(x => x !== code) : [...collapsed.value, code] }
function selectGroup(code, checked) { selected.value = checked ? [...new Set([...selected.value, code])] : selected.value.filter(x => x !== code) }
function toggleSort(key) { sort.value = { key, direction: sort.value.key !== key || !sort.value.direction ? 'ascending' : sort.value.direction === 'ascending' ? 'descending' : null } }
function spans({ row, rowIndex, columnIndex }) {
  if (row.kind === 'group') return [1, 1]
  const selectionOffset = props.historical ? 0 : 1
  const dataIndex = columnIndex - selectionOffset
  if (dataIndex === -1 || columns.value[dataIndex]?.[0] === 'structure') {
    if (rows.value[rowIndex - 1]?.item?.id === row.item.id) return [0, 0]
    let count = 1
    while (rows.value[rowIndex + count]?.item?.id === row.item.id) count++
    return [count, 1]
  }
  if (row.kind === 'state') {
    // 结构列右侧的状态行不含报价、币种或操作，合并剩余单元格。
    return columns.value[dataIndex]?.[0] === stateAnchor.value
      ? [1, columns.value.length - dataIndex + 1]
      : [0, 0]
  }
  return [1,1]
}
function batchReinquire() { emit('reinquire', selectedItems.value.map(item => item.id), true) }
function revealInquiries(entries, collapsePrevious = false) {
  const keys = new Set(entries.map(item => typeof item === 'string' ? item : inquiryRoundKey(item)))
  const codes = new Set(entries.map(item => typeof item === 'string' ? item : item.code))
  collapsed.value = groups.value.filter(group => {
    if (keys.has(group.key) || !collapsePrevious && keys.has(group.code)) return false
    if (collapsePrevious && codes.has(group.code)) return true
    return collapsed.value.includes(group.key)
  }).map(group => group.key)
  selected.value = []
  loadedRows.value = Math.max(loadedRows.value, 50); table.value?.setScrollTop(0)
}
defineExpose({ batchReinquire, selectedItems, revealInquiries })
</script>
<template>
  <TradingTable ref="table" class="option-inquiry-table" :style="{ '--inquiry-fixed-left-min-width': `${fixedLeftMinWidth}px` }" table-layout="fixed" :tooltip-options="{ showArrow: false }" :data="rows" row-key="id" :span-method="spans" :cell-class-name="({row,column}) => row.kind === 'state' && column.property === stateAnchor ? 'inquiry-state-cell' : ''" :row-class-name="({ row }) => row.kind === 'group' ? 'option-instrument-row' : ''" height="100%" @scroll="onScroll" :empty-text="historical ? '暂无匹配的询价记录' : '暂无询价记录，请在右侧提交询价'">
    <el-table-column v-if="!historical" :width="selectionWidth" fixed="left" align="left" class-name="inquiry-selection"><template #header><el-checkbox :model-value="allSelected" :indeterminate="selected.length > 0 && !allSelected" aria-label="选择全部询价标的" @change="selected = $event ? groups.map(group => group.key) : []"/></template><template #default="{row}"><el-checkbox v-if="row.kind === 'group'" :model-value="selected.includes(row.group.key)" :aria-label="`选择${row.group.name}`" @change="selectGroup(row.group.key, $event)"/></template></el-table-column>
    <el-table-column v-for="([key,label],index) in columns" :key="key" :prop="key" :label="label" :fixed="key === 'structure' ? 'left' : false" :class-name="({structure:'inquiry-structure-column',rate:'inquiry-rate-column',knockout:'inquiry-knockout-column',capacity:'inquiry-capacity-column',currency:'inquiry-currency-column'})[key] || ''" :min-width="key === 'structure' ? structureMinWidth : 132" :align="key === 'capacity' ? 'right' : 'left'"  :show-overflow-tooltip="key !== 'structure'">
      <template #header><SortHeader v-if="['rate','capacity'].includes(key)" :label="label" numeric :direction="sort.key === key ? sort.direction : null" @sort="toggleSort(key)"/><span v-else-if="key === 'structure'" class="inquiry-structure-heading"><button type="button" class="inquiry-toggle-all" :disabled="!groups.length" :aria-label="allCollapsed ? '展开全部询价' : '收起全部询价'" :title="allCollapsed ? '展开全部询价' : '收起全部询价'" @click.stop="toggleAllGroups"><span class="inquiry-toggle-all-icon" aria-hidden="true" :style="{ maskImage: `url(&quot;${allCollapsed ? expandAllIcon : collapseAllIcon}&quot;)` }"/></button><span>{{ label }}</span></span><span v-else>{{ label }}</span></template>
      <template #default="{row}">
        <div v-if="row.kind === 'group' && index === 0" class="option-instrument-heading"><button type="button" :aria-label="`${collapsed.includes(row.group.key) ? '展开' : '收起'}${row.group.name}`" @click="toggleGroup(row.group.key)"><el-icon><ArrowRight v-if="collapsed.includes(row.group.key)"/><ArrowDown v-else/></el-icon></button><strong>{{ row.group.name }}（{{ row.group.code }}）</strong><span class="inquiry-group-divider" aria-hidden="true"/><small class="inquiry-group-size">询价规模：<b class="inquiry-size-value" :class="{ 'table-numeric': historical }">{{ inquirySizes(row.group) }}</b></small><small v-if="historical" class="inquiry-group-time">{{ formatInquiryDateTime(row.group.createdAt) }}</small></div>
        <template v-else-if="row.item">
          <span v-if="key === 'structure'" class="option-structure" :class="{ 'table-numeric': historical }" :title="`询价规模 ${format(row.item.size)} 万`">{{ row.item.strike }}{{ row.item.direction === 'call' ? 'C' : 'P' }} {{ row.item.tenor }}</span>
          <span v-else-if="row.kind === 'state' && key === stateAnchor" class="option-inquiry-status" :class="`is-${row.replyStatus || row.item.status}`"><el-icon aria-hidden="true"><Clock v-if="row.replyStatus === 'pending'"/><svg v-else class="quotation-state-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 2.5h5l6 6a1 1 0 0 1 0 1.4l-3.6 3.6a1 1 0 0 1-1.4 0l-6-6z"/><circle cx="4.8" cy="4.8" r=".65" fill="currentColor" stroke="none"/><path v-if="row.item.status === 'empty'" d="M7.3 9h3.4"/><path v-else d="M3 13 13 3"/></svg></el-icon>{{ row.replyStatus ? inquiryReplyLabels[row.replyStatus] : inquiryStatusLabel(row.item) }}</span>
          <template v-else-if="row.kind === 'state'"></template>
          <span v-else-if="key === 'rate'" class="option-quote-rate" :class="{ best: quoteIsBest(row.item,row.quote) }"><span :class="{ 'table-numeric': historical }">{{ row.quote.rate.toFixed(2) }}%</span><span v-if="quoteIsBest(row.item,row.quote)" class="option-best" aria-label="最优报价" :title="row.replyStatus === 'pending' ? '当前已回价中的最低报价' : '当前组合最低报价'">优</span></span>
          <template v-else-if="key === 'currency'">{{ row.item.currency }}</template>
          <template v-else-if="row.kind === 'state'">--</template>
          <template v-else-if="key === 'capacity'">{{ format(row.quote.capacity) }}</template>
          <template v-else-if="key === 'quotedAt'">{{ time(row.quote.quotedAt) }}</template>
          <template v-else>{{ row.quote[key] }}</template>
        </template>
      </template>
    </el-table-column>
    <el-table-column v-if="historical" width="24" fixed="right" class-name="column-config-column">
      <template #header><ColumnConfigPopover v-model="visible" :options="columnOptions" :defaults="defaults" :required-columns="requiredColumns" show-select-all /></template>
    </el-table-column>
    <TradingOperationColumn v-else v-model="visible" :options="columnOptions" :defaults="defaults" :required-columns="requiredColumns" :width="76" show-select-all><template #default="{row}"><OutlineActionButton v-if="row.kind === 'group'" compact :disabled="paused" @click="emit('reinquire', row.group.items.map(item => item.id))">重询</OutlineActionButton><el-button v-else-if="orderEntryEnabled && row.kind === 'quote'" size="small" class="option-quote-order" :disabled="paused" @click="emit('order', { item: row.item, quote: row.quote })">下单</el-button></template></TradingOperationColumn>
  </TradingTable>
</template>
<style scoped>
.inquiry-group-time{margin-left:8px;color:var(--el-text-color-secondary)}
.option-inquiry-table :deep(tbody td.inquiry-structure-column > .cell) {
  padding-right: 6px;
}
.inquiry-structure-heading{display:inline-flex;align-items:center;gap:6px}
.inquiry-toggle-all{display:inline-flex;align-items:center;justify-content:center;width:12px;height:20px;margin-left:2px;padding:0;border:0;border-radius:3px;background:transparent;color:var(--el-text-color-secondary);cursor:pointer}
.inquiry-toggle-all-icon{width:12px;height:12px;background:currentColor;mask-size:contain;mask-position:center;mask-repeat:no-repeat}
.inquiry-toggle-all:hover:not(:disabled){background:var(--el-fill-color-light);color:var(--el-color-primary)}
.inquiry-toggle-all:disabled{opacity:.45;cursor:default}

/* 数值右边缘对齐表头文本，排序图标单独占据右侧留白。 */
/* 溢出提示的内容单元格按列宽减 2px 渲染，表头采用相同宽度。 */
.option-inquiry-table :deep(th.inquiry-capacity-column>.cell){width:calc(100% - 2px)}
.option-inquiry-table :deep(.inquiry-capacity-column .sort-heading-marker){position:absolute;left:calc(100% + 4px);top:50%;transform:translateY(-50%)}
/* 两个相邻列默认各 12px 内边距，放大四倍后各为 48px。 */
:global(.variants-app .options-workspace .option-inquiry-table.el-table .inquiry-capacity-column>.cell){padding-right:48px!important}
:global(.variants-app .options-workspace .option-inquiry-table.el-table .inquiry-currency-column>.cell){padding-left:48px!important}
:global(.variants-app .options-workspace .options-records .option-inquiry-table.el-table .el-table__body tr.hover-row:not(.option-instrument-row)>td.el-table__cell:not(.inquiry-structure-column):not(.inquiry-selection)){background:#2c3036!important}

.option-inquiry-table :deep(td.inquiry-structure-column),.option-inquiry-table :deep(td.inquiry-selection){z-index:8}
.option-inquiry-table :deep(th.inquiry-structure-column),.option-inquiry-table :deep(th.inquiry-selection){z-index:9}
.option-inquiry-table :deep(.option-instrument-row td.inquiry-structure-column>.cell){overflow:visible}
.option-inquiry-table :deep(.option-instrument-row td.inquiry-structure-column){z-index:10}
.option-inquiry-table .option-instrument-heading{width:max-content;max-width:calc(100cqw - 112px)}
.option-inquiry-table{container-type:inline-size}
.option-inquiry-table .option-instrument-heading>strong,.option-inquiry-table .option-instrument-heading>span{flex:none}
.option-inquiry-table .option-instrument-heading>small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* 统一标的名称占位，规模标签与报价列错开，避免被误认为报价数据。 */
.option-inquiry-table .option-instrument-heading>strong{flex:0 0 128px}
.option-inquiry-table .option-instrument-heading>.inquiry-group-divider{width:1px;height:12px;margin-left:52px;background:var(--el-table-header-text-color);opacity:.5}
.option-inquiry-table .option-instrument-heading>.inquiry-group-size{margin-left:7px;text-align:left}
.option-instrument-heading>button{height:20px;align-items:center;justify-content:center;flex:none}
.option-instrument-heading>button :deep(svg path){stroke:currentColor;stroke-width:1px;vector-effect:non-scaling-stroke;stroke-linejoin:round}

:global(.variants-app .options-workspace .option-inquiry-table.el-table .inquiry-rate-column>.cell){padding-left:20px!important;padding-right:32px!important}
:global(.variants-app .options-workspace .option-inquiry-table.el-table .inquiry-knockout-column>.cell){padding-left:32px!important}

.option-inquiry-table :deep(.inquiry-rate-column>.cell){padding-right:16px}
.option-inquiry-table :deep(.inquiry-knockout-column>.cell){padding-left:16px}
.option-instrument-heading .inquiry-size-value{color:var(--el-text-color-primary);font-weight:500}

/* 合并结构区域只在组末分隔，报价明细从竖向边界开始逐行分隔。 */
:global(.variants-app .options-workspace .option-inquiry-table .el-table__body tr:not(.option-instrument-row)>td.inquiry-structure-column){border-right:1px solid var(--el-table-border-color)!important}

/* 固定列布局按相同最小宽度均分数据列；跨列分组标题不参与列宽计算。 */
.option-inquiry-table :deep(.el-scrollbar__view){min-width:0!important}
.option-inquiry-table :deep(td.is-right>.cell){min-width:0;overflow:hidden}

:global(.variants-app .options-workspace .options-records .option-inquiry-table.el-table .el-table__body tr>td.el-table__cell){background:#1e2023!important}
:global(.variants-app .options-workspace .options-records .option-inquiry-table.el-table .el-table__body tr.option-instrument-row>td.el-table__cell){background:#272a2e!important}

.option-inquiry-table :deep(tbody tr>td.el-table__cell),.option-inquiry-table :deep(tbody tr.hover-row>td.el-table__cell){background:#1e2023!important}
.option-inquiry-table :deep(tbody tr.option-instrument-row>td.el-table__cell){background:#272a2e!important}
.option-inquiry-table :deep(.inquiry-selection .cell){padding:0 12px!important;display:flex;justify-content:flex-start;align-items:center}
.option-inquiry-table :deep(.el-checkbox__label){display:none}
.option-inquiry-table .option-quote-rate{font-size:13px;font-weight:400}
.option-inquiry-table .option-best{display:inline-grid;place-items:center;width:16px;height:16px;padding:0;border:0;border-radius:3px;background:#b15b6a;color:#fff;font-size:11px;font-weight:400}

.option-inquiry-table{flex:1;min-height:0}.option-inquiry-table :deep(.option-instrument-row td.el-table__cell){background:#272a2e}.option-instrument-heading{display:flex;align-items:center;gap:8px;text-align:left;line-height:20px}.option-instrument-heading button{padding:0;background:none;border:0;color:var(--el-text-color-secondary);width:16px;display:flex}.option-instrument-heading strong{color:var(--el-text-color-primary);font-size:12px;font-weight:600}.option-instrument-heading>span,.option-instrument-heading small{color:var(--el-text-color-secondary);font-size:11px}.option-instrument-heading small{margin-left:8px;font-size:12px}.option-structure{display:flex;align-items:center;justify-content:space-between;gap:8px;font-weight:600}.option-structure small{font-size:10px;color:var(--el-text-color-secondary);font-weight:400}.option-quote-rate{display:inline-flex;align-items:center;gap:5px}.option-quote-rate.best{color:var(--el-color-primary)}.option-best{font-size:10px;line-height:14px;border:1px solid #78612f;border-radius:2px;padding:0 2px}.option-quote-order.el-button{height:22px;border-radius:2px;border-color:var(--el-color-primary);background:var(--el-color-primary);color:#fff;font-size:12px;width:40px;padding:0}.option-inquiry-table :deep(.el-checkbox){height:20px}.history-view:disabled{opacity:.45;cursor:not-allowed}

/* 横向滚动时，状态居中于固定结构列右侧的可见区域。 */
:global(.variants-app .options-workspace .option-inquiry-table.el-table .inquiry-state-cell > .cell) {
  position: sticky;
  left: var(--inquiry-fixed-left-min-width);
  display: flex;
  align-items: center;
  justify-content: center;
  width: min(100%, 100cqw - var(--inquiry-fixed-left-min-width)) !important;
  padding: 0 !important;
  text-align: center;
}
.option-inquiry-status{display:inline-flex;align-items:center;justify-content:center;gap:6px;font-size:12px;font-weight:400;line-height:20px}
.option-inquiry-status .el-icon{font-size:14px;flex:none}
.quotation-state-icon{fill:none}
.option-inquiry-status.is-pending{color:#8cb6c7}
.option-inquiry-status.is-empty{color:var(--el-text-color-secondary)}
.option-inquiry-status.is-expired{color:var(--el-text-color-placeholder)}
.option-inquiry-status.is-empty .el-icon,.option-inquiry-status.is-expired .el-icon{font-size:13px;font-weight:500;}
</style>
