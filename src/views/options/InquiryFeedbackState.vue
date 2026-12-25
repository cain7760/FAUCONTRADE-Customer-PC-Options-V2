<script setup>
defineProps({ row: { type: Object, required: true } })
</script>

<template>
  <span class="feedback-state" :data-reply="row.reply"
    :title="row.item.status === 'pending' ? '询价中' : row.waiting ? '仍有对手方询价中' : row.reply">{{ row.reply }}</span>
</template>

<style scoped>
.feedback-state { display: inline-block; padding: 0 8px; border-radius: 4px; background: #303338; }
.feedback-state[data-reply="已反馈"] { color: #3eb31a; background: #243a24; }
.feedback-state[data-reply="已下单"] { color: #69b1ff; background: #20364d; }
.feedback-state[data-reply="已拒绝"] { color: #f2838c; background: #40282d; }
.feedback-state[data-reply="--"] { color: #939ba8; background: transparent; }
.feedback-state[data-reply="已过期"] { color: #939ba8; }
</style>
