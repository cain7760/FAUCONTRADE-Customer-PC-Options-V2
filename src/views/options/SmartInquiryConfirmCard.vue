<script setup>
import { computed, ref } from 'vue'
import OptionInquiryForm from './OptionInquiryForm.vue'
import OptionDirectionBadge from './OptionDirectionBadge.vue'
import { inquiryLimits, inquiryRuleFields, instrumentMarketLabel, smartInstruments as instruments } from './inquiryModel.js'
import { smartComboCount } from './smartInquiryParser.js'

const props = defineProps({
  draft: { type: Object, required: true },
  submitted: Boolean,
  superseded: Boolean,
  retry: Boolean,
  submitting: Boolean,
  paused: Boolean,
})
const emit = defineEmits(['submit', 'update:draft'])

const editing = ref(false)
const editor = ref(null)
const selectedInstruments = computed(() => props.draft.codes
  .map(code => instruments.find(item => item.code === code)).filter(Boolean))
const isEditing = computed(() => editing.value && !props.superseded)
const preview = computed(() => editor.value?.selection ?? props.draft)
const comboCount = computed(() => smartComboCount(preview.value))
const comboWarning = computed(() => comboCount.value > inquiryLimits.combinations)
const ruleLabel = (key) => props.draft[key] === '无要求' && !props.draft.explicit[key] ? '无要求（默认）' : props.draft[key]

function saveEdit(draft) {
  emit('update:draft', draft)
  editing.value = false
}
</script>

<template>
  <section class="smart-card" :class="{ superseded }" aria-label="询价确认卡">
    <header class="smart-card-head">
      <strong v-if="isEditing">修改询价参数</strong>
      <div v-else class="smart-instruments">
        <div v-for="item in selectedInstruments" :key="item.code" class="smart-instrument">
          <strong>{{ item.name }}</strong>
          <span>{{ item.code }} · {{ instrumentMarketLabel(item) }} · {{ item.currency }}</span>
        </div>
      </div>
      <OptionDirectionBadge />
    </header>

    <template v-if="!isEditing">
      <dl class="smart-terms">
        <div>
          <dt>{{ draft.codes.length > 1 ? '每标的规模' : '询价规模' }}</dt>
          <dd>{{ draft.size?.toLocaleString() }} <small>万</small></dd>
        </div>
        <div>
          <dt>期限</dt>
          <dd><span v-for="tenor in draft.tenors" :key="tenor">{{ tenor }}</span></dd>
        </div>
        <div>
          <dt>执行价</dt>
          <dd><span v-for="strike in draft.strikes" :key="strike">{{ strike }}</span></dd>
        </div>
      </dl>
      <dl class="smart-rules">
        <div v-for="rule in inquiryRuleFields" :key="rule.key">
          <dt>{{ rule.label }}</dt>
          <dd>{{ ruleLabel(rule.key) }}</dd>
        </div>
      </dl>
    </template>

    <OptionInquiryForm v-else ref="editor" :edit-draft="draft" @save="saveEdit" />

    <div class="smart-combo-preview">
      <span>{{ preview.codes.length }} 标的 × {{ preview.tenors.length }} 期限 × {{ preview.strikes.length }} 执行价</span>
      <strong>共 {{ comboCount }} 个组合</strong>
    </div>
    <p v-if="comboWarning && !superseded" class="smart-combo-warning" role="alert">
      单次最多 {{ inquiryLimits.combinations }} 个组合，请减少选项。
    </p>

    <footer v-if="superseded" class="smart-card-done">该确认卡已失效</footer>
    <footer v-else-if="!submitted" class="smart-card-actions">
      <template v-if="isEditing">
        <el-button class="smart-secondary" @click="editing = false">取消</el-button>
        <el-button type="primary" @click="editor.submit()">保存修改</el-button>
      </template>
      <template v-else>
        <el-button class="smart-secondary" :disabled="submitting" @click="editing = true">修改</el-button>
        <el-button type="primary" :loading="submitting" :disabled="paused || comboWarning" @click="emit('submit')">{{ retry ? '重试提交' : '确认提交询价' }}</el-button>
      </template>
    </footer>
    <footer v-else class="smart-card-done">已提交询价</footer>
  </section>
</template>

<style scoped>
.smart-card{padding:0 12px;border:1px solid var(--el-border-color);border-radius:8px;background:var(--el-fill-color-light);color:var(--el-text-color-primary);line-height:18px;font-variant-numeric:tabular-nums}
.superseded{opacity:.55}
.smart-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;padding:12px 0}
.smart-card-head strong{font-size:14px;font-weight:600;line-height:20px}
.smart-instruments{display:grid;gap:6px}
.smart-instrument{display:flex;align-items:baseline;flex-wrap:wrap;gap:0 8px}
.smart-instrument span,.smart-card dt,.smart-combo-preview{color:var(--el-text-color-secondary)}
.smart-card dd{margin:0}
.smart-terms{display:grid;grid-template-columns:1fr 1.1fr 1.1fr;gap:12px;margin:0 -12px;padding:12px}
.smart-terms>div{min-width:0}
.smart-terms dd{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px;margin-top:5px;line-height:22px;font-size:14px;font-weight:600;overflow-wrap:anywhere}
.smart-terms small{font-size:12px;font-weight:400}
.smart-terms>div+div dd{column-gap:16px}
.smart-terms dd span:not(:only-child){border-radius:4px;background:var(--el-fill-color-light);font-size:12px}
.smart-rules{display:grid;gap:6px;margin:0;padding:10px 0}
.smart-rules>div,.smart-combo-preview{display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:4px 8px}
.smart-combo-preview{padding:10px 0;border-top:1px solid var(--el-border-color)}
.smart-combo-preview strong{color:#e3c269;font-weight:600}
.smart-combo-warning{margin:0 0 10px;color:#f2a65b}
.smart-card-actions{display:grid;grid-template-columns:1fr 2fr;gap:8px;padding-bottom:12px}
.smart-card-actions .el-button{height:32px;margin:0;font-size:12px}
.smart-card-actions .el-button--primary{
  --el-button-disabled-bg-color:var(--el-color-primary);
  --el-button-disabled-border-color:var(--el-color-primary);
  --el-button-active-bg-color:#997a39;
  --el-button-active-border-color:#997a39;
}
.smart-card-actions .el-button:disabled{opacity:.45}
.smart-card-done{padding:0 0 10px;color:var(--el-text-color-secondary);text-align:center}
</style>
