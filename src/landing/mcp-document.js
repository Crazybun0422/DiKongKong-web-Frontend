// Keep the server-rendered guide readable even if JavaScript or the Clipboard API is unavailable.
const contents = document.querySelector('.docs-sidebar details')
if (contents && window.matchMedia('(max-width: 700px)').matches) contents.open = false

for (const pre of document.querySelectorAll('.docs-content pre')) {
  const code = pre.querySelector('code')
  if (!code) continue
  const snippet = document.createElement('div')
  snippet.className = 'docs-snippet'
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'docs-copy'
  button.textContent = '复制'
  button.setAttribute('aria-live', 'polite')
  const text = code.textContent.trimEnd()
  button.title = text.startsWith('https://') ? '复制服务地址'
    : code.matches('.language-text') ? '复制给 AI 的接入说明'
    : code.matches('.language-bash') ? '复制命令'
    : text.includes('"mcpServers"') ? '复制 WorkBuddy 配置' : '复制调用示例'
  button.setAttribute('aria-label', button.title)

  let reset
  button.addEventListener('click', async () => {
    clearTimeout(reset)
    try {
      await navigator.clipboard.writeText(text)
      button.textContent = '已复制'
    } catch {
      const selection = window.getSelection()
      selection?.selectAllChildren(code)
      button.textContent = '请手动复制'
    }
    reset = setTimeout(() => { button.textContent = '复制' }, 2200)
  })
  pre.replaceWith(snippet)
  snippet.append(pre, button)
}
