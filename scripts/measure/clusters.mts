// clusters 측정 블록 수치(#493). 실행: npx tsx scripts/measure/clusters.mts — 스냅숏 갱신은 pnpm measure:write clusters, 대조는 pnpm measure:check.
import { measureClusters } from '../../src/lib/measure/clusters'

console.log(JSON.stringify(measureClusters(), null, 1))
