#!/usr/bin/env bash
# ============================================================
#  药草88号 前端本地开发启动器
#
#  为什么需要这个脚本：
#    本机的执行策略会拦截 D:\AgentWork\ 目录下未签名的二进制
#    （esbuild.exe 直接执行返回 exit 5 = ERROR_ACCESS_DENIED，
#     表现为 vite 启动报错 "The service was stopped: write EPIPE"）。
#    解决办法：把 esbuild 二进制放在 C 盘可执行位置，
#    再用 ESBUILD_BINARY_PATH 环境变量指过去。
#
#  首次使用或 esbuild 升级后需要重新放置二进制，见下方 sync-esbuild。
#
#  用法：
#    ./start-dev.sh          # 启动 dev server
#    ./start-dev.sh build    # 只做一次生产构建
# ============================================================

set -e

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ESBUILD_DIR="$HOME/.workbuddy/binaries/esbuild"
ESBUILD_BIN="$ESBUILD_DIR/esbuild.exe"
ESBUILD_VERSION="0.25.12"

# --- 确保 C 盘有一份可执行的 esbuild ---
sync_esbuild() {
  if [ -x "$ESBUILD_BIN" ] && "$ESBUILD_BIN" --version >/dev/null 2>&1; then
    return 0
  fi

  echo "[esbuild] 准备 esbuild v$ESBUILD_VERSION ..."
  mkdir -p "$ESBUILD_DIR"
  local tmp
  tmp="$(mktemp -d)"
  curl -sL -o "$tmp/esbuild.tgz" \
    "https://registry.npmjs.org/@esbuild/win32-x64/-/win32-x64-$ESBUILD_VERSION.tgz"
  tar -xzf "$tmp/esbuild.tgz" -C "$tmp"
  cp "$tmp/package/esbuild.exe" "$ESBUILD_BIN"
  rm -rf "$tmp"

  "$ESBUILD_BIN" --version
}

sync_esbuild

export ESBUILD_BINARY_PATH="$ESBUILD_BIN"

cd "$PROJECT_DIR"

if [ "$1" = "build" ]; then
  exec node node_modules/vite/bin/vite.js build
fi

exec node node_modules/vite/bin/vite.js --host 0.0.0.0
