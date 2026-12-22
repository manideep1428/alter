// Serve readable documents even to Store reviewers and crawlers without JS.
import { readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'vite'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const server = await createServer({
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, watch: null },
})
try {
  const pages = await server.ssrLoadModule('/src/pages/LegalPages.tsx')
  const template = await readFile('dist/index.html', 'utf8')
  for (const [path, title, Component] of [
    ['privacy', 'Privacy Policy', pages.PrivacyPolicyPage],
    ['terms', 'Terms of Service', pages.TermsOfServicePage],
  ]) {
    const html = template
      .replace(/<title>.*?<\/title>/, `<title>${title} — My Alter</title>`)
      .replace(
        'rel="canonical" href="https://myalter.dev/"',
        `rel="canonical" href="https://www.myalter.dev/${path}"`,
      )
      .replace(
        '<div id="root"></div>',
        () =>
          `<div id="root"><main class="page-shell page-shell--legal">${renderToStaticMarkup(createElement(Component))}</main></div>`,
      )
    await writeFile(`dist/${path}.html`, html)
  }
} finally {
  await server.close()
}
