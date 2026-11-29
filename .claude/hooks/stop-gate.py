#!/usr/bin/env python3
"""Stop: when code changed since the last commit, npm test must pass before the turn ends."""
import json, os, subprocess, sys

event = json.load(sys.stdin)
if event.get('stop_hook_active'):
    sys.exit(0)  # Already blocked once this turn: let Claude report the failure instead of looping.
root = os.environ.get('CLAUDE_PROJECT_DIR') or os.getcwd()
status = subprocess.run(['git', '-C', root, 'status', '--porcelain', '--', 'server', 'public', 'desktop', 'test', 'scripts', 'package.json'],
                        capture_output=True, text=True)
if status.returncode != 0 or not status.stdout.strip():
    sys.exit(0)
try:
    run = subprocess.run(['npm', 'test'], cwd=root, capture_output=True, text=True, timeout=180)
except subprocess.TimeoutExpired:
    print(json.dumps({'decision': 'block', 'reason': 'Roda harness: npm test passou de 180 s. Investigue antes de concluir.'}, ensure_ascii=False))
    sys.exit(0)
if run.returncode != 0:
    lines = (run.stdout + run.stderr).strip().splitlines()
    failing = [l for l in lines if any(k in l for k in ('✖', 'not ok', 'Error', 'expected', 'actual'))]
    tail = '\n'.join((failing or lines)[-40:])
    print(json.dumps({'decision': 'block', 'reason': 'Roda harness: há mudanças de código e npm test falhou. Corrija (superpowers:systematic-debugging) antes de concluir.\n' + tail}, ensure_ascii=False))
