import { computed, onMounted, onUnmounted, ref } from 'vue'
import type { AppSettings, Game, GameSession, Screenshot, StatsPoint, StatsRange } from '@/shared/types'

export type ViewMode = 'overview' | 'detail' | 'settings'

export function useGameTracker() {
  const games = ref<Game[]>([])
  const sessions = ref<GameSession[]>([])
  const stats = ref<StatsPoint[]>([])
  // Library-wide aggregates for the overview page. Kept separate from
  // `sessions`/`stats` (which are scoped to the currently-selected game)
  // so switching views doesn't refetch the other side's data.
  const allSessions = ref<GameSession[]>([])
  const overviewStats = ref<StatsPoint[]>([])
  const screenshots = ref<Screenshot[]>([])
  const settings = ref<AppSettings | null>(null)
  const selectedGameId = ref<string>()
  const statsRange = ref<StatsRange>('day')
  const overviewRange = ref<StatsRange>('day')
  const viewMode = ref<ViewMode>('overview')
  const errorMessage = ref('')
  const isLoading = ref(false)
  // Toast pulses driven by the screenshot hotkey. Renderer reads + clears it.
  const toast = ref<{ kind: 'info' | 'error'; text: string } | null>(null)
  // Latest captured screenshot. Drives the Steam-style flash + thumbnail
  // peek animation in App.vue. Set on every capture (same shot twice in a
  // row still re-triggers because we assign a new ref each time).
  const lastCapture = ref<Screenshot | null>(null)

  const selectedGame = computed(() => games.value.find((game) => game.id === selectedGameId.value) ?? games.value[0])

  // Derived from the sessions list of the currently-selected game. The main
  // process broadcasts session:changed when launching or when the poller
  // detects the exe is gone, so this stays in sync without polling here.
  const isSelectedGameRunning = computed(() =>
    sessions.value.some((session) => session.gameId === selectedGame.value?.id && session.status === 'running'),
  )

  async function loadAll() {
    isLoading.value = true
    errorMessage.value = ''
    try {
      games.value = await window.gameTracker.getGames()
      if (!selectedGameId.value && games.value.length > 0) {
        selectedGameId.value = games.value[0].id
      }
      await Promise.all([loadSelectedGameData(), loadOverviewData(), loadSettings()])
    } catch (error) {
      errorMessage.value = getErrorMessage(error)
    } finally {
      isLoading.value = false
    }
  }

  async function loadSelectedGameData() {
    const gameId = selectedGame.value?.id
    sessions.value = await window.gameTracker.getSessions(gameId)
    stats.value = await window.gameTracker.getStats({ range: statsRange.value, gameId })
    screenshots.value = gameId ? await window.gameTracker.getScreenshots(gameId) : []
  }

  async function loadOverviewData() {
    allSessions.value = await window.gameTracker.getSessions()
    overviewStats.value = await window.gameTracker.getStats({ range: overviewRange.value })
  }

  async function loadSettings() {
    settings.value = await window.gameTracker.getSettings()
  }

  async function updateSettings(partial: Partial<AppSettings>) {
    try {
      const result = await window.gameTracker.updateSettings(partial)
      settings.value = result.settings
      if (result.hotkeyRejected) {
        toast.value = { kind: 'error', text: '该按键已被其他程序占用，请换一个。' }
      } else if (result.requiresRestart) {
        toast.value = { kind: 'info', text: '设置已保存，重启后生效。' }
      }
    } catch (error) {
      errorMessage.value = getErrorMessage(error)
    }
  }

  async function removeScreenshot(id: string) {
    try {
      await window.gameTracker.removeScreenshot(id)
      // Refetch — cheaper than threading the change through reactive state.
      const gameId = selectedGame.value?.id
      if (gameId) {
        screenshots.value = await window.gameTracker.getScreenshots(gameId)
      }
    } catch (error) {
      errorMessage.value = getErrorMessage(error)
    }
  }

  async function addGameByPath(exePath: string) {
    errorMessage.value = ''
    try {
      const game = await window.gameTracker.addGameByPath(exePath)
      selectedGameId.value = game.id
      await loadAll()
    } catch (error) {
      errorMessage.value = getErrorMessage(error)
    }
  }

  async function selectAndAddGame() {
    errorMessage.value = ''
    try {
      const game = await window.gameTracker.selectAndAddGame()
      if (game) {
        selectedGameId.value = game.id
        await loadAll()
      }
    } catch (error) {
      errorMessage.value = getErrorMessage(error)
    }
  }

  async function launchGame(gameId: string) {
    errorMessage.value = ''
    try {
      await window.gameTracker.launchGame(gameId)
      await loadAll()
    } catch (error) {
      errorMessage.value = getErrorMessage(error)
    }
  }

  async function stopGame(gameId: string) {
    errorMessage.value = ''
    try {
      await window.gameTracker.stopGame(gameId)
      await loadAll()
    } catch (error) {
      errorMessage.value = getErrorMessage(error)
    }
  }

  async function removeGame(gameId: string) {
    errorMessage.value = ''
    try {
      await window.gameTracker.removeGame(gameId)
      if (selectedGameId.value === gameId) {
        selectedGameId.value = undefined
      }
      await loadAll()
    } catch (error) {
      errorMessage.value = getErrorMessage(error)
    }
  }

  async function revealGame(gameId: string) {
    errorMessage.value = ''
    try {
      await window.gameTracker.revealGameInExplorer(gameId)
    } catch (error) {
      errorMessage.value = getErrorMessage(error)
    }
  }

  async function setGameCover(gameId: string) {
    errorMessage.value = ''
    try {
      const result = await window.gameTracker.selectCoverForGame(gameId)
      if (result) {
        await loadAll()
      }
    } catch (error) {
      errorMessage.value = getErrorMessage(error)
    }
  }

  async function clearGameCover(gameId: string) {
    errorMessage.value = ''
    try {
      await window.gameTracker.clearGameCover(gameId)
      await loadAll()
    } catch (error) {
      errorMessage.value = getErrorMessage(error)
    }
  }

  function selectGame(gameId: string) {
    selectedGameId.value = gameId
    viewMode.value = 'detail'
    void loadSelectedGameData()
  }

  function setStatsRange(range: StatsRange) {
    statsRange.value = range
    void loadSelectedGameData()
  }

  function setOverviewRange(range: StatsRange) {
    overviewRange.value = range
    void loadOverviewData()
  }

  function setViewMode(mode: ViewMode) {
    viewMode.value = mode
  }

  let unsubscribeGames: (() => void) | undefined
  let unsubscribeSession: (() => void) | undefined
  let unsubscribeCaptured: (() => void) | undefined
  let unsubscribeShotEvent: (() => void) | undefined

  onMounted(() => {
    void loadAll()
    unsubscribeGames = window.gameTracker.onGamesChanged((nextGames) => {
      games.value = nextGames
    })
    unsubscribeSession = window.gameTracker.onSessionChanged(() => {
      void loadAll()
    })
    unsubscribeCaptured = window.gameTracker.onScreenshotCaptured((shot) => {
      // Drive the Steam-style flash + peek animation in App.vue. The toast
      // path is reserved for errors now that the peek itself confirms success.
      lastCapture.value = shot
      if (shot.gameId === selectedGame.value?.id) {
        void window.gameTracker.getScreenshots(shot.gameId).then((list) => {
          screenshots.value = list
        })
      }
    })
    unsubscribeShotEvent = window.gameTracker.onScreenshotEvent((kind, payload) => {
      if (kind === 'no-target') {
        toast.value = { kind: 'error', text: '没有正在运行的游戏，截图未保存。' }
      } else {
        toast.value = { kind: 'error', text: `截图失败：${payload ?? '未知错误'}` }
      }
    })
  })

  onUnmounted(() => {
    unsubscribeGames?.()
    unsubscribeSession?.()
    unsubscribeCaptured?.()
    unsubscribeShotEvent?.()
  })

  return {
    games,
    sessions,
    stats,
    allSessions,
    overviewStats,
    overviewRange,
    viewMode,
    selectedGame,
    selectedGameId,
    isSelectedGameRunning,
    statsRange,
    errorMessage,
    isLoading,
    screenshots,
    settings,
    toast,
    lastCapture,
    addGameByPath,
    selectAndAddGame,
    launchGame,
    stopGame,
    removeGame,
    revealGame,
    setGameCover,
    clearGameCover,
    selectGame,
    setStatsRange,
    setOverviewRange,
    setViewMode,
    updateSettings,
    removeScreenshot,
  }
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : '操作失败，请重试。'
}