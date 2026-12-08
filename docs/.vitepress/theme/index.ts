import DefaultTheme from 'vitepress/theme'
import './style.css'

/* ============================================================
   背景层
   黑夜：矩阵雨（翡翠绿字符流）
   白天：网络安全指挥中心（冷白 / 深蓝 / 电影感静态 + 极慢动态）
        · 全球拓扑 · 攻击链路脉冲 · 防火墙节点 · 数据分流带
        · 悬浮全息小面板 · 地面透视网格与蓝色反光 · 研究员背影
        · 30~60s 级别的缓慢运动，不闪、不炸光、没有红色告警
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
}
const FONT_SIZE = 16

/* ---------------- 公共数据结构 ---------------- */
type Node = { x: number; y: number; vx: number; vy: number; r: number; fw: boolean }
type Edge = [number, number]
type Packet = { edge: number; t: number; speed: number }

/* ============================================================
   全局背景（页面底噪）：缓慢拓扑
   ============================================================ */
function makeTopology(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  let nodes: Node[] = []
  let edges: Edge[] = []
  let packets: Packet[] = []
  let sweep = 0

  function resize(w: number, h: number) {
    canvas.width = w
    canvas.height = h
    const count = Math.round(Math.min(54, Math.max(18, (w * h) / 32000)))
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

  function draw() {
    const w = canvas.width
    const h = canvas.height
    if (!w || !h) return
    ctx.clearRect(0, 0, w, h)

    if (!reducedMotion()) {
      sweep += 0.0012
      const radius = Math.max(w, h) * 0.95
      ctx.save()
      ctx.translate(w * 0.5, h * 0.46)
      ctx.rotate(sweep)
      const g = ctx.createLinearGradient(0, 0, radius, 0)
      g.addColorStop(0, 'rgba(46, 120, 178, 0.045)')
      g.addColorStop(1, 'rgba(46, 120, 178, 0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.arc(0, 0, radius, -0.13, 0.13)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }

    ctx.lineWidth = 0.75
    ctx.strokeStyle = 'rgba(30, 95, 140, 0.12)'
    ctx.beginPath()
    for (const [a, b] of edges) {
      ctx.moveTo(nodes[a].x, nodes[a].y)
      ctx.lineTo(nodes[b].x, nodes[b].y)
    }
    ctx.stroke()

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
        ctx.strokeStyle = 'rgba(30, 95, 140, 0.40)'
        ctx.lineWidth = 0.9
        ctx.strokeRect(n.x - 2.4, n.y - 2.4, 4.8, 4.8)
      } else {
        ctx.fillStyle = 'rgba(30, 95, 140, 0.32)'
        ctx.beginPath()
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2)
        ctx.fill()
      }
    }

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
        ctx.fillStyle = 'rgba(46, 120, 178, 0.5)'
        ctx.beginPath()
        ctx.arc(x, y, 1.5, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }

  return { resize, draw }
}

/* ============================================================
   首页大屏场景
   ============================================================ */
type Chip = { x: number; y: number; w: number; h: number; phase: number; bars: number[] }
type Stream = { y: number; amp: number; off: number; speed: number; alpha: number }

function makeHeroScene(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  const stat = document.createElement('canvas')
  const sctx = stat.getContext('2d')!
  let w = 0
  let h = 0
  let hz = 0

  let nodes: Node[] = []
  let edges: Edge[] = []
  let packets: Packet[] = []
  let chain: number[] = []
  let chainPulse = 0
  let streams: Stream[] = []
  let chips: Chip[] = []
  let sweep = 0

  /* ---------- 静态层：网格 / 雷达环 / 地平线 / 地面 / 剪影 ---------- */
  function buildStatic() {
    stat.width = w
    stat.height = h
    hz = Math.round(h * 0.8)

    sctx.clearRect(0, 0, w, h)

    // 1. 大网格（200px），像大屏底纹
    sctx.strokeStyle = 'rgba(30, 95, 140, 0.05)'
    sctx.lineWidth = 1
    for (let x = 0; x < w; x += 200) {
      sctx.beginPath()
      sctx.moveTo(x + 0.5, 0)
      sctx.lineTo(x + 0.5, hz)
      sctx.stroke()
    }
    for (let y = 0; y < hz; y += 200) {
      sctx.beginPath()
      sctx.moveTo(0, y + 0.5)
      sctx.lineTo(w, y + 0.5)
      sctx.stroke()
    }

    // 2. 雷达同心环 + 刻度
    const cx = w * 0.52
    const cy = hz * 0.62
    const base = Math.min(w, h)
    sctx.strokeStyle = 'rgba(30, 95, 140, 0.09)'
    sctx.lineWidth = 0.7
    for (const k of [0.16, 0.27, 0.38, 0.5]) {
      sctx.beginPath()
      sctx.arc(cx, cy, base * k, 0, Math.PI * 2)
      sctx.stroke()
    }
    sctx.strokeStyle = 'rgba(30, 95, 140, 0.07)'
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2
      const r1 = base * 0.5
      const r2 = r1 + (i % 6 === 0 ? 10 : 5)
      sctx.beginPath()
      sctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1)
      sctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2)
      sctx.stroke()
    }

    // 3. 地平线 + 地面（微弱蓝光反射 + 透视网格）
    sctx.strokeStyle = 'rgba(30, 95, 140, 0.13)'
    sctx.lineWidth = 1
    sctx.beginPath()
    sctx.moveTo(0, hz + 0.5)
    sctx.lineTo(w, hz + 0.5)
    sctx.stroke()

    const gf = sctx.createLinearGradient(0, hz, 0, h)
    gf.addColorStop(0, 'rgba(52, 122, 176, 0.14)')
    gf.addColorStop(0.45, 'rgba(52, 122, 176, 0.05)')
    gf.addColorStop(1, 'rgba(52, 122, 176, 0)')
    sctx.fillStyle = gf
    sctx.fillRect(0, hz, w, h - hz)

    sctx.strokeStyle = 'rgba(30, 95, 140, 0.055)'
    sctx.lineWidth = 0.8
    for (let i = -6; i <= 6; i++) {
      sctx.beginPath()
      sctx.moveTo(w * 0.52 + i * (w * 0.055), hz)
      sctx.lineTo(w * 0.52 + i * (w * 0.16), h)
      sctx.stroke()
    }
    for (let k = 1; k <= 3; k++) {
      const y = hz + (h - hz) * Math.pow(k / 3, 1.7)
      sctx.beginPath()
      sctx.moveTo(0, y)
      sctx.lineTo(w, y)
      sctx.stroke()
    }

    // 4. 研究员背影（站在控制台前，低对比剪影）
    const px = w * 0.155
    const fh = Math.min(h * 0.34, 156)
    const feet = hz + 4
    sctx.save()
    sctx.filter = 'blur(2.5px)'
    sctx.fillStyle = 'rgba(20, 52, 78, 0.16)'
    // 身体：肩宽略窄，背部线条
    sctx.beginPath()
    sctx.moveTo(px - fh * 0.20, feet)
    sctx.quadraticCurveTo(px - fh * 0.235, feet - fh * 0.42, px - fh * 0.175, feet - fh * 0.62)
    sctx.quadraticCurveTo(px - fh * 0.13, feet - fh * 0.76, px - fh * 0.085, feet - fh * 0.80)
    sctx.quadraticCurveTo(px, feet - fh * 0.84, px + fh * 0.085, feet - fh * 0.80)
    sctx.quadraticCurveTo(px + fh * 0.13, feet - fh * 0.76, px + fh * 0.175, feet - fh * 0.62)
    sctx.quadraticCurveTo(px + fh * 0.235, feet - fh * 0.42, px + fh * 0.20, feet)
    sctx.closePath()
    sctx.fill()
    // 头
    sctx.beginPath()
    sctx.arc(px, feet - fh * 0.905, fh * 0.082, 0, Math.PI * 2)
    sctx.fill()
    sctx.restore()

    // 5. 控制台（一张薄板 + 三粒冷光指示）
    const deskY = feet - 2
    sctx.fillStyle = 'rgba(23, 62, 92, 0.12)'
    sctx.fillRect(px - w * 0.075, deskY, w * 0.15, 5)
    sctx.strokeStyle = 'rgba(30, 95, 140, 0.16)'
    sctx.lineWidth = 0.8
    sctx.strokeRect(px - w * 0.075, deskY, w * 0.15, 5)
    for (let i = 0; i < 3; i++) {
      sctx.fillStyle = `rgba(58, 140, 196, ${0.45 - i * 0.1})`
      sctx.beginPath()
      sctx.arc(px - w * 0.045 + i * (w * 0.022), deskY + 2.5, 1.4, 0, Math.PI * 2)
      sctx.fill()
    }
  }

  /* ---------- 动态元素 ---------- */
  function buildDynamic() {
    const count = Math.round(Math.min(40, Math.max(20, (w * hz) / 13000)))
    nodes = []
    for (let i = 0; i < count; i++) {
      nodes.push({
        x: Math.random() * w,
        y: Math.random() * hz * 0.92,
        vx: (Math.random() - 0.5) * 0.16,
        vy: (Math.random() - 0.5) * 0.16,
        r: 0.9 + Math.random() * 1.2,
        fw: Math.random() < 0.18,
      })
    }

    edges = []
    const seen = new Set<string>()
    const maxDist = Math.min(w, h) * 0.3 + 60
    for (let i = 0; i < nodes.length; i++) {
      const near = nodes
        .map((n, j) => ({ j, d: Math.hypot(n.x - nodes[i].x, n.y - nodes[i].y) }))
        .filter((p) => p.j !== i && p.d < maxDist)
        .sort((a, b) => a.d - b.d)
        .slice(0, 2)
      for (const { j } of near) {
        const key = i < j ? `${i}-${j}` : `${j}-${i}`
        if (seen.has(key)) continue
        seen.add(key)
        edges.push([i, j])
      }
    }

    packets = []
    for (let i = 0; i < 7; i++) {
      packets.push({
        edge: Math.floor(Math.random() * Math.max(1, edges.length)),
        t: Math.random(),
        speed: 0.0012 + Math.random() * 0.0014,
      })
    }

    // 攻击链路：从左侧随机起点，按最近邻走 5 跳
    chain = []
    if (nodes.length > 6) {
      let cur = Math.floor(Math.random() * nodes.length)
      chain.push(cur)
      for (let step = 0; step < 4; step++) {
        let best = -1
        let bestD = Infinity
        for (let j = 0; j < nodes.length; j++) {
          if (chain.includes(j)) continue
          const d = Math.hypot(nodes[j].x - nodes[cur].x, nodes[j].y - nodes[cur].y)
          if (d < bestD) {
            bestD = d
            best = j
          }
        }
        if (best < 0) break
        chain.push(best)
        cur = best
      }
    }
    chainPulse = 0

    // 数据分流带（地平线附近的横向流动线）
    streams = []
    const streamCount = 5
    for (let i = 0; i < streamCount; i++) {
      streams.push({
        y: hz - h * 0.02 + ((h - hz) * (i + 1)) / (streamCount + 1),
        amp: 4 + Math.random() * 8,
        off: Math.random() * 400,
        speed: 0.18 + Math.random() * 0.16,
        alpha: 0.16 - i * 0.02,
      })
    }

    // 悬浮全息小面板（避开中间标题区，挂在左右两侧的"空中"）
    chips = [
      { x: w * 0.785, y: h * 0.20, w: 128, h: 74, phase: Math.random() * 6, bars: [0.4, 0.7, 0.55, 0.9, 0.65] },
      { x: w * 0.885, y: h * 0.50, w: 96, h: 58, phase: 2.1, bars: [0.6, 0.35, 0.8, 0.5] },
      { x: w * 0.075, y: h * 0.26, w: 74, h: 46, phase: 4.4, bars: [0.5, 0.85, 0.4] },
    ]
    sweep = 0
  }

  function resize(nw: number, nh: number) {
    w = nw
    h = nh
    canvas.width = nw
    canvas.height = nh
    buildStatic()
    buildDynamic()
  }

  /* ---------- 每帧绘制 ---------- */
  function draw(now: number) {
    if (!w || !h) return
    ctx.clearRect(0, 0, w, h)
    ctx.drawImage(stat, 0, 0)

    const t = now / 1000
    const still = reducedMotion()

    // 节点缓慢漂移
    if (!still) {
      for (const n of nodes) {
        n.x += n.vx
        n.y += n.vy
        if (n.x < -20) n.x = w + 20
        if (n.x > w + 20) n.x = -20
        if (n.y < -20) n.y = hz + 20
        if (n.y > hz + 20) n.y = -20
      }
    }

    // 拓扑连线
    ctx.lineWidth = 0.7
    ctx.strokeStyle = 'rgba(30, 95, 140, 0.14)'
    ctx.beginPath()
    for (const [a, b] of edges) {
      ctx.moveTo(nodes[a].x, nodes[a].y)
      ctx.lineTo(nodes[b].x, nodes[b].y)
    }
    ctx.stroke()

    // 节点：普通 = 小圆点；防火墙 = 六边形 + 外环
    for (const n of nodes) {
      if (n.fw) {
        ctx.strokeStyle = 'rgba(24, 78, 116, 0.45)'
        ctx.lineWidth = 0.9
        ctx.beginPath()
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI / 3) * k - Math.PI / 6
          const x = n.x + Math.cos(a) * 4.4
          const y = n.y + Math.sin(a) * 4.4
          k === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
        }
        ctx.closePath()
        ctx.stroke()
        ctx.strokeStyle = 'rgba(24, 78, 116, 0.16)'
        ctx.beginPath()
        ctx.arc(n.x, n.y, 8, 0, Math.PI * 2)
        ctx.stroke()
      } else {
        ctx.fillStyle = 'rgba(24, 78, 116, 0.35)'
        ctx.beginPath()
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // 攻击链路：虚线 + 沿链路缓慢前进的脉冲
    if (chain.length > 1) {
      ctx.save()
      ctx.lineWidth = 1
      ctx.setLineDash([7, 9])
      ctx.lineDashOffset = still ? 0 : -t * 14
      ctx.strokeStyle = 'rgba(38, 110, 160, 0.30)'
      ctx.beginPath()
      ctx.moveTo(nodes[chain[0]].x, nodes[chain[0]].y)
      for (let i = 1; i < chain.length; i++) ctx.lineTo(nodes[chain[i]].x, nodes[chain[i]].y)
      ctx.stroke()
      ctx.restore()

      // 链路节点的小方框标记
      ctx.strokeStyle = 'rgba(38, 110, 160, 0.34)'
      ctx.lineWidth = 0.9
      for (const idx of chain) {
        const n = nodes[idx]
        ctx.strokeRect(n.x - 3.6, n.y - 3.6, 7.2, 7.2)
      }

      // 脉冲点：沿折线来回走，速度极慢
      if (!still) {
        chainPulse += 0.00045
        const loop = ((Math.sin(chainPulse * Math.PI * 2) + 1) / 2) * (chain.length - 1)
        const seg = Math.min(chain.length - 2, Math.floor(loop))
        const f = loop - seg
        const a = nodes[chain[seg]]
        const b = nodes[chain[seg + 1]]
        const x = a.x + (b.x - a.x) * f
        const y = a.y + (b.y - a.y) * f
        const g = ctx.createRadialGradient(x, y, 0, x, y, 14)
        g.addColorStop(0, 'rgba(46, 130, 186, 0.34)')
        g.addColorStop(1, 'rgba(46, 130, 186, 0)')
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(x, y, 14, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = 'rgba(30, 100, 150, 0.7)'
        ctx.beginPath()
        ctx.arc(x, y, 2, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // 数据分流带：地平线下方的缓慢流动线
    ctx.save()
    ctx.lineWidth = 0.9
    for (const s of streams) {
      ctx.strokeStyle = `rgba(46, 120, 178, ${s.alpha})`
      ctx.setLineDash([22, 46])
      ctx.lineDashOffset = still ? 0 : -(s.off + t * s.speed * 40)
      ctx.beginPath()
      ctx.moveTo(0, s.y)
      for (let x = 0; x <= w; x += 40) {
        ctx.lineTo(x, s.y + Math.sin((x / w) * Math.PI * 2 + s.off * 0.02) * s.amp)
      }
      ctx.stroke()
    }
    ctx.restore()

    // 悬浮全息小面板：缓慢漂浮 + 迷你柱状图
    for (const c of chips) {
      const dy = still ? 0 : Math.sin(t * 0.28 + c.phase) * 5
      const dx = still ? 0 : Math.cos(t * 0.19 + c.phase) * 3
      const x = c.x + dx
      const y = c.y + dy

      ctx.save()
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)'
      ctx.strokeStyle = 'rgba(30, 95, 140, 0.22)'
      ctx.lineWidth = 0.9
      ctx.beginPath()
      ctx.roundRect(x, y, c.w, c.h, 6)
      ctx.fill()
      ctx.stroke()

      // 面板内的细网格
      ctx.strokeStyle = 'rgba(30, 95, 140, 0.07)'
      ctx.beginPath()
      for (let gy = y + 12; gy < y + c.h - 6; gy += 12) {
        ctx.moveTo(x + 6, gy + 0.5)
        ctx.lineTo(x + c.w - 6, gy + 0.5)
      }
      ctx.stroke()

      // 迷你柱状图
      const pad = 10
      const bw = 4
      const gap = 6
      const bottom = y + c.h - pad
      for (let i = 0; i < c.bars.length; i++) {
        const bh = (c.h - pad * 2) * c.bars[i] * 0.7
        ctx.fillStyle = `rgba(38, 110, 160, ${0.22 + i * 0.03})`
        ctx.fillRect(x + pad + i * (bw + gap), bottom - bh, bw, bh)
      }

      // 右上角标记
      ctx.strokeStyle = 'rgba(30, 95, 140, 0.3)'
      ctx.beginPath()
      ctx.moveTo(x + c.w - 16, y + 7)
      ctx.lineTo(x + c.w - 7, y + 7)
      ctx.moveTo(x + c.w - 7, y + 7)
      ctx.lineTo(x + c.w - 7, y + 14)
      ctx.stroke()
      ctx.restore()
    }

    // 极慢扫描扇面（叠在拓扑之上，很淡）
    if (!still) {
      sweep += 0.00075
      const radius = Math.max(w, h) * 1.1
      ctx.save()
      ctx.translate(w * 0.52, hz * 0.62)
      ctx.rotate(sweep)
      const g = ctx.createLinearGradient(0, 0, radius, 0)
      g.addColorStop(0, 'rgba(60, 140, 196, 0.07)')
      g.addColorStop(1, 'rgba(60, 140, 196, 0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.arc(0, 0, radius, -0.1, 0.1)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }
  }

  return { resize, draw }
}

/* ---------------- 全局状态 ---------------- */
const globalState = {
  canvas: null as HTMLCanvasElement | null,
  mode: 'dark' as Mode,
  topo: null as ReturnType<typeof makeTopology> | null,
}

const heroState = {
  canvas: null as HTMLCanvasElement | null,
  scene: null as ReturnType<typeof makeHeroScene> | null,
}

/* ---------------- 矩阵雨 ---------------- */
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
  ctx.fillStyle = 'rgba(5, 5, 7, 0.10)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.font = FONT_SIZE + 'px "JetBrains Mono", monospace'
  const chars =
    'アイウエオカキクケコサシスセソタチツテト0123456789ABCDEF<>/\\|{}[]=+*#$@&'.split('')
  for (let i = 0; i < columns; i++) {
    const char = chars[Math.floor(Math.random() * chars.length)]
    const head = Math.random() > 0.975
    ctx.fillStyle = head ? '#7dffd2' : '#00d992'
    ctx.fillText(char, i * FONT_SIZE, drops[i] * FONT_SIZE)
    if (drops[i] * FONT_SIZE > canvas.height && Math.random() > 0.975) drops[i] = 0
    drops[i]++
  }
}

function applyGlobalOpacity() {
  const c = globalState.canvas
  if (!c) return
  const dark = globalState.mode === 'dark'
  c.style.opacity = String(dark ? (isTopic() ? 0.07 : 0.14) : isTopic() ? 0.4 : 0.55)
}

function ensureHeroScene() {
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
    heroState.scene = makeHeroScene(canvas)
  }
  heroState.canvas.style.display = 'block'
  const r = hero.getBoundingClientRect()
  if (r.width && heroState.scene) {
    heroState.scene.resize(Math.round(r.width), Math.round(r.height))
  }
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
  globalState.topo = makeTopology(canvas)

  matrixResize()
  globalState.topo.resize(canvas.width, canvas.height)
  applyGlobalOpacity()

  window.addEventListener('resize', () => {
    matrixResize()
    globalState.topo?.resize(canvas.width, canvas.height)
    ensureHeroScene()
  })

  new MutationObserver(() => {
    const next = currentMode()
    if (next === globalState.mode) return
    globalState.mode = next
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    applyGlobalOpacity()
    ensureHeroScene()
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })

  // 全局底噪：矩阵雨 或 拓扑
  if (!reducedMotion()) {
    setInterval(() => {
      if (globalState.mode === 'dark') matrixDraw()
      else globalState.topo?.draw()
    }, 55)
  }

  // 首页大屏：单独一条更低频的循环，画面更"贵"也更省电
  if (!reducedMotion()) {
    setInterval(() => {
      if (heroState.scene && heroState.canvas?.style.display !== 'none') {
        heroState.scene.draw(performance.now())
      }
    }, 60)
  }
}

function isHome() {
  return (
    window.location.pathname === '/' ||
    window.location.pathname === '/index.html' ||
    window.location.pathname === ''
  )
}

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

/* ---------------- 背景音乐 ---------------- */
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
          ensureHeroScene()
        } else {
          toggleBackdrop(false)
          if (heroState.canvas) heroState.canvas.style.display = 'none'
        }
      }, 160)
    }

    if (router && typeof router.afterEach === 'function') {
      router.afterEach(handle)
    }
    handle()
  },
}
