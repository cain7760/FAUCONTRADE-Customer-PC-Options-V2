<script setup>
import { inquiryClosedMessage } from './inquiryModel.js'
import FeatureAnnotation from '../../components/FeatureAnnotation.vue'
defineProps({ target: { type: Object, required: true } })
</script>

<template>
  <FeatureAnnotation number="01" title="重询" :target="target">
      <h4>功能说明</h4>
      <ol>
        <li>行内重询将原参数带回右侧询价面板，智能询价将原参数带回对话确认卡。提交前不改变询价记录。</li>
        <li>修改参数后提交视为新询价。批量重询确认后按勾选标的下符合筛选条件的组合发起，相同条件只提交一次。</li>
        <li>被替代的旧询价显示「已过期」，同标的下其他已有报价的组合保留。</li>
        <li>同一标的下新增询价记录，等待时显示「--」，收到反馈后显示「已反馈」或「已拒绝」，下单后对应报价显示「已下单」。</li>
        <li>本轮询价发起后满两小时仍未收到报价的组合，自动显示「已过期」。</li>
        <li>非受理时段提交时提示「{{ inquiryClosedMessage }}」；系统中断时不可提交。</li>
        <li>服务端需同步使原询价失效，并校验旧报价不可下单。客户侧不区分系统自动反馈或交易员手动反馈；如需修改参数，应重新发起询价。</li>
      </ol>
    </FeatureAnnotation>
</template>
