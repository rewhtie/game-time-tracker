<script setup lang="ts">
import { init as echartsInit, type ECharts } from '@/charts'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { StatsPoint, StatsRange } from '@/shared/types'
import { formatDuration } from '@/shared/time'

const props = defineProps<{
  points: StatsPoint[]
  range: StatsRange
}>()

const emit = defineEmits<{
  changeRange: [range: StatsRange]
}>()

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
    grid: { left: 40, right: 20, top: 20, bottom: 40 },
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
      splitLine: { lineStyle: { color: 'rgba(255,255,255,0.08)' } },
    },
    series: [
      {
        type: 'bar',
        data: props.points.map((point) => point.totalSeconds),
        itemStyle: { color: '#6c8cff', borderRadius: [8, 8, 0, 0] },
      },
    ],
  })
}
</script>

<template>
  <section class="panel">
    <div class="header">
      <h2>统计</h2>
      <div class="btn-group">
        <button type="button" class="btn" :class="{ 'is-active': range === 'day' }" @click="emit('changeRange', 'day')">日</button>
        <button type="button" class="btn" :class="{ 'is-active': range === 'week' }" @click="emit('changeRange', 'week')">周</button>
        <button type="button" class="btn" :class="{ 'is-active': range === 'month' }" @click="emit('changeRange', 'month')">月</button>
      </div>
    </div>
    <div v-if="points.length > 0" ref="chartEl" class="chart"></div>
    <p v-else class="empty">暂无统计数据。</p>
  </section>
</template>

<style scoped>
.panel {
  padding: 22px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.04);
}

.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.header h2 {
  margin: 0;
  font-size: 17px;
}

.chart {
  height: 260px;
}

.empty {
  color: var(--text-muted);
}
</style>