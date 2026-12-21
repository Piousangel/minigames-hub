'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { PlayZone, inPlayZone } from '@/components/game-shell/PlayZone'
import { useSlimeAudio } from '@/lib/sound/useSlimeAudio'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { simulate } from '@/lib/games/slime/engine'
import { ghostMark } from '@/lib/games/slime/ghost'
import { sendHit } from '@/lib/hit'
import { detectInAppBrowser, type InAppBrowser } from '@/lib/inAppBrowser'
import { HINT_STAR_CAP, attemptScore } from '@/lib/games/slime/daily'
import { renderTerrainLayer } from '@/lib/games/slime/terrainRender'
import { paintSkyStars, paintSkyTheme, paintSkyVeil, skyStarsAnimated, stageName, themeOf } from '@/lib/games/slime/theme'
import { backingSize, bgLayerKey, canvasDpr, createBoardLayer } from '@/lib/games/slime/canvasLayer'
import { KO, type SlimeText } from '@/lib/games/slime/strings'
import { bubbleY, failPointOf, failReason, guideView, hintCapsStars, shownHintLine, shownStars, titleCardSpot, type FailReason } from '@/lib/games/slime/guide'
import { drawBubble, drawFailMark, drawFlowerGoal, drawGoalGlow, drawIslandFloors, drawPoisonFlower, drawSky, drawStar, drawTerrain } from '@/lib/games/slime/draw'
import { Fx, starPath } from '@/lib/games/slime/fx'
import { collectStar, dueBursts, endRun, inkTick, newPress, newStarHud, onLine, pressedLine, settleFlights, slotCenter, stepPress, suckLook, topBubbleLayout, wallImpacts, type Impact, type InkTick, type Press, type StarHud } from '@/lib/games/slime/hud'
import { CREAM_RIBBON, JELLY_RIBBON, drawBead, drawFlights, drawInkStrip, drawMissedStar, drawRibbon, drawStarCounter, drawSwirl, drawTopBubble } from '@/lib/games/slime/hudDraw'
import { planForDay } from '@/lib/games/slime/plan'
import { todayLocal } from '@/lib/dailyDate'
import { capInk, dist, dropClose, playerLine, polyLength, segmentHitsSpawnBan } from '@/lib/games/slime/strokePipeline'
import { BOARD_H, BOARD_W, CONST, DEFAULT_PHYSICS, type Outcome, type Pt, type Stage } from '@/lib/games/slime/types'

type Phase = 'draw' | 'run' | 'done'
interface Rec {
  stage: string
  outcome: Outcome
  acorns: number
  ink: number
  pts: number[][]
  ms: number
}

const TRACE_MS = 50 // 트레이스 한 칸 = 6스텝 = 50ms
const START_VIS_MS = 220 // 놓은 뒤 말랑이가 움직이기까지(엔진 시뮬의 0.5초 대기는 그대로, 화면만 앞당김). 그 사이 웅크리는 예비 동작
const clampPt = (p: Pt): Pt => ({ x: Math.max(18, Math.min(BOARD_W - 18, p.x)), y: Math.max(26, Math.min(BOARD_H - 34, p.y)) })

export interface SlimeBoardProps {
  text?: SlimeText
  /** 측정 슬러그. 시험판은 'slime-proto', 정식은 'slime-slide'. */
  slug?: string
  /** 그날 판(#382 — `planForDay(day)`). 정식 게임은 일일 날짜의 판을 넘긴다. 없으면 오늘(현지) 판(시험판 — 마운트 뒤에 고른다, #456 ①). */
  plan?: Stage[]
  /** 일일처럼 한 스테이지만 플레이(스테이지 버튼·자동 다음 없음). */
  fixedStage?: number
  /** true면 더 그릴 수 없다(일일 시도 소진). */
  attemptsLocked?: boolean
  /** 한 번 재생이 끝날 때마다(도착·실패 모두) 호출. hint = 추천 길이 화면에 떠 있던 판인가. */
  onAttempt?: (a: { stageId: string; outcome: Outcome; stars: number; score: number; hint: boolean; line: number[][] }) => void
  /** 앞 스테이지에서 클리어한 내 선(좌표×2 정수). 흐리게 보여 주고 독꽃에 막히는 지점에 ✕를 찍는다(기억 장치). */
  memoryLine?: number[][] | null
  /** 플레이 기록 복사 버튼(시험판 전용). */
  devTools?: boolean
  /** 재생(애니메이션)이 끝났을 때. 시도 기록은 놓는 순간 이미 끝났으므로, 화면 전환 같은 후속 동작의 타이밍에만 쓴다. */
  onRunEnd?: () => void
  /** 이 스테이지에서 이미 연속으로 실패한 횟수(저장된 시도 기준). 새로고침해도 1회면 1차 힌트, 2회 이상이면 추천 길이 바로 보인다. */
  initialFailStreak?: number
  /** 저장된 마지막 실패 선(좌표×2 정수). 새로고침 뒤에도 1차 힌트의 실패 지점 ✕를 다시 찍는다. */
  lastFailLine?: number[][] | null
  /**
   * 판 위 크롬 압축(카드 760): 잉크 %·소리 버튼을 넣을 바깥 자리(정식 게임의 단계 막대 줄). 넘기면(null이어도) 보드 위 자기 줄을 그리지 않고,
   * 자리가 생기면 그곳에 그린다. 안 넘기면(시험판) 예전처럼 보드 위에 자기 줄을 둔다. 잉크 막대는 어느 쪽이든 판 윗변 안쪽 띠로 그린다.
   */
  hudSlot?: HTMLElement | null
  /** 연습: 별 3개 못 받고 착지하면 Redraw 자리에 'Redraw for 3★' 칩(일일은 깬 단계를 다시 못 해 뜨지 않는다). */
  chaseStars?: boolean
  /** 일일 단계 클리어 시 판 안쪽 하단에 띄울 오늘 누적 합계 칩(표시 전용, 카드 760). */
  todayChip?: string | null
}

/**
 * 그리기 → 시뮬 재생 → 결과. 시험판(/tools/slime-proto)과 정식 게임이 같이 쓴다.
 * 정식은 그날 판(`plan`)을 넘긴다. 시험판(plan 없음)은 정적 내보내기라 서버 렌더 HTML이 빌드한 날 구워지므로, 서버 렌더에서는 자리만 두고
 * 마운트 뒤에 오늘(현지) 판을 고른다(#456 ① — 빌드일 ≠ 방문일 하이드레이션 어긋남 방지, GameSlimeSlide의 day=null과 같은 방식).
 */
export function SlimeProto(props: SlimeBoardProps = {}) {
  return props.plan ? <SlimeBoard {...props} plan={props.plan} /> : <SlimeProtoToday {...props} />
}

function SlimeProtoToday(props: SlimeBoardProps) {
  const [plan, setPlan] = useState<Stage[] | null>(null)
  useEffect(() => {
    setPlan(planForDay(todayLocal()))
  }, [])
  if (!plan) return <div className="mx-auto h-[560px] w-full max-w-[480px]" aria-busy="true" />
  return <SlimeBoard {...props} plan={plan} />
}

function SlimeBoard({ text: tx = KO, slug = 'slime-proto', plan, fixedStage, attemptsLocked = false, onAttempt, devTools = true, onRunEnd, initialFailStreak = 0, memoryLine = null, lastFailLine = null, hudSlot, chaseStars = false, todayChip = null }: SlimeBoardProps & { plan: Stage[] }) {
  const SLUG = slug
  const onRunEndRef = useRef(onRunEnd)
  useEffect(() => {
    onRunEndRef.current = onRunEnd
  }, [onRunEnd])
  const onAttemptRef = useRef(onAttempt) // 콜백이 바뀌어도 렌더 루프(rAF)를 다시 만들지 않는다
  useEffect(() => {
    onAttemptRef.current = onAttempt
  }, [onAttempt])
  const [si, setSi] = useState(fixedStage ?? 0)
  const stage = plan[si]
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [w, setW] = useState(360)
  const [phase, setPhaseState] = useState<Phase>('draw')
  // 포인터 핸들러는 같은 제스처 안에서 바뀐 단계를 바로 봐야 한다(실패 뒤 판 터치 → 초기화 → 곧바로 그리기, #318). 렌더 루프는 state를 쓴다
  const phaseNow = useRef<Phase>('draw')
  const setPhase = useCallback((p: Phase) => {
    phaseNow.current = p
    setPhaseState(p)
  }, [])
  const [msg, setMsg] = useState('')
  const [copied, setCopied] = useState('')
  const [muted, setMuted] = useState(false)
  const [inApp, setInApp] = useState<InAppBrowser | null>(null) // 인앱 브라우저(카톡·인스타 등)면 안내 문구
  const [card, setCard] = useState(false) // 스테이지 진입 타이틀 카드(0.9초)
  const [banNotice, setBanNotice] = useState(false) // 시작 금지 원 거절 판 위 안내(카드 547)
  const banTimer = useRef<number | null>(null)
  const banRejectedInStroke = useRef(false)
  const clearBanNotice = useCallback(() => {
    if (banTimer.current !== null) {
      window.clearTimeout(banTimer.current)
      banTimer.current = null
    }
    setBanNotice(false)
  }, [])
  const showBanNotice = useCallback(() => {
    if (banTimer.current !== null) window.clearTimeout(banTimer.current)
    setBanNotice(true)
    banTimer.current = window.setTimeout(() => {
      banTimer.current = null
      setBanNotice(false)
    }, 2200)
  }, [])
  useEffect(() => () => {
    if (banTimer.current !== null) window.clearTimeout(banTimer.current)
  }, [])
  const { unlock, play, warm } = useSlimeAudio(muted)
  // 첫 누름의 unlock이 AudioContext를 만들며 그 프레임을 멈췄다(보통 CPU 75~92ms, 카드 760). 판을 여는 동안 쉬는 틈에 미리 만들고, 누를 때 unlock이 깨운다
  useIdleWarm(warm, !muted)
  const gotAcorns = useRef<Set<number>>(new Set())
  const lockScroll = useCallback((on: boolean) => {
    const root = document.documentElement
    root.style.overflow = on ? 'hidden' : ''
    root.style.overscrollBehavior = on ? 'none' : ''
  }, [])
  const raw = useRef<Pt[]>([])
  const line = useRef<Pt[] | null>(null)
  const ghost = useRef<Pt[] | null>(null)
  const trace = useRef<Pt[]>([])
  const runStart = useRef(0)
  const result = useRef<{ outcome: Outcome; acorns: number } | null>(null)
  const recs = useRef<Rec[]>([])
  const activePointer = useRef<number | null>(null) // 멀티터치: 처음 누른 손가락 하나만 선을 긋는다
  const downAt = useRef(0)
  const finished = useRef(false) // 한 번의 재생에서 결과 기록이 두 번 쌓이지 않게(rAF가 effect 정리 전에 또 돌 수 있다)
  const [, force] = useState(0)
  const img = useRef<HTMLImageElement | null>(null)
  const imgHappy = useRef<HTMLImageElement | null>(null)
  const imgDizzy = useRef<HTMLImageElement | null>(null)
  const imgBg = useRef<HTMLImageElement | null>(null)
  const imgIsland = useRef<HTMLImageElement | null>(null)
  const imgFlower = useRef<HTMLImageElement | null>(null)
  const terrainLayer = useRef<{ key: string; cv: HTMLCanvasElement | null } | null>(null)
  const bgLayer = useRef<{ key: string; cv: HTMLCanvasElement | null } | null>(null) // 하늘(+정적이면 별·지형까지) 오프스크린 캐시
  const imgStar = useRef<HTMLImageElement | null>(null)
  const fx = useRef(new Fx())
  const lastT = useRef(0)
  const popAt = useRef<Map<number, number>>(new Map())
  const celebrateAt = useRef(0)
  const failAt = useRef(0)
  const shakeUntil = useRef(0)
  const flashUntil = useRef(0)
  const vel = useRef<Pt>({ x: 0, y: 0 })
  const prevSpeed = useRef(0)
  const squash = useRef(0)
  const squashDir = useRef(Math.PI / 2) // 찌그러지는 방향(부딪힌 진행 방향, 기본 = 위에서 아래)
  const prevAng = useRef(Math.PI / 2)
  // 카드 760: 별 목표 카운터·선 눌림·그리기 틱·벽 충돌(화면 전용, hud.ts)
  const hud = useRef<StarHud>(newStarHud())
  const press = useRef<Press>(newPress())
  const inkTickS = useRef<InkTick>({ len: 0, at: 0 })
  const impacts = useRef<Impact[]>([])
  const impactsFired = useRef(0)
  const ringFlash = useRef(0)
  const failStreak = useRef(initialFailStreak) // 현재 스테이지에서 연속 실패 수(1회 = 1차 힌트, 2회 이상 = 전체 추천 길, guide.ts)
  const memory = useRef<{ pts: Pt[]; x: Pt | null } | null>(null)
  // 1차 힌트의 ✕: 마지막 실패에서 말랑이가 멈춘 곳. 새로고침이면 저장된 실패 선을 다시 돌려 찾는다
  const failPt = useRef<Pt | null>(null)
  const failPtInit = useRef(false)
  if (!failPtInit.current) {
    failPtInit.current = true
    const st0 = plan[fixedStage ?? 0]
    if (initialFailStreak > 0 && lastFailLine && st0) failPt.current = failPointOf(st0, lastFailLine.map(([x, y]) => ({ x: x / 2, y: y / 2 })))
  }
  const landed = useRef<{ stars: number; total: number } | null>(null) // 판 안 성공 말풍선(착지 뒤)
  const failWhy = useRef<FailReason | null>(null) // 마지막 실패 이유(말풍선·상태줄 한 줄, #380)
  const redrawBtn = useRef<HTMLButtonElement>(null)
  const hintSeenSent = useRef(false) // 이번 연속 실패에서 전체 추천 길을 실제로 그렸다고 이미 보냈는가(sl_hint_seen_s*, #380)

  // 카카오톡 같은 인앱 브라우저는 touch-action을 무시해 그리는 중에 화면이 스크롤되거나 당겨진다 →
  // 그리기 구역의 touchstart/touchmove를 passive:false로 취소하고, 그리는 동안 페이지 스크롤을 잠근다(스크롤 띠는 구역 밖이라 영향 없음).
  useEffect(() => {
    const zone = wrap.current?.querySelector<HTMLElement>('[data-play-zone]')
    if (!zone) return
    const stop = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault()
    }
    zone.addEventListener('touchstart', stop, { passive: false })
    zone.addEventListener('touchmove', stop, { passive: false })
    return () => {
      zone.removeEventListener('touchstart', stop)
      zone.removeEventListener('touchmove', stop)
      lockScroll(false)
    }
  }, [lockScroll, w])
  useEffect(() => {
    sendHit(SLUG, 'sl_view')
    setInApp(detectInAppBrowser(navigator.userAgent))
    try {
      setMuted(localStorage.getItem('slime:muted') === '1')
    } catch {
      /* 저장소를 못 써도 소리는 켜진 채로 */
    }
  }, [SLUG])
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    // 한 화면 안에 보드+컨트롤이 들어오게 높이로도 제한(스크롤할 일을 줄여 그리다 스크롤하는 사고를 막는다). 위쪽 크롬(헤더·제목·잉크 막대) ≈ 200px, 아래 컨트롤 ≈ 130px
    const update = () => {
      // 폭을 최대한 채운다(오너: 화면이 꽉 안 참). 넓은 화면은 480px까지 키운다.
      // 높이 한도 = 창 높이 − 보드 윗변의 문서 위치(헤더·제목·탭·단계 점·잉크 줄, 실측) − 여백. 예전엔 위쪽을 250px로 어림해
      // 1366×768에서 보드 바닥이 첫 화면 밖으로 잘렸다(#338 지적). 폰 폭(<440)은 지금처럼 340px 아래로 줄이지 않는다(그리기 정밀도)
      const c = canvas.current
      const top = c ? c.getBoundingClientRect().top + window.scrollY : 250
      const floor = el.clientWidth >= 440 ? 300 : 340
      const byHeight = Math.max(floor, Math.floor(((window.innerHeight - top - 12) * BOARD_W) / BOARD_H))
      setW(Math.max(260, Math.min(480, Math.floor(el.clientWidth), byHeight)))
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    const load = (src: string) => {
      const im = new Image()
      im.src = src
      return im
    }
    img.current = load('/art/mallang-idle.webp')
    imgHappy.current = load('/art/mallang-happy.webp')
    imgDizzy.current = load('/art/mallang-dizzy.webp')
    // 뿅 착지 에셋 재사용(같은 세계관): 노을 하늘·풀 섬·꽃
    imgBg.current = load('/art/plop-bg.webp')
    imgIsland.current = load('/art/plop-island-wide.webp')
    imgFlower.current = load('/art/plop-flower.webp')
    imgStar.current = load('/art/star.webp')
    let hiddenAt = 0
    const onVis = () => {
      if (document.hidden) hiddenAt = performance.now()
      else if (hiddenAt) {
        runStart.current += performance.now() - hiddenAt // 숨은 동안 재생이 흐르지 않은 것처럼 이어 본다
        hiddenAt = 0
      }
    }
    document.addEventListener('visibilitychange', onVis)
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    fx.current.calm = mq?.matches ?? false
    const onMq = () => {
      fx.current.calm = mq?.matches ?? false
    }
    mq?.addEventListener?.('change', onMq)
    return () => {
      ro.disconnect()
      document.removeEventListener('visibilitychange', onVis)
      mq?.removeEventListener?.('change', onMq)
    }
  }, [])

  // Q1(#237, #260 일반화): 폰 첫 진입에서 꽃(도착점)이 화면 아래로 잘리면 최소한만 스크롤해 꽃 하단을 뷰포트 안으로 올린다(마운트당 1회).
  // 꽃 높이는 스테이지마다 다르므로(6단계는 턱 위) 고정 비율 대신 지금 스테이지의 nest.y + 꽃 반경으로 잰다. 보드 top은 실측
  const fitDone = useRef(false)
  useEffect(() => {
    if (fitDone.current) return
    const c = canvas.current
    if (!c) return
    fitDone.current = true
    const flowerBottom = Math.min(BOARD_H, stage.nest.y + CONST.NEST_R)
    requestAnimationFrame(() => {
      const r = c.getBoundingClientRect()
      const over = r.top + (r.height * flowerBottom) / BOARD_H + 12 - window.innerHeight
      if (over > 0) window.scrollBy({ top: Math.min(over, Math.max(0, r.top - 8)) })
    })
  }, [w, stage])

  // 기억 고스트: 앞 스테이지의 내 선과, 그 선이 이 스테이지에서 막히는 지점(✕ — 금지 구역·독꽃·추락 등, ghost.ts)
  useEffect(() => {
    if (!memoryLine || memoryLine.length < 2) {
      memory.current = null
      return
    }
    const pts = memoryLine.map(([x, y]) => ({ x: x / 2, y: y / 2 }))
    memory.current = { pts, x: ghostMark(stage, pts) }
  }, [memoryLine, stage])

  // 스테이지에 들어올 때 이름 카드를 잠깐 보여 준다(입력하면 바로 사라진다)
  useEffect(() => {
    setCard(true)
    const id = window.setTimeout(() => setCard(false), 900)
    return () => window.clearTimeout(id)
  }, [si])

  // 한 판의 연출 상태 초기화(reset·놓기에서 공통)
  const resetRunFx = useCallback(() => {
    gotAcorns.current = new Set()
    popAt.current = new Map()
    celebrateAt.current = 0
    failAt.current = 0
    fx.current.clear()
    vel.current = { x: 0, y: 0 }
    prevSpeed.current = 0
    squash.current = 0
    hud.current = newStarHud()
    press.current = newPress()
    impactsFired.current = 0
  }, [])

  const reset = useCallback((next?: number) => {
    if (next !== undefined) {
      setSi(next)
      ghost.current = null // 다른 스테이지로 가면 이전 스테이지의 선을 남기지 않는다
      failStreak.current = 0
      failPt.current = null
      hintSeenSent.current = false
    }
    activePointer.current = null
    raw.current = []
    line.current = null
    trace.current = []
    impacts.current = []
    result.current = null
    landed.current = null
    failWhy.current = null
    banRejectedInStroke.current = false
    clearBanNotice()
    resetRunFx()
    setPhase('draw')
    setMsg('')
  }, [clearBanNotice, resetRunFx, setPhase])

  // 렌더 루프
  useEffect(() => {
    let raf = 0
    const c = canvas.current
    if (!c) return
    const g = c.getContext('2d') // 컨텍스트는 캔버스마다 하나뿐이라 한 번만 얻는다(크기를 바꿔도 같은 객체, 상태만 초기화)
    if (!g) return
    const loop = (t: number) => {
      // dpr은 2배로 캡(백킹 스토어·변환 배율·오프스크린 레이어가 모두 같은 값). 창을 다른 모니터로 옮기면 다음 프레임에 맞춰진다
      const dpr = canvasDpr()
      const { bw, bh, k } = backingSize(w, dpr)
      if (c.width !== bw) c.width = bw
      if (c.height !== bh) c.height = bh
      paint(g, t, dpr, k)
      raf = requestAnimationFrame(loop)
    }
    const paint = (g: CanvasRenderingContext2D, t: number, dpr: number, k: number) => {
      const dt = Math.min(0.05, Math.max(0, (t - lastT.current) / 1000))
      lastT.current = t
      fx.current.update(dt)
      g.setTransform(k, 0, 0, k, 0, 0)
      // 부딪히면 화면이 살짝 흔들린다(움직임 줄이기 설정이면 생략)
      const shake = shakeUntil.current > t && !fx.current.calm ? ((shakeUntil.current - t) / 350) * 5 : 0
      if (shake > 0) g.translate((Math.random() - 0.5) * shake * 2, (Math.random() - 0.5) * shake * 2)
      // 지형 v2: 채워진 암석 덩어리를 오프스크린에 한 번 그려 두고 복사(막대기 금지, 오너 11-19). 만들 수 없으면 기존 방식으로 폴백
      const tkey = `${stage.id}:${w}:${dpr}`
      if (terrainLayer.current?.key !== tkey) terrainLayer.current = { key: tkey, cv: renderTerrainLayer(stage, w, dpr) }
      const layer = terrainLayer.current.cv
      // 정적 배경 캐시(§4-5): 하늘 에셋 + 시간대 색 막·해/달을 오프스크린에 한 번 그려 drawImage 1회로 복사.
      // 별이 반짝이지 않는 시간대(또는 움직임 줄이기)면 별·지형까지 같이 굽는다. 하늘 에셋이 아직 안 왔으면
      // 반짝이는 기본 배경을 프레임마다 그리고(폴백), 에셋이 도착하면 키(bgReady)가 바뀌어 캐시를 새로 만든다.
      const theme = themeOf(stage.id)
      const calm = fx.current.calm
      const bgImg = imgBg.current
      const bgReady = !!(bgImg?.complete && bgImg.naturalWidth)
      const starsLive = skyStarsAnimated(theme, calm)
      const withTerrain = !starsLive && !!layer
      let bg: HTMLCanvasElement | null = null
      if (bgReady) {
        const bkey = bgLayerKey({ stageId: stage.id, theme, w, dpr, bgReady, calm, withTerrain })
        if (bgLayer.current?.key !== bkey) {
          bgLayer.current = {
            key: bkey,
            cv: createBoardLayer(w, dpr, (lg) => {
              drawSky(lg, bgImg, 0, BOARD_W, BOARD_H)
              paintSkyVeil(lg, theme, BOARD_W, BOARD_H)
              if (!starsLive) paintSkyStars(lg, theme, BOARD_W, BOARD_H, 0, calm)
              if (withTerrain && layer) lg.drawImage(layer, 0, 0, BOARD_W, BOARD_H)
            }),
          }
        }
        bg = bgLayer.current.cv
      }
      if (bg) {
        g.drawImage(bg, 0, 0, BOARD_W, BOARD_H)
        if (starsLive) paintSkyStars(g, theme, BOARD_W, BOARD_H, t, calm)
      } else {
        drawSky(g, bgImg, t, BOARD_W, BOARD_H)
        paintSkyTheme(g, theme, BOARD_W, BOARD_H, t, calm)
      }
      g.lineCap = 'round'
      g.lineJoin = 'round'
      if (layer) {
        if (!(bg && withTerrain)) g.drawImage(layer, 0, 0, BOARD_W, BOARD_H)
        drawTerrain(g, stage.bouncy?.map((i) => stage.terrain[i]) ?? [], false, stage.bouncy?.map((_, k) => k) ?? [], t) // 튕기는 벽만 프레임마다(숨 쉬는 쿠션)
      } else {
        const islandsOk = drawIslandFloors(g, imgIsland.current, stage.terrain, stage.bouncy)
        drawTerrain(g, stage.terrain, islandsOk, stage.bouncy, t)
      }
      // 스폰 금지 링
      g.setLineDash([4, 6])
      const rf = ringFlash.current > t ? (ringFlash.current - t) / 400 : 0
      g.strokeStyle = rf > 0 ? `rgba(230,70,70,${0.5 + 0.5 * rf})` : 'rgba(91,58,30,0.45)'
      g.lineWidth = rf > 0 ? 4 : 2
      g.beginPath()
      g.arc(stage.spawn.x, stage.spawn.y, CONST.SPAWN_BAN_R, 0, Math.PI * 2)
      g.stroke()
      g.setLineDash([])
      // 꽃(목표, 도착하면 빛남)·밤송이·별
      const celebrate = celebrateAt.current ? Math.max(0, 1 - (t - celebrateAt.current) / 1600) : 0
      // 목표는 꽃 하나만(둥지 없음). 도착하면 꽃 주변이 빛난다
      drawGoalGlow(g, stage.nest, t, celebrate)
      drawFlowerGoal(g, imgFlower.current, stage.nest, t, celebrate)
      const alarm = failAt.current ? Math.max(0, 1 - (t - failAt.current) / 900) : 0
      stage.spikes.forEach((s, i) => drawPoisonFlower(g, imgFlower.current, s, t, i, result.current?.outcome === 'spiked' ? alarm : 0))
      const landedRun = phase === 'done' && result.current?.outcome === 'nest' && celebrateAt.current > 0
      stage.acorns.forEach((a, i) => {
        const pop = popAt.current.get(i)
        if (pop === undefined) {
          // 카드 760: 착지 뒤 못 먹은 별은 회색 점선 윤곽으로 남는다(무엇을 놓쳤는지 보인다)
          if (landedRun) {
            const grey = fx.current.calm ? 1 : Math.min(1, (t - celebrateAt.current) / 280)
            if (grey < 1) drawStar(g, imgStar.current, a, t, i, 1, 1 - grey)
            drawMissedStar(g, a, grey)
          } else drawStar(g, imgStar.current, a, t, i)
        } else {
          const q = (t - pop) / 380 // 먹으면 커지며 사라진다
          if (q < 1) drawStar(g, imgStar.current, a, t, i, 1 + 0.9 * q, 1 - q)
        }
      })
      // 안내(#319, guide.ts): 1단계 첫 화면 = 손짓 시연, 1번 실패 = ✕ + 추천 시작점 고리, 2번 연속 실패 = 전체 추천 길 점선
      // #380: 힌트(✕·시작점·추천 길)는 빈 판뿐 아니라 실패 결과 위와 선을 긋는 동안에도 그린다 — 실패 화면을 눌러 바로 다시 긋는 사람(#318)도
      // 별 상한을 받기 전에 추천 길을 본다. 시연 손짓·시작 말풍선은 빈 판에서만
      const blank = phase === 'draw' && !line.current && raw.current.length === 0
      const drawingNow = phase === 'draw' && !blank
      const failedShown = phase === 'done' && result.current !== null && result.current.outcome !== 'nest'
      const failAnim = failedShown && failAt.current > 0 && t - failAt.current < 2400 // 실패 ✕·말풍선 연출 중
      const triedHere = recs.current.some((r) => r.stage === stage.id) || failStreak.current > 0
      const guideOn = blank || ((drawingNow || failedShown) && failStreak.current > 0 && !attemptsLocked)
      const guideAll = guideOn ? guideView({ stageIndex: si, stage, tried: triedHere, failStreak: failStreak.current, failAt: failPt.current }) : null
      const guide = guideAll && !blank ? { ...guideAll, demo: null, failMark: failAnim ? null : guideAll.failMark, bubble: failAnim || guideAll.bubble === 'intro' ? null : guideAll.bubble } : guideAll
      if (guide?.path) {
        g.save()
        g.setLineDash([2, 12])
        drawLine(g, guide.path, 'rgba(255,243,220,0.95)', 6)
        g.restore()
        if (!hintSeenSent.current) {
          hintSeenSent.current = true
          sendHit(SLUG, `sl_hint_seen_s${si + 1}`) // 전체 추천 길이 실제로 화면에 그려졌다(sl_hint_s*는 failStreak 2를 센다 — 그대로 둔다)
        }
      }
      // 지난 시도(고스트)·내 선(분필: 은은한 빛 + 선명한 선)
      if (ghost.current && phase !== 'run') drawLine(g, ghost.current, 'rgba(91,58,30,0.28)', 5)
      const cur = line.current ?? (raw.current.length > 1 ? capInk(dropClose(raw.current), stage.ink) : null)
      if (cur) {
        // 카드 760: 젤리 리본(외곽선·몸통·그늘·광택). 6단계 젤리 선은 예전처럼 산호색 — '이 선은 튕긴다'가 보이게.
        // 재생 중엔 말랑이가 지나간 자리가 눌렸다 출렁인다 — 그림만 바꾼 복사본이고 충돌선(line.current)·시뮬은 그대로
        const pal = stage.bouncyLines ? JELLY_RIBBON : CREAM_RIBBON
        drawRibbon(g, line.current ? pressedLine(cur, press.current) : cur, pal)
        if (drawingNow && !line.current) drawBead(g, cur[cur.length - 1], t, fx.current.calm, pal) // 그리는 끝점 방울
      }
      // 기억 고스트: 아직 안 그어 본 스테이지에서만(앞에서 내가 쓴 길이 어디서 막히는지 보인다)
      const mem = memory.current
      if (mem && phase === 'draw' && raw.current.length === 0 && !line.current && !(recs.current.some((r) => r.stage === stage.id) || failStreak.current > 0)) {
        g.save()
        g.setLineDash([3, 9])
        drawLine(g, mem.pts, 'rgba(255,243,220,0.55)', 5)
        g.setLineDash([])
        if (mem.x) {
          g.font = '800 26px sans-serif'
          g.textAlign = 'center'
          g.textBaseline = 'middle'
          g.fillStyle = '#ff4b4b'
          g.strokeStyle = '#5b3a1e'
          g.lineWidth = 4
          // ✕ 지점(ghostMark: 궤적 끝·금지 구역 직전)은 보드 가장자리일 수 있어 글자가 잘리지 않게 13px 안쪽으로 당긴다
          const mx = Math.max(13, Math.min(BOARD_W - 13, mem.x.x))
          const my = Math.max(13, Math.min(BOARD_H - 13, mem.x.y - 34))
          g.strokeText('✕', mx, my)
          g.fillText('✕', mx, my)
        }
        g.restore()
      }
      if (guide?.failMark) drawFailMark(g, guide.failMark, 0.6)
      if (guide?.start) {
        // 추천 시작점: 숨 쉬는 고리 + 글자(전체 길은 그리지 않는다)
        const p = guide.start
        const pulse = fx.current.calm ? 0 : Math.sin(t / 260) * 3
        g.save()
        g.strokeStyle = '#5b3a1e'
        g.lineWidth = 7
        g.beginPath()
        g.arc(p.x, p.y, 15 + pulse, 0, Math.PI * 2)
        g.stroke()
        g.strokeStyle = '#ffe27a'
        g.lineWidth = 4
        g.stroke()
        g.font = '800 14px sans-serif'
        g.textAlign = 'left'
        g.textBaseline = 'middle'
        g.lineWidth = 4
        g.strokeStyle = '#5b3a1e'
        g.fillStyle = '#fff3dc'
        const lx = Math.min(BOARD_W - 60, p.x + 22)
        g.strokeText(tx.hintStartLabel, lx, p.y - 18)
        g.fillText(tx.hintStartLabel, lx, p.y - 18)
        g.restore()
      }
      if (guide?.demo && guide.demo.length > 1) {
        // 1단계 첫 화면 손짓 시연: 말랑이 바로 뒤·아래에서 눌러 짧게 긋는 제스처(정답 길이 아니다, guide.demoGesture)
        const dl = guide.demo
        const q = Math.min(1, (t % 3200) / 2400)
        const upto = Math.max(1, Math.floor(q * (dl.length - 1)))
        const hp = dl[upto]
        g.save()
        g.setLineDash([9, 9])
        g.strokeStyle = 'rgba(255,243,220,0.9)'
        g.lineWidth = 5
        g.beginPath()
        g.moveTo(dl[0].x, dl[0].y)
        for (let i = 1; i <= upto; i++) g.lineTo(dl[i].x, dl[i].y)
        g.stroke()
        g.setLineDash([])
        g.font = '30px sans-serif'
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.fillText('👆', hp.x + 6, hp.y + 14)
        g.restore()
      }
      const rd = phase === 'done' ? redrawBtn.current : null
      const rdLeft = rd ? (rd.offsetLeft * BOARD_W) / w - 6 : undefined // Redraw(판 오른쪽 위) 왼쪽 끝(보드 좌표)
      if (guide?.bubble) {
        const intro = tx.stageBubble[stage.id] ?? (stage.bouncyLines ? tx.jellyBubble : tx.startBubble)
        if (failedShown && rd) {
          // 실패 화면엔 오른쪽 위에 Redraw 버튼이 있다 → 말풍선을 버튼 왼쪽에 붙이고, 1차 힌트는 짧은 문구(#380)
          const text = guide.bubble === 'hint1' ? tx.hint1BubbleShort : tx.hintBubble
          topBubble(g, text, { right: rdLeft, center: false, wrap: true })
        } else if (guide.bubble === 'intro') topBubble(g, intro)
        else topBubble(g, guide.bubble === 'hint1' ? tx.hint1Bubble : tx.hintBubble, { wrap: true })
      }
      // 착지 성공: 판 안 위쪽 말풍선(판 아래 상태줄은 첫 화면 밖일 수 있다). 연습의 Redraw(별 3개 다시 도전) 칩과 겹치지 않게 그 왼쪽까지
      if (phase === 'done' && landed.current) topBubble(g, tx.landedBubble(landed.current.stars, landed.current.total), { right: rdLeft, wrap: true })
      // 말랑이
      let sp: Pt = stage.spawn
      let moving = false
      if (phase === 'run' || phase === 'done') {
        const tr = trace.current
        const el = Math.max(0, t - runStart.current - START_VIS_MS) / TRACE_MS
        if (tr.length) {
          const i = Math.min(tr.length - 1, Math.floor(el))
          const j = Math.min(tr.length - 1, i + 1)
          const f = Math.min(1, el - i)
          sp = phase === 'done' ? tr[tr.length - 1] : { x: tr[i].x + (tr[j].x - tr[i].x) * f, y: tr[i].y + (tr[j].y - tr[i].y) * f }
          if (phase === 'run' && j > i) {
            vel.current = { x: (tr[j].x - tr[i].x) / (TRACE_MS / 1000), y: (tr[j].y - tr[i].y) / (TRACE_MS / 1000) }
            moving = true
          }
          if (phase === 'run' && el >= tr.length - 1 && result.current) finish()
        }
      }
      const failedNow = phase === 'done' && result.current !== null && result.current.outcome !== 'nest'
      if (failedNow) {
        sp = clampPt(sp) // 보드 밖으로 떨어져도 어지러운 얼굴과 ✕가 보이게 가장자리에 남긴다
        if (failAt.current && t - failAt.current < 2400) {
          // 카드 760: 판 밖으로 떨어지면 가장자리에서 빨려 든 뒤에 ✕(움직임 줄이기면 바로 ✕). 끝나는 시각은 그대로 2.4초(failAnim과 같다)
          const markAge = result.current?.outcome === 'fell' ? suckLook(t - failAt.current, fx.current.calm).markAge : t - failAt.current
          if (markAge >= 0) drawFailMark(g, { x: sp.x, y: sp.y + 4 }, markAge / 1000)
          // 이유 + 다음 행동(#380). 폰에선 판 아래 상태줄이 첫 화면 밖이라 판 위에서 말한다
          const why = failWhy.current ?? 'fell'
          drawBubble(g, why === 'ink' && stage.bouncyLines ? tx.failBubbleJellyInk : tx.failBubble[why], Math.max(134, Math.min(BOARD_W - 134, sp.x)), Math.max(30, sp.y - 54), 260)
        }
      }
      if (phase === 'run') {
        stage.acorns.forEach((a, i) => {
          if (!gotAcorns.current.has(i) && dist(sp, a) < CONST.ACORN_R) {
            gotAcorns.current.add(i)
            popAt.current.set(i, t)
            play('acorn', gotAcorns.current.size)
            fx.current.sparks(a.x, a.y, 14, '#ffd86b', 150, 0.6)
            fx.current.ring(a.x, a.y, '#ffe9a0', 34, 0.45)
            fx.current.text(a.x + 24, a.y - 12, '+100', '#ffe27a', 20, 0.9) // 별이 카운터로 날아가는 길(위·왼쪽)을 비켜 오른쪽에
            const filledNow = collectStar(hud.current, a, t, fx.current.calm) // 카드 760: 판 위 카운터로 날아간다
            if (filledNow !== null) play('starFill', filledNow + 1) // 움직임 줄이기: 날지 않고 바로 찬다(소리는 그대로)
            if (typeof navigator !== 'undefined') navigator.vibrate?.(12)
          }
        })
        // 카드 760: 벽·기둥에 부딪힌 순간(엔진 궤적에서 미리 찾음) — 찌그러짐·먼지·낮은 쿵·짧은 흔들림
        const el = t - runStart.current
        while (impactsFired.current < impacts.current.length && impacts.current[impactsFired.current].ms <= el) {
          const im = impacts.current[impactsFired.current++]
          play('bump')
          fx.current.dust(im.p.x + im.dir.x * CONST.R, im.p.y + im.dir.y * CONST.R, 12, 'rgba(128,92,58,0.8)')
          squash.current = 1
          squashDir.current = Math.atan2(im.dir.y, im.dir.x)
          if (!fx.current.calm) shakeUntil.current = Math.max(shakeUntil.current, t + 150 + 150 * im.hard)
          if (typeof navigator !== 'undefined') navigator.vibrate?.(15)
        }
      }
      const speed = Math.sqrt(vel.current.x ** 2 + vel.current.y ** 2)
      if (moving && speed > 140 && !fx.current.calm) fx.current.trail(sp.x, sp.y + 4)
      if (prevSpeed.current - speed > 160) {
        squash.current = 1 // 부딪히거나 확 느려지면 찌그러진다(부딪히기 전 진행 방향으로)
        squashDir.current = prevAng.current
      }
      squash.current *= 0.86
      prevSpeed.current = moving ? speed : 0
      if (moving && speed > 30) prevAng.current = Math.atan2(vel.current.y, vel.current.x)
      drawSlime(g, sp, t, moving, speed)
      // 선 눌림(다음 프레임 선 그림에 쓰인다): 재생 중 말랑이가 선 위에 있으면 눌리고, 떠나면 출렁이며 돌아온다
      stepPress(press.current, phase === 'run' && moving && line.current && onLine(sp, line.current) ? sp : null, dt, fx.current.calm)
      fx.current.draw(g)
      // 카드 760: 카운터에 닿은 별(음이 오른다)·3/3 착지 때 칸이 차례로 터짐 → 판 위 HUD(잉크 띠·별 카운터·나는 별)
      const calmNow = fx.current.calm
      for (const k of settleFlights(hud.current, t)) {
        play('starFill', k + 1)
        const c = slotCenter(k)
        if (!calmNow) fx.current.ring(c.x, c.y, '#ffe27a', 18, 0.35)
      }
      for (const k of dueBursts(hud.current, t)) {
        play('perfect', k + 1)
        const c = slotCenter(k)
        if (!calmNow) {
          fx.current.sparks(c.x, c.y, 10, '#ffd86b', 120, 0.5)
          fx.current.ring(c.x, c.y, '#fff3dc', 26, 0.4)
        }
      }
      drawInkStrip(g, 1 - (cur ? polyLength(cur) : 0) / stage.ink)
      drawStarCounter(g, hud.current, t, calmNow, imgStar.current)
      drawFlights(g, hud.current, t, imgStar.current)
      if (flashUntil.current > t && !fx.current.calm) {
        g.fillStyle = `rgba(255,70,70,${0.28 * ((flashUntil.current - t) / 300)})`
        g.fillRect(0, 0, BOARD_W, BOARD_H)
      }
    }
    const drawSlime = (g: CanvasRenderingContext2D, p: Pt, t: number, moving: boolean, speed: number) => {
      const out = phase === 'done' ? result.current?.outcome : undefined
      const happy = out === 'nest'
      const dizzy = phase === 'done' && !happy
      const im = (happy ? imgHappy.current : dizzy ? imgDizzy.current : img.current) ?? img.current
      // 카드 760: 판 밖으로 떨어진 실패는 가장자리에서 작아지며 돌아 사라진다(빨려 듦, 움직임 줄이기면 그대로 남는다)
      const suck = dizzy && out === 'fell' && failAt.current && !fx.current.calm ? suckLook(t - failAt.current, false) : null
      if (suck?.gone) return
      if (suck) drawSwirl(g, p, 1 - suck.scale, suck.spin)
      let hop = 0
      let wob = 0
      if (happy && celebrateAt.current && !fx.current.calm) {
        const q = (t - celebrateAt.current) / 1000
        hop = Math.abs(Math.sin(q * 9)) * 16 * Math.exp(-q * 2.2) // 통통 튄다
      }
      if (dizzy && failAt.current) wob = Math.sin((t - failAt.current) / 90) * 0.2 * Math.max(0, 1 - (t - failAt.current) / 1500)
      // 도착하면 꽃 위로 살짝 올라앉는다(그림이 꽃을 다 가리지 않게)
      const perch = happy && celebrateAt.current ? Math.min(1, (t - celebrateAt.current) / 300) * 16 : 0
      g.save()
      g.translate(p.x, p.y - hop - perch)
      const calm = fx.current.calm
      // 놓은 직후 웅크렸다 튀어 나가는 예비 동작(디자이너 검수: 대기 0.5초가 길고 맥이 없다)
      if (phase === 'run' && !moving && !calm) {
        const c = Math.sin(Math.min(1, Math.max(0, (t - runStart.current) / START_VIS_MS)) * Math.PI)
        g.scale(1 + 0.14 * c, 1 - 0.24 * c)
      }
      const stretch = moving && !calm ? Math.min(0.32, speed / 2200) : 0
      if (moving && !calm && speed > 30) {
        const ang = Math.atan2(vel.current.y, vel.current.x)
        g.rotate(ang)
        g.scale(1 + stretch, 1 / (1 + stretch)) // 빠를수록 진행 방향으로 늘어난다
        g.rotate(-ang)
        g.rotate(Math.max(-0.4, Math.min(0.4, vel.current.x / 500))) // 굴러가듯 기울어진다
      }
      g.rotate(wob)
      if (suck) {
        g.rotate(suck.spin)
        g.scale(suck.scale, suck.scale)
      }
      // 찌그러짐: 부딪힌 방향으로 눌리고 옆으로 퍼진다(기본 = 위에서 아래). 움직임 줄이기면 없음
      const sq = calm ? 0 : squash.current
      if (sq > 0.01) {
        g.rotate(squashDir.current)
        g.scale(1 - sq * 0.28, 1 + sq * 0.24)
        g.rotate(-squashDir.current)
      }
      if (!moving && phase !== 'done') g.scale(1 + Math.sin(t / 380) * 0.025, 1 - Math.sin(t / 380) * 0.025) // 대기 중 숨쉬듯 말랑
      if (im?.complete && im.naturalWidth) g.drawImage(im, -22, -26, 44, 44)
      else {
        g.fillStyle = '#5fe0e8'
        g.beginPath()
        g.arc(0, 0, CONST.R, 0, Math.PI * 2)
        g.fill()
      }
      g.restore()
      if (dizzy && !suck && failAt.current && t - failAt.current < 1800) {
        // 어지러워서 머리 위에 별이 돈다
        g.fillStyle = '#ffe27a'
        for (let q = 0; q < 3; q++) {
          const a = t / 260 + (q * Math.PI * 2) / 3
          starPath(g, p.x + Math.cos(a) * 17, p.y - 26 + Math.sin(a) * 5, 4.2, a)
          g.fill()
        }
      }
    }
    /** 판 위쪽 말풍선(카드 760): 별 카운터와 같은 높이면 카운터 오른쪽으로 비켜 서고, 그 자리가 좁으면 두 줄(hud.topBubbleLayout). */
    const topBubble = (g: CanvasRenderingContext2D, text: string, o: { right?: number; center?: boolean; wrap?: boolean } = {}) => {
      g.save()
      g.font = '700 15px sans-serif'
      const b = topBubbleLayout(text, (q) => g.measureText(q).width, { cy: bubbleY(stage), ...o })
      g.restore()
      drawTopBubble(g, b)
    }
    const drawLine = (g: CanvasRenderingContext2D, pts: Pt[], col: string, wd: number) => {
      if (pts.length < 2) return
      g.strokeStyle = col
      g.lineWidth = wd
      g.beginPath()
      pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)))
      g.stroke()
    }
    const finish = () => {
      const r = result.current
      if (!r || phase !== 'run' || finished.current) return
      finished.current = true
      setPhase('done')
      play(r.outcome === 'nest' ? 'nest' : r.outcome === 'timeout' ? 'stalled' : r.outcome)
      const now = performance.now()
      const last = trace.current[trace.current.length - 1] ?? stage.spawn
      if (r.outcome === 'nest') {
        celebrateAt.current = now
        fx.current.confetti(stage.nest.x, stage.nest.y - 10, 48)
        fx.current.stars(stage.nest.x, stage.nest.y - 10, 10)
        fx.current.ring(stage.nest.x, stage.nest.y, '#ffd86b', 72, 0.75)
        // 힌트 시도는 별 상한(2)이라 'Perfect!'를 띄우지 않는다(#380: 판 위 별 표기 = 실제 상한)
        fx.current.text(stage.nest.x, stage.nest.y - 46, shownStars(r.acorns, hintCapsStars(failStreak.current), HINT_STAR_CAP) === 3 ? tx.perfect : tx.win, '#ffe27a', 24, 1.3)
        if (typeof navigator !== 'undefined') navigator.vibrate?.([20, 40, 30])
      } else {
        failAt.current = now
        const tx = Math.max(30, Math.min(BOARD_W - 30, last.x))
        const ty = Math.max(30, Math.min(BOARD_H - 40, last.y - 30))
        if (r.outcome === 'spiked') {
          shakeUntil.current = now + 350
          flashUntil.current = now + 300
          fx.current.sparks(last.x, last.y, 12, '#ff8a8a', 150, 0.5)
          if (typeof navigator !== 'undefined') navigator.vibrate?.(60)
        }
        void tx
        void ty
      }
      const ink = line.current ? polyLength(line.current) : 0
      recs.current.push({ stage: stage.id, outcome: r.outcome, acorns: r.acorns, ink: Math.round(ink), pts: (line.current ?? []).map((p) => [Math.round(p.x * 2), Math.round(p.y * 2)]), ms: Math.round(performance.now() - downAt.current) })
      const inkBonus = Math.round((100 * (stage.ink - ink)) / stage.ink)
      // 힌트가 보인 시도는 점수 계산에서 별 상한 2(점수는 attemptScore와 같게). 판 위 별 표기도 상한에 맞춘다(#380 — 예전엔
      // 판에 '3/3 stars · Perfect!', 아래 줄에 'capped at 2'가 같이 떠 서로 달랐다). 저장·제출하는 별 개수(onAttempt)는 그대로 실제 개수
      const capped = hintCapsStars(failStreak.current) // 전체 추천 길을 본 시도만(1차 힌트는 아님)
      const stars = shownStars(r.acorns, capped, HINT_STAR_CAP)
      endRun(hud.current, r.outcome === 'nest' ? 'land' : 'fail', now, stars) // 카드 760: 카운터 — 못 먹은 칸 회색·3/3 터짐·실패면 흐림
      const starPts = stars * 100
      failWhy.current = failReason(stage, r.outcome, trace.current, line.current ?? [])
      const why = failWhy.current
      setMsg(r.outcome === 'nest' ? tx.scoreLine(stars, starPts, inkBonus, starPts + inkBonus) + (capped ? tx.hintCap(HINT_STAR_CAP) : '') : why === 'ink' && stage.bouncyLines ? tx.failLineJellyInk : tx.failLine[why ?? 'fell'])
      sendHit(SLUG, r.outcome === 'nest' ? `sl_win_s${si + 1}` : `sl_f_${r.outcome}_s${si + 1}`)
      if (r.outcome === 'nest') {
        landed.current = { stars, total: starPts + inkBonus }
        failStreak.current = 0
        failPt.current = null
        hintSeenSent.current = false
      } else {
        failPt.current = clampPt(last)
        failStreak.current += 1
        if (failStreak.current === 1 && shownHintLine(stage)) sendHit(SLUG, `sl_hint1_s${si + 1}`)
        if (failStreak.current === 2 && shownHintLine(stage)) sendHit(SLUG, `sl_hint_s${si + 1}`)
      }
      force((n) => n + 1)
      onRunEndRef.current?.()
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [w, stage, phase, play, si, tx, SLUG, setPhase, attemptsLocked])

  const pt = (e: React.PointerEvent): Pt => {
    const r = canvas.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * BOARD_W, y: ((e.clientY - r.top) / r.height) * BOARD_H }
  }
  const onDown = (e: React.PointerEvent) => {
    if (attemptsLocked || !inPlayZone(e) || activePointer.current !== null) return
    // 실패 결과가 떠 있으면 판을 누르는 것 자체가 '다시 그리기'다: Redraw와 같은 초기화 후 같은 제스처로 새 선을 시작한다(#318).
    // 도착(nest)한 판은 그대로 둔다(축하·다음 단계 이동을 손이 스쳐 지우지 않게 — 점수를 올리려면 Redraw 버튼)
    if (phaseNow.current === 'done' && result.current && result.current.outcome !== 'nest') {
      sendHit(SLUG, 'sl_retry_touch')
      reset()
    }
    if (phaseNow.current !== 'draw') return
    const p = pt(e)
    if (dist(p, stage.spawn) < CONST.SPAWN_BAN_R) {
      ringFlash.current = performance.now() + 400
      setCard(false)
      setMsg(tx.banNear)
      showBanNotice()
      sendHit(SLUG, 'sl_reject_ban')
      play('invalid')
      return
    }
    banRejectedInStroke.current = false
    clearBanNotice()
    setCard(false)
    unlock()
    play('draw')
    lockScroll(true)
    e.currentTarget.setPointerCapture(e.pointerId)
    raw.current = [p]
    line.current = null
    inkTickS.current = { len: 0, at: 0 }
    activePointer.current = e.pointerId
    downAt.current = performance.now()
    sendHit(SLUG, 'sl_draw_start')
    setMsg('')
  }
  const onMove = (e: React.PointerEvent) => {
    if (phaseNow.current !== 'draw' || !raw.current.length || e.pointerId !== activePointer.current) return
    const p = pt(e)
    // 스폰 금지 반경: 점이 안이거나 직전 점과의 선분이 원을 지나가도 못 긋는다(빠른 선이 점 사이를 건너뛰는 경우 포함)
    const prev = raw.current[raw.current.length - 1]
    if (segmentHitsSpawnBan(prev, p, stage.spawn)) {
      ringFlash.current = performance.now() + 400
      setMsg(tx.banNear)
      showBanNotice()
      if (!banRejectedInStroke.current) {
        banRejectedInStroke.current = true
        sendHit(SLUG, 'sl_reject_ban')
        play('invalid')
      }
      return
    }
    const used = polyLength(raw.current)
    if (used >= stage.ink) return // 잉크 한도에서 멈춤
    raw.current.push(p)
    // 카드 760: 선이 자랄수록 오르는 그리기 틱(쓴 잉크 비율 = 음 높이). 표시용 — 잉크 한도·선 모양은 그대로
    const q = inkTick(inkTickS.current, used + dist(prev, p), stage.ink, performance.now())
    if (q !== null) play('ink', q)
    force((n) => n + 1)
  }
  const onUp = (e: React.PointerEvent) => {
    if (e.pointerId !== activePointer.current) return // 다른 손가락을 뗀 것은 무시
    activePointer.current = null
    lockScroll(false)
    if (phaseNow.current !== 'draw' || !raw.current.length) return
    // 스크롤 제스처 판별: 빠르게(0.45초 안) 위로 길게 쓸어올린 거의 수직 동작은 선이 아니라 '아래로 스크롤'하려는 손짓이다.
    // 선을 그을 때는 보통 아래·옆으로 천천히 그으므로(위로 급하게 긋는 선은 거의 의도되지 않음) 시도로 세지 않고 안내만 한다.
    const r0 = raw.current[0]
    const r1 = raw.current[raw.current.length - 1]
    const dx = r1.x - r0.x
    const dy = r1.y - r0.y
    if (dy < -60 && Math.abs(dy) > 2 * Math.abs(dx) && performance.now() - downAt.current < 450) {
      raw.current = []
      sendHit(SLUG, 'sl_cancel_scroll')
      setMsg(tx.scrollNote)
      force((n) => n + 1)
      return
    }
    // 말랑이 바로 아래에서 시작한 선은 뒤쪽에 짧은 턱을 붙인다(#317). 시뮬·저장·서버 제출이 모두 이 선을 쓴다
    const l = playerLine(raw.current, stage)
    if (!l) {
      raw.current = []
      play('invalid')
      sendHit(SLUG, 'sl_cancel_short')
      if (!banRejectedInStroke.current) setMsg(tx.tooShort)
      return
    }
    clearBanNotice()
    line.current = l
    const tr: Pt[] = []
    const res = simulate(stage, [l], DEFAULT_PHYSICS, tr)
    trace.current = tr.length ? tr : [stage.spawn]
    impacts.current = wallImpacts(stage, trace.current, TRACE_MS, START_VIS_MS) // 카드 760: 벽에 부딪히는 순간(화면 연출 시각만)
    result.current = { outcome: res.outcome, acorns: res.acorns }
    // 시도는 놓는 순간 기록한다: 결과가 이미 확정이라, 재생 중 탭을 닫아도 시도·해금이 남는다(공짜 재시도 방지, PR-0)
    onAttemptRef.current?.({ stageId: stage.id, outcome: res.outcome, stars: res.acorns, score: attemptScore(res.outcome, res.acorns, polyLength(l), stage.ink, hintCapsStars(failStreak.current)), hint: hintCapsStars(failStreak.current), line: l.map((q) => [Math.round(q.x * 2), Math.round(q.y * 2)]) })
    runStart.current = performance.now()
    ghost.current = l
    finished.current = false
    resetRunFx()
    play('release')
    sendHit(SLUG, 'sl_run')
    setPhase('run')
  }
  const onCancel = (e: React.PointerEvent) => {
    if (e.pointerId !== activePointer.current) return
    activePointer.current = null
    sendHit(SLUG, 'sl_pointercancel')
    lockScroll(false)
    raw.current = [] // 취소는 취소(스크롤이 시작되면 브라우저가 보낸다)
    force((n) => n + 1)
  }

  const copy = async () => {
    sendHit(SLUG, 'sl_copy')
    const payload = JSON.stringify({ v: 1, canvasW: w, dpr: window.devicePixelRatio, touch: navigator.maxTouchPoints, vp: [window.innerWidth, window.innerHeight], recs: recs.current })
    try {
      await navigator.clipboard.writeText(payload)
      setCopied(tx.copied(recs.current.length))
    } catch {
      setCopied(tx.copyFail)
    }
  }

  const used = line.current ? polyLength(line.current) : polyLength(capInk(dropClose(raw.current), stage.ink))
  const left = Math.max(0, Math.round(100 * (1 - used / stage.ink)))
  const success = phase === 'done' && result.current?.outcome === 'nest'
  const cardSpot = titleCardSpot(stage)
  // 잉크 %·소리 버튼: 보드 위 자기 줄(시험판) 또는 바깥 자리(정식 게임의 단계 막대 줄)에 둔다. 잉크 막대는 판 윗변 안쪽 띠(렌더 루프)
  const inkAndMute = (
    <>
      <span className="whitespace-nowrap" data-testid="slime-ink">{tx.ink(left)}</span>
      <button
        type="button"
        aria-label={muted ? tx.soundOn : tx.soundOff}
        aria-pressed={muted}
        // 보이는 크기는 작게(줄 높이 32px 안) 두고 투명 ::before(테두리 밖 8px)로 터치 영역만 48×44 이상으로 넓힌다(보드를 밀어내지 않게)
        className="relative z-10 rounded-lg border border-white/15 px-2 py-0.5 text-sm leading-6 before:absolute before:-inset-[8px] before:content-['']"
        onClick={() => {
          const m = !muted
          setMuted(m)
          try {
            localStorage.setItem('slime:muted', m ? '1' : '0')
          } catch {
            /* 무시 */
          }
          if (!m) unlock()
        }}
      >
        {muted ? '🔇' : '🔊'}
      </button>
    </>
  )
  // 연습에서 별 3개 못 받고 착지: Redraw 자리에 'Redraw for 3★' 칩(카드 760)
  const chase = chaseStars && success && (landed.current?.stars ?? 3) < 3
  // 도착하면 축하를 보여 준 뒤 3.2초 후 자동으로 다음 스테이지(버튼으로 바로 넘길 수도 있다). 마지막 스테이지는 넘기지 않는다
  useEffect(() => {
    if (fixedStage !== undefined || !success || si + 1 >= plan.length) return
    const id = window.setTimeout(() => {
      sendHit(SLUG, 'sl_auto_next')
      reset(si + 1)
    }, 3200)
    return () => window.clearTimeout(id)
  }, [success, si, reset, fixedStage, SLUG, plan.length])
  return (
    <div ref={wrap} className="mx-auto w-full max-w-[480px]">
      {inApp && (
        <p role="note" className="mb-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-center text-xs text-fg-muted" data-testid="slime-kakao-note">
          {inApp === 'kakaotalk' ? tx.kakaoNote : tx.inAppNote}<b>{tx.kakaoBold}</b>{tx.kakaoTail}
        </p>
      )}
      {hudSlot === undefined ? (
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="flex items-center gap-1.5" role="group" aria-label={tx.stageGroup} hidden={fixedStage !== undefined}>
            {plan.map((st, i) => (
              <button
                key={st.id}
                type="button"
                aria-label={tx.stageLabel(i + 1)}
                aria-current={i === si ? 'true' : undefined}
                disabled={phase === 'run'}
                onClick={() => {
                  sendHit(SLUG, 'sl_pick_stage')
                  reset(i)
                }}
                className={`h-11 w-11 rounded-full border-2 text-sm font-bold ${i === si ? 'border-[#5b3a1e] bg-[#fff3dc] text-[#5b3a1e]' : 'border-white/20 text-fg-muted'}`}
              >
                {i + 1}
              </button>
            ))}
          </span>
          <span className="flex items-center gap-3 text-fg-muted">{inkAndMute}</span>
        </div>
      ) : hudSlot ? (
        // 정식 게임: 단계 막대 줄(GameSlimeSlide)에 잉크 %·소리 버튼을 넣는다 — 판 위 크롬 한 줄 압축(카드 760)
        createPortal(inkAndMute, hudSlot)
      ) : null}
      <div className="relative mx-auto" style={{ width: w, height: Math.round(w * (BOARD_H / BOARD_W)) }}>
        <canvas ref={canvas} style={{ width: w, height: Math.round(w * (BOARD_H / BOARD_W)), touchAction: 'pan-y' }} className="garden-frame block" role="img" aria-label={tx.canvasLabel} data-testid="slime-canvas" />
        {/* 그리기 구역: 가로 90%·세로 84%. 스크롤용 띠는 위·아래 8%·좌우 5%만 남긴다(오너 11-19: 띠가 넓어 선이 안 그려지는 곳이 많았음). 위로 빠르게 쓸어올리는 스크롤 손짓은 onUp 필터가 선으로 세지 않는다 */}
        {card && (
          // 자리는 guide.titleCardSpot: 말풍선·별·말랑이·꽃을 덮지 않는 곳(6단계에서 별·말풍선을 덮던 문제, #319)
          <div className="pointer-events-none absolute z-[5] flex -translate-x-1/2 flex-col items-center" style={{ top: `${(cardSpot.top / BOARD_H) * 100}%`, left: `${(cardSpot.cx / BOARD_W) * 100}%` }} aria-hidden="true" data-testid="slime-title-card">
            <span className="whitespace-nowrap rounded-full border-[3px] border-[#5b3a1e] bg-[#fff3dc] px-4 py-1 text-xs font-bold tracking-wide text-[#5b3a1e] shadow-[0_3px_0_#3a2410]">STAGE {si + 1}</span>
            <span className="mt-1 whitespace-nowrap rounded-2xl border-[3px] border-[#5b3a1e] bg-[#ffc933] px-5 py-1.5 text-xl font-extrabold text-[#5b3a1e] shadow-[0_4px_0_#3a2410]">{stageName(si, stage.id)}</span>
          </div>
        )}
        <PlayZone top={0.08} bottom={0.08} left={0.05} right={0.05} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel} data-testid="slime-zone" />
        {/* Redraw: 판 안 오른쪽 위 모서리(#318). 예전엔 판 아래 상태줄 밑이라 첫 실패 때 390×844·1366×768 모두 첫 화면 밖이었다 */}
        {phase === 'done' && !attemptsLocked && (
          <button
            type="button"
            className={`absolute right-2 top-2 z-10 flex min-h-11 min-w-11 items-center gap-1 rounded-full border-[3px] border-[#5b3a1e] px-3 text-sm font-bold text-[#5b3a1e] shadow-[0_3px_0_#3a2410] ${chase ? 'bg-[#ffc933]' : 'bg-[#fff3dc]'}`}
            onClick={() => {
              sendHit(SLUG, 'sl_retry')
              reset()
            }}
            data-testid="slime-redraw"
            ref={redrawBtn}
          >
            <span aria-hidden="true">↺</span>
            {chase ? tx.retryForStars : tx.retry}
          </button>
        )}
        {todayChip && success && !card && (
          <div
            data-testid="slime-today-chip"
            className="pointer-events-none absolute bottom-2.5 left-1/2 z-[6] max-w-[calc(100%-16px)] -translate-x-1/2 whitespace-nowrap rounded-full border-[2.5px] border-[#5b3a1e] bg-[#fff3dc]/95 px-3.5 py-1 text-[13px] font-bold leading-tight text-[#5b3a1e] shadow-[0_3px_0_#3a2410]"
          >
            {todayChip}
          </div>
        )}
        {banNotice && phase === 'draw' && (
          <div
            role="alert"
            data-testid="slime-ban-callout"
            className="pointer-events-none absolute bottom-3 left-1/2 z-[7] w-max max-w-[calc(100%-20px)] -translate-x-1/2 rounded-full border-[2.5px] border-[#5b3a1e] bg-[#ffe8e2]/95 px-3.5 py-1 text-center text-[13px] font-bold leading-tight text-[#6e1b12] shadow-[0_3px_0_#3a2410]"
          >
            {tx.banNear}
          </div>
        )}
      </div>
      <p role="status" aria-live="polite" className="mt-6 min-h-6 text-center text-sm font-semibold">{msg || (phase === 'draw' ? (tx.stageStatus[stage.id] ?? tx.startStatus) : phase === 'run' ? tx.running : '')}</p>
      <div className="mt-2 flex items-center justify-center gap-2 text-sm empty:hidden">
        {fixedStage === undefined && success && si + 1 < plan.length && <button type="button" className="min-h-11 rounded-lg bg-accent px-4 py-2 font-semibold text-black" onClick={() => {
            sendHit(SLUG, 'sl_next')
            reset(si + 1)
          }}>{tx.next}</button>}
        {fixedStage === undefined && success && si + 1 === plan.length && <span className="font-semibold">{tx.allClear}</span>}
      </div>
      {devTools && (
        <div className="mt-5 text-center text-xs text-fg-muted">
          <button type="button" className="min-h-11 rounded-lg border border-white/15 px-4 py-2" onClick={copy}>{tx.copy(recs.current.length)}</button>
          <p className="mt-1">{copied}</p>
        </div>
      )}
    </div>
  )
}
