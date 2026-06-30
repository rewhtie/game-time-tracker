<script setup lang="ts">
import { watch } from 'vue'
import EmptyState from '@/components/EmptyState.vue'
import GameDetails from '@/components/GameDetails.vue'
import GameList from '@/components/GameList.vue'
import OverviewPage from '@/components/OverviewPage.vue'
import ScreenshotFlash from '@/components/ScreenshotFlash.vue'
import ScreenshotGallery from '@/components/ScreenshotGallery.vue'
import SessionTable from '@/components/SessionTable.vue'
import SettingsPage from '@/components/SettingsPage.vue'
import StatsChart from '@/components/StatsChart.vue'
import { useGameTracker } from '@/composables/useGameTracker'

const tracker = useGameTracker()

function onDrop(event: DragEvent) {
  event.preventDefault()
  const file = event.dataTransfer?.files?.[0]
  const filePath = (file as (File & { path?: string }) | undefined)?.path
  if (filePath) {
    void tracker.addGameByPath(filePath)
  }
}

// Auto-dismiss the toast after 3s. Clearing it triggers a CSS transition out.
watch(tracker.toast, (value) => {
  if (!value) return
  const handle = setTimeout(() => { tracker.toast.value = null }, 3000)
  return () => clearTimeout(handle)
})
</script>

<template>
  <ScreenshotFlash :trigger="tracker.lastCapture.value" />

  <EmptyState
    v-if="tracker.games.value.length === 0 && !tracker.isLoading.value"
    :error-message="tracker.errorMessage.value"
    @add-by-path="tracker.addGameByPath"
    @select-file="tracker.selectAndAddGame"
  />

  <main v-else class="app" @dragover.prevent @drop="onDrop">
    <GameList
      :games="tracker.games.value"
      :selected-game-id="tracker.viewMode.value === 'detail' ? tracker.selectedGameId.value : undefined"
      :overview-active="tracker.viewMode.value === 'overview'"
      :settings-active="tracker.viewMode.value === 'settings'"
      @overview="tracker.setViewMode('overview')"
      @settings="tracker.setViewMode('settings')"
      @select="tracker.selectGame"
      @launch="tracker.launchGame"
      @add="tracker.selectAndAddGame"
    />
    <section class="content">
      <p v-if="tracker.errorMessage.value" class="error">{{ tracker.errorMessage.value }}</p>

      <OverviewPage
        v-if="tracker.viewMode.value === 'overview'"
        :games="tracker.games.value"
        :sessions="tracker.allSessions.value"
        :points="tracker.overviewStats.value"
        :range="tracker.overviewRange.value"
        @change-range="tracker.setOverviewRange"
        @select-game="tracker.selectGame"
      />

      <SettingsPage
        v-else-if="tracker.viewMode.value === 'settings'"
        :settings="tracker.settings.value"
        @update-settings="tracker.updateSettings"
        @back="tracker.setViewMode('overview')"
      />

      <template v-else>
        <GameDetails
          :game="tracker.selectedGame.value"
          :running="tracker.isSelectedGameRunning.value"
          @launch="tracker.launchGame"
          @stop="tracker.stopGame"
          @remove="tracker.removeGame"
          @reveal="tracker.revealGame"
          @set-cover="tracker.setGameCover"
          @clear-cover="tracker.clearGameCover"
        />
        <ScreenshotGallery
          :screenshots="tracker.screenshots.value"
          @remove="tracker.removeScreenshot"
        />
        <StatsChart
          :points="tracker.stats.value"
          :range="tracker.statsRange.value"
          @change-range="tracker.setStatsRange"
        />
        <SessionTable :sessions="tracker.sessions.value" />
      </template>
    </section>

    <transition name="toast">
      <div
        v-if="tracker.toast.value"
        class="toast"
        :class="`toast-${tracker.toast.value.kind}`"
      >
        {{ tracker.toast.value.text }}
      </div>
    </transition>
  </main>
</template>

<style>
* {
  box-sizing: border-box;
}

body {
  margin: 0;
  background: #10131a;
  color: #f6f7fb;
  font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}

button,
input {
  font: inherit;
}
</style>

<style scoped>
.app {
  min-height: 100vh;
  display: flex;
  position: relative;
}

.content {
  flex: 1;
  display: grid;
  gap: 20px;
  padding: 32px;
  overflow-y: auto;
  align-content: start;
}

.error {
  padding: 12px 16px;
  border-radius: 12px;
  background: rgba(255, 80, 80, 0.14);
  color: #ffb4b4;
}

.toast {
  position: fixed;
  bottom: 24px;
  left: 50%;
  transform: translateX(-50%);
  padding: 12px 20px;
  border-radius: 14px;
  background: rgba(24, 28, 38, 0.96);
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: white;
  font-size: 13px;
  box-shadow: 0 14px 32px rgba(0, 0, 0, 0.45);
  z-index: 200;
}

.toast-error {
  border-color: rgba(255, 110, 110, 0.32);
  color: #ffd1d1;
}

.toast-enter-active,
.toast-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translate(-50%, 10px);
}
</style>