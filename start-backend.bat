@echo off
echo 🚀 Starting ChineseFlow Backend...
echo 🗄️  Using Neon PostgreSQL database

cd backend

REM Load DATABASE_URL from repo-root .env (not committed, see .env.example)
for /f "usebackq tokens=1,* delims==" %%A in ("..\.env") do set %%A=%%B

if "%DATABASE_URL%"=="" (
    echo DATABASE_URL is not set. Copy .env.example to .env and fill in your database URL.
    exit /b 1
)

REM Check if virtual environment exists
if not exist "venv\" (
    echo 📦 Creating virtual environment...
    python -m venv venv
)

REM Activate virtual environment
echo 🔧 Activating virtual environment...
call venv\Scripts\activate

REM Install dependencies
echo 📚 Installing dependencies...
pip install -q -r requirements.txt

REM Create data directory if it doesn't exist
if not exist "data\" mkdir data

REM Start server
echo.
echo ✅ Backend is ready!
echo 📚 API Documentation: http://localhost:8000/docs
echo 🗄️  Database: Neon PostgreSQL
echo.
python main.py
