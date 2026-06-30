<script setup lang="ts">
defineProps<{
  errorMessage: string
}>()

const emit = defineEmits<{
  addByPath: [exePath: string]
  selectFile: []
}>()

function onDrop(event: DragEvent) {
  event.preventDefault()
  const file = event.dataTransfer?.files?.[0]
  const filePath = (file as (File & { path?: string }) | undefined)?.path
  if (filePath) {
    emit('addByPath', filePath)
  }
}
</script>

<template>
  <section class="empty" @dragover.prevent @drop="onDrop">
    <div class="empty-card">
      <div class="empty-icon">🎮</div>
      <h1>Game Time Tracker</h1>
      <p>拖入游戏 .exe 到这里，或点击下方按钮选择文件。</p>
      <button type="button" class="btn btn-primary btn-lg" @click="emit('selectFile')">添加游戏</button>
      <p v-if="errorMessage" class="error">{{ errorMessage }}</p>
    </div>
  </section>
</template>

<style scoped>
.empty {
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: radial-gradient(circle at top, #26324a, #10131a 60%);
  color: #f6f7fb;
}

.empty-card {
  width: min(520px, calc(100vw - 48px));
  padding: 48px;
  border: 1px dashed rgba(255, 255, 255, 0.22);
  border-radius: 24px;
  text-align: center;
  background: rgba(255, 255, 255, 0.05);
}

.empty-icon {
  font-size: 56px;
  margin-bottom: 8px;
}

h1 {
  margin: 0 0 8px;
  font-size: 24px;
}

p {
  margin: 0 0 24px;
  color: var(--text-muted);
}

.error {
  margin-top: 16px;
  color: #ffb4b4;
}
</style>