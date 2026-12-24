<script setup>
import ColumnConfigPopover from './ColumnConfigPopover.vue'
defineProps({
  width: { type: [Number, String], default: 72 },
  options: { type: Array, required: true },
  defaults: { type: Array, required: true },
  requiredColumns: Array,
  showSelectAll: Boolean,
})
const visibleColumns = defineModel({ type: Array, required: true })
</script>

<template>
  <el-table-column label="操作" :width="width" fixed="right" align="center" header-align="center" class-name="operation-column" label-class-name="operation-column">
    <template #header><span class="operation-column-header"><span>操作</span><ColumnConfigPopover v-model="visibleColumns" :options="options" :defaults="defaults" :required-columns="requiredColumns" :show-select-all="showSelectAll" /></span></template>
    <template #default="{ row }"><slot :row="row" /></template>
  </el-table-column>
</template>

<style>
.variants-app .trading-table td.operation-column :is(button, a).trading-accent-action {
  box-sizing: border-box;
  min-width: 20px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: 3px;
  background: #80683c !important;
  color: #fff1f3 !important;
  box-shadow: inset 0 0 0 1px #a98b52 !important;
  font-size: 12px;
  font-weight: 400;
  line-height: 20px;
  white-space: nowrap;
  cursor: pointer;
}
.variants-app .trading-table td.operation-column :is(button, a).trading-accent-action:hover:not(:disabled) {
  filter: brightness(1.16);
}
</style>
