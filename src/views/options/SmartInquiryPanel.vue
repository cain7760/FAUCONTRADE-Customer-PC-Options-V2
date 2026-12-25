<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { Document, Microphone, Top } from '@element-plus/icons-vue'
import { readDemoAccount } from '../../domain/auth/demoSession.js'
import SmartInquiryConfirmCard from './SmartInquiryConfirmCard.vue'
import SmartInquiryQuoteCard from './SmartInquiryQuoteCard.vue'
import { formatInquiryAmount, refillInquiryDraft, inquiryClosedMessage, inquiryPresets, inquirySelectionLimit, inquiryParameterFields, smartInstruments as instruments } from './inquiryModel.js'
import { useOptionsInquiry } from './useOptionsInquiry.js'
import { useVoiceInput } from './useVoiceInput.js'
import {
  applyInstrumentChoice, cloneSmartDraft, createSmartDraft, assessSmartDraft,
  parseSmartInquiry, smartDraftToInquiryDrafts, smartInquiryExamples,
} from './smartInquiryParser.js'

const props = defineProps({
  visible: Boolean,
  paused: Boolean,
  submitDrafts: { type: Function, required: true },
})
const { items } = useOptionsInquiry()

const customerInitial = readDemoAccount().slice(0, 1).toUpperCase()
const messages = ref([])
const input = ref('')
const draft = ref(createSmartDraft())
const thinking = ref(false)
const submitting = ref(false)
const messageList = ref(null)
const composer = ref(null)
let messageSeq = 0

const voiceSamples = import.meta.env.DEV ? [
  '帮我询一下茅台，500万，1个月和3个月，执行价100和103，协商敲出，T+1',
  '腾讯控股，1000万，9个月，执行价95和110，主3创2，美元，T+5',
  '沪深300，1000万，3个月，执行价100',
] : []
const voice = useVoiceInput((text) => { input.value = text }, voiceSamples)
watch(input, text => {
  if (!voice.listening.value && !text) voice.notice.value = ''
})

const MISSING_PROMPTS = {
  instrument: '你想询哪个标的？可以直接点下面常用标的，或输入名称/代码。',
  size: '询价规模多少？点一个常用规模，或直接输入如「500 万」。',
  tenors: '期限选哪些？可多选，选完点「就这些」，也可以直接输入如「1 个月和 3 个月」。',
  strikes: '执行价选哪些？可多选，选完点「就这些」，也可以直接输入如「执行价 100 和 103」。',
}
function atSelectionLimit(message) {
  return message.multi && message.selected.length >= inquirySelectionLimit
}
function fillCustom(message) {
  const key = message.chipKind
  const prefix = { size:'规模', tenors:'期限', strikes:'执行价' }[key]
  const chosen = message.selected?.length ? message.selected.join('、') + '、' : ''
  fillExample(prefix + chosen)
}

const waiting = computed(() => items.value.some(item => item.smartInquiry && item.status === 'pending'))
const busy = computed(() => waiting.value || thinking.value || submitting.value)
const canSend = computed(() => input.value.trim() && !busy.value && !voice.listening.value)
watch(() => props.visible, visible => {
  if (visible) { showLatest(); nextTick(() => composer.value?.focus()) }
  else voice.stop()
})

function fillExample(text) {
  voice.cancel()
  input.value = text
  composer.value?.focus()
}
function invalidatePrompts() {
  for (const message of messages.value) {
    if (message.kind === 'chips') message.answered = true
    if (message.kind === 'confirm' && !message.submitted) message.superseded = true
  }
}
function summary(draft) {
  return [
    ...draft.codes.map(code => instruments.find(item => item.code === code)?.name + '（' + code + '）'),
    draft.size != null && `规模 ${formatInquiryAmount(draft.size)} 万`,
    draft.tenors.length && `期限 ${draft.tenors.join('、')}`,
    draft.strikes.length && `执行价 ${draft.strikes.join('、')}`,
    ...inquiryParameterFields.map(({ key, label }) => draft[key] && `${label} ${draft[key]}`),
  ].filter(Boolean).join('，')
}
function showLatest() {
  nextTick(() => {
    if (messageList.value) messageList.value.scrollTop = messageList.value.scrollHeight
  })
}
function push(message) {
  messages.value.push({ id: ++messageSeq, ...message })
  showLatest()
  return messages.value[messages.value.length - 1]
}
function delay(ms) { return new Promise(resolve => setTimeout(resolve, ms)) }

function presentResult(result) {
  if (result.status !== 'reject') invalidatePrompts()
  const previous = draft.value
  draft.value = cloneSmartDraft(result.draft)
  if (['reject','cancel','error'].includes(result.status)) {
    push({ role: 'assistant', kind: 'text', text: result.message })
    return
  }
  if (result.status === 'disambiguate') {
    push({
      role: 'assistant', kind: 'chips', text: result.message,
      chips: [
        ...result.candidates.map(candidate => ({ label: candidate.label, codes: [candidate.code] })),
        ...(result.candidates.length > 1 && result.candidates.every(c => c.name === result.candidates[0].name)
          ? [{ label: '两个都要', codes: result.candidates.map(c => c.code) }]
          : []),
      ],
      chipKind: 'instrument',
    })
    return
  }
  if (result.status === 'need') {
    const field = inquiryParameterFields.find(field => field.key === result.missing)
    const text = result.message || MISSING_PROMPTS[result.missing] || `请选择${field.label}。`
    const message = { role: 'assistant', kind: 'chips', text, chipKind: result.missing }
    if (field) message.chips = field.options.map(value => ({ label: value, value }))
    else if (result.missing === 'instrument' && result.candidates) {
      message.multi = true
      message.selected = []
      message.chips = result.candidates.map(candidate => ({ label: candidate.label, value: candidate.code }))
    } else if (result.missing === 'size') {
      message.chips = inquiryPresets.sizes.map(size => ({ label: `${size.toLocaleString()} 万`, value: size }))
    } else if (result.missing === 'tenors') {
      message.chips = inquiryPresets.tenors.map(tenor => ({ label: tenor, value: tenor }))
      message.multi = true
      message.selected = []
    } else if (result.missing === 'strikes') {
      message.chips = inquiryPresets.strikes.map(strike => ({ label: String(strike), value: strike }))
      message.multi = true
      message.selected = []
    }
    if (message.multi) message.text += `最多选择 ${inquirySelectionLimit} 个。`
    const known = summary(result.draft)
    if (known) message.text = known + '。' + message.text
    push(message)
    return
  }
  if (result.status === 'ready') {
    const fields = { codes:'标的', size:'规模', tenors:'期限', strikes:'执行价', knockout:'敲出规则', currency:'币种', exercise:'最快行权日' }
    const changes = Object.keys(fields).filter(key => String(previous[key] ?? '') && String(previous[key]) !== String(result.draft[key]))
      .map(key => `${fields[key]}由 ${previous[key]} 改为 ${result.draft[key]}`)
    push({ role: 'assistant', kind: 'confirm', draft: cloneSmartDraft(result.draft),
      text: changes.length ? changes.join('，') + '。请核对后提交。' : '已整理好询价参数，请核对后提交。' })
  }
}

async function send(text = input.value) {
  const message = String(text || '').trim()
  if (!message || busy.value || voice.listening.value) return
  push({ role: 'user', kind: 'text', text: message })
  input.value = ''
  nextTick(() => composer.value?.focus())
  thinking.value = true
  showLatest()
  await delay(400)
  const last = messages.value.findLast(m => m.kind === 'quote')
  const revise = last && !draft.value.choices?.length && !summary(draft.value) && /改成|改为|调整为|换成/.test(message)
  const result = parseSmartInquiry(message, revise ? last.draft : draft.value)
  thinking.value = false
  presentResult(result)
  if (props.visible) composer.value?.focus()
}

function sendOnEnter(event) {
  if (event.shiftKey || event.isComposing || event.keyCode === 229) return
  event.preventDefault()
  send()
}

async function chooseChip(message, chip) {
  if (message.answered || busy.value || input.value.trim()) return
  if (message.multi) {
    message.selected = message.selected.includes(chip.value)
      ? message.selected.filter(value => value !== chip.value)
      : [...message.selected, chip.value]
    return
  }
  message.answered = true
  push({ role: 'user', kind: 'text', text: chip.label })
  thinking.value = true
  await delay(450)
  thinking.value = false
  if (message.chipKind === 'instrument') {
    presentResult(applyInstrumentChoice(draft.value, chip.codes))
  } else {
    const next = cloneSmartDraft(draft.value)
    next[message.chipKind] = chip.value
    presentResult(assessSmartDraft(next))
  }
}

async function confirmChips(message) {
  if (message.answered || !message.selected?.length || busy.value) return
  message.answered = true
  push({ role: 'user', kind: 'text', text: message.selected.join('、') })
  thinking.value = true
  await delay(450)
  thinking.value = false
  const next = cloneSmartDraft(draft.value)
  if (message.chipKind === 'instrument') next.codes = [...message.selected]
  if (message.chipKind === 'tenors') next.tenors = [...message.selected]
  if (message.chipKind === 'strikes') next.strikes = [...message.selected]
  presentResult(assessSmartDraft(next))
}

async function submitConfirm(message) {
  if (message.submitted || message.superseded || busy.value || props.paused || input.value.trim()) return
  submitting.value = true
  try {
    const added = await props.submitDrafts(smartDraftToInquiryDrafts(message.draft))
    message.submitted = true
    delete message.draft.reinquirySourceIds
    draft.value = createSmartDraft()
    push({
      role: 'assistant', kind: 'quote',
      itemIds: (added || []).map(item => item.id),
      draft: cloneSmartDraft(message.draft),
    })
  } catch (error) {
    message.retry = true
    push({ role: 'assistant', kind: 'text', text: error.message === inquiryClosedMessage ? error.message : (error.message || '提交未完成') + '，已保留参数。' })
  } finally {
    submitting.value = false
    showLatest()
  }
}

function showReinquiry(message, entries) {
  const next = cloneSmartDraft(message.draft)
  next.codes = [...new Set(entries.map(item => item.code))]
  next.tenors = [...new Set(entries.map(item => item.tenor))]
  next.strikes = [...new Set(entries.map(item => item.strike))]
  push({ role: 'assistant', kind: 'quote', itemIds: entries.map(item => item.id), draft: next })
}

// 列表重询也保留旧卡，按新轮次关联回价。
watch(items, (current, previous) => {
  if (submitting.value) return
  const known = new Set(previous.map(item => item.id))
  const added = current.filter(item => item.smartInquiry && item.sourceInquiryId && !known.has(item.id))
  if (!added.length) return
  for (const message of messages.value.filter(m => m.kind === 'quote')) {
    const entries = added.filter(item => message.itemIds.includes(item.sourceInquiryId))
    if (!entries.length) continue
    showReinquiry(message, entries)
  }
})
function modifyFromQuote(terms) {
  if (busy.value) return
  invalidatePrompts()
  draft.value = cloneSmartDraft(terms)
  push({ role: 'assistant', kind: 'confirm', text: '已带入原参数，你可以修改后提交。', draft: cloneSmartDraft(terms) })
}

const canReset = computed(() => !busy.value && (messages.value.length > 0 || !!input.value.trim()))
defineExpose({ canReset, resetConversation })

function resetConversation() {
  voice.cancel()
  messages.value = []
  draft.value = createSmartDraft()
  input.value = ''
  composer.value?.focus()
}
</script>

<template>
  <section class="inquiry-chat" aria-label="智能询价对话">
    <div ref="messageList" class="inquiry-chat-log" role="log" aria-label="询价对话记录" aria-live="polite">
      <div class="inquiry-chat-message">
        <span class="inquiry-chat-avatar" aria-hidden="true">AI</span>
        <div class="inquiry-chat-bubble">
          你好，我可以帮你询价看涨期权。请告诉我标的、规模、期限、执行价、敲出规则、币种和最快行权日。缺少的参数我会逐项询问。
        </div>
      </div>
      <div v-if="!messages.length" class="inquiry-chat-examples">
        <button v-for="example in smartInquiryExamples" :key="example" type="button" class="smart-chip" @click="fillExample(example)">例：{{ example }}</button>
      </div>

      <template v-for="message in messages" :key="message.id">
        <div v-if="message.kind === 'text'" class="inquiry-chat-message" :class="{ 'is-user': message.role === 'user' }">
          <span v-if="message.role === 'assistant'" class="inquiry-chat-avatar" aria-hidden="true">AI</span>
          <p class="inquiry-chat-bubble">{{ message.text }}</p>
          <span v-if="message.role === 'user'" class="inquiry-chat-avatar" aria-hidden="true">{{ customerInitial }}</span>
        </div>

        <div v-else-if="message.kind === 'chips'" class="inquiry-chat-message">
          <span class="inquiry-chat-avatar" aria-hidden="true">AI</span>
          <div class="smart-chip-block">
            <p class="inquiry-chat-bubble">{{ message.text }}</p>
            <div class="smart-chips">
              <button v-for="chip in message.chips" :key="chip.label" type="button" class="smart-chip"
                :class="{ selected: message.multi && message.selected?.includes(chip.value) }"
                :disabled="message.answered || busy || !!input.trim() || (atSelectionLimit(message) && !message.selected.includes(chip.value))" @click="chooseChip(message, chip)">{{ chip.label }}</button>
              <button v-if="!message.answered && ['size', 'tenors', 'strikes'].includes(message.chipKind)" :disabled="busy || !!input.trim() || atSelectionLimit(message)" type="button" class="smart-chip"
                @click="fillCustom(message)">自定义</button>
              <button v-if="message.multi" type="button" class="smart-chip is-confirm"
                :disabled="message.answered || busy || !!input.trim() || !message.selected?.length" @click="confirmChips(message)">就这些</button>
            </div>
          </div>
        </div>

        <div v-else-if="message.kind === 'confirm'" class="inquiry-chat-message">
          <span class="inquiry-chat-avatar" aria-hidden="true">AI</span>
          <div class="smart-card-wrap">
            <p v-if="!message.superseded" class="smart-confirm-hint">{{ message.text }}</p>
            <SmartInquiryConfirmCard :superseded="message.superseded" :retry="message.retry" :draft="message.draft" :submitted="message.submitted"
              :submitting="submitting" :paused="paused || busy || !!input.trim() || voice.listening.value"
              @update:draft="value => { message.draft = value; draft = cloneSmartDraft(value) }"
              @submit="submitConfirm(message)" />
          </div>
        </div>

        <div v-else-if="message.kind === 'quote'" class="inquiry-chat-message">
          <span class="inquiry-chat-avatar" aria-hidden="true">AI</span>
          <div class="smart-card-wrap">
            <SmartInquiryQuoteCard :item-ids="message.itemIds" :items="items" :paused="paused || busy"
              @reinquire="entries => modifyFromQuote(refillInquiryDraft(entries))"
              @modify="modifyFromQuote(message.draft)"
              @progress="showLatest" />
          </div>
        </div>
      </template>

      <div v-if="thinking" class="inquiry-chat-message" aria-label="正在解析">
        <span class="inquiry-chat-avatar" aria-hidden="true">AI</span>
        <p class="inquiry-chat-bubble smart-thinking">
          <span class="smart-dots" aria-hidden="true"><i /><i /><i /></span>正在解析询价参数…
        </p>
      </div>
    </div>

    <form class="inquiry-chat-composer" @submit.prevent="send()">
      <p v-if="waiting" class="smart-voice-notice">报价返回中，请稍后发送。已输入的内容会保留。</p>
      <p v-if="voice.notice.value && !voice.listening.value" class="smart-voice-notice">{{ voice.notice.value }}</p>
      <div class="smart-composer-box">
        <div v-if="voice.listening.value" class="smart-voice-bar" role="status">
          <span class="smart-wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>
          <span>{{ voiceSamples.length ? '模拟语音输入中…' : '正在聆听…说完点麦克风停止' }}</span>
          <el-button link @click="voice.cancel()">取消</el-button>
        </div>
        <el-input ref="composer" v-model="input" type="textarea" :autosize="{ minRows: 1, maxRows: 5 }" resize="none" maxlength="1200" aria-label="询价消息"
          placeholder="一句话询价，如：茅台 500 万，1 个月，执行价 100" :readonly="voice.listening.value" @keydown.enter="sendOnEnter" />
        <div class="smart-composer-tools">
          <button type="button" class="smart-mic" :class="{ 'is-listening': voice.listening.value }"
            :aria-label="voice.listening.value ? '停止语音输入' : '语音输入'" :title="voice.listening.value ? '停止' : voiceSamples.length ? '模拟语音输入' : '语音输入'"
            @click="voice.start(input)">
            <el-icon><Microphone /></el-icon>
          </button>
          <button type="submit" class="smart-send" :class="{ 'is-ready': canSend }"
            :disabled="!canSend" aria-label="发送" title="发送">
            <el-icon><Top /></el-icon>
          </button>
        </div>
      </div>
      <div class="smart-composer-footer">
        <a class="smart-doc-link" href="https://my.feishu.cn/docx/OjlZd2yRAoc0qOx7CJPcWj7mn9e?from=from_copylink" target="_blank" rel="noopener noreferrer">
          <el-icon aria-hidden="true"><Document /></el-icon>对话交互规则说明文档
        </a>
        <small class="smart-composer-hint">Enter 发送 · Shift + Enter 换行</small>
      </div>
    </form>
  </section>
</template>

<style scoped>
.inquiry-chat{--avatar-size:28px;--message-gap:8px;display:flex;flex:1;min-width:0;min-height:0;flex-direction:column}
.smart-confirm-hint{margin:0 0 8px;line-height:1.6;color:var(--el-text-color-regular)}
.inquiry-chat-log{display:flex;overscroll-behavior:contain;flex:1;min-height:0;flex-direction:column;gap:12px;overflow:auto;padding:16px 16px 14px}
.inquiry-chat-log>*{flex:none}
.inquiry-chat-message{display:flex;align-items:flex-start;gap:var(--message-gap)}
.inquiry-chat-message.is-user{justify-content:flex-end}
.inquiry-chat-avatar{display:grid;flex:none;width:var(--avatar-size);height:var(--avatar-size);place-items:center;border-radius:5px;background:#346bce;color:#fff;font-size:12px;font-weight:600}
.is-user .inquiry-chat-avatar{background:var(--el-color-primary)}
.inquiry-chat-bubble{max-width:calc(100% - 40px);margin:0;border:1px solid var(--el-border-color-light);border-radius:3px 9px 9px;background:var(--el-fill-color-light);padding:8px 10px;color:var(--el-text-color-primary);overflow-wrap:anywhere;white-space:pre-wrap;line-height:1.6}
.is-user .inquiry-chat-bubble{border:0;border-radius:9px 3px 9px 9px;background:#363125}
.inquiry-chat-examples{display:flex;flex-wrap:wrap;gap:6px;margin-left:calc(var(--avatar-size) + var(--message-gap))}
.smart-chip-block{display:flex;flex-direction:column;gap:8px;min-width:0;flex:1}
.smart-chip-block .inquiry-chat-bubble{max-width:100%}
.smart-chips{display:flex;flex-wrap:wrap;gap:6px}
.smart-chip{min-height:28px;padding:4px 10px;border:1px solid var(--el-border-color);border-radius:3px;background:var(--el-fill-color-light);color:var(--el-text-color-regular);font-size:12px;line-height:1.5;text-align:left;cursor:pointer}
.smart-chip:hover:not(:disabled){border-color:var(--el-color-primary);color:#e3c269;background:#bb984a18}
.smart-chip.selected{border-color:var(--el-color-primary);color:#e3c269;background:#363125}
.smart-chip.is-confirm{border-color:var(--el-color-primary);color:#e3c269}
.smart-chip:disabled{opacity:.45;cursor:not-allowed}
.smart-card-wrap{flex:1;min-width:0}
.smart-card-wrap :deep(.el-button.smart-secondary){
  height:32px;
  padding:0 14px;
  background:#292c31;
  border-color:#454a53;
  color:#c8ced7;
}
.smart-card-wrap :deep(.smart-secondary:not(:disabled):is(:hover,:focus-visible)){
  background:#32363d;
  border-color:#6a707a;
  color:#f0f2f5;
}
.smart-card-wrap :deep(.smart-secondary:not(:disabled):active){background:var(--el-fill-color-blank)}
.smart-card-wrap :deep(.smart-secondary:disabled){opacity:.45}
.smart-thinking{display:inline-flex;align-items:center;gap:8px;color:var(--el-text-color-secondary)}
.smart-dots{display:inline-flex;gap:3px}
.smart-dots i{width:5px;height:5px;border-radius:50%;background:var(--el-color-primary);animation:smart-blink 1s ease-in-out infinite}
.smart-dots i:nth-child(2){animation-delay:.15s}
.smart-dots i:nth-child(3){animation-delay:.3s}
@keyframes smart-blink{50%{opacity:.25}}
@media (prefers-reduced-motion:reduce){.smart-dots i,.smart-wave i,.smart-mic.is-listening{animation:none}}
.inquiry-chat-composer{display:grid;flex:none;gap:6px;padding:8px 16px 10px}
.smart-composer-box{border:1px solid #363a40;border-radius:18px;background:#24272b;padding:10px 12px 8px;transition:border-color .15s,box-shadow .15s}
.smart-composer-box:focus-within{border-color:#bb984a;box-shadow:0 0 0 3px #bb984a26,0 8px 24px #0006}
.inquiry-chat-composer :deep(.el-textarea__inner){padding:2px 2px 6px;border:0;border-radius:0;background:transparent;box-shadow:none;color:var(--el-text-color-primary);font-size:13px;line-height:1.5}
.inquiry-chat-composer :deep(.el-textarea__inner:focus){box-shadow:none}
.inquiry-chat-composer :deep(.el-textarea__inner::placeholder){color:var(--el-text-color-placeholder)}
.smart-composer-tools{display:flex;align-items:center;justify-content:space-between;margin-top:2px}
.smart-mic{display:grid;place-items:center;flex:0 0 32px;width:32px;height:32px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--el-text-color-secondary);font-size:17px;cursor:pointer;transition:background .15s,color .15s}
.smart-mic:hover{background:#2c2f34;color:var(--el-text-color-primary)}
.smart-mic.is-listening{background:#ed858b1f;color:#ed858b;animation:smart-mic-pulse 1s ease-in-out infinite}
.smart-send{display:grid;place-items:center;flex:0 0 32px;width:32px;height:32px;padding:0;border:0;border-radius:50%;background:#363a40;color:#8e949e;font-size:16px;cursor:pointer;transition:background .15s,color .15s,transform .1s}
.smart-send.is-ready{background:#bb984a;color:#1e2023}
.smart-send.is-ready:hover{background:#c8a757}
.smart-send.is-ready:active{transform:scale(.94)}
.smart-send:disabled{cursor:default}
.smart-composer-footer{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px 8px}
.smart-doc-link{display:inline-flex;align-items:center;gap:4px;color:var(--el-color-primary);font-size:12px;line-height:16px;text-decoration:none}
.smart-doc-link:hover,.smart-doc-link:focus-visible{color:#e0c26e;text-decoration:underline}
.smart-composer-hint{color:var(--el-text-color-secondary);font-size:11px;line-height:16px;text-align:right;opacity:.75}
@keyframes smart-mic-pulse{50%{box-shadow:0 0 0 4px #ed858b26}}
.smart-voice-bar{display:flex;align-items:center;gap:8px;margin-bottom:6px;color:#e3c269;font-size:12px}
.smart-voice-bar .el-button{margin-left:auto;color:var(--el-text-color-secondary)}
.smart-wave{display:inline-flex;align-items:center;gap:2px;height:16px}
.smart-wave i{width:3px;border-radius:2px;background:var(--el-color-primary);animation:smart-wave 0.9s ease-in-out infinite}
.smart-wave i:nth-child(1){height:6px}.smart-wave i:nth-child(2){height:12px;animation-delay:.1s}
.smart-wave i:nth-child(3){height:16px;animation-delay:.2s}.smart-wave i:nth-child(4){height:10px;animation-delay:.3s}
.smart-wave i:nth-child(5){height:6px;animation-delay:.4s}
@keyframes smart-wave{50%{transform:scaleY(.4)}}
.smart-voice-notice{margin:0;color:#f2a65b}
</style>
