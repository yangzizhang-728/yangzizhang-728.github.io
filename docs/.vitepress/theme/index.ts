import DefaultTheme from 'vitepress/theme'
import './style.css'

/* ============================================================
   背景动画层
   黑夜：矩阵雨（翡翠绿字符流）
   白天：网络安全指挥中心 —— 全球网络拓扑 / 数据包缓慢循环
   两者都刻意压慢，长时间观看不累眼，不闪
   ============================================================ */

type Mode = 'dark' | 'light'

function currentMode(): Mode {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/* ---------------- 矩阵雨 ---------------- */
const matrixState = {
  canvas: null as HTMLCanvasElement | null,
  ctx: null as CanvasRenderingContext2D | null,
  drops: [] as number[],
  columns: 0,
  fade: 'rgba(5, 5, 7, 0.10)',
  head: '#7dffd2',
  body: '#00d992',
}
const FONT_SIZE = 16

/* ---------------- 网络拓扑 ---------------- */
type Node = { x: number; y: number; vx: number; vy: number; r: number; fw: boolean }
type Edge = [number, number]
type Packet = { edge: number; t: number; speed: number }

type TopoTune = {
  maxNodes: number
  areaPerNode: number
  line: string
  node: string
  fw: string
  packet: string
  sweep: string
  sweepStep: number
  rings?: boolean
}

const TUNE_GLOBAL: TopoTune = {
  maxNodes: 54,
  areaPerNode: 32000,
  line: 'rgba(30, 95, 140, 0.12)',
  node: 'rgba(30, 95, 140, 0.32)',
  fw: 'rgba(30, 95, 140, 0.40)',
  packet: 'rgba(46, 120, 178, 0.50)',
  sweep: 'rgba(46, 120, 178, 0.045)',
  sweepStep: 0.0012,
}

const TUNE_HERO: TopoTune = {
  maxNodes: 46,
  areaPerNode: 16000,
  line: 'rgba(30, 95, 140, 0.17)',
  node: 'rgba(24, 78, 116, 0.45)',
  fw: 'rgba(24, 78, 116, 0.62)',
  packet: 'rgba(20, 96, 150, 0.72)',
  sweep: 'rgba(46, 120, 178, 0.07)',
  sweepStep: 0.0009,
  rings: true,
}

function makeTopology(canvas: HTMLCanvasElement, tune: TopoTune) {
  const ctx = canvas.getContext('2d')!
  let nodes: Node[] = []
  let edges: Edge[] = []
  let packets: Packet[] = []
  let sweep = 0

  function build(w: number, h: number) {
    const count = Math.round(Math.min(tune.maxNodes, Math.max(18, (w * h) / tune.areaPerNode)))
    nodes = []
    for (let i = 0; i < count; i++) {
      nodes.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.2,
        vy: (Math.random() - 0.5) * 0.2,
        r: 0.9 + Math.random() * 1.3,
        fw: Math.random() < 0.16,
      })
    }

    edges = []
    const seen = new Set<string>()
    const maxDist = Math.min(w, h) * 0.42 + 80
    for (let i = 0; i < nodes.length; i++) {
      const near = nodes
        .map((n, j) => ({ j, d: Math.hypot(n.x - nodes[i].x, n.y - nodes[i].y) }))
        .filter((p) => p.j !== i && p.d < maxDist)
        .sort((a, b) => a.d - b.d)
        .slice(0, 3)
      for (const { j } of near) {
        const key = i < j ? `${i}-${j}` : `${j}-${i}`
        if (seen.has(key)) continue
        seen.add(key)
        edges.push([i, j])
      }
    }

    packets = []
    const packetCount = Math.min(9, Math.max(3, Math.round(edges.length / 22)))
    for (let i = 0; i < packetCount; i++) {
      packets.push({
        edge: Math.floor(Math.random() * Math.max(1, edges.length)),
        t: Math.random(),
        speed: 0.0014 + Math.random() * 0.0016,
      })
    }
    sweep = 0
  }

  function resize(w: number, h: number) {
    canvas.width = w
    canvas.height = h
    build(w, h)
  }

  function draw() {
    const w = canvas.width
    const h = canvas.height
    if (!w || !h) return
    ctx.clearRect(0, 0, w, h)

    // 雷达同心圆 + 十字准星（只给首页大屏用，克制）
    if (tune.rings) {
      const cx = w * 0.5
      const cy = h * 0.5
      const base = Math.min(w, h)
      ctx.strokeStyle = 'rgba(30, 95, 140, 0.10)'
      ctx.lineWidth = 0.7
      for (const k of [0.20, 0.34, 0.48, 0.62]) {
        ctx.beginPath()
        ctx.arc(cx, cy, base * k, 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.strokeStyle = 'rgba(30, 95, 140, 0.07)'
      ctx.beginPath()
      ctx.moveTo(cx - base * 0.62, cy)
      ctx.lineTo(cx + base * 0.62, cy)
      ctx.moveTo(cx, cy - base * 0.62)
      ctx.lineTo(cx, cy + base * 0.62)
      ctx.stroke()
    }

    // 极慢旋转的扫描扇面（指挥中心雷达感，不闪）
    if (!reducedMotion()) {
      sweep += tune.sweepStep
      const radius = Math.max(w, h) * 0.95
      ctx.save()
      ctx.translate(w * 0.5, h * 0.46)
      ctx.rotate(sweep)
      const g = ctx.createLinearGradient(0, 0, radius, 0)
      g.addColorStop(0, tune.sweep)
      g.addColorStop(1, 'rgba(46, 120, 178, 0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.arc(0, 0, radius, -0.13, 0.13)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }

    // 链路
    ctx.lineWidth = 0.75
    ctx.strokeStyle = tune.line
    ctx.beginPath()
    for (const [a, b] of edges) {
      ctx.moveTo(nodes[a].x, nodes[a].y)
      ctx.lineTo(nodes[b].x, nodes[b].y)
    }
    ctx.stroke()

    // 节点缓慢漂移
    if (!reducedMotion()) {
      for (const n of nodes) {
        n.x += n.vx
        n.y += n.vy
        if (n.x < -24) n.x = w + 24
        if (n.x > w + 24) n.x = -24
        if (n.y < -24) n.y = h + 24
        if (n.y > h + 24) n.y = -24
      }
    }

    for (const n of nodes) {
      if (n.fw) {
        ctx.strokeStyle = tune.fw
        ctx.lineWidth = 0.9
        ctx.strokeRect(n.x - 2.4, n.y - 2.4, 4.8, 4.8)
      } else {
        ctx.fillStyle = tune.node
        ctx.beginPath()
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // 数据包沿链路缓慢循环
    if (!reducedMotion() && edges.length) {
      for (const p of packets) {
        const edge = edges[p.edge]
        if (!edge) continue
        p.t += p.speed
        if (p.t > 1) {
          p.t = 0
          p.edge = Math.floor(Math.random() * edges.length)
        }
        const [a, b] = edge
        const x = nodes[a].x + (nodes[b].x - nodes[a].x) * p.t
        const y = nodes[a].y + (nodes[b].y - nodes[a].y) * p.t
        ctx.fillStyle = tune.packet
        ctx.beginPath()
        ctx.arc(x, y, 1.5, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }

  return { resize, draw }
}

/* ---------------- 全局背景层 ---------------- */
const globalState = {
  canvas: null as HTMLCanvasElement | null,
  mode: 'dark' as Mode,
  topo: null as ReturnType<typeof makeTopology> | null,
}

/* ---------------- 首页 Hero 大屏层 ---------------- */
const heroState = {
  canvas: null as HTMLCanvasElement | null,
  topo: null as ReturnType<typeof makeTopology> | null,
}

function matrixResize() {
  const c = matrixState.canvas
  if (!c) return
  c.width = window.innerWidth
  c.height = window.innerHeight
  const columns = Math.floor(c.width / FONT_SIZE)
  matrixState.columns = columns
  matrixState.drops = []
  for (let i = 0; i < columns; i++) matrixState.drops[i] = Math.floor(Math.random() * -50)
}

function matrixDraw() {
  const { ctx, canvas, drops, columns } = matrixState
  if (!ctx || !canvas) return
  ctx.fillStyle = matrixState.fade
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.font = FONT_SIZE + 'px "JetBrains Mono", monospace'
  const chars =
    'アイウエオカキクケコサシスセソタチツテト0123456789ABCDEF<>/\\|{}[]=+*#$@&'.split('')
  for (let i = 0; i < columns; i++) {
    const char = chars[Math.floor(Math.random() * chars.length)]
    const head = Math.random() > 0.975
    ctx.fillStyle = head ? matrixState.head : matrixState.body
    ctx.fillText(char, i * FONT_SIZE, drops[i] * FONT_SIZE)
    if (drops[i] * FONT_SIZE > canvas.height && Math.random() > 0.975) drops[i] = 0
    drops[i]++
  }
}

function applyGlobalOpacity() {
  const c = globalState.canvas
  if (!c) return
  const dark = globalState.mode === 'dark'
  c.style.opacity = String(dark ? (isTopic() ? 0.07 : 0.14) : isTopic() ? 0.42 : 0.6)
}

function ensureHeroCanvas() {
  if (globalState.mode !== 'light' || !isHome()) {
    if (heroState.canvas) heroState.canvas.style.display = 'none'
    return
  }
  const hero = document.querySelector('.VPHomeHero') as HTMLElement | null
  if (!hero) return

  if (!heroState.canvas) {
    const canvas = document.createElement('canvas')
    canvas.className = 'hero-topology'
    hero.appendChild(canvas)
    heroState.canvas = canvas
    heroState.topo = makeTopology(canvas, TUNE_HERO)
  }
  heroState.canvas.style.display = 'block'
  const r = hero.getBoundingClientRect()
  if (r.width && heroState.topo) heroState.topo.resize(Math.round(r.width), Math.round(r.height))
}

function initBackdrop() {
  if (typeof window === 'undefined') return
  if (globalState.canvas) return

  const canvas = document.createElement('canvas')
  canvas.id = 'matrix-rain'
  Object.assign(canvas.style, {
    position: 'fixed',
    top: '0',
    left: '0',
    width: '100%',
    height: '100%',
    zIndex: '1',
    pointerEvents: 'none',
    opacity: '0.14',
  })
  document.body.appendChild(canvas)

  const ctx = canvas.getContext('2d')
  if (!ctx) return

  globalState.canvas = canvas
  matrixState.canvas = canvas
  matrixState.ctx = ctx
  globalState.mode = currentMode()
  globalState.topo = makeTopology(canvas, TUNE_GLOBAL)

  matrixResize()
  if (globalState.topo) globalState.topo.resize(canvas.width, canvas.height)
  applyGlobalOpacity()

  window.addEventListener('resize', () => {
    matrixResize()
    if (globalState.topo) globalState.topo.resize(canvas.width, canvas.height)
    ensureHeroCanvas()
  })

  // 主题切换：换渲染器、清屏
  new MutationObserver(() => {
    const next = currentMode()
    if (next === globalState.mode) return
    globalState.mode = next
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    applyGlobalOpacity()
    ensureHeroCanvas()
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })

  if (reducedMotion()) {
    if (globalState.mode === 'light' && globalState.topo) globalState.topo.draw()
    return
  }

  setInterval(() => {
    if (globalState.mode === 'dark') {
      matrixDraw()
    } else {
      globalState.topo?.draw()
      if (heroState.topo && heroState.canvas?.style.display !== 'none') heroState.topo.draw()
    }
  }, 55)
}

function isHome() {
  return (
    window.location.pathname === '/' ||
    window.location.pathname === '/index.html' ||
    window.location.pathname === ''
  )
}

// 专题页也开背景层，但更淡，不抢正文
function isTopic() {
  const p = window.location.pathname
  return ['/security-research', '/ai-agent', '/practical-notes'].some((t) => p.startsWith(t))
}

function toggleBackdrop(show: boolean) {
  const c = globalState.canvas
  if (!c) return
  c.style.display = show ? 'block' : 'none'
  if (show) applyGlobalOpacity()
}

// 背景音乐播放器（全局悬浮按钮）
function initMusicPlayer() {
  if (typeof window === 'undefined') return
  if (document.getElementById('bgm-player')) return

  const audio = document.createElement('audio')
  audio.id = 'bgm-audio'
  audio.src = '/crypto.mp3'
  audio.loop = true
  audio.preload = 'auto'

  const btn = document.createElement('button')
  btn.id = 'bgm-player'
  btn.className = 'bgm-player'
  btn.setAttribute('aria-label', '播放/暂停背景音乐')
  btn.setAttribute('title', '播放背景音乐 · Crypto')
  btn.innerHTML = '<span class="bgm-icon">♪</span>'

  let playing = false

  btn.addEventListener('click', () => {
    if (playing) {
      audio.pause()
      btn.classList.remove('is-playing')
      playing = false
    } else {
      audio
        .play()
        .then(() => {
          btn.classList.add('is-playing')
          playing = true
        })
        .catch(() => {
          btn.classList.add('is-error')
          window.setTimeout(() => btn.classList.remove('is-error'), 2500)
        })
    }
  })

  document.body.appendChild(audio)
  document.body.appendChild(btn)
}

export default {
  extends: DefaultTheme,
  enhanceApp({ router }) {
    if (typeof window === 'undefined') return

    initMusicPlayer()

    const handle = () => {
      window.setTimeout(() => {
        if (isHome() || isTopic()) {
          initBackdrop()
          toggleBackdrop(true)
          ensureHeroCanvas()
        } else {
          toggleBackdrop(false)
          if (heroState.canvas) heroState.canvas.style.display = 'none'
        }
      }, 150)
    }

    if (router && typeof router.afterEach === 'function') {
      router.afterEach(handle)
    }
    handle()
  },
}
