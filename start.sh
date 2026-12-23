#!/usr/bin/env bash
# 同时启动前端（5173）与后端（3001）开发服务
set -e
cd "$(dirname "$0")"
npm start
