<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ArrowDown, ArrowRight } from '@element-plus/icons-vue'
import expandAllIcon from '../../assets/icons/expand-all-fill.svg'
import collapseAllIcon from '../../assets/icons/collapse-all-fill.svg'
import TradingTable from '../../components/trading/TradingTable.vue'
import SortHeader from '../../components/trading/SortHeader.vue'
import ColumnConfigPopover from '../../components/trading/ColumnConfigPopover.vue'
import ExceptionState from '../../components/ExceptionState.vue'
import InquiryFeedbackState from './InquiryFeedbackState.vue'
import { formatInquiryValue, groupInquiries, inquiryColumns } from './inquiryTable.js'

const props = defineProps({ items: { type: Array, required: true }, latestFirst: Boolean, paused: Boolean, orderEntryEnabled: Boolean })
const emit = defineEmits(['order', 'reinquire'])
const list = ref(null)
const filters = reactive({})
const sorts = reactive({})
const selected = reactive(new Set())
const collapsed = reactive(new Set())
const defaults = inquiryColumns.map(column => column.key)
const columnOptions = inquiryColumns.map(({ key, label }) => [key, label])
const visible = ref([...defaults])
const columns = computed(() => visible.value.map(key => inquiryColumns.find(column => column.key === key)))
const groups = computed(() => groupInquiries(props.items, props.latestFirst, filters, sorts))
const visibleItems = computed(() => groups.value.flatMap(group => group.items))
const selectedItems = computed(() => groups.value.filter(group => selected.has(group.code)).flatMap(group => group.items))
const allSelected = computed(() => groups.value.length > 0 && groups.value.every(group => selected.has(group.code)))
const allCollapsed = computed(() => groups.value.length > 0 && groups.value.every(group => collapsed.has(group.code)))

watch(visible, keys => {
  for (const active of Object.values(filters)) {
    for (const key of Object.keys(active)) if (!keys.includes(key)) delete active[key]
  }
  if (!keys.includes('size')) for (const code of Object.keys(sorts)) delete sorts[code]
})
watch(groups, current => {
  for (const code of selected) if (!current.some(group => group.code === code)) selected.delete(code)
})
function toggleAll(set, checked) {
  for (const { code } of groups.value) checked ? set.add(code) : set.delete(code)
}
function sortSize(code) {
  sorts[code] = !sorts[code] ? 'ascending' : sorts[code] === 'ascending' ? 'descending' : null
}
function setFilter(code, key, value) {
  if (!filters[code]) filters[code] = {}
  if (value === '') delete filters[code][key]
  else filters[code][key] = value
}
function clearFilters() {
  for (const code of Object.keys(filters)) delete filters[code]
}
function batchReinquire() {
  if (selectedItems.value.length) emit('reinquire', selectedItems.value.map(item => item.id), true)
}
async function revealInquiries(entries) {
  selected.clear()
  for (const item of entries) collapsed.delete(item.code)
  await nextTick()
  const group = list.value?.querySelector('[data-code="' + entries[0]?.code + '"]')
  if (group) list.value.scrollTop = group.offsetTop
}
defineExpose({ selectedItems, visibleItems, batchReinquire, revealInquiries, clearFilters })
</script>

<template>
  <div class="inquiry-tools">
    <el-checkbox aria-label="选择全部询价标的" :model-value="allSelected" :disabled="!groups.length"
      :indeterminate="selected.size > 0 && !allSelected" @change="toggleAll(selected, $event)" />
    <button type="button" class="toggle-groups" :disabled="!groups.length" :title="allCollapsed ? '全部展开' : '全部收起'"
      @click="toggleAll(collapsed, !allCollapsed)">
      <img :src="allCollapsed ? expandAllIcon : collapseAllIcon" alt="">
    </button>
    <slot name="tools" />
    <ColumnConfigPopover v-model="visible" :options="columnOptions" :defaults="defaults"
      :required-columns="['structure','tenor','rate']" show-select-all />
  </div>
  <div ref="list" class="inquiry-list">
    <ExceptionState v-if="!groups.length" type="empty" description="暂无询价记录，请在右侧提交询价" compact :show-action="false" />
    <section v-for="group in groups" :key="group.code" class="inquiry-group" :data-code="group.code">
      <header class="instrument-heading">
        <el-checkbox :model-value="selected.has(group.code)" :aria-label="'选择' + group.name"
          @change="$event ? selected.add(group.code) : selected.delete(group.code)" />
        <button type="button" :aria-expanded="!collapsed.has(group.code)"
          :aria-label="(collapsed.has(group.code) ? '展开' : '收起') + group.name"
          @click="collapsed.has(group.code) ? collapsed.delete(group.code) : collapsed.add(group.code)">
          <span class="instrument-avatar" aria-hidden="true">{{ group.name[0] }}</span>
          <strong>{{ group.name }}</strong>
          <span class="instrument-code">({{ group.code }}.{{ group.market }})</span>
          <el-icon><ArrowRight v-if="collapsed.has(group.code)" /><ArrowDown v-else /></el-icon>
        </button>
      </header>
      <TradingTable v-if="!collapsed.has(group.code)" class="option-inquiry-table" table-layout="fixed"
        :data="group.rows" row-key="id" empty-text="暂无匹配记录，请调整表头筛选" :tooltip-options="{ showArrow: false }">
        <el-table-column v-for="col in columns" :key="col.key" :prop="col.key" :label="col.label"
          :min-width="col.width" :align="col.align || 'center'" :show-overflow-tooltip="['rules','remark','inquiryNo'].includes(col.key)">
          <template #header>
            <SortHeader v-if="col.key === 'size'" :label="col.label" :direction="sorts[group.code]" @sort="sortSize(group.code)" />
            <el-dropdown v-else-if="col.filter" trigger="click" placement="bottom-start" :max-height="260"
              popper-class="variant-popper inquiry-column-menu" @command="setFilter(group.code, col.key, $event)">
              <button class="filter-heading" type="button" :class="{ active: filters[group.code]?.[col.key] }"
                :aria-label="'筛选' + col.label" :title="filters[group.code]?.[col.key] || col.label">
                {{ col.label }}
                <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true"><path fill="currentColor" d="M1 .8h10a.5.5 0 0 1 .37.84L7.3 6v5a.45.45 0 0 1-.72.36L4.7 9.9V6L.63 1.64A.5.5 0 0 1 1 .8Z"/></svg>
              </button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item command="" :class="{ chosen: !filters[group.code]?.[col.key] }">全部</el-dropdown-item>
                  <el-dropdown-item v-for="value in group.options[col.key]" :key="value" :command="value"
                    :class="{ chosen: filters[group.code]?.[col.key] === value }">{{ value }}</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
            <template v-else>{{ col.label }}</template>
          </template>
          <template #default="{ row }">
            <span v-if="col.key === 'structure'" class="structure">{{ row.structure }}</span>
            <InquiryFeedbackState v-else-if="col.key === 'reply'" :row="row" />
            <span v-else-if="(col.key === 'rate' || col.key === 'feedback') && row[col.key] != null"
              class="feedback-value" :title="col.key === 'rate' && row.quote.isBest ? '最优报价' : undefined">
              {{ formatInquiryValue(row, col.key) }}
            </span>
            <template v-else>{{ formatInquiryValue(row, col.key) }}</template>
          </template>
        </el-table-column>
        <el-table-column label="操作" fixed="right" align="center" :width="orderEntryEnabled ? 130 : 92">
          <template #default="{ row }">
            <el-button class="row-reinquire" type="primary" size="small" :disabled="paused"
              @click="emit('reinquire', [row.item.id])">重询</el-button>
            <el-button v-if="orderEntryEnabled && row.quote" size="small" :disabled="paused"
              @click="emit('order', { item: row.item, quote: row.quote })">下单</el-button>
          </template>
        </el-table-column>
      </TradingTable>
    </section>
  </div>
</template>

<style scoped>
.inquiry-tools {
  display: flex;
  align-items: center;
  flex: none;
  gap: 9px;
  min-height: 42px;
  padding: 5px 12px;
  overflow-x: auto;
  border-bottom: 1px solid var(--el-border-color-light);
}
.inquiry-tools > :deep(*) { flex-shrink: 0; }
.inquiry-tools :deep(.el-checkbox), .instrument-heading .el-checkbox { margin: 0; height: 24px; }
.inquiry-tools :deep(.el-checkbox__label) { font-size: 12px; }
.toggle-groups, .filter-heading, .instrument-heading button {
  display: inline-flex;
  align-items: center;
  border: 0;
  padding: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.toggle-groups img { width: 14px; height: 14px; filter: invert(70%); }
.inquiry-list {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 8px 6px;
  background: #17191b;
  scrollbar-width: thin;
  scrollbar-color: #545961 transparent;
}
.inquiry-group {
  background: #1e2022;
  border: 1px solid #101214;
  padding: 0 10px;
  color: #a6b3c5;
}
.inquiry-group + .inquiry-group { margin-top: 8px; }
.instrument-heading { display: flex; align-items: center; gap: 12px; height: 47px; padding: 0 2px; }
.instrument-heading button { flex: 1; min-width: 0; gap: 9px; height: 100%; }
.instrument-heading strong { font-size: 16px; color: #c4c9d1; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.instrument-heading .el-icon { margin-left: auto; font-size: 16px; }
.instrument-heading .el-icon :deep(path) { stroke: currentColor; stroke-width: 55; }
.instrument-code { font-size: 14px; font-weight: 600; white-space: nowrap; }
.instrument-avatar {
  flex: none;
  width: 30px;
  line-height: 30px;
  border-radius: 6px;
  font-size: 16px;
  font-weight: 700;
  background: #3278c9;
  color: white;
}
.option-inquiry-table.el-table {
  --el-table-bg-color: #1e2022;
  --el-table-header-bg-color: #1e2022;
  --el-table-tr-bg-color: #1e2022;
  --el-table-text-color: #a6b3c5;
  --el-table-header-text-color: #a6b3c5;
  --el-table-border-color: #15171a;
  --el-table-row-hover-bg-color: #272b30;
}
.option-inquiry-table :deep(th.el-table__cell) { height: 40px; font-weight: 600; border-bottom-color: #303337; }
/* 固定布局由列宽决定滚动范围，取消共享自动布局的 max-content 及持仓区强制行高。 */
.option-inquiry-table.el-table :deep(.el-scrollbar__view) { min-width: 0; }
.option-inquiry-table.el-table :deep(tbody td.el-table__cell) { height: 41px !important; font-size: 12px; }
.option-inquiry-table :deep(th.is-center .cell) { justify-content: center; }
.option-inquiry-table :deep(.el-table__cell .cell) { padding: 0 6px; }
.option-inquiry-table :deep(.el-table__cell .el-dropdown) { vertical-align: middle; color: inherit; font: inherit; }
.filter-heading { gap: 4px; line-height: 20px; }
.filter-heading.active, .filter-heading:hover { color: var(--el-color-primary); }
:global(.inquiry-column-menu .el-dropdown-menu__item) { font-size: 12px; }
:global(.inquiry-column-menu .el-dropdown-menu__item.chosen) { color: var(--el-color-primary); }
.structure { font-weight: 600; color: #ff3039; }
.feedback-value {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #429fff;
  font-weight: 600;
  vertical-align: middle;
}
.feedback-value::after {
  content: '';
  width: 9px;
  height: 9px;
  border: 3px solid #2b5c8d;
  background: currentColor;
  border-radius: 50%;
  box-sizing: content-box;
}
.option-inquiry-table .row-reinquire {
  width: 48px;
  height: 24px;
  border: 0;
  border-radius: 3px;
  font-weight: 600;
  color: white;
  background: #bb984a;
}
.option-inquiry-table .row-reinquire:hover:not(:disabled) { background: #caa958; }
.option-inquiry-table .row-reinquire:disabled { opacity: .5; }
@media (max-width: 760px) {
  .inquiry-list { padding: 4px 2px; }
  .inquiry-group { padding: 0 4px; }
  .instrument-heading, .instrument-heading button { gap: 6px; }
  .instrument-heading strong { font-size: 14px; }
  .instrument-code { font-size: 12px; }
}
</style>
