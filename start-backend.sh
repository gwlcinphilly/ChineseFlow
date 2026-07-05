#!/bin/bash

echo "🚀 Starting ChineseFlow Backend..."
echo "🗄️  Using Neon PostgreSQL database"

cd backend

# Load DATABASE_URL from repo-root .env (not committed, see .env.example)
if [ -f "../.env" ]; then
    export $(grep -v '^#' ../.env | xargs)
fi

if [ -z "$DATABASE_URL" ]; then
    echo "❌ DATABASE_URL is not set. Copy .env.example to .env and fill in your database URL."
    exit 1
fi

# Check if virtual environment exists
if [ ! -d "venv" ]; then
    echo "📦 Creating virtual environment..."
    python3 -m venv venv
fi

# Activate virtual environment
echo "🔧 Activating virtual environment..."
source venv/bin/activate

# Install dependencies
echo "📚 Installing dependencies..."
pip install -q -r requirements.txt

# Create data directory if it doesn't exist (for settings and other files)
mkdir -p data

# Start server
echo ""
echo "✅ Backend is ready!"
echo "📚 API Documentation: http://localhost:8000/docs"
echo "🗄️  Database: Neon PostgreSQL"
echo ""
python main.py
