import DefaultTheme from 'vitepress/theme'
import './style.css'

// 黑客帝国风格矩阵雨（仅首页显示）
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

  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const chars =
    'アイウエオカキクケコサシスセソタチツテト0123456789ABCDEF<>/\\|{}[]=+*#$@&'.split('')
  const fontSize = 16
  let columns = 0
  let drops: number[] = []

  function resize() {
    canvas.width = window.innerWidth
    canvas.height = window.innerHeight
    columns = Math.floor(canvas.width / fontSize)
    drops = []
    for (let i = 0; i < columns; i++) drops[i] = Math.floor(Math.random() * -50)
  }

  function draw() {
    ctx.fillStyle = 'rgba(5, 5, 7, 0.10)'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.font = fontSize + 'px "JetBrains Mono", monospace'
    for (let i = 0; i < columns; i++) {
      const char = chars[Math.floor(Math.random() * chars.length)]
      // 头部亮绿色，渐隐
      const head = Math.random() > 0.975
      ctx.fillStyle = head ? '#7dffd2' : '#00d992'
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
}

function isHome() {
  return (
    window.location.pathname === '/' ||
    window.location.pathname === '/index.html' ||
    window.location.pathname === ''
  )
}

function toggleMatrix(show: boolean) {
  const c = document.getElementById('matrix-rain')
  if (!c) return
  c.style.display = show ? 'block' : 'none'
}

export default {
  extends: DefaultTheme,
  enhanceApp({ router }) {
    if (typeof window === 'undefined') return

    const handle = () => {
      window.setTimeout(() => {
        if (isHome()) {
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
