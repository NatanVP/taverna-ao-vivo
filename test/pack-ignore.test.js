import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The desktop packages must carry only the app: no local data, agent worktrees, graphs or notes.
const scripts = JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).scripts;
test('empacotador do desktop deixa de fora dados, worktrees de agentes e notas locais', () => {
  for (const name of ['pack:linux', 'pack:windows']) {
    const ignore = new RegExp(scripts[name].match(/--ignore='([^']+)'/)[1].replace(/\\\\/g, '\\'));
    for (const path of ['/data/roda.db', '/.env', '/.alethe/worktrees/job-1/.env', '/graphify-out/graph.json', '/.graphifyignore', '/RELATORIO_ORQUESTRACAO_AI_MEMORY.md', '/.claude/settings.json', '/server/index.js', '/android/roda.patch'])
      assert.ok(ignore.test(path), `${name} deveria ignorar ${path}`);
    for (const path of ['/desktop/main.cjs', '/public/app.js', '/package.json', '/node_modules/ws/index.js'])
      assert.ok(!ignore.test(path), `${name} não deveria ignorar ${path}`);
  }
});

test('empacotador do desktop deixa de fora qualquer pasta de ferramenta na raiz', () => {
  for (const name of ['pack:linux', 'pack:windows']) {
    const ignore = new RegExp(scripts[name].match(/--ignore='([^']+)'/)[1].replace(/\\\\/g, '\\'));
    // The Codex sandbox leaves empty .agents, .aws and .codex folders; other tools add their own dot entries.
    for (const path of ['/.agents', '/.aws', '/.codex', '/.codex/config.toml', '/.vscode/settings.json', '/.playwright-mcp/pagina.yml', '/.mcp.json', '/.ai-memory.toml'])
      assert.ok(ignore.test(path), `${name} deveria ignorar ${path}`);
    for (const path of ['/desktop/preload.cjs', '/public/vendor/SOURCE.json', '/node_modules/.package-lock.json', '/node_modules/.bin'])
      assert.ok(!ignore.test(path), `${name} não deveria ignorar ${path}`);
  }
});
