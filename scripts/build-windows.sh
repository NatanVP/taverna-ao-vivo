#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
npm run pack:windows
python3 - <<'PY'
from pathlib import Path
base=Path('dist/Roda-win32-x64')
files=sorted(x for x in base.rglob('*') if x.is_file())
dirs=sorted((x for x in base.rglob('*') if x.is_dir()),key=lambda p:len(p.parts),reverse=True)
Path('tools/windows/uninstall-files.nsh').write_text('\n'.join('Delete "$INSTDIR\\'+str(p.relative_to(base)).replace('/','\\')+'"' for p in files)+'\n'+'\n'.join('RMDir "$INSTDIR\\'+str(p.relative_to(base)).replace('/','\\')+'"' for p in dirs)+'\n')
PY
"${MAKENSIS:-makensis}" tools/windows/installer.nsi
