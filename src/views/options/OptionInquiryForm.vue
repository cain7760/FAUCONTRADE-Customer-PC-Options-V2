<script setup>
import { computed, reactive, ref, useId } from 'vue'
import { Search } from '@element-plus/icons-vue'
import SmartInquiryIcon from './SmartInquiryIcon.vue'
import OptionDirectionBadge from './OptionDirectionBadge.vue'
import OptionAssetSummary from './OptionAssetSummary.vue'
import InstrumentSearchHistory from '../../components/trading/InstrumentSearchHistory.vue'
import { createInquiryFormDraft, inquiryRuleFields, inquirySelectionLimit, instruments as regularInstruments, smartInstruments, instrumentDisplayLabel, validateInquiry } from './inquiryModel.js'
import { cloneSmartDraft, smartDraftToInquiryDrafts } from './smartInquiryParser.js'

const props = defineProps({
  paused: Boolean,
  context: Object,
  account: Object,
  editDraft: Object,
  smartActive: Boolean,
})
const emit = defineEmits(['submit', 'batch', 'toggle-smart', 'save'])
const smartInquiryEntryEnabled = true
// 编辑只操作当前卡片的副本，保存时由卡片更新，普通询价仍独立提交。
const embedded = !!props.editDraft
const instrumentId = embedded ? 'smart-instrument-' + useId() : 'option-instrument'
const instruments = embedded ? smartInstruments : regularInstruments
const draft = reactive(embedded ? cloneSmartDraft(props.editDraft) : createInquiryFormDraft())
const codes = ref(draft.codes || [])
const selection = computed(() => ({ ...draft, codes: codes.value }))
defineExpose({ selection, submit })
const visibleInstrumentTagLimit = 1
const selectedInstruments = computed(() => codes.value.map(code => instruments.find(item => item.code === code)).filter(Boolean))
const settlementCurrencies = computed(() => [...new Set(selectedInstruments.value.map(item => item.currency))])
const errors = reactive({})
const instrumentInput = ref(null)
const ticketRoot = ref(null)
const selectedTagTooltip = computed(() => ({
  appendTo: ticketRoot.value || undefined,
  popperClass: 'variant-popper option-selected-instruments',
  placement: 'bottom-end',
  popperOptions: { modifiers: [
    { name: 'preventOverflow', options: { boundary: ticketRoot.value, padding: 14 } },
    { name: 'flip', options: { boundary: ticketRoot.value, padding: 14, fallbackPlacements: ['top-end'] } },
  ] },
}))
const instrumentLabel = item => `${item.name}（${item.code}）`
const instrumentSearch = ref('')
const recentCodes = ref([]), visibleRecentCodes = ref([])
const recentSymbols = computed(() => visibleRecentCodes.value.map(code => instruments.find(item => item.code === code)).filter(Boolean))
const filteredInstruments = computed(() => {
  const terms = instrumentSearch.value.trim().toLowerCase().split(/[,，;；\n]+/).map(term => term.trim()).filter(Boolean)
  return instruments.filter(item => !terms.length || terms.some(term => `${item.name}${item.code}`.toLowerCase().includes(term)))
})
function clearErrors() { Object.keys(errors).forEach(key => delete errors[key]) }
function rememberRecent(code) { recentCodes.value = [code, ...recentCodes.value.filter(item => item !== code)].slice(0, 4) }
function selectInstruments(value) {
  value.filter(code => !codes.value.includes(code)).forEach(rememberRecent)
  codes.value = value
  errors.instrument = ''
}
function chooseRecentSymbol(code) {
  if (!codes.value.includes(code)) codes.value = [...codes.value, code]
  rememberRecent(code)
  errors.instrument = ''
  instrumentSearch.value = ''
  instrumentInput.value?.blur()
}
function removeRecentSymbol(code) {
  recentCodes.value = recentCodes.value.filter(item => item !== code)
  visibleRecentCodes.value = visibleRecentCodes.value.filter(item => item !== code)
}
function handleInstrumentVisible(visible) {
  instrumentSearch.value = ''
  if (visible) visibleRecentCodes.value = [...recentCodes.value]
}
const sizeOptions = [100, 500, 1000], customSize = ref(''), customSizeSelected = ref(false), customSizeEditing = ref(false)
const customTenor = ref(''), customStrike = ref(null)
const tenorOptions = ref(['1M', '2M', '3M', '6M'])
const strikeOptions = ref([80, 90, 100, 103, 105])
if (embedded) {
  if (!sizeOptions.includes(draft.size)) {
    customSize.value = String(draft.size)
    customSizeSelected.value = true
  }
  for (const tenor of draft.tenors) if (!tenorOptions.value.includes(tenor)) tenorOptions.value.push(tenor)
  for (const strike of draft.strikes) if (!strikeOptions.value.includes(strike)) strikeOptions.value.push(strike)
}
function selectRule(key, value) {
  draft[key] = value
  if (embedded) draft.explicit[key] = true
  errors[key] = ''
}
function toggle(key, value) {
  errors[key] = ''
  if (draft[key].includes(value)) draft[key] = draft[key].filter(item => item !== value)
  else if (draft[key].length < inquirySelectionLimit) draft[key] = [...draft[key], value]
  else errors[key] = `最多选择 ${inquirySelectionLimit} 个${key === 'tenors' ? '期限' : '执行价'}`
}
function addSize() {
  if (!customSizeEditing.value) return
  errors.size = ''
  const raw = customSize.value.trim()
  if (!raw) {
    if (embedded && customSizeSelected.value) draft.size = null
    customSizeEditing.value = false
    customSizeSelected.value = false
    return
  }
  const value = Number(raw)
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(value) || value <= 0) { errors.size = '询价规模请输入大于 0 的整数'; return }
  draft.size = value
  customSize.value = String(value)
  customSizeSelected.value = true
  customSizeEditing.value = false
}
function addTenor() {
  errors.tenors = ''
  const raw = customTenor.value.trim().toUpperCase()
  if (!raw) return
  const match = raw.match(/^(\d+(?:\.\d+)?)M?$/)
  const months = match ? Number(match[1]) : NaN
  if (embedded && (!Number.isFinite(months) || months < 1 || months > 99)) { errors.tenors = '请输入 1–99M 的期限'; return }
  if (!Number.isFinite(months) || months <= 0 || months > 99) { errors.tenors = '期限仅支持 M，且须大于 0、不超过 99M'; return }
  const value = `${months}M`
  if (!draft.tenors.includes(value)) toggle('tenors', value)
  if (!errors.tenors && !tenorOptions.value.includes(value)) tenorOptions.value.push(value)
  customTenor.value = ''
}
function addStrike() {
  errors.strikes = ''
  if (customStrike.value == null || String(customStrike.value).trim() === '') return
  const value = Number(customStrike.value)
  if (!Number.isFinite(value) || value < 70 || value > 120) { errors.strikes = '执行价需在 70% 至 120% 之间'; return }
  if (!draft.strikes.includes(value)) toggle('strikes', value)
  if (!errors.strikes && !strikeOptions.value.includes(value)) strikeOptions.value.push(value)
  customStrike.value = null
}
function submit() {
  clearErrors()
  addSize()
  addTenor()
  addStrike()
  if (errors.size || errors.tenors || errors.strikes) return
  if (!selectedInstruments.value.length) { errors.instrument = '请选择询价标的'; return }
  const drafts = embedded ? smartDraftToInquiryDrafts(selection.value) : selectedInstruments.value.map(({ code, currency }) => ({
    ...draft, code, currency, tenors: [...draft.tenors], strikes: [...draft.strikes],
  }))
  const message = drafts.map(validateInquiry).find(Boolean) || ''
  if (message) {
    const field = [['标的','instrument'],['规模','size'],['期限','tenors'],['执行价','strikes'],['敲出','knockout'],['行权','exercise'],['分红','dividend'],['币种','instrument']].find(([text]) => message.includes(text))?.[1] || 'instrument'
    errors[field] = message
    return
  }
  if (embedded) emit('save', cloneSmartDraft(selection.value))
  else emit('submit', drafts)
}
function reset() { Object.assign(draft, createInquiryFormDraft()); instrumentSearch.value = ''; codes.value = []; customSize.value = ''; customSizeSelected.value = false; customSizeEditing.value = false; customTenor.value = ''; customStrike.value = null; clearErrors() }
</script>

<template>
  <section ref="ticketRoot" :class="embedded ? 'inquiry-parameter-editor' : 'option-inquiry-ticket'" :aria-label="embedded ? '修改询价参数' : '期权询价面板'">
    <header v-if="!embedded" class="option-ticket-heading">
      <strong>期权询价</strong>
      <div class="option-ticket-actions">
        <el-button v-if="smartInquiryEntryEnabled" class="smart-inquiry-entry" :aria-pressed="smartActive" @click="emit('toggle-smart')">
          <SmartInquiryIcon />
          智能询价
        </el-button>
        <el-button :disabled="paused" @click="emit('batch')">
          <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path d="M10 1 19 5.5 10 10 1 5.5Z"/>
            <path d="M1 10 4 8.5 10 11.5 16 8.5 19 10 10 14.5Z"/>
            <path d="M1 14.5 4 13 10 16 16 13 19 14.5 10 19Z"/>
          </svg>
          批量询价
        </el-button>
      </div>
    </header>
    <form class="option-inquiry-body" novalidate @submit.prevent="submit">
      <div v-if="!embedded" class="inquiry-field inquiry-direction-field"><span>期权方向</span><OptionDirectionBadge class="inquiry-direction-tag" /></div>
      <div class="inquiry-field">
        <div class="inquiry-instrument-caption">
          <label :for="instrumentId">选择标的</label>
          <span v-if="codes.length > visibleInstrumentTagLimit" class="inquiry-instrument-hint">
            （悬停至+{{ codes.length - visibleInstrumentTagLimit }} 查看全部）
          </span>
        </div>
        <el-select :id="instrumentId" ref="instrumentInput" :model-value="codes" multiple filterable clearable collapse-tags collapse-tags-tooltip :max-collapse-tags="visibleInstrumentTagLimit" :fit-input-width="true" :tag-tooltip="selectedTagTooltip"
          :filter-method="value => instrumentSearch = value" :reserve-keyword="false"
          class="instrument-select inquiry-instrument-select" :class="{ 'has-selection': codes.length > 0 }" placeholder="输入标的代码或名称" aria-label="询价标的"
          :popper-class="embedded ? 'variant-popper instrument-popper option-instrument-suggestions smart-instrument-popper' : 'variant-popper instrument-popper option-instrument-suggestions'" placement="bottom-start" :offset="4"
          @update:model-value="selectInstruments" @visible-change="handleInstrumentVisible">
          <template v-if="!instrumentSearch && !codes.length" #prefix><el-icon><Search /></el-icon></template>
          <template #header><div class="instrument-select-header"><InstrumentSearchHistory :items="recentSymbols" @select="chooseRecentSymbol" @remove="removeRecentSymbol" /></div></template>
          <el-option v-for="item in filteredInstruments" :key="item.code" :value="item.code" :label="instrumentLabel(item)">
            {{ embedded ? instrumentDisplayLabel(item) : instrumentLabel(item) }}
          </el-option>
        </el-select>
        <p v-if="errors.instrument" class="inquiry-error" role="alert">{{ errors.instrument }}</p>
      </div>
      <div class="inquiry-field"><label>询价规模（万）</label><div class="inquiry-choices wraps inquiry-numeric-choices"><button v-for="size in sizeOptions" :key="size" type="button" :class="{ selected: !customSizeSelected && draft.size === size }" @click="draft.size = size; customSizeSelected = false; customSizeEditing = false; errors.size = ''">{{ size.toLocaleString() }}</button><el-input v-model="customSize" class="inquiry-size-input" :class="{ selected: customSizeSelected && !errors.size }" @focus="customSizeEditing = true" @input="customSizeEditing = true" inputmode="numeric" placeholder="自定义" aria-label="自定义询价规模" @blur="addSize" @keydown.enter.prevent="addSize" /></div><p v-if="errors.size" class="inquiry-error" role="alert">{{ errors.size }}</p></div>
      <div class="inquiry-field"><label>期限 <span>最多 {{ inquirySelectionLimit }} 个 · 已选 {{ draft.tenors.length }}/{{ inquirySelectionLimit }}</span></label><div class="inquiry-choices wraps inquiry-numeric-choices"><button v-for="tenor in tenorOptions" :key="tenor" type="button" :class="{ selected: draft.tenors.includes(tenor) }" @click="toggle('tenors', tenor)">{{ tenor }}</button><el-input v-model="customTenor" placeholder="自定义" title="输入月数或 M 期限，不超过 99M" aria-label="自定义期限" @blur="addTenor" @keydown.enter.prevent="addTenor" /></div><p v-if="errors.tenors" class="inquiry-error" role="alert">{{ errors.tenors }}</p></div>
      <div class="inquiry-field"><label>执行价<span>70–120 · 已选 {{ draft.strikes.length }}/{{ inquirySelectionLimit }}</span></label><div class="inquiry-choices wraps inquiry-numeric-choices"><button v-for="strike in strikeOptions" :key="strike" type="button" :class="{ selected: draft.strikes.includes(strike) }" @click="toggle('strikes', strike)">{{ strike }}</button><el-input v-model="customStrike" inputmode="decimal" placeholder="自定义" title="输入执行价，70–120" aria-label="自定义执行价" @blur="addStrike" @keydown.enter.prevent="addStrike" /></div><p v-if="errors.strikes" class="inquiry-error" role="alert">{{ errors.strikes }}</p></div>
      <div v-for="rule in inquiryRuleFields" :key="rule.key" class="inquiry-field"><label>{{ rule.label }}</label><div class="inquiry-choices"><button v-for="value in rule.options" :key="value" type="button" :class="{ selected: draft[rule.key] === value }" @click="selectRule(rule.key, value)">{{ value }}</button></div><p v-if="errors[rule.key]" class="inquiry-error" role="alert">{{ errors[rule.key] }}</p></div>
      <div class="inquiry-currency-row" role="group" aria-label="结算币种">
        <span>币种</span>
        <div v-if="settlementCurrencies.length" class="symbol-tags">
          <span v-for="currency in settlementCurrencies" :key="currency">{{ currency }}</span>
        </div>
        <span v-else class="inquiry-currency-empty">--</span>
      </div>
      <el-button v-if="!embedded" class="inquiry-submit" native-type="submit" type="primary" :disabled="props.paused">提交询价</el-button>
      <el-button v-if="!embedded" class="inquiry-reset" link @click="reset">重置</el-button>
    </form>
    <OptionAssetSummary v-if="!embedded" :context="context" :account="account" />
  </section>
</template>
<style scoped>
.option-ticket-actions .el-button+.el-button{margin-left:0}
.option-ticket-actions{display:flex;align-items:center;gap:8px;flex:none}
.option-ticket-actions .el-button{height:28px;padding:0 8px;border:0;border-radius:3px;background:#bb984a1a;font-weight:400}
.option-ticket-actions svg{margin-right:4px}
.option-ticket-actions .el-button:not(:disabled):hover,.option-ticket-actions .el-button[aria-pressed="true"]{background:#bb984a30;color:#e1c36f}
.inquiry-field.inquiry-direction-field{flex-direction:row;align-items:center;gap:8px;line-height:20px;color:var(--el-text-color-regular)}
.inquiry-direction-tag{margin-left:auto}
.inquiry-instrument-caption {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 2px 8px;
  min-height: 18px;
  color: var(--el-text-color-regular);
}
.inquiry-instrument-hint { color: var(--el-text-color-secondary); }
.inquiry-currency-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: var(--el-text-color-primary);
}
.inquiry-currency-row .symbol-tags { margin: 0; }
.inquiry-currency-row .symbol-tags > span {
  height: 20px;
  padding-block: 0;
  font-size: 12px;
  line-height: 20px;
}
.inquiry-currency-empty { color: var(--el-text-color-placeholder); }

.option-ticket-heading .el-button.is-disabled{color:var(--el-text-color-disabled)}
.inquiry-size-input.selected :deep(.el-input__wrapper){box-shadow:0 0 0 1px var(--el-color-primary) inset;background:#363125}
.inquiry-size-input.selected :deep(.el-input__inner){color:#e3c269;text-align:center}
.inquiry-instrument-select{width:100%;--trading-instrument-height:40px}
.inquiry-instrument-select :deep(.el-select__wrapper){min-height:40px;padding:6px 12px}
.inquiry-instrument-select.has-selection :deep(.el-select__wrapper) { padding-inline-start: 8px; }
.inquiry-instrument-select.has-selection :deep(.el-select__selection.is-near) { margin-inline-start: 0; }
.inquiry-instrument-select:focus-within :deep(.el-select__prefix),
.inquiry-instrument-select :deep(.el-select__wrapper.is-focused .el-select__prefix) {
  display: none;
}
.inquiry-instrument-select :deep(.el-select__selected-item),.inquiry-instrument-select :deep(.el-select__input){font-size:14px}
.inquiry-instrument-select :deep(.el-tag){--el-tag-bg-color:#303840;--el-tag-border-color:#53606d;--el-tag-text-color:#d9e3ec}
.inquiry-instrument-select :deep(.el-tag__close){color:#aeb6c1}
.inquiry-instrument-select :deep(.el-tag:hover .el-select__tags-text){color:var(--el-color-primary)}
.inquiry-instrument-select :deep(.el-select__selection){min-width:0}
.instrument-clear{display:grid;place-items:center;padding:0;border:0;background:none;color:var(--el-text-color-secondary);cursor:pointer}
.instrument-clear:hover{color:var(--el-text-color-primary)}

.option-inquiry-ticket{display:flex;flex-direction:column;height:100%;min-height:0;font-size:12px}.option-ticket-heading{height:44px;display:flex;align-items:center;justify-content:space-between;padding:0 14px;border-bottom:1px solid var(--el-border-color-light);flex:none}.option-ticket-heading strong{font-size:14px}.option-ticket-heading .el-button{color:var(--el-color-primary);font-size:12px}.option-inquiry-body{flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:16px;min-height:0}.inquiry-field{display:flex;flex-direction:column;gap:8px}.inquiry-field>label{display:flex;align-items:center;justify-content:space-between;color:var(--el-text-color-regular);line-height:18px}.inquiry-field>label span{font-size:11px;color:var(--el-text-color-secondary)}.inquiry-field .el-input-number{width:100%}.option-direction,.inquiry-choices{display:flex;gap:6px}.option-direction button,.inquiry-choices button{flex:1;min-width:0;border:1px solid var(--el-border-color);background:var(--el-fill-color-light);color:var(--el-text-color-regular);height:32px;border-radius:3px;white-space:nowrap;font-size:12px}.inquiry-choices button.selected{border-color:var(--el-color-primary);color:#e3c269;background:#363125}.inquiry-choices.wraps{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}.inquiry-choices.wraps>.el-input{min-width:0;width:100%;height:32px}.inquiry-choices.wraps :deep(.el-input__wrapper){padding:0 6px}.inquiry-choices.wraps :deep(.el-input__inner){font-size:12px}.inquiry-custom{display:flex;gap:6px}.inquiry-custom>.el-input,.inquiry-custom>.el-input-number{min-width:0;flex:1}.inquiry-custom .el-button{font-size:12px}.inquiry-error{margin:0;color:var(--el-color-danger);font-size:12px}.inquiry-submit{--el-button-text-color:#fff;--el-button-hover-text-color:#fff;--el-button-active-text-color:#fff;color:#fff;height:36px;width:100%;margin:0;font-weight:600}.inquiry-reset{align-self:center;margin:0!important;font-size:12px}.inquiry-field :deep(.el-input__wrapper),.inquiry-field :deep(.el-select__wrapper){min-height:var(--trading-instrument-height,32px);background:var(--el-fill-color-blank)}
.inquiry-choices.inquiry-numeric-choices button{font-size:13px}
.inquiry-parameter-editor{position:relative;margin:0 -12px;background:var(--el-fill-color-blank)}
.inquiry-parameter-editor .option-inquiry-body{overflow:visible;padding:14px 12px}
</style>

<style>
.smart-instrument-popper.el-popper .el-select-dropdown__item{font-size:12px}
.option-inquiry-ticket{position:relative}
.option-selected-instruments.el-popper{box-sizing:border-box;width:calc(100% - 28px);max-width:400px;padding:8px;background:#25282d;border-color:#454c57}
.option-selected-instruments .el-select__selection{display:flex;flex-wrap:wrap;gap:6px;max-height:220px;overflow:auto}
.option-selected-instruments .el-select__selected-item{max-width:100%;min-width:0}
.option-selected-instruments .el-tag{max-width:100%;--el-tag-bg-color:#303840;--el-tag-border-color:#53606d;--el-tag-text-color:#d9e3ec}
.option-selected-instruments .el-select__tags-text{white-space:normal;overflow-wrap:anywhere}
.option-selected-instruments .el-tag:hover .el-select__tags-text{color:var(--el-color-primary)}
.option-instrument-suggestions .el-autocomplete-suggestion{background:#25282d;color:#c9ced6}
.option-instrument-suggestions .el-autocomplete-suggestion li:hover,.option-instrument-suggestions .el-autocomplete-suggestion li.highlighted{background:#353026;color:#e3c269}
</style>
