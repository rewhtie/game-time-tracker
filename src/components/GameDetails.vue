<script setup lang="ts">
import type { Game } from '@/shared/types'
import { formatDateTime, formatDuration } from '@/shared/time'
import ConfirmButton from '@/components/ConfirmButton.vue'

defineProps<{
  game?: Game
  running?: boolean
}>()

const emit = defineEmits<{
  launch: [gameId: string]
  stop: [gameId: string]
  remove: [gameId: string]
  reveal: [gameId: string]
  setCover: [gameId: string]
  clearCover: [gameId: string]
}>()
</script>

<template>
  <section v-if="game" class="details">
    <header class="hero" :class="{ 'has-cover': !!game.coverDataUrl }">
      <!--
        Render the cover as a real <img> rather than injecting a data URL into
        background-image via a CSS variable. Inline-style url() with a long
        data URL is fragile (setProperty silently rejects malformed values,
        and Vue's :style serialization can mangle the value depending on the
        binding shape) — every cover bug we've seen traced back to that path.
        Keying by game.id forces a fresh <img> per game so we never see a
        stale src lingering across rapid selections.
      -->
      <img
        v-if="game.coverDataUrl"
        :key="game.id"
        class="hero-image"
        :src="game.coverDataUrl"
        :alt="`${game.name} 封面`"
        draggable="false"
      />
      <div v-else class="hero-image hero-fallback" aria-hidden="true"></div>
      <div class="hero-scrim" aria-hidden="true"></div>

      <button
        type="button"
        class="btn btn-secondary btn-sm hero-edit"
        :title="game.coverDataUrl ? '更换封面' : '设置封面'"
        @click="emit('setCover', game.id)"
      >
        <span>{{ game.coverDataUrl ? '更换封面' : '设置封面' }}</span>
      </button>

      <div class="hero-body">
        <div class="hero-icon">
          <img v-if="game.iconDataUrl" :src="game.iconDataUrl" alt="" />
          <div v-else class="fallback">🎮</div>
        </div>
        <div class="hero-text">
          <h1>
            {{ game.name }}
            <span v-if="running" class="badge">运行中</span>
          </h1>
          <p class="hero-path">{{ game.exePath }}</p>
          <div class="hero-meta">
            <span>总时长 <strong>{{ formatDuration(game.totalPlaySeconds) }}</strong></span>
            <span class="dot-sep">·</span>
            <span>启动 <strong>{{ game.launchCount }}</strong> 次</span>
            <span class="dot-sep">·</span>
            <span>最近 <strong>{{ formatDateTime(game.lastPlayedAt) }}</strong></span>
          </div>
        </div>
        <div class="hero-actions">
          <button
            v-if="running"
            type="button"
            class="btn btn-warning btn-lg"
            title="结束计时（不会强制关闭游戏进程）"
            @click="emit('stop', game.id)"
          >
            结束计时
          </button>
          <button v-else type="button" class="btn btn-primary btn-lg" @click="emit('launch', game.id)">
            启动游戏
          </button>
        </div>
      </div>
    </header>

    <div class="stats-grid">
      <article>
        <span>总时长</span>
        <strong>{{ formatDuration(game.totalPlaySeconds) }}</strong>
      </article>
      <article>
        <span>启动次数</span>
        <strong>{{ game.launchCount }}</strong>
      </article>
      <article>
        <span>最近游玩</span>
        <strong>{{ formatDateTime(game.lastPlayedAt) }}</strong>
      </article>
    </div>

    <div class="actions">
      <button type="button" class="btn btn-secondary btn-sm" @click="emit('reveal', game.id)">打开文件位置</button>
      <ConfirmButton
        v-if="game.coverDataUrl"
        label="移除封面"
        title="移除这张封面？"
        message="将清除该游戏的封面图，游戏数据不会受影响。"
        confirm-label="移除封面"
        trigger-class="btn-ghost"
        confirm-class="btn-warning"
        @confirm="emit('clearCover', game.id)"
      />
      <ConfirmButton
        label="删除游戏"
        title="删除这个游戏？"
        :message="`这会从游戏库中移除「${game.name}」并删除其历史游玩记录，操作不可恢复。`"
        confirm-label="删除游戏"
        trigger-class="btn-danger"
        @confirm="emit('remove', game.id)"
      />
    </div>
  </section>
</template>

<style scoped>
.details {
  display: grid;
  gap: 16px;
}

/* Steam-style "library hero": cover fills the card, content sits over a
   bottom gradient. A neutral fallback gradient keeps the layout consistent
   when the user hasn't picked an image yet. */
.hero {
  position: relative;
  overflow: hidden;
  border-radius: 22px;
  min-height: 260px;
  border: 1px solid rgba(255, 255, 255, 0.05);
  isolation: isolate;
}

.hero-image {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  z-index: 0;
  transition: transform 0.4s ease;
  user-select: none;
  pointer-events: none;
}

.hero-fallback {
  /* Used when no cover has been set — neutral diagonal gradient so the
     layout stays consistent against the dark page. */
  background: linear-gradient(135deg, #2a3550, #1a1f2e 60%, #14171f);
}

.hero:hover .hero-image {
  transform: scale(1.02);
}

/* Heavy gradient over the bottom so text reads against any cover art. */
.hero-scrim {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(180deg, rgba(16, 19, 26, 0) 35%, rgba(16, 19, 26, 0.72) 75%, rgba(16, 19, 26, 0.95) 100%),
    linear-gradient(90deg, rgba(16, 19, 26, 0.45), rgba(16, 19, 26, 0) 50%);
  z-index: 1;
}

.hero-edit {
  position: absolute;
  top: 14px;
  right: 14px;
  z-index: 3;
  /* Lift the button so it stays readable over bright covers. */
  backdrop-filter: blur(8px);
  background: rgba(20, 24, 33, 0.6);
  border-color: rgba(255, 255, 255, 0.12);
}

.hero-edit:hover {
  background: rgba(30, 36, 50, 0.8);
}

.hero-body {
  position: relative;
  z-index: 2;
  display: grid;
  grid-template-columns: auto 1fr auto;
  gap: 18px;
  align-items: end;
  padding: 24px 26px 22px;
  min-height: 260px;
}

.hero-icon img,
.hero-icon .fallback {
  width: 72px;
  height: 72px;
  border-radius: 16px;
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.45);
  background: rgba(255, 255, 255, 0.08);
}

.hero-icon .fallback {
  display: grid;
  place-items: center;
  font-size: 30px;
}

.hero-text {
  min-width: 0;
}

.hero-text h1 {
  margin: 0 0 8px;
  font-size: 30px;
  line-height: 1.15;
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.6);
}

.hero-path {
  margin: 0 0 10px;
  color: #cdd3e0;
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  opacity: 0.85;
}

.hero-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  color: #cdd3e0;
  font-size: 13px;
}

.hero-meta strong {
  color: #f6f7fb;
  margin-left: 2px;
}

.dot-sep {
  opacity: 0.4;
}

.hero-actions {
  display: flex;
  gap: 10px;
}

.badge {
  display: inline-block;
  margin-left: 12px;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(108, 220, 124, 0.22);
  color: #aef0b8;
  font-size: 13px;
  font-weight: 500;
  vertical-align: middle;
  text-shadow: none;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

article {
  padding: 18px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.04);
}

article span {
  display: block;
  margin-bottom: 10px;
  color: var(--text-muted);
  font-size: 13px;
}

article strong {
  font-size: 22px;
}

.actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

@media (max-width: 880px) {
  .hero-body {
    grid-template-columns: auto 1fr;
  }
  .hero-actions {
    grid-column: 1 / -1;
    justify-content: flex-start;
  }
}
</style>
