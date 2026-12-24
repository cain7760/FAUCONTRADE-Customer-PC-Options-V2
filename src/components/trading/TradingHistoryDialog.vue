<script setup>
import { computed, ref, watch } from 'vue'
import { Close, Refresh } from '@element-plus/icons-vue'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import { downloadXls } from '../../utils/downloadXls.js'
import BaseDialog from '../BaseDialog.vue'
import TradingHistoryRecordsTable from './TradingHistoryRecordsTable.vue'

const props = defineProps({
  modelValue: Boolean,
  records: { type: Array, required: true },
  recordKey: [String, Number],
  title: { type: String, default: '历史记录' },
  exportName: { type: String, required: true },
  emptyText: String,
})
const emit = defineEmits(['update:modelValue'])
const page = ref(1)
const pageSize = ref(10)
const refreshKey = ref(0)
const pagedRecords = computed(() => props.records.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))

watch(() => props.recordKey, () => { page.value = 1; pageSize.value = 10 })

function updatePageSize(value) { pageSize.value = value; page.value = 1 }
function refreshHistory() { page.value = 1; refreshKey.value += 1 }
function exportHistory() {
  const header = ['操作人', '操作时间', '操作类型', '操作内容']
  const rows = props.records.map(item => [item.operator, item.time, item.type, item.content])
  return downloadXls(props.exportName, header, rows)
}
</script>

<template>
  <BaseDialog :model-value="modelValue" :title="title" top="var(--ft-dialog-top)" width="min(860px, calc(100vw - 32px))"
    :teleported="false" class="cp-dialog history-dialog" @update:model-value="emit('update:modelValue', $event)">
    <template #header>
      <header class="cp-header">
        <h2>{{ title }}</h2>
        <button type="button" aria-label="关闭历史记录" @click="emit('update:modelValue', false)"><el-icon><Close /></el-icon></button>
      </header>
    </template>
    <section class="history-layout">
      <section class="history-order-summary">
        <slot name="summary" />
        <div class="history-summary-actions">
          <button type="button" class="history-refresh" aria-label="刷新历史记录" @click="refreshHistory"><el-icon><Refresh /></el-icon></button>
          <button type="button" class="history-export" :disabled="!records.length" @click="exportHistory">导出历史</button>
        </div>
      </section>
      <slot name="filters" />
      <section class="history-records">
        <TradingHistoryRecordsTable :key="refreshKey" :records="pagedRecords" :empty-text="emptyText" />
        <footer class="history-records-footer">
          <span>共{{ records.length }}条</span>
          <el-config-provider :locale="zhCn">
            <el-pagination v-model:current-page="page" :page-size="pageSize" :page-sizes="[10, 20, 50]" :total="records.length"
              layout="sizes, prev, pager, next" background @size-change="updatePageSize" />
          </el-config-provider>
        </footer>
      </section>
    </section>
  </BaseDialog>
</template>

<style>
.variants-app .history-dialog.el-dialog{display:flex;flex-direction:column;width:min(860px,calc(100vw - 32px))!important;min-width:0!important;height:min(560px,calc(100vh - 40px));max-height:calc(100vh - 40px)}
.variants-app .history-dialog .el-dialog__body{display:flex;flex:1;min-height:0;padding:0!important;overflow:hidden}
.variants-app .history-layout{position:relative;display:flex;flex:1;flex-direction:column;min-height:0;padding:0 10px 10px;background:#202226}
.variants-app .history-layout:before{position:absolute;top:0;right:-10px;left:-10px;height:56px;background:#25282d;content:''}
.variants-app .history-order-summary{position:relative;z-index:1;display:flex;align-items:center;gap:16px;flex:0 0 56px;min-height:56px;padding:0 12px;border:0;background:transparent}
.history-instrument{display:flex;align-items:center;gap:7px;min-width:210px;white-space:nowrap}.history-instrument strong{color:#e6ebf3;font-size:14px;font-weight:600}.history-instrument span{color:#9ba5b3;font-size:12px}.history-instrument b{display:inline-flex;align-items:center;height:22px;padding:0 7px;border:1px solid transparent;border-radius:3px;font-size:11px;font-weight:400;line-height:20px}.history-instrument b.is-buy{border-color:#75444e;background:#3d282e;color:#ec9aa2}.history-instrument b.is-sell{border-color:#3e715f;background:#253c34;color:#8ed0b4}
.history-order-metrics{display:flex;align-items:stretch;gap:0;flex:1;min-width:0;margin:0;overflow-x:auto}.history-order-metrics div{position:relative;flex-shrink:0;padding:8px 10px}.history-order-metrics div+div:before{position:absolute;top:19px;bottom:19px;left:0;width:1px;background:#343941;content:''}.history-order-metrics dt{margin:0 0 3px;color:#949daa;font-size:10px;line-height:14px}.history-order-metrics dd{margin:0;color:#edf0f4;font-family:var(--ft-font-numeric);font-size:13px;font-weight:400;line-height:17px;white-space:nowrap}
.history-summary-actions{position:relative;z-index:1;display:flex;align-items:center;gap:6px;flex:0 0 auto}.history-refresh{display:grid;width:28px;height:28px;padding:0;place-items:center;border:1px solid #4a5059;border-radius:3px;background:#2a2d32;color:#c8ced7;cursor:pointer}.history-refresh:hover{border-color:#bb984a;background:#353026;color:#e1c36f}.history-export{position:relative;z-index:1;flex:0 0 auto;height:28px;padding:0 11px;border:1px solid #4a5059;border-radius:3px;background:#2a2d32;color:#c8ced7;font-size:12px;font-weight:400;cursor:pointer}.history-export:hover{border-color:#bb984a;background:#353026;color:#e1c36f}
.history-records{position:relative;z-index:1;display:flex;flex:1;flex-direction:column;min-height:0;margin:10px 0 0;border:1px solid #343840;border-radius:3px;overflow:hidden;background:#1e2023}.history-records-table{flex:0 0 auto;min-height:0;height:auto!important;--el-table-border-color:#343840;--el-table-header-bg-color:#25282d;--el-table-tr-bg-color:#1e2023;--el-table-row-hover-bg-color:#25282d;--el-table-text-color:#c8ced7;--el-table-header-text-color:#aeb6c1}.history-records-table .el-table__cell{height:36px;padding:0 12px!important;font-size:12px}.history-records-table th.el-table__cell{height:32px;font-size:12px;font-weight:400}.history-records-table .cell{line-height:18px}.history-records-footer{display:flex;align-items:center;justify-content:space-between;flex:0 0 42px;min-height:42px;margin-top:auto;padding:0 12px;border-top:1px solid #343840;background:#1e2023;color:#9ba5b1;font-size:11px}.history-records-footer .el-pagination{--el-pagination-bg-color:#30343a;--el-pagination-button-color:#b9c2cc;--el-pagination-hover-color:#dfc170}.history-records-footer .el-pagination .btn-prev,.history-records-footer .el-pagination .btn-next,.history-records-footer .el-pagination.is-background .el-pager li{min-width:28px;height:28px;line-height:28px}.history-records-footer .el-pagination .el-select{width:94px}.history-records-footer .el-pagination .el-select__wrapper{box-sizing:border-box;min-height:28px!important;height:28px!important;padding:0 8px;background:#30343a;box-shadow:none}.history-records-footer .el-pagination.is-background .el-pager li.is-active{background:#bb984a;color:#fff}.history-records-footer .el-input__inner{color:#c5ceda}
@media(max-width:600px){.variants-app .history-dialog.el-dialog{height:auto}.variants-app .history-dialog .el-dialog__body{overflow:auto}.variants-app .history-layout{min-height:0}.history-records{min-height:300px}.history-order-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.history-records-footer{gap:8px;align-items:flex-start;flex-basis:auto;flex-direction:column;padding:10px 12px}.history-records-footer .el-pagination{align-self:flex-end}}
.history-export:disabled { opacity: .45; cursor: not-allowed; }
</style>
