#!/usr/bin/env sh
# 匠心 JiangXin 安装脚本
# 用法：./install.sh [dsh|agents|claude|codex|<skills 根目录>] [--force]
#   dsh     → ${DSH_HOME:-~/.dsh}/skills/jiangxin              （DeepSeek Harness，默认）
#   agents  → ${DSH_AGENTS_HOME:-~/.agents}/skills/jiangxin
#   claude  → ~/.claude/skills/jiangxin
#   codex   → ~/.codex/skills/jiangxin
set -e

TARGET="dsh"
FORCE=0
for arg in "$@"; do
  case "$arg" in
    --force|-f) FORCE=1 ;;
    *) TARGET="$arg" ;;
  esac
done

SRC="$(cd "$(dirname "$0")" && pwd)"
case "$TARGET" in
  dsh)    ROOT="${DSH_HOME:-$HOME/.dsh}/skills" ;;
  agents) ROOT="${DSH_AGENTS_HOME:-$HOME/.agents}/skills" ;;
  claude) ROOT="$HOME/.claude/skills" ;;
  codex)  ROOT="$HOME/.codex/skills" ;;
  *)      ROOT="$TARGET" ;;
esac
DEST="$ROOT/jiangxin"

if [ -d "$DEST" ] && [ "$(cd "$DEST" && pwd)" = "$SRC" ]; then
  echo "已经装在这里（这个目录就是 skill 本身）：$DEST"
  exit 0
fi

if [ -e "$DEST" ]; then
  if [ "$FORCE" -ne 1 ]; then
    echo "目标已存在：$DEST"
    echo "加 --force 覆盖更新。"
    exit 1
  fi
  rm -rf "$DEST"
fi

mkdir -p "$DEST"
for item in SKILL.md references assets scripts LICENSE; do
  if [ ! -e "$SRC/$item" ]; then
    echo "缺少 $item：请在仓库根目录运行本脚本。" >&2
    exit 1
  fi
  cp -R "$SRC/$item" "$DEST/"
done

echo "已安装到：$DEST"
echo "DeepSeek Harness 会自动发现新 skill：直接提网页需求，或输入 /jiangxin。"
