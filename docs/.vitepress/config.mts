import { defineConfig } from 'vitepress'

// https://vitepress.dev/reference/site-config
export default defineConfig({
  title: "骚阳的安全博客",
  description: "专注 AI 与网络安全",
  appearance: 'dark',
  head: [
    ['link', { rel: 'preconnect', href: 'https://fonts.googleapis.com' }],
    ['link', { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' }],
    ['link', { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700&display=swap' }],
    ['meta', { name: 'theme-color', content: '#050507' }]
  ],
  themeConfig: {
    // https://vitepress.dev/reference/default-theme-config
    nav: [
      { text: '首页', link: '/' },
      { text: '安全研究', link: '/security-research' },
      { text: 'AI Agent', link: '/ai-agent' },
      { text: '实战笔记', link: '/practical-notes' },
      { text: '联系我', link: '/contact' }
    ],

    sidebar: [
      {
        text: '安全研究',
        items: [
          { text: '从 OSI 七层看网络安全', link: '/osi-seven-layers-security' },
          { text: 'Agentic AI Top 10 2026', link: '/agentic-ai-top10-2026' },
          { text: 'Agent 安全与 OWASP LLM Top 10', link: '/agentic-ai-top10-2025' }
        ]
      },
      {
        text: 'AI Agent',
        items: [
          { text: 'AI Skill：机制、编写与安全实践', link: '/ai-skill-security-practice' },
          { text: 'MCP：协议机制、落地配置与安全实践', link: '/mcp-security-practice' },
          { text: 'basic-web-pentest 解析', link: '/basic-web-pentest' }
        ]
      },
      {
        text: '实战笔记',
        items: [
          { text: 'Sub2API × New API 中转站', link: '/sub2api-newapi-relay' },
          { text: '免杀：静态与动态对抗', link: '/av-evasion-notes' }
        ]
      }
    ],

    socialLinks: [
      { icon: 'github', link: 'https://github.com/yangzizhang-728/basic-web-pentest' }
    ],

    footer: {
      message: '背景音乐 "Crypto" by Kevin MacLeod (incompetech.com) · 基于 CC BY 4.0 授权',
      copyright: '© 2026 骚阳的安全博客'
    }
  }
})
