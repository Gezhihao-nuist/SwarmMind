#!/bin/sh
cd "$(dirname "$0")" || exit 1
export PYTHONDONTWRITEBYTECODE=1
python3 -m backend.app --open || { echo '服务启动失败，可直接打开 启动.html'; read -r answer; }
