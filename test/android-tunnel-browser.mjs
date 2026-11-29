// Exercises the same CONNECT transport against the running private HTTPS server.
// Chromium's DNS for the server is deliberately disabled. No accounts are changed.
import { chromium } from '@playwright/test';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import assert from 'node:assert/strict';

// JDK from JAVA_HOME or, without it, the one on PATH.
const javaTool = name => process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', name) : name;
const dir = mkdtempSync(join(tmpdir(), 'roda-tunnel-'));
let tunnel, browser;
try {
  execFileSync(javaTool('javac'), ['-d', dir,
    'android/vendor/tailscale-android/android/src/main/java/com/tailscale/ipn/RodaTunnelProxy.java',
    'test/android/RodaTunnelProxyTest.java']);
  const status = JSON.parse(execFileSync('tailscale', ['status', '--json'], { encoding: 'utf8' }));
  assert.equal(status.Self.DNSName, 'natan.tailcdc9d1.ts.net.');
  const address = status.Self.TailscaleIPs.find(ip => ip.startsWith('100.'));
  assert(address);
  tunnel = spawn(javaTool('java'), ['-cp', dir, 'RodaTunnelProxyTest', address], { stdio: ['pipe', 'pipe', 'inherit'] });
  const lines = createInterface({ input: tunnel.stdout });
  const [port] = await once(lines, 'line', { signal: AbortSignal.timeout(10000) });
  assert.match(port, /^\d+$/);
  browser = await chromium.launch({ headless: true,
    proxy: { server: `http://127.0.0.1:${port}` },
    args: ['--host-resolver-rules=MAP natan.tailcdc9d1.ts.net ~NOTFOUND'] });
  const page = await browser.newPage();
  const response = await page.goto('https://natan.tailcdc9d1.ts.net', { waitUntil: 'networkidle' });
  assert.equal(response.status(), 200);
  assert(await page.locator('[name="username"]').isVisible());
  const feed = await page.evaluate(async () => {
    const res = await fetch('/api/updates/android');
    return { status: res.status, data: await res.json() };
  });
  assert.equal(feed.status, 200);
  assert.equal(feed.data.packageName, 'br.roda.app');
  console.log('PASS: Chromium abriu login e catálogo HTTPS com DNS do servidor desabilitado; certificado validado.');
} finally {
  await browser?.close();
  if (tunnel && tunnel.exitCode === null) {
    const exited = once(tunnel, 'exit'); tunnel.stdin.end('\n'); await exited;
  }
  rmSync(dir, { recursive: true, force: true });
}
