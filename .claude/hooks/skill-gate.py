#!/usr/bin/env python3
"""PostToolUse (Edit/Write/MultiEdit): says which skills and tests apply to the edited area.

Each rule is announced once per session, so repeated edits do not cost context.
"""
import json, os, re, sys, tempfile

event = json.load(sys.stdin)
root = os.environ.get('CLAUDE_PROJECT_DIR') or os.getcwd()
path = (event.get('tool_input') or {}).get('file_path') or ''
rel = os.path.relpath(os.path.abspath(path), root) if path else ''
if not rel or rel.startswith('..'):
    sys.exit(0)

rules = json.load(open(os.path.join(root, '.claude', 'skill-map.json')))['rules']
hits = [r for r in rules if re.search(r['match'], rel)]
if not hits:
    sys.exit(0)

session = re.sub(r'[^A-Za-z0-9_-]', '', event.get('session_id') or 'none')
seen_file = os.path.join(tempfile.gettempdir(), f'roda-skill-gate-{session}.json')
try:
    seen = set(json.load(open(seen_file)))
except (OSError, ValueError):
    seen = set()
fresh = [r for r in hits if r['id'] not in seen]
if not fresh:
    sys.exit(0)

lines = [f'Roda harness: você editou {rel}.']
for r in fresh:
    lines.append(f"[{r['area']}] skills: {'; '.join(r['skills'])}. Testes antes de concluir: {'; '.join(r['tests'])}.")
    if r.get('warning'):
        lines.append('Atenção: ' + r['warning'])
lines.append('Carregue as skills que ainda não usou nesta tarefa com a ferramenta Skill.')

with open(seen_file, 'w') as f:
    json.dump(sorted(seen | {r['id'] for r in fresh}), f)
print(json.dumps({'hookSpecificOutput': {'hookEventName': 'PostToolUse', 'additionalContext': '\n'.join(lines)}}, ensure_ascii=False))
