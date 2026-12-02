import { defineConfig } from 'vitepress'

// https://vitepress.dev/reference/site-config
export default defineConfig({
  title: "骚阳的安全博客",
  description: "专注 AI 与网络安全",
  cleanUrls: true,
  themeConfig: {
    // https://vitepress.dev/reference/default-theme-config
    nav: [
      { text: '首页', link: '/' },
      { text: 'basic-web-pentest', link: '/basic-web-pentest' }
    ],

    sidebar: [
      {
        text: '文章',
        items: [
          { text: 'basic-web-pentest 解析', link: '/basic-web-pentest' }
        ]
      }
    ],

    socialLinks: [
      { icon: 'github', link: 'https://github.com/yangzizhang-728/basic-web-pentest' }
    ]
  }
})
