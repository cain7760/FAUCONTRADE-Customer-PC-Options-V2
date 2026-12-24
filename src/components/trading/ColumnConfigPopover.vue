<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  modelValue: { type: Array, required: true },
  options: { type: Array, required: true },
  defaults: { type: Array, required: true },
  requiredColumns: { type: Array, default: () => [] },
  showSelectAll: Boolean,
})
const emit = defineEmits(['update:modelValue'])
const visible = ref(false)
const draft = ref([])
const draftOrder = ref([])
const draggingKey = ref(null)
const settingsIconUrl = `${import.meta.env.BASE_URL}original-icons/column-settings.svg`
const labelOverrides = {
  holdingQty: '持仓数量',
  dailyRealizedProfit: '实现盈亏',
  floatingProfit: '浮动盈亏',
  status: '订单状态',
  attribute: '订单属性',
  orderValueNumber: '订单数量/金额',
  orderNo: '订单编号',
  entrustNo: '订单编号',
  orderTime: '订单时间',
}
const optionLabels = computed(() => new Map(props.options.map(([key, label]) => [key, labelOverrides[key] || label])))

const optionKeys = computed(() => props.options.map(([key]) => key))
const requiredKeys = computed(() => props.requiredColumns.filter(key => optionKeys.value.includes(key)))
const optionalKeys = computed(() => optionKeys.value.filter(key => !requiredKeys.value.includes(key)))
const allSelected = computed(() => optionalKeys.value.length > 0 && optionalKeys.value.every(key => draft.value.includes(key)))
const someSelected = computed(() => !allSelected.value && optionalKeys.value.some(key => draft.value.includes(key)))

function setDraft(keys) {
  draft.value = [...new Set([...keys, ...requiredKeys.value])]
  draftOrder.value = [...draft.value, ...optionKeys.value.filter(key => !draft.value.includes(key))]
}
function beginEdit() { setDraft(props.modelValue) }
function restoreDefaults() { setDraft(props.defaults) }
function toggleAll(checked) {
  draft.value = checked ? [...optionKeys.value] : [...requiredKeys.value]
}
function cancel() { visible.value = false }
function save() {
  emit('update:modelValue', draftOrder.value.filter(key => requiredKeys.value.includes(key) || draft.value.includes(key)))
  visible.value = false
}
function dragStart(key, event) {
  draggingKey.value = key
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData('text/plain', key)
}
function dropBefore(targetKey) {
  const from = draftOrder.value.indexOf(draggingKey.value)
  const to = draftOrder.value.indexOf(targetKey)
  if (from < 0 || to < 0 || from === to) return
  const next = [...draftOrder.value]
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved)
  draftOrder.value = next
}
function dragEnd() { draggingKey.value = null }
</script>

<template>
  <el-popover v-model:visible="visible" placement="bottom-end" :show-arrow="false" :width="266" trigger="click" popper-class="column-config-popper" @before-enter="beginEdit">
    <template #reference><button class="column-config-trigger" aria-label="自定义列"><img :src="settingsIconUrl" alt=""></button></template>
    <section class="column-config-dialog" aria-label="自定义列设置">
      <header>
        <div class="column-config-title">
          <el-checkbox v-if="showSelectAll" class="column-config-select-all" aria-label="全选" :model-value="allSelected" :indeterminate="someSelected" :disabled="!optionalKeys.length" @change="toggleAll" />
          <b>自定义列设置</b>
        </div>
        <button type="button" @click="restoreDefaults">恢复默认</button>
      </header>
      <div class="column-config-list">
        <div v-for="key in draftOrder" :key="key" class="column-config-row" :class="{ 'is-dragging': draggingKey === key }" draggable="true" @dragstart="dragStart(key, $event)" @dragover.prevent @drop.prevent="dropBefore(key)" @dragend="dragEnd">
          <span class="column-sort-grip" aria-label="拖拽排序"><i v-for="dot in 6" :key="dot" /></span>
          <el-checkbox v-model="draft" :label="key" :disabled="requiredKeys.includes(key)"><span class="column-label">{{ optionLabels.get(key) }}</span></el-checkbox>
        </div>
      </div>
      <footer><el-button @click="cancel">取消</el-button><el-button type="primary" @click="save">保存</el-button></footer>
    </section>
  </el-popover>
</template>

<style scoped>
.column-config-title {
  display: flex;
  align-items: center;
  gap: 8px;
}
.column-config-title .column-config-select-all {
  padding: 0;
}
.column-label {
  font-weight: 400;
}
</style>
