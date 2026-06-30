<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps<{
  /** Visible button label */
  label: string
  /** Title shown at the top of the confirm popover */
  title: string
  /** Body text below the title */
  message?: string
  /** Text for the confirm action; defaults to the label */
  confirmLabel?: string
  /** Text for the cancel action */
  cancelLabel?: string
  /** btn variant class for the trigger, e.g. 'btn-danger' */
  triggerClass?: string
  /** Variant for the confirm action inside the popover */
  confirmClass?: string
}>()

const emit = defineEmits<{
  confirm: []
}>()

const open = ref(false)
const triggerEl = ref<HTMLButtonElement>()
const popoverEl = ref<HTMLDivElement>()
const confirmLabelComputed = computed(() => props.confirmLabel ?? props.label)
const confirmVariant = computed(() => props.confirmClass ?? 'btn-danger')

function toggle() {
  open.value = !open.value
  if (open.value) {
    void nextTick(() => popoverEl.value?.querySelector<HTMLButtonElement>('.confirm')?.focus())
  }
}

function cancel() {
  open.value = false
  triggerEl.value?.focus()
}

function confirm() {
  open.value = false
  emit('confirm')
}

// Click-outside + Escape: close the popover without firing confirm. Listeners
// only attach while the popover is open so we don't pay for them otherwise.
function onDocumentPointerDown(event: PointerEvent) {
  const target = event.target as Node | null
  if (!target) return
  if (popoverEl.value?.contains(target)) return
  if (triggerEl.value?.contains(target)) return
  open.value = false
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) {
    event.stopPropagation()
    cancel()
  }
}

watch(open, (value) => {
  if (value) {
    document.addEventListener('pointerdown', onDocumentPointerDown, true)
    document.addEventListener('keydown', onKeydown, true)
  } else {
    document.removeEventListener('pointerdown', onDocumentPointerDown, true)
    document.removeEventListener('keydown', onKeydown, true)
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown, true)
  document.removeEventListener('keydown', onKeydown, true)
})
</script>

<template>
  <div class="confirm-button-wrap">
    <button
      ref="triggerEl"
      type="button"
      class="btn btn-sm"
      :class="[triggerClass, { 'is-open': open }]"
      :aria-expanded="open"
      aria-haspopup="dialog"
      @click="toggle"
    >
      {{ label }}
    </button>

    <transition name="pop">
      <div v-if="open" ref="popoverEl" class="popover" role="dialog" :aria-label="title">
        <div class="arrow" aria-hidden="true"></div>
        <div class="popover-body">
          <p class="popover-title">{{ title }}</p>
          <p v-if="message" class="popover-message">{{ message }}</p>
          <div class="popover-actions">
            <button type="button" class="btn btn-secondary btn-sm" @click="cancel">
              {{ cancelLabel ?? '取消' }}
            </button>
            <button type="button" class="btn btn-sm confirm" :class="confirmVariant" @click="confirm">
              {{ confirmLabelComputed }}
            </button>
          </div>
        </div>
      </div>
    </transition>
  </div>
</template>

<style scoped>
.confirm-button-wrap {
  position: relative;
  display: inline-block;
}

.popover {
  position: absolute;
  top: calc(100% + 10px);
  left: 50%;
  transform: translateX(-50%);
  min-width: 260px;
  max-width: 320px;
  padding: 14px 16px 12px;
  border-radius: 14px;
  background: #1d212c;
  border: 1px solid rgba(255, 255, 255, 0.08);
  box-shadow: 0 14px 32px rgba(0, 0, 0, 0.45);
  z-index: 50;
  color: #f6f7fb;
}

.arrow {
  position: absolute;
  top: -6px;
  left: 50%;
  width: 12px;
  height: 12px;
  transform: translateX(-50%) rotate(45deg);
  background: #1d212c;
  border-left: 1px solid rgba(255, 255, 255, 0.08);
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}

.popover-title {
  margin: 0 0 6px;
  font-size: 14px;
  font-weight: 500;
}

.popover-message {
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.5;
}

.popover-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

/* Soft enter/leave so it doesn't feel jarring. */
.pop-enter-active,
.pop-leave-active {
  transition: opacity 0.14s ease, transform 0.14s ease;
}

.pop-enter-from {
  opacity: 0;
  transform: translate(-50%, -4px);
}

.pop-leave-to {
  opacity: 0;
  transform: translate(-50%, -4px);
}
</style>
