/**
 * Minimal echarts bundle. The full `echarts` import pulls in every chart
 * type (line, pie, sunburst, sankey, ...) plus map renderers — ~2 MB
 * gzipped. We only use vertical bar charts with axis tooltip, so register
 * exactly that and re-export `init`.
 */
import * as echarts from 'echarts/core'
import { BarChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'

echarts.use([BarChart, GridComponent, TooltipComponent, CanvasRenderer])

export const init = echarts.init
export type ECharts = echarts.ECharts
