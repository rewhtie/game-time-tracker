<script setup lang="ts">
import type { Game } from '@/shared/types'
import { formatDateTime, formatDuration } from '@/shared/time'

defineProps<{
  games: Game[]
  selectedGameId?: string
  overviewActive?: boolean
  settingsActive?: boolean
}>()

const emit = defineEmits<{
  select: [gameId: string]
  launch: [gameId: string]
  add: []
  overview: []
  settings: []
}>()
</script>

<template>
  <aside class="game-list">
    <div class="header">
      <h2>游戏库</h2>
      <button type="button" class="btn btn-primary btn-sm" @click="emit('add')">添加游戏</button>
    </div>

    <button
      type="button"
      class="overview-card"
      :class="{ active: overviewActive }"
      @click="emit('overview')"
    >
      <div class="overview-icon">📊</div>
      <div class="overview-info">
        <strong>全部统计</strong>
        <span>查看所有游戏合计数据</span>
      </div>
    </button>

    <button
      type="button"
      class="overview-card"
      :class="{ active: settingsActive }"
      @click="emit('settings')"
    >
      <div class="overview-icon settings-icon">⚙️</div>
      <div class="overview-info">
        <strong>设置</strong>
        <span>开机自启 · 截图热键</span>
      </div>
    </button>

    <div class="divider">
      <span>{{ games.length }} 个游戏</span>
    </div>

    <button
      v-for="game in games"
      :key="game.id"
      type="button"
      class="game-card"
      :class="{ active: game.id === selectedGameId }"
      @click="emit('select', game.id)"
    >
      <img v-if="game.iconDataUrl" :src="game.iconDataUrl" alt="" />
      <div v-else class="fallback-icon">🎮</div>
      <div class="game-info">
        <strong>{{ game.name }}</strong>
        <span>{{ formatDuration(game.totalPlaySeconds) }} · 启动 {{ game.launchCount }} 次</span>
        <small>最近游玩：{{ formatDateTime(game.lastPlayedAt) }}</small>
      </div>
      <span
        class="btn btn-primary btn-sm launch"
        role="button"
        tabindex="0"
        @click.stop="emit('launch', game.id)"
        @keydown.enter.stop="emit('launch', game.id)"
      >启动</span>
    </button>
  </aside>
</template>

<style scoped>
.game-list {
  width: 340px;
  padding: 24px 20px;
  border-right: 1px solid rgba(255, 255, 255, 0.06);
  background: #151924;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.header h2 {
  margin: 0;
  font-size: 18px;
}

.overview-card {
  display: grid;
  grid-template-columns: 44px 1fr;
  gap: 12px;
  align-items: center;
  padding: 12px 14px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.04);
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.overview-card:hover {
  background: rgba(255, 255, 255, 0.07);
}

.overview-card.active {
  border-color: var(--accent);
  background: rgba(108, 140, 255, 0.16);
}

.overview-icon {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  background: rgba(108, 140, 255, 0.18);
  font-size: 22px;
}

.settings-icon {
  background: rgba(255, 255, 255, 0.1);
}

.overview-info {
  display: grid;
  gap: 3px;
}

.overview-info span {
  color: var(--text-muted);
  font-size: 12px;
}

.divider {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 4px 0;
  color: var(--text-muted);
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
}

.divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background: rgba(255, 255, 255, 0.06);
}

.game-card {
  width: 100%;
  display: grid;
  grid-template-columns: 48px 1fr auto;
  gap: 12px;
  align-items: center;
  padding: 12px;
  border: 1px solid transparent;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.04);
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease, transform 0.06s ease;
}

.game-card:hover {
  background: rgba(255, 255, 255, 0.07);
}

.game-card:active {
  transform: translateY(1px);
}

.game-card.active {
  border-color: var(--accent);
  background: rgba(108, 140, 255, 0.16);
}

img,
.fallback-icon {
  width: 48px;
  height: 48px;
  border-radius: 12px;
}

.fallback-icon {
  display: grid;
  place-items: center;
  background: rgba(255, 255, 255, 0.1);
  font-size: 22px;
}

.game-info {
  display: grid;
  gap: 3px;
  min-width: 0;
}

.game-info strong {
  font-size: 14px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.game-info span {
  color: var(--text-muted);
  font-size: 12px;
}

.game-info small {
  color: var(--text-muted);
  font-size: 11px;
}

.launch {
  cursor: pointer;
}
</style>
