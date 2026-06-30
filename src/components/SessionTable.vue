<script setup lang="ts">
import type { GameSession } from '@/shared/types'
import { formatDateTime, formatDuration } from '@/shared/time'

defineProps<{
  sessions: GameSession[]
}>()

function statusText(status: GameSession['status']) {
  if (status === 'running') return '正在游玩'
  if (status === 'interrupted') return '异常中断'
  return '已完成'
}
</script>

<template>
  <section class="panel">
    <h2>游玩记录</h2>
    <table v-if="sessions.length > 0">
      <thead>
        <tr>
          <th>开始时间</th>
          <th>结束时间</th>
          <th>时长</th>
          <th>状态</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="session in sessions" :key="session.id">
          <td>{{ formatDateTime(session.startedAt) }}</td>
          <td>{{ formatDateTime(session.endedAt) }}</td>
          <td>{{ formatDuration(session.durationSeconds ?? 0) }}</td>
          <td>
            <span class="status" :class="`status-${session.status}`">{{ statusText(session.status) }}</span>
          </td>
        </tr>
      </tbody>
    </table>
    <p v-else class="empty">暂无游玩记录。</p>
  </section>
</template>

<style scoped>
.panel {
  padding: 22px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.04);
}

h2 {
  margin: 0 0 14px;
  font-size: 17px;
}

table {
  width: 100%;
  border-collapse: collapse;
}

th,
td {
  padding: 11px 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  text-align: left;
  font-size: 13px;
}

tbody tr:last-child td {
  border-bottom: 0;
}

th,
.empty {
  color: var(--text-muted);
  font-weight: 500;
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.status {
  display: inline-block;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
}

.status-running {
  background: rgba(108, 220, 124, 0.16);
  color: #6cdc7c;
}

.status-finished {
  background: rgba(108, 140, 255, 0.16);
  color: #9bb1ff;
}

.status-interrupted {
  background: rgba(255, 110, 110, 0.16);
  color: #ffb4b4;
}
</style>