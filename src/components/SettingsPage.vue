<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import type { AppSettings } from '@/shared/types'

const props = defineProps<{
  settings: AppSettings | null
}>()

const emit = defineEmits<{
  updateSettings: [partial: Partial<AppSettings>]
  back: []
}>()

const autoLaunch = ref(props.settings?.autoLaunch ?? false)
const hotkey = ref(props.settings?.screenshotHotkey ?? 'Alt+F12')
const hotkeyRejected = ref(false)
const saving = ref(false)
const effectiveDir = ref('')
const dataDirOverride = ref<string | null>(props.settings?.dataDir ?? null)
const restartPending = ref(false)

watch(
  () => props.settings,
  (s) => {
    if (s) {
      autoLaunch.value = s.autoLaunch
      hotkey.value = s.screenshotHotkey
      dataDirOverride.value = s.dataDir
      hotkeyRejected.value = false
    }
  },
  { immediate: true },
)

onMounted(async () => {
  effectiveDir.value = await window.gameTracker.effectiveDataDir()
})

function toggleAutoLaunch() {
  saving.value = true
  autoLaunch.value = !autoLaunch.value
  emit('updateSettings', { autoLaunch: autoLaunch.value })
  setTimeout(() => { saving.value = false }, 300)
}

function updateHotkey() {
  hotkeyRejected.value = false
  saving.value = true
  emit('updateSettings', { screenshotHotkey: hotkey.value })
  setTimeout(() => { saving.value = false }, 300)
}

async function chooseDataDir() {
  const selected = await window.gameTracker.selectDataDir()
  if (!selected) return
  dataDirOverride.value = selected
  emit('updateSettings', { dataDir: selected })
  restartPending.value = true
}

async function resetDataDir() {
  dataDirOverride.value = null
  emit('updateSettings', { dataDir: null })
  restartPending.value = true
}

function relaunch() {
  void window.gameTracker.relaunch()
}
</script>

<template>
  <section class="settings-page">
    <header class="settings-header">
      <div>
        <h1>设置</h1>
        <p>全局偏好与快捷键</p>
      </div>
      <button type="button" class="btn btn-ghost btn-sm" @click="emit('back')">返回</button>
    </header>

    <section class="panel">
      <div class="setting-row">
        <div>
          <strong>开机自启动</strong>
          <span class="hint">Windows 登录后自动启动此应用</span>
        </div>
        <button
          type="button"
          class="btn"
          :class="autoLaunch ? 'btn-primary' : 'btn-secondary'"
          @click="toggleAutoLaunch"
        >
          {{ autoLaunch ? '已启用' : '已停用' }}
        </button>
      </div>

      <div class="setting-row">
        <div>
          <strong>截图热键</strong>
          <span class="hint">全局快捷键，按下后为正在运行的游戏截取桌面画面</span>
        </div>
        <div class="hotkey-input">
          <input
            v-model="hotkey"
            class="hotkey-field"
            placeholder="例如 Alt+F12"
            :aria-invalid="hotkeyRejected"
            :disabled="saving"
            @blur="updateHotkey"
            @keydown.enter.prevent="updateHotkey"
          />
        </div>
      </div>
      <p v-if="hotkeyRejected" class="feedback error">
        该按键已被其他程序占用，请选择另一个快捷键。
      </p>
    </section>

    <section class="panel">
      <div class="setting-row column">
        <div>
          <strong>数据存储目录</strong>
          <span class="hint">游戏库、截图、封面等都存放在这里</span>
        </div>
        <div class="dir-row">
          <code class="dir-display">{{ effectiveDir || '加载中…' }}</code>
          <button type="button" class="btn btn-secondary btn-sm" @click="chooseDataDir">选择目录…</button>
          <button
            v-if="dataDirOverride"
            type="button"
            class="btn btn-ghost btn-sm"
            @click="resetDataDir"
          >
            恢复默认
          </button>
        </div>
        <p class="hint subtle">
          默认位于应用安装目录下的 <code>resource/</code>，开发环境位于 userData 目录。
          每个游戏会在该目录下创建以可执行文件名命名的子文件夹。
        </p>
      </div>

      <div v-if="restartPending" class="restart-banner">
        <div>
          <strong>目录更改需重启后生效</strong>
          <span class="hint">应用将自动迁移并指向新位置</span>
        </div>
        <button type="button" class="btn btn-primary btn-sm" @click="relaunch">立即重启</button>
      </div>
    </section>
  </section>
</template>

<style scoped>
.settings-page {
  display: grid;
  gap: 20px;
  align-content: start;
}

.settings-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
}

.settings-header h1 {
  margin: 0;
  font-size: 28px;
}

.settings-header p {
  margin: 6px 0 0;
  color: var(--text-muted);
}

.panel {
  padding: 22px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.04);
  display: grid;
  gap: 18px;
}

.setting-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 20px;
}

.setting-row.column {
  flex-direction: column;
  align-items: stretch;
  gap: 12px;
}

.setting-row strong {
  display: block;
  margin-bottom: 4px;
  font-size: 15px;
}

.hint {
  font-size: 13px;
  color: var(--text-muted);
}

.hint.subtle {
  font-size: 12px;
  margin: 0;
}

.hint code,
.dir-display {
  font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;
  font-size: 12px;
  background: rgba(0, 0, 0, 0.28);
  padding: 2px 6px;
  border-radius: 6px;
}

.dir-row {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
}

.dir-display {
  flex: 1;
  min-width: 0;
  padding: 8px 12px;
  border-radius: 10px;
  font-size: 12px;
  color: #cdd3e0;
  word-break: break-all;
  border: 1px solid rgba(255, 255, 255, 0.06);
}

.hotkey-field {
  padding: 8px 12px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.05);
  color: white;
  font: inherit;
  font-size: 14px;
  width: 140px;
  text-align: center;
}

.hotkey-field:focus {
  outline: none;
  border-color: var(--accent);
}

.hotkey-field[aria-invalid='true'] {
  border-color: var(--danger);
  background: rgba(255, 80, 80, 0.1);
}

.feedback {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
}

.feedback.error {
  color: #ffb4b4;
}

.restart-banner {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border-radius: 14px;
  background: rgba(240, 161, 58, 0.14);
  border: 1px solid rgba(240, 161, 58, 0.32);
}

.restart-banner strong {
  display: block;
  font-size: 14px;
}
</style>