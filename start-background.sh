#!/bin/bash

# 后台启动 ChineseFlow 网站

echo "🎯 正在后台启动 ChineseFlow..."
echo ""

# 获取当前目录
PROJECT_DIR="$(pwd)"

# 从仓库根目录的 .env 加载 DATABASE_URL（不提交到 git，参考 .env.example）
if [ -f "$PROJECT_DIR/.env" ]; then
    export $(grep -v '^#' "$PROJECT_DIR/.env" | xargs)
fi

if [ -z "$DATABASE_URL" ]; then
    echo "❌ DATABASE_URL 未设置。复制 .env.example 为 .env 并填入数据库连接串。"
    exit 1
fi

# 启动后端（后台运行）
echo "🚀 启动后端服务..."
cd "$PROJECT_DIR/backend"

# 检查并激活虚拟环境
if [ ! -d "venv" ]; then
    echo "📦 创建虚拟环境..."
    python3 -m venv venv
fi

source venv/bin/activate
pip install -q -r requirements.txt 2>/dev/null
mkdir -p data

# 在后台启动后端
nohup python main.py > ../backend.log 2>&1 &
BACKEND_PID=$!
echo "✅ 后端已启动 (PID: $BACKEND_PID)"

# 等待后端启动
sleep 3

# 启动前端（后台运行）
echo "🚀 启动前端服务..."
cd "$PROJECT_DIR/frontend"

# 检查依赖
if [ ! -d "node_modules" ]; then
    echo "📦 安装前端依赖..."
    npm install
fi

# 在后台启动前端
nohup npm run dev > ../frontend.log 2>&1 &
FRONTEND_PID=$!
echo "✅ 前端已启动 (PID: $FRONTEND_PID)"

# 等待前端启动
sleep 3

echo ""
echo "========================================"
echo "✅ ChineseFlow 已在后台启动！"
echo "========================================"
echo ""
echo "📚 后端地址: http://localhost:8000"
echo "🌐 前端地址: http://localhost:5173"
echo ""
echo "📄 日志文件:"
echo "   - 后端日志: backend.log"
echo "   - 前端日志: frontend.log"
echo ""
echo "🛑 停止服务:"
echo "   ./stop-background.sh"
echo ""
echo "📋 查看进程:"
echo "   ps aux | grep -E 'python main.py|npm run dev'"
echo ""

# 保存 PID 到文件
echo "$BACKEND_PID" > .backend.pid
echo "$FRONTEND_PID" > .frontend.pid
