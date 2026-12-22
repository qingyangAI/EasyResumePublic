#!/bin/zsh
set -eu
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
cd "$(dirname "$0")/.."
name=ai.qingyang.easyresume.studio
url=http://127.0.0.1:4618
if [[ "${1:-}" == --stop ]]; then
  launchctl remove "$name"
  exit
fi
if ! curl --max-time 2 -fsS "$url/api/studio?action=status" 2>/dev/null | grep -q '"configured"'; then
  [[ -d node_modules ]] || npm ci
  [[ -f dist/index.html ]] || npm run build
  if ! launchctl list "$name" >/dev/null 2>&1; then
    log="$HOME/Library/Logs/EasyResume.log"
    launchctl submit -l "$name" -o "$log" -e "$log" -- /bin/zsh -c 'cd "$1" && exec "$2" server/start.mjs' easyresume "$PWD" "$(command -v node)"
  fi
fi
for attempt in {1..20}; do
  if curl --max-time 3 -fsS "$url/api/studio?action=status" 2>/dev/null | grep -q '"configured"'; then
    echo "$url"
    if [[ "${1:-}" != --headless ]]; then open "$url"; fi
    exit 0
  fi
  sleep 0.3
done
echo '工作台启动失败，请检查 4618 端口和 ~/Library/Logs/EasyResume.log'
exit 1
