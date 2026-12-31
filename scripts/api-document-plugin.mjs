import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Marked, Renderer } from 'marked';

const documents = [
  { html: '/docs/api/index.html', file: 'suitable-fly-zone.md', label: 'API接入' },
  { html: '/docs/api/plugin.html', file: 'wechat-plugin.md', label: '插件接入' },
  { html: '/docs/api/mcp.html', file: 'airspace-mcp.md', label: 'MCP接入' },
].map(document => ({ ...document, sourcePath: fileURLToPath(new URL('../docs/api/' + document.file, import.meta.url)) }));

const mcp = documents.find(item => item.file === 'airspace-mcp.md');
const readMcpGuide = () => fs.readFileSync(mcp.sourcePath, 'utf8');

// The JSON download and the on-page copy button must give clients the exact same configuration.
function workBuddyConfig() {
  const tokens = new Marked().lexer(readMcpGuide());
  const config = tokens.find(token => token.type === 'code' && token.lang === 'json'
    && JSON.parse(token.text).mcpServers?.['skylane-airspace']);
  if (!config) throw new Error('Missing WorkBuddy example in ' + mcp.file);
  return config.text + '\n';
}

const readers = [
  { name: 'mcp.txt', type: 'text/plain', read: readMcpGuide },
  { name: 'workbuddy.json', type: 'application/json', read: workBuddyConfig },
];

// Render the checked-in Markdown at build time, so the public reader
// needs neither a login nor a running API/JavaScript service.
export function apiDocumentPlugin() {
  return {
    name: 'api-document',
    transformIndexHtml: {
      order: 'pre',
      handler(html, context) {
        const document = documents.find(item => context.filename.replaceAll('\\', '/').endsWith(item.html));
        if (!document) return;
        const tabs = documents.map(item => {
          const href = item.html.replace('/docs/api/', './').replace(/index\.html$/, '');
          const active = item === document ? ' aria-current="page"' : '';
          return `<a href="${href}"${active}>${item.label}</a>`;
        });
        const toc = [];
        const renderer = new Renderer();
        renderer.heading = function ({ tokens, depth }) {
          const text = this.parser.parseInline(tokens);
          if (depth !== 2) return `<h${depth}>${text}</h${depth}>\n`;
          const id = `section-${toc.length + 1}`;
          toc.push(`<a href="#${id}">${text}</a>`);
          return `<h2 id="${id}">${text}</h2>\n`;
        };
        const table = renderer.table;
        renderer.table = function (token) {
          return `<div class="table-scroll" tabindex="0" role="region" aria-label="接口说明表格">${table.call(this, token)}</div>`;
        };
        const content = new Marked({ renderer }).parse(fs.readFileSync(document.sourcePath, 'utf8'));
        return html.replace('<!-- api-tabs -->', tabs.join(''))
          .replace('<!-- api-document -->', () => content).replace('<!-- api-toc -->', () => toc.join('\n'));
      },
    },
    buildStart() {
      documents.forEach(document => this.addWatchFile(document.sourcePath));
    },
    generateBundle() {
      for (const document of documents) {
        const source = fs.readFileSync(document.sourcePath);
        this.emitFile({ type: 'asset', fileName: 'docs/api/' + document.file, source });
      }
      for (const reader of readers) {
        this.emitFile({ type: 'asset', fileName: 'docs/api/' + reader.name, source: reader.read() });
      }
    },
    configureServer(server) {
      for (const reader of readers) {
        server.middlewares.use('/docs/api/' + reader.name, (req, res, next) => {
          if (!['GET', 'HEAD'].includes(req.method) || req.url.split('?')[0] !== '/') return next();
          res.setHeader('Content-Type', reader.type + '; charset=utf-8');
          res.end(reader.read());
        });
      }
      server.watcher.add(documents.map(document => document.sourcePath));
      server.watcher.on('change', filename => {
        if (documents.some(document => filename === document.sourcePath)) server.ws.send({ type: 'full-reload' });
      });
    },
  };
}
