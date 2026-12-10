// hold-bid G1 12-09 독립 혹평 A가 찾은 '한 친구 집중' 전략 측정(장난감 모형, 문서 12-4). 사용: node scripts/auction-g1-focus.mjs [--start YYYY-MM-DD]
// 판 시작 때 좋아하는 꽃잎 합이 가장 큰 친구 하나만 골라 그 봉투에 남은 시간을 꽃잎 비례로 쓰고 나머지는 쉰다(판 중 관찰 0). X = 마지막 그 친구 봉투 전 배율.
const M = await import('./auction-g1-model.mjs')
const { CONFIGS, makeDay, botBid, resolve, soleFirst, applyPay, mulberry32, hashSeed, dayStr } = M
const cfg = { ...CONFIGS.v4 }; applyPay(cfg)
function play(day, pol, rng) {
  let me = cfg.T, bt = [cfg.T, cfg.T, cfg.T], sc = [0,0,0,0,0], hist=[]
  for (let r = 0; r < cfg.R; r++) {
    const bb = [0,1,2].map(k => botBid(cfg, day, k, r, bt[k], sc))
    const b = Math.max(0, Math.min(me, Math.floor(pol({ r, me, bt, sc, day, rng, hist }))))
    const all = [b, ...bb]; sc = resolve(all, day.vals[r], sc, r === cfg.R-1).ns
    hist.push({r,bb}); me -= b; bt = bt.map((x,k)=>x-bb[k])
  }
  return soleFirst(sc)
}
const favSum = (day,k,from=0)=>day.vals.slice(from).reduce((a,v,i)=>a+(day.kinds[from+i]===k?v:0),0)
const pick=(day,how)=>{const sums=[0,1,2].map(k=>favSum(day,k)); const sc=[0,1,2].map(k=>how==='sum'?sums[k]:how==='lazy'?sums[k]/cfg.mult[k]:how==='lazyOnly'?-k:sums[k]-0.01*k); return sc.indexOf(Math.max(...sc))}
const tgt=(how,X=1)=>c=>{const k=pick(c.day,how); return c.day.kinds[c.r]===k ? Math.ceil(c.me*c.day.vals[c.r]/favSum(c.day,k,c.r)*(c.r===cfg.R-1||c.day.kinds.slice(c.r+1).indexOf(k)<0?1:X)) : 0}
const P = { tSum:tgt('sum'), tLazy:tgt('lazy'), tFriend0:tgt('lazyOnly'), tSumX12:tgt('sum',1.2), tLazyX12:tgt('lazy',1.2), tSumX08:tgt('sum',0.8) }
{
  for (const [n,p] of Object.entries(P)) { let w=0; for (let d=0; d<364; d++) w+=play(makeDay(cfg,d),p,mulberry32(hashSeed(n+d))); console.log(n, (100*w/364).toFixed(1)) }
}
