#!/bin/sh
cd "$(dirname "$0")" || exit 1
python3 -B ops/preflight.py
code=$?
printf '\n按回车键退出'
read -r answer
exit "$code"
