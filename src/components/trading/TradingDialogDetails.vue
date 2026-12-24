<template>
  <el-descriptions class="trading-dialog-details" :column="2" border size="small">
    <slot />
  </el-descriptions>
</template>

<style>
.ft-dialog-frame .trading-dialog-details.wrap-values {
  --trading-detail-label-width: min(112px, 21vw);
}

.ft-dialog-frame .trading-dialog-details.wrap-values .el-descriptions__content {
  overflow-wrap: anywhere;
  white-space: normal !important;
}

@media (max-width: 600px) {
  .ft-dialog-frame .trading-dialog-details.wrap-values .el-descriptions__label.el-descriptions__cell {
    white-space: normal;
  }
}
</style>
