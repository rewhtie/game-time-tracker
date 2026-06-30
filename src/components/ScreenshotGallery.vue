<script setup lang="ts">
import { ref } from 'vue'
import type { Screenshot } from '@/shared/types'
import ConfirmButton from '@/components/ConfirmButton.vue'
import { formatDateTime } from '@/shared/time'

defineProps<{
  screenshots: Screenshot[]
}>()

const emit = defineEmits<{
  remove: [id: string]
}>()

const lightbox = ref<Screenshot | null>(null)

function openLightbox(shot: Screenshot) {
  lightbox.value = shot
}

function closeLightbox() {
  lightbox.value = null
}
</script>

<template>
  <section class="panel">
    <div class="panel-header">
      <h2>截图</h2>
      <span v-if="screenshots.length > 0" class="hint">{{ screenshots.length }} 张 · 按截图热键截取桌面</span>
    </div>

    <div v-if="screenshots.length > 0" class="gallery">
      <article v-for="shot in screenshots" :key="shot.id" class="thumb">
        <button type="button" class="thumb-button" @click="openLightbox(shot)">
          <img v-if="shot.dataUrl" :src="shot.dataUrl" :alt="`截图 ${shot.id}`" loading="lazy" />
          <div v-else class="missing">图片缺失</div>
        </button>
        <footer class="thumb-meta">
          <span>{{ formatDateTime(shot.capturedAt) }}</span>
          <ConfirmButton
            label="删除"
            title="删除这张截图？"
            message="将从磁盘上删除该截图，操作不可恢复。"
            confirm-label="删除"
            trigger-class="btn-ghost"
            @confirm="emit('remove', shot.id)"
          />
        </footer>
      </article>
    </div>
    <p v-else class="empty">还没有截图。运行游戏时按截图热键即可保存当前画面。</p>

    <!-- Lightbox: click anywhere outside to close, Esc to close. -->
    <transition name="fade">
      <div v-if="lightbox" class="lightbox" role="dialog" @click="closeLightbox" @keydown.esc="closeLightbox">
        <button type="button" class="lightbox-close btn btn-secondary btn-sm" @click.stop="closeLightbox">关闭</button>
        <img :src="lightbox.dataUrl" :alt="`截图 ${lightbox.id}`" @click.stop />
      </div>
    </transition>
  </section>
</template>

<style scoped>
.panel {
  padding: 22px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.04);
}

.panel-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 14px;
}

.panel-header h2 {
  margin: 0;
  font-size: 17px;
}

.hint {
  color: var(--text-muted);
  font-size: 13px;
}

.empty {
  color: var(--text-muted);
  margin: 0;
}

.gallery {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 14px;
}

.thumb {
  display: grid;
  gap: 8px;
}

.thumb-button {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
  padding: 0;
  border: 0;
  border-radius: 14px;
  overflow: hidden;
  background: rgba(255, 255, 255, 0.04);
  cursor: pointer;
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}

.thumb-button:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.35);
}

.thumb-button img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.missing {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  color: var(--text-muted);
  font-size: 13px;
}

.thumb-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  color: var(--text-muted);
  padding: 0 4px;
}

.lightbox {
  position: fixed;
  inset: 0;
  background: rgba(8, 10, 14, 0.92);
  display: grid;
  place-items: center;
  z-index: 100;
  padding: 36px;
  cursor: zoom-out;
}

.lightbox img {
  max-width: 100%;
  max-height: 100%;
  border-radius: 14px;
  box-shadow: 0 14px 40px rgba(0, 0, 0, 0.6);
  cursor: default;
}

.lightbox-close {
  position: absolute;
  top: 18px;
  right: 18px;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.16s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>