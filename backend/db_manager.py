"""
Database Manager - PostgreSQL Primary
Local dev connects directly to Neon via DATABASE_URL. The mirror-hosted production
deployment points DATABASE_URL at the local door-db Postgres instead, with Neon kept
as a fallback via NEON_DATABASE_URL (see get_fallback_postgres_url).
"""
import os
import sqlite3
from pathlib import Path
from typing import Optional, Dict, Any

# Try to import psycopg2
try:
    import psycopg2
    from psycopg2.extras import RealDictCursor
    POSTGRES_AVAILABLE = True
except ImportError:
    POSTGRES_AVAILABLE = False

# Database configuration (legacy - for migration only)
DB_PATH = Path(__file__).parent / "data" / "chinese_learning.db"


def get_db_type() -> str:
    """Always use PostgreSQL as primary database"""
    # Always return postgresql - we use Neon for all environments
    return 'postgresql'


def get_postgres_url() -> Optional[str]:
    """Get the primary PostgreSQL connection URL
    Priority:
    1. DATABASE_URL environment variable
    2. Settings file (for backward compatibility)
    """
    # Check environment variable first
    env_url = os.getenv('DATABASE_URL')
    if env_url:
        return env_url

    # Fall back to settings file
    try:
        from settings_manager import load_settings
        settings = load_settings()
        db_config = settings.get('database', {})
        url = db_config.get('postgresql_url')
        if url:
            return url
    except Exception:
        pass

    return None


def get_fallback_postgres_url() -> Optional[str]:
    """Get the fallback (Neon) PostgreSQL URL, used when the primary connection fails.

    Only set on the mirror-hosted production deployment, where DATABASE_URL points at
    the local door-db Postgres and NEON_DATABASE_URL points at Neon as a backup. Local
    dev doesn't set this, so it has no effect there - DATABASE_URL (Neon) is the only URL.
    """
    return os.getenv('NEON_DATABASE_URL')


class PostgresCursorWrapper:
    """Wrapper to convert SQLite-style ? placeholders to PostgreSQL %s"""
    def __init__(self, cursor):
        self.cursor = cursor
    
    def execute(self, query, params=None):
        # Convert ? to %s for PostgreSQL
        converted_query = query.replace('?', '%s')
        if params:
            return self.cursor.execute(converted_query, params)
        return self.cursor.execute(converted_query)
    
    def fetchone(self):
        return self.cursor.fetchone()
    
    def fetchall(self):
        return self.cursor.fetchall()
    
    def __getattr__(self, name):
        return getattr(self.cursor, name)


class PostgresConnectionWrapper:
    """Wrapper to return wrapped cursor"""
    def __init__(self, conn):
        self.conn = conn
    
    def cursor(self):
        return PostgresCursorWrapper(self.conn.cursor())
    
    def commit(self):
        return self.conn.commit()
    
    def rollback(self):
        return self.conn.rollback()
    
    def close(self):
        return self.conn.close()
    
    def __getattr__(self, name):
        return getattr(self.conn, name)


def get_db():
    """Get database connection (SQLite or PostgreSQL) - returns connection directly"""
    db_type = get_db_type()
    
    if db_type == 'postgresql':
        if not POSTGRES_AVAILABLE:
            raise RuntimeError("PostgreSQL support not available. Install psycopg2: pip install psycopg2-binary")
        
        url = get_postgres_url()
        if not url:
            raise RuntimeError("PostgreSQL URL not configured in settings")

        # connect_timeout is critical: without it, a stalled connection attempt (network
        # hiccup, Neon cold-start, connection limit) can hang forever. Since routes are
        # async def but this call is blocking, an unbounded hang here freezes the entire
        # app for every user, not just the request that triggered it.
        try:
            conn = psycopg2.connect(url, connect_timeout=10)
        except psycopg2.OperationalError as primary_error:
            fallback_url = get_fallback_postgres_url()
            if not fallback_url:
                raise
            print(f"Primary database connection failed ({primary_error}); falling back to Neon")
            conn = psycopg2.connect(fallback_url, connect_timeout=10)

        # Use RealDictCursor for dictionary-like access
        conn.cursor_factory = RealDictCursor
        return PostgresConnectionWrapper(conn)
    else:
        # SQLite
        DB_PATH.parent.mkdir(exist_ok=True)
        conn = sqlite3.connect(str(DB_PATH))
        conn.row_factory = sqlite3.Row
        return conn


def init_postgres_tables(cursor):
    """Initialize PostgreSQL tables"""
    # Characters table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS characters (
            id SERIAL PRIMARY KEY,
            character TEXT NOT NULL UNIQUE,
            pinyin TEXT,
            alt_pinyin TEXT,
            radical TEXT,
            stroke_count INTEGER,
            stroke_order TEXT,
            illustration_desc TEXT,
            illustration_image TEXT,
            rhyme_text TEXT,
            ancient_forms JSONB,
            etymology TEXT,
            word_groups JSONB,
            famous_quotes JSONB,
            character_structure JSONB,
            meaning TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    
    # Character progress
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS character_progress (
            id SERIAL PRIMARY KEY,
            character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
            learned_date DATE DEFAULT CURRENT_DATE,
            review_count INTEGER DEFAULT 0,
            last_reviewed TIMESTAMP,
            proficiency INTEGER DEFAULT 0
        )
    """)
    
    # Character schedule
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS character_schedule (
            id SERIAL PRIMARY KEY,
            character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
            scheduled_date DATE NOT NULL,
            is_learned BOOLEAN DEFAULT FALSE
        )
    """)
    
    # Words table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS words (
            id SERIAL PRIMARY KEY,
            word TEXT NOT NULL,
            pinyin TEXT,
            chinese_meaning TEXT,
            english_translation TEXT,
            example_sentence TEXT,
            character_id INTEGER REFERENCES characters(id) ON DELETE CASCADE,
            display BOOLEAN DEFAULT FALSE,
            is_ai_generated BOOLEAN DEFAULT FALSE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    
    # Users table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id SERIAL PRIMARY KEY,
            username TEXT NOT NULL UNIQUE,
            display_name TEXT,
            avatar TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    
    # User character progress
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS user_character_progress (
            id SERIAL PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
            learned_date DATE DEFAULT CURRENT_DATE,
            review_count INTEGER DEFAULT 0,
            last_reviewed TIMESTAMP,
            proficiency INTEGER DEFAULT 0,
            is_learned BOOLEAN DEFAULT FALSE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(user_id, character_id)
        )
    """)
    
    # Insert default user
    cursor.execute("""
        INSERT INTO users (id, username, display_name)
        VALUES (1, 'default', 'Default User')
        ON CONFLICT (id) DO NOTHING
    """)
    
    # User word progress - track learned words per user
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS user_word_progress (
            id SERIAL PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            word_id INTEGER NOT NULL REFERENCES words(id) ON DELETE CASCADE,
            word_text TEXT NOT NULL,
            is_learned BOOLEAN DEFAULT FALSE,
            learned_date DATE DEFAULT CURRENT_DATE,
            review_count INTEGER DEFAULT 0,
            last_reviewed TIMESTAMP,
            proficiency INTEGER DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(user_id, word_id)
        )
    """)
    
    # User reading history - track reading sessions
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS user_reading_history (
            id SERIAL PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            article_title TEXT,
            sentence_id INTEGER,
            sentence_chinese TEXT,
            read_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            duration_seconds INTEGER DEFAULT 0,
            words_encountered INTEGER DEFAULT 0
        )
    """)
    
    # User reading words - track words encountered during reading
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS user_reading_words (
            id SERIAL PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            reading_history_id INTEGER REFERENCES user_reading_history(id) ON DELETE CASCADE,
            word_text TEXT NOT NULL,
            word_id INTEGER REFERENCES words(id) ON DELETE SET NULL,
            encounter_count INTEGER DEFAULT 1,
            first_encounter_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            last_encounter_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(user_id, word_text)
        )
    """)
    
    # User added characters - track characters added by each user
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS user_added_characters (
            id SERIAL PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            character_id INTEGER NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
            added_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(user_id, character_id)
        )
    """)

    # Articles - reading practice paragraphs (manual upload, AI generated, or seed sample)
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS articles (
            id SERIAL PRIMARY KEY,
            title TEXT NOT NULL,
            level TEXT NOT NULL DEFAULT 'intermediate',
            source TEXT DEFAULT 'manual',
            is_current BOOLEAN DEFAULT FALSE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    # Article sentences - ordered sentences belonging to an article
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS article_sentences (
            id SERIAL PRIMARY KEY,
            article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
            sentence_order INTEGER NOT NULL,
            chinese TEXT NOT NULL,
            pinyin TEXT,
            translation TEXT,
            words TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)


def init_db():
    """Initialize database tables"""
    db_type = get_db_type()
    
    conn = get_db()
    cursor = conn.cursor()
    
    if db_type == 'postgresql':
        init_postgres_tables(cursor)
    else:
        # SQLite - use existing init code
        _init_sqlite_tables(cursor)
    
    conn.commit()
    conn.close()
    
    print(f"✅ Database initialized ({db_type})")


def _init_sqlite_tables(cursor):
    """Initialize SQLite tables (existing code)"""
    # Characters table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS characters (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            character TEXT NOT NULL UNIQUE,
            pinyin TEXT,
            alt_pinyin TEXT,
            radical TEXT,
            stroke_count INTEGER,
            stroke_order TEXT,
            illustration_desc TEXT,
            illustration_image TEXT,
            rhyme_text TEXT,
            ancient_forms TEXT,
            etymology TEXT,
            word_groups TEXT,
            famous_quotes TEXT,
            character_structure TEXT,
            meaning TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    
    # Character progress
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS character_progress (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            character_id INTEGER NOT NULL,
            learned_date DATE DEFAULT CURRENT_DATE,
            review_count INTEGER DEFAULT 0,
            last_reviewed TIMESTAMP,
            proficiency INTEGER DEFAULT 0,
            FOREIGN KEY (character_id) REFERENCES characters(id)
        )
    """)
    
    # Character schedule
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS character_schedule (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            character_id INTEGER NOT NULL,
            scheduled_date DATE NOT NULL,
            is_learned BOOLEAN DEFAULT FALSE,
            FOREIGN KEY (character_id) REFERENCES characters(id)
        )
    """)
    
    # Words table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS words (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            word TEXT NOT NULL,
            pinyin TEXT,
            chinese_meaning TEXT,
            english_translation TEXT,
            example_sentence TEXT,
            character_id INTEGER,
            display BOOLEAN DEFAULT FALSE,
            is_ai_generated BOOLEAN DEFAULT FALSE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (character_id) REFERENCES characters(id)
        )
    """)
    
    # Users table
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE,
            display_name TEXT,
            avatar TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    
    # User character progress
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS user_character_progress (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            character_id INTEGER NOT NULL,
            learned_date DATE DEFAULT CURRENT_DATE,
            review_count INTEGER DEFAULT 0,
            last_reviewed TIMESTAMP,
            proficiency INTEGER DEFAULT 0,
            is_learned BOOLEAN DEFAULT FALSE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (character_id) REFERENCES characters(id),
            UNIQUE(user_id, character_id)
        )
    """)
    
    # Insert default user
    cursor.execute("""
        INSERT OR IGNORE INTO users (id, username, display_name) 
        VALUES (1, 'default', 'Default User')
    """)
    
    # User word progress - track learned words per user
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS user_word_progress (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            word_id INTEGER,
            word_text TEXT NOT NULL,
            is_learned BOOLEAN DEFAULT FALSE,
            learned_date DATE DEFAULT CURRENT_DATE,
            review_count INTEGER DEFAULT 0,
            last_reviewed TIMESTAMP,
            proficiency INTEGER DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (word_id) REFERENCES words(id) ON DELETE CASCADE,
            UNIQUE(user_id, word_text)
        )
    """)
    
    # User reading history - track reading sessions
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS user_reading_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            article_title TEXT,
            sentence_id INTEGER,
            sentence_chinese TEXT,
            read_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            duration_seconds INTEGER DEFAULT 0,
            words_encountered INTEGER DEFAULT 0,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
    """)
    
    # User reading words - track words encountered during reading
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS user_reading_words (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            reading_history_id INTEGER,
            word_text TEXT NOT NULL,
            word_id INTEGER,
            encounter_count INTEGER DEFAULT 1,
            first_encounter_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            last_encounter_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (reading_history_id) REFERENCES user_reading_history(id) ON DELETE CASCADE,
            FOREIGN KEY (word_id) REFERENCES words(id) ON DELETE SET NULL,
            UNIQUE(user_id, word_text)
        )
    """)
    
    # User added characters - track characters added by each user
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS user_added_characters (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            character_id INTEGER NOT NULL,
            added_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE,
            UNIQUE(user_id, character_id)
        )
    """)

    # Articles - reading practice paragraphs (manual upload, AI generated, or seed sample)
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS articles (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            level TEXT NOT NULL DEFAULT 'intermediate',
            source TEXT DEFAULT 'manual',
            is_current BOOLEAN DEFAULT FALSE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    # Article sentences - ordered sentences belonging to an article
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS article_sentences (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            article_id INTEGER NOT NULL,
            sentence_order INTEGER NOT NULL,
            chinese TEXT NOT NULL,
            pinyin TEXT,
            translation TEXT,
            words TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE
        )
    """)
