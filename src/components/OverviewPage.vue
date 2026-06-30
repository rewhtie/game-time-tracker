<script setup lang="ts">
import { computed } from 'vue'
import { init as echartsInit, type ECharts } from '@/charts'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Game, GameSession, StatsPoint, StatsRange } from '@/shared/types'
import { formatDateTime, formatDuration } from '@/shared/time'

const props = defineProps<{
  games: Game[]
  sessions: GameSession[]
  points: StatsPoint[]
  range: StatsRange
}>()

const emit = defineEmits<{
  changeRange: [range: StatsRange]
  selectGame: [gameId: string]
}>()

const totalSeconds = computed(() => props.games.reduce((sum, game) => sum + game.totalPlaySeconds, 0))
const totalLaunches = computed(() => props.games.reduce((sum, game) => sum + game.launchCount, 0))
const finishedSessions = computed(() => props.sessions.filter((session) => session.status === 'finished').length)

// Snapshot of which games are running right now, so the overview can highlight them.
const runningIds = computed(
  () =>
    new Set(
      props.sessions.filter((session) => session.status === 'running').map((session) => session.gameId),
    ),
)

const ranked = computed(() =>
  [...props.games].sort((left, right) => right.totalPlaySeconds - left.totalPlaySeconds),
)

const chartEl = ref<HTMLDivElement>()
let chart: ECharts | undefined

onMounted(() => {
  if (chartEl.value) {
    chart = echartsInit(chartEl.value)
    renderChart()
  }
})

onBeforeUnmount(() => {
  chart?.dispose()
})

watch(() => props.points, renderChart, { deep: true })

function renderChart() {
  if (!chart) {
    return
  }
  chart.setOption({
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      formatter: (items: unknown) => {
        const item = Array.isArray(items) ? items[0] : undefined
        if (!item || typeof item !== 'object' || !('axisValue' in item) || !('data' in item)) {
          return ''
        }
        return `${String(item.axisValue)}<br/>${formatDuration(Number(item.data))}`
      },
    },
    grid: { left: 48, right: 24, top: 20, bottom: 40 },
    xAxis: {
      type: 'category',
      data: props.points.map((point) => point.label),
      axisLabel: { color: '#aab2c5' },
    },
    yAxis: {
      type: 'value',
      axisLabel: {
        color: '#aab2c5',
        formatter: (value: number) => `${Math.round(value / 3600)}h`,
      },
      splitLine: { lineStyle: { color: 'rgba(255,255,255,0.06)' } },
    },
    series: [
      {
        type: 'bar',
        data: props.points.map((point) => point.totalSeconds),
        itemStyle: { color: '#6c8cff', borderRadius: [10, 10, 0, 0] },
      },
    ],
  })
  chart.resize()
}
</script>

<template>
  <section class="overview">
    <header class="overview-header">
      <div>
        <h1>全部统计</h1>
        <p>所有已添加游戏的合计数据</p>
      </div>
      <div class="btn-group">
        <button type="button" class="btn" :class="{ 'is-active': range === 'day' }" @click="emit('changeRange', 'day')">日</button>
        <button type="button" class="btn" :class="{ 'is-active': range === 'week' }" @click="emit('changeRange', 'week')">周</button>
        <button type="button" class="btn" :class="{ 'is-active': range === 'month' }" @click="emit('changeRange', 'month')">月</button>
      </div>
    </header>

    <div class="kpis">
      <article>
        <span>总游玩时长</span>
        <strong>{{ formatDuration(totalSeconds) }}</strong>
      </article>
      <article>
        <span>游戏数</span>
        <strong>{{ games.length }}</strong>
      </article>
      <article>
        <span>累计启动</span>
        <strong>{{ totalLaunches }}</strong>
      </article>
      <article>
        <span>完成场次</span>
        <strong>{{ finishedSessions }}</strong>
      </article>
    </div>

    <section class="panel">
      <div class="panel-header">
        <h2>趋势</h2>
        <span class="hint">全部游戏合计 · 按{{ range === 'day' ? '日' : range === 'week' ? '周' : '月' }}聚合</span>
      </div>
      <div v-if="points.length > 0" ref="chartEl" class="chart"></div>
      <p v-else class="empty">暂无数据，启动游戏后会逐渐出现统计。</p>
    </section>

    <section class="panel">
      <div class="panel-header">
        <h2>游戏排行</h2>
        <span class="hint">按累计游玩时长</span>
      </div>
      <ol v-if="ranked.length > 0" class="rank">
        <li v-for="(game, index) in ranked" :key="game.id">
          <button type="button" class="rank-row" @click="emit('selectGame', game.id)">
            <span class="rank-index">{{ index + 1 }}</span>
            <img v-if="game.iconDataUrl" :src="game.iconDataUrl" alt="" />
            <div v-else class="fallback-icon">🎮</div>
            <div class="rank-info">
              <strong>
                {{ game.name }}
                <span v-if="runningIds.has(game.id)" class="dot" title="运行中"></span>
              </strong>
              <span>启动 {{ game.launchCount }} 次 · 最近：{{ formatDateTime(game.lastPlayedAt) }}</span>
            </div>
            <span class="rank-time">{{ formatDuration(game.totalPlaySeconds) }}</span>
          </button>
        </li>
      </ol>
      <p v-else class="empty">还没添加游戏。</p>
    </section>
  </section>
</template>

<style scoped>
.overview {
  display: grid;
  gap: 20px;
}

.overview-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
}

.overview-header h1 {
  margin: 0;
  font-size: 28px;
}

.overview-header p {
  margin: 6px 0 0;
  color: var(--text-muted);
}

.kpis {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

.kpis article {
  padding: 18px 20px;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.04);
}

.kpis span {
  display: block;
  margin-bottom: 8px;
  color: var(--text-muted);
  font-size: 13px;
}

.kpis strong {
  font-size: 22px;
}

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

.chart {
  height: 280px;
}

.empty {
  color: var(--text-muted);
  margin: 0;
  padding: 8px 0;
}

.rank {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: 6px;
}

.rank-row {
  display: grid;
  grid-template-columns: 28px 44px 1fr auto;
  align-items: center;
  gap: 14px;
  width: 100%;
  padding: 10px 12px;
  border: 0;
  border-radius: 14px;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition: background 0.15s ease;
}

.rank-row:hover {
  background: rgba(255, 255, 255, 0.05);
}

.rank-index {
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

img,
.fallback-icon {
  width: 44px;
  height: 44px;
  border-radius: 12px;
}

.fallback-icon {
  display: grid;
  place-items: center;
  background: rgba(255, 255, 255, 0.08);
}

.rank-info {
  display: grid;
  gap: 4px;
  min-width: 0;
}

.rank-info strong {
  font-size: 15px;
}

.rank-info span {
  color: var(--text-muted);
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rank-time {
  font-variant-numeric: tabular-nums;
  color: #f6f7fb;
  font-weight: 500;
}

.dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  margin-left: 6px;
  border-radius: 50%;
  background: #6cdc7c;
  box-shadow: 0 0 0 3px rgba(108, 220, 124, 0.18);
  vertical-align: middle;
}
</style>
