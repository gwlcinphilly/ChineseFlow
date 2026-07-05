#!/bin/bash

# 停止后台运行的 ChineseFlow
echo "🛑 正在停止 ChineseFlow..."

# 从 PID 文件读取并停止进程
if [ -f .backend.pid ]; then
    BACKEND_PID=$(cat .backend.pid)
    if ps -p $BACKEND_PID > /dev/null 2>&1; then
        kill $BACKEND_PID
        echo "✅ 后端已停止 (PID: $BACKEND_PID)"
    else
        echo "⚠️ 后端进程不存在"
    fi
    rm .backend.pid
fi

if [ -f .frontend.pid ]; then
    FRONTEND_PID=$(cat .frontend.pid)
    if ps -p $FRONTEND_PID > /dev/null 2>&1; then
        kill $FRONTEND_PID
        echo "✅ 前端已停止 (PID: $FRONTEND_PID)"
    else
        echo "⚠️ 前端进程不存在"
    fi
    rm .frontend.pid
fi

# 清理可能残留的进程
echo "🧹 清理残留进程..."
pkill -f "python main.py" 2>/dev/null
pkill -f "npm run dev" 2>/dev/null

echo ""
echo "✅ 所有服务已停止！"
