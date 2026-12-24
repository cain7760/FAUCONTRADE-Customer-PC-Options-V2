<script setup>
import { nextTick, ref } from 'vue'
import { ElMessage } from 'element-plus'
import PasswordChangeForm from '../../components/auth/PasswordChangeForm.vue'
import { View, Hide, User, Lock, ArrowDown } from '@element-plus/icons-vue'
import { clearRememberedDemoAccounts, enterDemoSession, readLastRememberedDemoLogin, readRememberedDemoAccounts, readRememberedDemoCredentials, readRememberPassword } from '../../domain/auth/demoSession.js'
import logoCityComposite from '../../assets/login/logo-city-composite-dim.png'
import cityBackground from '../../assets/login/hong-kong-abstract-dim.png'
import financialDistrict from '../../assets/login/financial-district.webp'

const logo = `${import.meta.env.BASE_URL}original-icons/logo-faucon-trade.png`
const form = ref(null)
const illustration = ref('falcon')
const lastLogin = readRememberPassword() ? readLastRememberedDemoLogin() : { username: '', password: '' }
const values = ref({ ...lastLogin, rememberPassword: readRememberPassword() })
const submitting = ref(false)
const errorMessage = ref('')
const passwordResetActive = ref(false)
const passwordResetForm = ref(null)
const loginAccess = ref(null)
const loginTitle = ref(null)
const forgotPassword = ref(null)
const passwordVisible = ref(false)
const rememberedAccounts = ref(readRememberedDemoAccounts())
const selectedAccount = ref(false)
const rules = {
  username: [{ validator: (_rule, value, callback) => callback(value.trim() ? undefined : new Error('请输入用户名')) }],
  password: [{ required: true, message: '请输入密码' }],
}

function selectAccount(command) {
  if (command === 'clear') {
    clearRememberedDemoAccounts()
    rememberedAccounts.value = []
    selectedAccount.value = false
    return
  }
  values.value.username = command
  values.value.password = readRememberedDemoCredentials(command)
  values.value.rememberPassword = true
  selectedAccount.value = true
  errorMessage.value = ''
  form.value?.clearValidate(['username', 'password'])
}

function onUsernameInput() {
  values.value.password = ''
  selectedAccount.value = false
}

async function setPasswordResetActive(active) {
  passwordResetActive.value = active
  await nextTick()
  loginAccess.value?.scrollTo(0, 0)
  const focusTarget = active ? loginTitle : forgotPassword
  focusTarget.value?.focus({ preventScroll: true })
}

function finishPasswordReset() {
  setPasswordResetActive(false)
  values.value.password = ''
  ElMessage.success('演示密码重置成功。')
}

async function submitLogin() {
  if (submitting.value) return
  if (!await form.value.validate().catch(() => false) || passwordResetActive.value) return
  errorMessage.value = ''
  submitting.value = true
  try {
    await enterDemoSession(values.value)
    const login = new URL(window.location.href)
    if (login.searchParams.get('from') === 'portal') {
      if (!window.sessionStorage.getItem('faucon-options-v2-demo-login-account')) {
        throw new Error('Portal sign-in needs session storage')
      }
      const onPages = login.hostname === 'cain7760.github.io'
      const portal = new URL(onPages ? '/FAUCONTRADE-Download-Portal/' : '/portal/design-v2/index.html', login)
      const lang = login.searchParams.get('lang')
      if (['zh-CN', 'zh-TW', 'en'].includes(lang)) portal.searchParams.set('lang', lang)
      window.location.replace(portal.href)
    } else {
      window.location.assign(new URL('equity-variants.html?layout=classic', login).href)
    }
  } catch {
    errorMessage.value = '暂时无法登录，请重试。'
    submitting.value = false
  }
}
</script>

<template>
  <main class="login-page">
    <img class="login-background" :src="cityBackground" alt="" aria-hidden="true" />
    <div class="login-panel">
      <div class="login-visual" :data-illustration="illustration">
        <el-tabs v-model="illustration" class="login-illustrations" aria-label="登录插画方案">
          <el-tab-pane label="游隼方案" name="falcon">
            <div class="login-brand-scene" aria-hidden="true">
              <img class="login-brand-art" :src="logoCityComposite" alt="" width="1122" height="1402" fetchpriority="high" />
              <div class="login-falcon">
                <div class="login-falcon-motion">
                  <img class="login-brand-art" :src="logoCityComposite" alt="" width="1122" height="1402" />
                  <div class="login-brand-shimmer">
                    <img class="login-brand-art" :src="logoCityComposite" alt="" width="1122" height="1402" />
                  </div>
                  <div class="login-falcon-eye"></div>
                </div>
              </div>
              <div class="login-brand-stars"></div>
              <div class="login-brand-water">
                <img class="login-brand-art" :src="logoCityComposite" alt="" width="1122" height="1402" />
              </div>
            </div>
          </el-tab-pane>
          <el-tab-pane label="金融街区方案" name="financial-district" lazy>
            <div class="login-district">
              <img :src="financialDistrict" width="1672" height="941" alt="" />
              <div class="login-district-copy">
                <h2>TRS 与期权<br />一体化交易终端</h2>
                <p class="login-district-english" lang="en">Integrated TRS &amp; Options Trading Terminal</p>
                <p>流程透明 丨 工具多样 丨 便捷操作</p>
              </div>
            </div>
          </el-tab-pane>
        </el-tabs>
      </div>
      <section ref="loginAccess" class="login-access" aria-labelledby="login-title" @keydown.esc="passwordResetActive && setPasswordResetActive(false)">
        <div class="login-form-content">
          <header class="login-heading">
            <div v-if="!passwordResetActive" class="login-brand-row">
              <img class="login-logo" :src="logo" alt="FAUCON TRADE" width="132" height="34" />
            </div>
            <div class="login-heading-title">
              <h1 id="login-title" ref="loginTitle" tabindex="-1">{{ passwordResetActive ? '忘记密码' : '欢迎登录' }}</h1>
            </div>
            <p v-if="!passwordResetActive" class="login-intro">登录猎盈交易端，继续把握每一个交易机会。</p>
          </header>

          <template v-if="passwordResetActive">
            <PasswordChangeForm ref="passwordResetForm" class="login-recovery-form" recovery @success="finishPasswordReset" />
            <el-button class="login-submit" type="primary" native-type="button" @click="passwordResetForm?.submit()">确认重置</el-button>
            <button type="button" class="login-reset-link login-back-link" @click="setPasswordResetActive(false)">返回登录</button>
          </template>

          <el-form v-show="!passwordResetActive" ref="form" :model="values" :rules="rules" label-position="top" hide-required-asterisk class="login-form" :disabled="submitting" novalidate @submit.prevent="submitLogin">
            <el-form-item label="用户名" prop="username" for="login-username">
              <el-input id="login-username" :validate-event="false" v-model="values.username" name="username" placeholder="请输入用户名" autocomplete="username" :maxlength="128" :spellcheck="false" autocapitalize="none" :prefix-icon="User" @input="onUsernameInput">
                <template v-if="rememberedAccounts.length" #suffix>
                  <el-dropdown trigger="click" placement="bottom-end" popper-class="login-account-popper" @command="selectAccount">
                    <button type="button" class="login-account-switch" aria-label="切换已保存账号">{{ selectedAccount ? '切换' : '切换账号' }} <el-icon><ArrowDown /></el-icon></button>
                    <template #dropdown><el-dropdown-menu>
                      <el-dropdown-item v-for="account in rememberedAccounts" :key="account" :command="account">{{ account }}</el-dropdown-item>
                      <el-dropdown-item divided command="clear">清空账号列表</el-dropdown-item>
                    </el-dropdown-menu></template>
                  </el-dropdown>
                </template>
              </el-input>
            </el-form-item>
            <el-form-item label="密码" prop="password" for="login-password">
              <el-input id="login-password" :validate-event="false" v-model="values.password" name="password" placeholder="请输入密码" :type="passwordVisible ? 'text' : 'password'" :autocomplete="values.rememberPassword ? 'current-password' : 'off'" :maxlength="256" :prefix-icon="Lock">
                <template #suffix><button type="button" class="login-password-toggle" :aria-label="passwordVisible ? '隐藏密码' : '显示密码'" :aria-pressed="passwordVisible" :disabled="submitting" @click="passwordVisible = !passwordVisible"><el-icon><Hide v-if="passwordVisible" /><View v-else /></el-icon></button></template>
              </el-input>
            </el-form-item>

            <div class="login-options">
              <el-checkbox v-model="values.rememberPassword">记住密码</el-checkbox>
              <button ref="forgotPassword" type="button" class="login-reset-link" :disabled="submitting" @click="setPasswordResetActive(true)">忘记密码？</button>
            </div>
            <p v-if="errorMessage" class="login-submit-error" role="alert">{{ errorMessage }}</p>
            <el-button class="login-submit" type="primary" native-type="submit" :loading="submitting">{{ submitting ? '正在登录' : '登录' }}</el-button>
          </el-form>
          <p v-if="!passwordResetActive" class="login-demo-note">demo环境，随意输入用户名与密码即可登录</p>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
.login-page {
  --login-space: 24px;
  position: relative;
  isolation: isolate;
  display: grid;
  place-items: center;
  min-height: 100dvh;
  padding: 40px 32px;
  background: #111315;
  color: var(--el-text-color-primary);
  font-size: 14px;
}
.login-page ::selection { background: #615331; color: #fff; }
.login-page::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background: linear-gradient(rgb(13 18 24 / 16%), rgb(13 18 24 / 30%));
  pointer-events: none;
}
.login-background {
  position: absolute;
  inset: 0;
  z-index: -2;
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: brightness(1.18);
  pointer-events: none;
}
.login-panel {
  display: grid;
  /* 原 52/48 双栏中，表单区域缩窄 20%，图像区域保留原有宽度。 */
  grid-template-columns: minmax(0, 52fr) minmax(0, 38.4fr);
  grid-template-rows: minmax(0, 1fr);
  width: min(1012px, 100%);
  aspect-ratio: 1.61803398875 / 1;
  overflow: hidden;
  border-radius: 8px;
  background: var(--el-bg-color);
  box-shadow: 0 24px 72px rgb(0 0 0 / 30%);
}
.login-access {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  min-width: 0;
  overflow-y: auto;
  padding: 80px 56px 24px;
}
.login-access .login-recovery-form { max-width: none; }
.login-recovery-form :deep(:is(.el-input__wrapper, .password-code-action)) { height: 40px; }
.login-back-link { display: block; margin: 12px auto 0; }
.login-brand-row { margin-bottom: 28px; }
.login-logo {
  display: block;
  width: 132px;
  height: 34px;
  object-fit: contain;
}
.login-form-content { width: 100%; }
.login-heading { margin-bottom: 14px; }
.login-heading-title { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.login-heading h1 { margin: 0; font-size: 26px; line-height: 1.4; font-weight: 600; }
.login-intro { margin: 6px 0 0; color: var(--el-text-color-secondary); font-size: 12px; line-height: 18px; }
.login-visual {
  position: relative;
  isolation: isolate;
  min-width: 0;
  overflow: hidden;
  background: #1c232d;
}
.login-visual[data-illustration="falcon"]::after {
  content: '';
  position: absolute;
  inset: 0;
  background:
    linear-gradient(to right, transparent 73%, rgb(0 0 0 / 30%)),
    linear-gradient(180deg, rgb(42 42 42 / 32%), rgb(42 42 42 / 14%) 55%, transparent) top / 100% 36% no-repeat;
  pointer-events: none;
}
.login-illustrations { position: absolute; inset: 0; }
.login-illustrations :deep(.el-tabs__header) {
  position: fixed;
  bottom: 22px;
  left: calc(50% + min(7.5vw, 76px) + 16px);
  translate: -50% 0;
  z-index: 2;
  margin: 0;
  padding: 2px;
  border: 1px solid rgb(180 191 204 / 24%);
  border-radius: 5px;
  background: rgb(15 19 25 / 86%);
}
.login-illustrations :deep(.el-tabs__nav-wrap) { margin: 0; }
.login-illustrations :deep(.el-tabs__nav-wrap::after),
.login-illustrations :deep(.el-tabs__active-bar) { display: none; }
.login-illustrations :deep(.el-tabs__nav-wrap .el-tabs__item) {
  height: 24px;
  padding: 0 9px;
  border-radius: 3px;
  color: #c7cdd4;
  font-size: 12px;
  font-weight: 400;
}
.login-illustrations :deep(.el-tabs__item:hover),
.login-illustrations :deep(.el-tabs__item.is-active) { color: #f0d59d; }
.login-illustrations :deep(.el-tabs__item.is-active) { background: rgb(190 154 76 / 22%); }
.login-illustrations :deep(.el-tabs__content),
.login-illustrations :deep(.el-tab-pane) { position: absolute; inset: 0; }
.login-district { position: absolute; inset: 0; display: grid; align-items: end; }
.login-district img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 59% center;
}
.login-district::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(0deg, rgb(8 12 18 / 96%), rgb(8 12 18 / 72%) 34%, transparent 68%);
  pointer-events: none;
}
.login-district-copy {
  position: relative;
  z-index: 1;
  margin: 0 clamp(24px, 3.4vw, 52px) clamp(78px, 10vh, 108px);
  color: #f3f2ed;
  text-shadow: 0 2px 14px rgb(0 0 0 / 38%);
}
.login-district-copy h2 {
  margin: 0;
  font-size: clamp(32px, 4vw, 52px);
  line-height: 1.18;
  font-weight: 650;
}
.login-district-copy p { margin: 12px 0 0; font-size: 15px; line-height: 1.5; color: #dfdfe4; }
.login-district-copy .login-district-english {
  margin-top: 9px;
  color: #e2c58e;
  font-size: 12px;
  letter-spacing: .1em;
  text-transform: uppercase;
}
.login-brand-scene {
  position: absolute;
  inset: 50% 0 auto;
  translate: 0 -50%;
}
.login-brand-art {
  display: block;
  width: 100%;
  height: auto;
  filter: contrast(.88) brightness(1.06);
}
.login-brand-stars {
  position: absolute;
  inset: 0;
  --star: rgb(198 215 232 / 35%);
  --star-faint: rgb(198 215 232 / 22%);
  background:
    radial-gradient(circle at 9% 72%, var(--star-faint) .5px, transparent 1.3px),
    radial-gradient(circle at 17% 75%, var(--star) .65px, transparent 1.35px),
    radial-gradient(circle at 29% 73%, var(--star-faint) .4px, transparent 1.15px),
    radial-gradient(circle at 36% 76%, var(--star-faint) .45px, transparent 1.1px),
    radial-gradient(circle at 48% 73%, var(--star) .6px, transparent 1.35px),
    radial-gradient(circle at 60% 74%, var(--star-faint) .55px, transparent 1.25px),
    radial-gradient(circle at 68% 71%, var(--star-faint) .45px, transparent 1.15px),
    radial-gradient(circle at 83% 71%, var(--star) .65px, transparent 1.4px),
    radial-gradient(circle at 89% 75%, var(--star-faint) .5px, transparent 1.2px);
}
.login-brand-water {
  /* The mirrored image and its clip share the source image's waterline. */
  --waterline: 87.8%;
  position: absolute;
  inset: var(--waterline) 0 0;
  overflow: hidden;
  mix-blend-mode: screen;
  mask-image: linear-gradient(#000, rgb(0 0 0 / 64%) 54%, transparent);
}
.login-brand-water .login-brand-art {
  position: absolute;
  bottom: 0;
  transform: scaleY(-.58);
  transform-origin: center var(--waterline);
  filter: contrast(1.16) blur(.85px);
  opacity: .76;
}
.login-brand-water::after {
  content: '';
  position: absolute;
  inset: 0;
  background:
    repeating-linear-gradient(transparent 0 2px, rgb(9 15 23 / 16%) 3px 4px),
    linear-gradient(rgb(193 159 101 / 9%), rgb(105 134 170 / 7%) 54%, transparent);
}
.login-falcon {
  --falcon-offset: -36px;
  position: absolute;
  inset: 0;
  pointer-events: none;
  /* Feather the overlay into the original sky and leave the skyline fixed. */
  mask-image:
    linear-gradient(to right, transparent, #000 8% 84%, transparent 96%),
    linear-gradient(transparent 9%, #000 17% 70.6%, transparent 73%);
  mask-composite: intersect;
  background: linear-gradient(to right, #20242b, #25272c 48%, #1c2028);
}
.login-falcon-motion {
  position: absolute;
  inset: 0;
  translate: 0 var(--falcon-offset);
}
.login-falcon-motion > .login-brand-art {
  mask-image: linear-gradient(#000 70.4%, transparent 71.8%);
}
.login-brand-shimmer { display: none; }
@media (prefers-reduced-motion: no-preference) {
  .login-falcon-motion { animation: login-falcon-lift 2.4s linear infinite alternate; }
  .login-brand-shimmer {
    position: absolute;
    inset: 0;
    display: block;
    pointer-events: none;
    mix-blend-mode: lighten;
    opacity: 0;
    /* Constrain the moving highlight to the falcon, above the skyline. */
    mask-image:
      linear-gradient(110deg, transparent 40%, #000 48% 52%, transparent 60%),
      radial-gradient(ellipse 42% 25% at 47% 48%, #000 74%, transparent);
    mask-size: 260% 100%, 100% 100%;
    mask-position: 100% 0, center;
    mask-repeat: no-repeat;
    mask-composite: intersect;
    animation: login-brand-shimmer 5.5s linear .15s infinite;
  }
  .login-brand-shimmer .login-brand-art { filter: contrast(1.43) brightness(1.47) saturate(1.08); }
  .login-falcon-eye {
    position: absolute;
    /* Follow the eye opening in the source artwork. */
    top: 35.65%;
    left: 58.6%;
    width: 10.7%;
    height: 5.5%;
    clip-path: polygon(2% 28%, 10% 14%, 26% 5%, 43% 6%, 60% 12%, 79% 23%, 99% 32%, 91% 50%, 78% 67%, 60% 86%, 43% 94%, 27% 95%, 14% 84%, 5% 67%);
  }
  .login-falcon-eye::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 0 0 55% 53%;
    background: linear-gradient(154deg, #10151c 21%, #25282a 73%, #796f5d);
    transform-origin: center top;
    animation: login-falcon-blink 4s linear infinite;
  }
}
@keyframes login-falcon-lift {
  from { transform: translateY(0); }
  to { transform: translateY(-1.65%); }
}
@keyframes login-falcon-blink {
  0%, 40.5%, 48%, 100% { transform: scaleY(0); opacity: 0; }
  42.6%, 43.95% { transform: scaleY(1); opacity: 1; }
}
@keyframes login-brand-shimmer {
  from { mask-position: 100% 0, center; opacity: 0; }
  5%, 46% { opacity: .95; }
  54%, to { mask-position: 0 0, center; opacity: 0; }
}
.login-form :deep(.el-form-item) { margin-bottom: 28px; }
.login-form :deep(.el-form-item__label),
.login-recovery-form :deep(.password-field > label) { font-size: 14px; }
.login-form :deep(.el-form-item__label) { height: auto; padding: 0; margin-bottom: 10px; line-height: 20px; color: var(--el-text-color-regular); }
.login-form :deep(.el-input__wrapper) { min-height: 44px; padding: 0 14px; background: var(--el-bg-color-overlay); border-radius: var(--el-border-radius-base); }
.login-form :deep(.el-input__inner) { height: 44px; font-size: 14px; caret-color: var(--el-color-primary); }
.login-form :deep(.el-input__inner::placeholder) { color: var(--el-text-color-secondary); }
.login-account-switch { display: inline-flex; align-items: center; gap: 5px; padding: 4px 0 4px 6px; border: 0; background: transparent; color: #c6aa6c; font-size: 12px; white-space: nowrap; }
.login-account-switch:hover { color: #e0bc72; }
.login-account-switch .el-icon { font-size: 18px; }
.login-account-switch .el-icon svg { stroke-width: 3; }
.login-password-toggle { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; padding: 0; border: 0; border-radius: var(--el-border-radius-base); background: transparent; color: var(--el-text-color-secondary); font-size: 16px; }
.login-password-toggle:hover { color: var(--el-text-color-primary); }
.login-form :deep(.el-form-item__error) { padding-top: 6px; font-size: 12px; }
.login-options { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-top: -8px; }
.login-options :deep(.el-checkbox) { height: 24px; }
.login-options :deep(.el-checkbox__label) { color: var(--el-text-color-regular); font-size: 12px; }
.login-options :deep(.el-checkbox__inner) { width: 14px; height: 14px; }
.login-reset-link { border: 0; padding: 0; min-height: 24px; background: transparent; color: var(--el-color-primary); font-size: 12px; }
.login-reset-link:hover { color: var(--el-color-primary-light-3); }
.login-submit-error { margin: 12px 0 0; font-size: 12px; color: var(--el-color-danger); }
.login-submit { width: 100%; height: 46px; margin: var(--login-space) 0 0; padding: 0 18px; border: 1px solid #d2aa5d; border-radius: 5px; background: linear-gradient(100deg, #b78b3d, #d3ad64); color: #fff; font-size: 14px; font-weight: 650; transition: filter .15s, transform .15s; --el-button-text-color: #fff; --el-button-hover-text-color: #fff; --el-button-active-text-color: #fff; }
.login-submit:hover:not(.is-loading) { border-color: #d2aa5d; background: linear-gradient(100deg, #b78b3d, #d3ad64); color: #fff; filter: brightness(1.09); transform: translateY(-1px); }
.login-submit:active:not(.is-loading) { transform: translateY(0); }
.login-demo-note { margin: 20px 0 0; font-size: 12px; line-height: 1.6; text-align: center; color: var(--el-text-color-secondary); }
@media (max-width: 1000px) {
  .login-panel { aspect-ratio: auto; height: 640px; }
  .login-access { padding-inline: 32px; }
  .login-logo { width: 116px; }
  .login-brand-scene {
    mask-image: linear-gradient(transparent, #000 12%, #000 94%, transparent);
  }
}
@media (min-width: 741px) and (max-height: 760px) {
  .login-page { padding-bottom: 72px; }
}
@media (max-width: 740px) {
  .login-page { padding: 24px 20px; }
  .login-panel { width: min(440px, 100%); height: 600px; grid-template-columns: minmax(0, 1fr); }
  .login-access { padding: 64px 28px 24px; }
  .login-visual { display: none; }
}
</style>

<style>
.login-account-popper.el-popper { --el-dropdown-menuItem-hover-fill: #30343a; --el-dropdown-menuItem-hover-color: #d3ad64; border: 1px solid #3a3e45; background: #24272c; }
.login-account-popper .el-dropdown-menu { background: #24272c; }
.login-account-popper .el-dropdown-menu__item { min-height: 32px; color: #cdd1d7; }
.login-account-popper .el-dropdown-menu__item:hover, .login-account-popper .el-dropdown-menu__item:focus { background: #30343a; color: #d3ad64; }
</style>
