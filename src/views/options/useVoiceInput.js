import { onBeforeUnmount, onDeactivated, ref } from 'vue'

export function useVoiceInput(onTranscript, samples = []) {
  const listening = ref(false)
  const notice = ref('')
  let sampleIndex = 0
  let timer
  let recognition
  let original = ''

  function stop() {
    if (timer != null) {
      clearInterval(timer)
      timer = null
      listening.value = false
      notice.value = '模拟语音已转写，请核对后发送。'
    }
    if (!recognition) return
    const active = recognition
    recognition = null
    listening.value = false
    active.onend = active.onresult = active.onerror = null
    active.abort()
  }
  function cancel() {
    if (listening.value) onTranscript(original)
    stop()
    notice.value = ''
  }
  function start(text) {
    if (listening.value) return stop()
    original = text
    notice.value = ''
    if (samples.length) {
      const sample = samples[sampleIndex]
      const prefix = text.trim() && !samples.includes(text) ? text + ' ' : ''
      let length = 0
      listening.value = true
      timer = setInterval(() => {
        onTranscript(prefix + sample.slice(0, ++length))
        if (length === sample.length) {
          sampleIndex = (sampleIndex + 1) % samples.length
          stop()
        }
      }, 80)
      return
    }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Recognition) {
      notice.value = '当前浏览器不支持语音输入，请直接打字。'
      return
    }
    try {
      recognition = new Recognition()
      recognition.lang = 'zh-CN'
      recognition.interimResults = true
      recognition.onresult = event => {
        const words = Array.from(event.results, result => result[0].transcript).join('')
        onTranscript(original + words)
      }
      recognition.onerror = event => {
        stop()
        notice.value = ['not-allowed', 'service-not-allowed'].includes(event.error)
          ? '没有麦克风权限，请允许后重试，或直接打字。'
          : '没有听清，请再说一次，或直接打字。'
      }
      recognition.onend = () => {
        stop()
        if (!notice.value) notice.value = '请核对转写内容后发送。'
      }
      recognition.start()
      listening.value = true
    } catch {
      stop()
      notice.value = '无法启动语音识别，请检查麦克风权限或直接打字。'
    }
  }
  onBeforeUnmount(stop)
  onDeactivated(stop)
  return { listening, notice, start, stop, cancel }
}
