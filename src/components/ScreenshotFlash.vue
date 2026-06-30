<script setup lang="ts">
import { ref, watch } from 'vue'
import type { Screenshot } from '@/shared/types'

const props = defineProps<{
  /** Latest captured screenshot; setting this re-triggers the animation. */
  trigger: Screenshot | null
}>()

const flashOn = ref(false)
const peek = ref<Screenshot | null>(null)

// Watch the trigger to fire the animation. We deliberately don't gate on
// shallow equality — every new screenshot ref pushes the sequence again,
// even if the same image is captured twice in a row.
watch(
  () => props.trigger,
  (shot) => {
    if (!shot) return
    runSequence(shot)
  },
)

let peekHideTimer: ReturnType<typeof setTimeout> | undefined
let peekClearTimer: ReturnType<typeof setTimeout> | undefined

function runSequence(shot: Screenshot) {
  // 1. Full-screen white flash. Toggle off after the flash CSS animation
  //    finishes (~150ms) so a quick second capture can flash again.
  flashOn.value = true
  setTimeout(() => { flashOn.value = false }, 160)

  // 2. Slide-in thumbnail in the bottom-right corner.
  if (peekHideTimer) clearTimeout(peekHideTimer)
  if (peekClearTimer) clearTimeout(peekClearTimer)
  peek.value = shot
  // Stays visible ~2.1s, then slides out (250ms transition).
  peekHideTimer = setTimeout(() => {
    peek.value = null
  }, 2100)
}
</script>

<template>
  <!--
    Two layers, both pointer-events: none so they never intercept clicks:
      - .flash is a full-screen white overlay that fades in fast, out slow.
      - .peek is a small thumbnail card in the bottom-right that slides up,
        holds, then slides back down.
  -->
  <transition name="flash">
    <div v-if="flashOn" class="flash" aria-hidden="true"></div>
  </transition>

  <transition name="peek">
    <aside v-if="peek" class="peek" role="status" aria-live="polite">
      <img :src="peek.dataUrl" :alt="`截图 ${peek.id}`" />
      <span class="peek-label">已保存截图</span>
    </aside>
  </transition>
</template>

<style scoped>
.flash {
  position: fixed;
  inset: 0;
  background: #ffffff;
  z-index: 1000;
  pointer-events: none;
}

.flash-enter-active {
  /* Snap on hard, fade off — feels like a real camera. */
  transition: opacity 0.04s ease-out;
}
.flash-leave-active {
  transition: opacity 0.14s ease-out;
}
.flash-enter-from,
.flash-leave-to {
  opacity: 0;
}

.peek {
  position: fixed;
  right: 22px;
  bottom: 22px;
  z-index: 1000;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  background: rgba(20, 24, 33, 0.94);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 14px;
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.55);
  pointer-events: none;
  backdrop-filter: blur(10px);
}

.peek img {
  width: 220px;
  aspect-ratio: 16 / 9;
  object-fit: cover;
  border-radius: 10px;
  display: block;
}

.peek-label {
  font-size: 12px;
  color: #cdd3e0;
  letter-spacing: 0.04em;
  text-align: center;
}

.peek-enter-active {
  transition: opacity 0.18s ease-out, transform 0.22s cubic-bezier(0.2, 0.7, 0.2, 1);
}
.peek-leave-active {
  transition: opacity 0.25s ease-in, transform 0.25s ease-in;
}
.peek-enter-from {
  opacity: 0;
  transform: translateY(28px) scale(0.96);
}
.peek-leave-to {
  opacity: 0;
  transform: translateY(28px) scale(0.96);
}
</style>
