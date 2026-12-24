<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { Close, FullScreen, RefreshLeft } from '@element-plus/icons-vue'
import SmartInquiryIcon from './SmartInquiryIcon.vue'
import SmartInquiryPanel from './SmartInquiryPanel.vue'

const props = defineProps({
  modelValue: Boolean,
  paused: Boolean,
  submitDrafts: { type: Function, required: true },
  reinquireItems: { type: Function, required: true },
})
const emit = defineEmits(['update:modelValue'])

const STORAGE_KEY = 'faucon-options-v2-smart-inquiry-window'
const MIN_WIDTH = 360
const MIN_HEIGHT = 480

function defaultRect() {
  const width = Math.min(460, window.innerWidth)
  return {
    left: Math.max(0, window.innerWidth - width - 12),
    top: 60,
    width,
    height: Math.max(MIN_HEIGHT, window.innerHeight - 84),
  }
}
function clampRect(rect) {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const width = Math.min(Math.max(rect.width, Math.min(MIN_WIDTH, vw)), vw)
  const height = Math.min(Math.max(rect.height, Math.min(MIN_HEIGHT, vh)), vh)
  return {
    width,
    height,
    left: Math.min(Math.max(rect.left, 0), vw - width),
    top: Math.min(Math.max(rect.top, 0), vh - height),
  }
}
function loadRect() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    if (saved && [saved.left, saved.top, saved.width, saved.height].every(Number.isFinite)) return clampRect(saved)
  } catch { /* 本地存储不可用时使用默认停靠位置 */ }
  return clampRect(defaultRect())
}

const panel = ref(null)
const rect = ref(null)
const fullscreen = ref(false)
const restoreRect = ref(null)
const interacting = ref(false)

const windowStyle = computed(() => {
  if (fullscreen.value) return { inset: '0', width: 'auto', height: 'auto' }
  const value = rect.value || defaultRect()
  return {
    left: `${value.left}px`,
    top: `${value.top}px`,
    width: `${value.width}px`,
    height: `${value.height}px`,
  }
})

function persist() {
  if (!rect.value) return
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(rect.value)) } catch { /* 忽略存储失败 */ }
}

let interaction = null
function onPointerMove(event) {
  if (!interaction) return
  const dx = event.clientX - interaction.startX
  const dy = event.clientY - interaction.startY
  const start = interaction.rect
  const vw = window.innerWidth
  const vh = window.innerHeight
  if (interaction.type === 'move') {
    rect.value = clampRect({ ...start, left: start.left + dx, top: start.top + dy })
    return
  }
  const dir = interaction.type
  let { left, top, width, height } = start
  if (dir.includes('e')) width = Math.min(Math.max(start.width + dx, MIN_WIDTH), vw - start.left)
  if (dir.includes('s')) height = Math.min(Math.max(start.height + dy, MIN_HEIGHT), vh - start.top)
  if (dir.includes('w')) {
    width = Math.min(Math.max(start.width - dx, MIN_WIDTH), start.left + start.width)
    left = start.left + start.width - width
  }
  if (dir.includes('n')) {
    height = Math.min(Math.max(start.height - dy, MIN_HEIGHT), start.top + start.height)
    top = start.top + start.height - height
  }
  rect.value = { left, top, width, height }
}
function endInteraction() {
  if (!interaction) return
  interaction = null
  interacting.value = false
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', endInteraction)
  window.removeEventListener('pointercancel', endInteraction)
  persist()
}
function startInteraction(event, type) {
  if (fullscreen.value || event.button !== 0) return
  if (type === 'move' && event.target.closest('button')) return
  event.preventDefault()
  interaction = { type, startX: event.clientX, startY: event.clientY, rect: { ...rect.value } }
  interacting.value = true
  event.currentTarget.setPointerCapture?.(event.pointerId)
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', endInteraction)
  window.addEventListener('pointercancel', endInteraction)
}

function toggleFullscreen() {
  if (fullscreen.value) {
    fullscreen.value = false
    if (restoreRect.value) rect.value = clampRect(restoreRect.value)
  } else {
    restoreRect.value = { ...rect.value }
    fullscreen.value = true
  }
}
function onKeydown(event) {
  if (event.key === 'Escape' && props.modelValue && fullscreen.value) toggleFullscreen()
}
function onViewportResize() {
  if (!fullscreen.value && rect.value) rect.value = clampRect(rect.value)
}

onMounted(() => {
  rect.value = loadRect()
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('resize', onViewportResize)
})
onBeforeUnmount(() => {
  endInteraction()
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('resize', onViewportResize)
})
</script>

<template>
  <section v-show="modelValue" class="smart-inquiry-window" :class="{ 'is-fullscreen': fullscreen, 'is-interacting': interacting }"
    :style="windowStyle" role="dialog" aria-label="智能询价窗口">
    <header class="smart-window-titlebar" @pointerdown="startInteraction($event, 'move')" @dblclick="toggleFullscreen">
      <div class="smart-window-heading">
        <strong><SmartInquiryIcon />智能询价</strong>
        <el-button class="smart-new-chat" link :icon="RefreshLeft" :disabled="!panel?.canReset"
          @click="panel.resetConversation()" @dblclick.stop>新对话</el-button>
      </div>
      <div class="smart-window-controls">
        <button type="button" :title="fullscreen ? '还原窗口' : '全屏'" :aria-label="fullscreen ? '还原窗口' : '全屏'"
          @click.stop="toggleFullscreen" @dblclick.stop>
          <el-icon><FullScreen /></el-icon>
        </button>
        <button type="button" title="关闭" aria-label="关闭智能询价窗口"
          @click.stop="emit('update:modelValue', false)" @dblclick.stop>
          <el-icon><Close /></el-icon>
        </button>
      </div>
    </header>
    <div class="smart-window-body">
      <SmartInquiryPanel ref="panel" :visible="modelValue" :paused="paused" :submit-drafts="submitDrafts" :reinquire-items="reinquireItems" />
    </div>
    <template v-if="!fullscreen">
      <div v-for="dir in ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']" :key="dir"
        class="smart-window-resize" :class="`is-${dir}`" aria-hidden="true"
        @pointerdown="startInteraction($event, dir)" />
    </template>
  </section>
</template>

<style scoped>
.smart-inquiry-window{position:fixed;z-index:1500;display:flex;flex-direction:column;min-width:0;min-height:0;box-sizing:border-box;background:#1e2023;border:1px solid #363a40;border-radius:5px;box-shadow:0 22px 64px #000b;overflow:hidden;font-size:12px}
.smart-inquiry-window.is-fullscreen{border:0;border-radius:0}
.smart-inquiry-window.is-interacting{user-select:none}
.smart-window-titlebar{height:44px;flex:none;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:0 8px 0 14px;background:#24272c;border-bottom:1px solid #30343a;cursor:move;touch-action:none;user-select:none}
.smart-inquiry-window.is-fullscreen .smart-window-titlebar{cursor:default}
.smart-window-heading{display:flex;align-items:center;gap:16px;min-width:0;color:var(--el-color-primary)}
.smart-window-heading strong{display:flex;align-items:center;gap:4px;font-size:14px;font-weight:600;white-space:nowrap}
.smart-window-heading .smart-new-chat{font-size:12px;color:var(--el-color-primary)}
.smart-window-heading .smart-new-chat.is-disabled{opacity:.55}
.smart-window-controls{display:flex;align-items:center;gap:2px;flex:none}
.smart-window-controls button{display:grid;place-items:center;width:30px;height:30px;padding:0;border:0;border-radius:3px;background:transparent;color:#8e949e;font-size:15px;cursor:pointer}
.smart-window-controls button:hover{background:#bb984a18;color:#e1c36f}
.smart-window-body{display:flex;flex:1;min-width:0;min-height:0}
.smart-window-body :deep(.inquiry-chat){width:100%;max-width:780px;margin:0 auto}
.smart-window-resize{position:absolute;z-index:2;touch-action:none}
.smart-window-resize.is-n{top:0;left:12px;right:12px;height:7px;cursor:ns-resize}
.smart-window-resize.is-s{bottom:0;left:12px;right:12px;height:7px;cursor:ns-resize}
.smart-window-resize.is-e{right:0;top:12px;bottom:12px;width:7px;cursor:ew-resize}
.smart-window-resize.is-w{left:0;top:12px;bottom:12px;width:7px;cursor:ew-resize}
.smart-window-resize.is-ne{top:0;right:0;width:12px;height:12px;cursor:nesw-resize}
.smart-window-resize.is-sw{bottom:0;left:0;width:12px;height:12px;cursor:nesw-resize}
.smart-window-resize.is-nw{top:0;left:0;width:12px;height:12px;cursor:nwse-resize}
.smart-window-resize.is-se{bottom:0;right:0;width:12px;height:12px;cursor:nwse-resize}
</style>
