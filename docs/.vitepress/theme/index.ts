import DefaultTheme from 'vitepress/theme'
import './style.css'

// 黑客帝国风格矩阵雨（首页 / 专题页），跟随白天黑夜自动换墨色
type MatrixPalette = {
  fade: string
  head: string
  body: string
}

const MATRIX_PALETTES: Record<'dark' | 'light', MatrixPalette> = {
  // 黑夜：翡翠绿荧光
  dark: { fade: 'rgba(5, 5, 7, 0.10)', head: '#7dffd2', body: '#00d992' },
  // 白天：纸上墨绿，像打印出来的数据流
  light: { fade: 'rgba(245, 248, 246, 0.16)', head: '#00663f', body: '#12a06a' },
}

function currentMode(): 'dark' | 'light' {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

function initMatrixRain() {
  if (typeof window === 'undefined') return
  if (document.getElementById('matrix-rain')) return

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

  const ctx = canvas.getContext('2d')!
  if (!ctx) return

  const chars =
    'アイウエオカキクケコサシスセソタチツテト0123456789ABCDEF<>/\\|{}[]=+*#$@&'.split('')
  const fontSize = 16
  let columns = 0
  let drops: number[] = []
  let palette = MATRIX_PALETTES[currentMode()]

  function resize() {
    canvas.width = window.innerWidth
    canvas.height = window.innerHeight
    columns = Math.floor(canvas.width / fontSize)
    drops = []
    for (let i = 0; i < columns; i++) drops[i] = Math.floor(Math.random() * -50)
  }

  function draw() {
    ctx.fillStyle = palette.fade
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.font = fontSize + 'px "JetBrains Mono", monospace'
    for (let i = 0; i < columns; i++) {
      const char = chars[Math.floor(Math.random() * chars.length)]
      // 头部颜色更深/更亮，制造下落拖尾
      const head = Math.random() > 0.975
      ctx.fillStyle = head ? palette.head : palette.body
      ctx.fillText(char, i * fontSize, drops[i] * fontSize)
      if (drops[i] * fontSize > canvas.height && Math.random() > 0.975) {
        drops[i] = 0
      }
      drops[i]++
    }
  }

  resize()
  window.addEventListener('resize', resize)
  setInterval(draw, 55)

  // 主题切换时换墨色并清屏，避免半屏旧色残影
  const syncPalette = () => {
    const next = MATRIX_PALETTES[currentMode()]
    if (next === palette) return
    palette = next
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    canvas.style.opacity = String(matrixOpacity())
  }
  new MutationObserver(syncPalette).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  })
}

function isHome() {
  return (
    window.location.pathname === '/' ||
    window.location.pathname === '/index.html' ||
    window.location.pathname === ''
  )
}

// 专题页也开矩阵雨，但更淡，不抢正文
function isTopic() {
  const p = window.location.pathname
  return ['/security-research', '/ai-agent', '/practical-notes'].some((t) =>
    p.startsWith(t)
  )
}

function matrixOpacity() {
  const dark = document.documentElement.classList.contains('dark')
  if (isTopic()) return dark ? 0.07 : 0.06
  return dark ? 0.14 : 0.1
}

function toggleMatrix(show: boolean) {
  const c = document.getElementById('matrix-rain') as HTMLCanvasElement | null
  if (!c) return
  c.style.display = show ? 'block' : 'none'
  c.style.opacity = String(matrixOpacity())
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
          initMatrixRain()
          toggleMatrix(true)
        } else {
          toggleMatrix(false)
        }
      }, 120)
    }

    if (router && typeof router.afterEach === 'function') {
      router.afterEach(handle)
    }
    handle()
  },
}
