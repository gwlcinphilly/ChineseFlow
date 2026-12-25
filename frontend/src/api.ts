import type {
  Article, ArticleListItem, ProgressSession, Word,
  Character, CharacterListItem, LearningStats,
  AISettings, AIGenerateResponse, WordItem,
  User, UserWordProgress, LearnedWord, ReadingHistory,
  ReadingWord, ReadingStats, UserAddedCharacter, UserStats
} from './types';

// Use environment variable for API URL, fallback to localhost for development
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api';
// Backend origin without the trailing /api - needed to resolve relative URLs the
// backend returns for statically-served files (e.g. /media/tts/... audio clips),
// which are served by the FastAPI app itself, not the frontend's own dev server.
const API_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');

async function parseOrThrow<T>(response: Response, fallbackMessage: string): Promise<T> {
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.detail || fallbackMessage);
  }
  return response.json();
}

export const api = {
  async getArticle(): Promise<Article> {
    const response = await fetch(`${API_BASE_URL}/article`);
    return parseOrThrow(response, 'Failed to fetch article');
  },

  async updateArticle(article: Article): Promise<Article> {
    const response = await fetch(`${API_BASE_URL}/article`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(article),
    });
    return parseOrThrow(response, 'Failed to update article');
  },

  async generateArticle(text: string): Promise<Article> {
    const response = await fetch(`${API_BASE_URL}/article/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    return parseOrThrow(response, 'Failed to generate article');
  },

  async listArticles(): Promise<ArticleListItem[]> {
    const response = await fetch(`${API_BASE_URL}/articles`);
    return parseOrThrow(response, 'Failed to list articles');
  },

  async selectArticle(articleId: number): Promise<Article> {
    const response = await fetch(`${API_BASE_URL}/articles/${articleId}/select`, {
      method: 'POST',
    });
    return parseOrThrow(response, 'Failed to select article');
  },

  async deleteArticle(articleId: number): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/articles/${articleId}`, {
      method: 'DELETE',
    });
    await parseOrThrow(response, 'Failed to delete article');
  },

  async updateArticleSentence(
    articleId: number,
    sentenceId: number,
    chinese: string,
    translation: string
  ): Promise<Article> {
    const response = await fetch(`${API_BASE_URL}/articles/${articleId}/sentences/${sentenceId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chinese, translation }),
    });
    return parseOrThrow(response, 'Failed to update sentence');
  },

  async deleteArticleSentence(articleId: number, sentenceId: number): Promise<Article> {
    const response = await fetch(`${API_BASE_URL}/articles/${articleId}/sentences/${sentenceId}`, {
      method: 'DELETE',
    });
    return parseOrThrow(response, 'Failed to delete sentence');
  },

  async getWordInfo(word: string): Promise<Word> {
    const response = await fetch(`${API_BASE_URL}/word/${encodeURIComponent(word)}`);
    if (!response.ok) throw new Error('Failed to fetch word info');
    return response.json();
  },

  async saveProgress(session: ProgressSession): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(session),
    });
    if (!response.ok) throw new Error('Failed to save progress');
  },

  async getProgress(): Promise<ProgressSession[]> {
    const response = await fetch(`${API_BASE_URL}/progress`);
    if (!response.ok) throw new Error('Failed to fetch progress');
    return response.json();
  },

  // ==================== Character Learning APIs ====================
  async addCharacter(character: Partial<Character>): Promise<{ id: number; message: string }> {
    const response = await fetch(`${API_BASE_URL}/characters`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(character),
    });
    if (!response.ok) throw new Error('Failed to add character');
    return response.json();
  },

  async getAllCharacters(): Promise<CharacterListItem[]> {
    const response = await fetch(`${API_BASE_URL}/characters`);
    if (!response.ok) throw new Error('Failed to fetch characters');
    return response.json();
  },

  async getTodaysCharacters(): Promise<CharacterListItem[]> {
    const response = await fetch(`${API_BASE_URL}/characters/today`);
    if (!response.ok) throw new Error('Failed to fetch today\'s characters');
    return response.json();
  },

  async getCharacterDetails(character: string): Promise<Character> {
    const response = await fetch(`${API_BASE_URL}/characters/${encodeURIComponent(character)}`);
    if (!response.ok) throw new Error('Failed to fetch character details');
    return response.json();
  },

  async updateCharacterProgress(characterId: number, proficiency?: number): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/characters/${characterId}/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ proficiency }),
    });
    if (!response.ok) throw new Error('Failed to update character progress');
  },

  async deleteCharacter(characterId: number): Promise<{ message: string }> {
    const response = await fetch(`${API_BASE_URL}/characters/${characterId}`, {
      method: 'DELETE',
    });
    if (!response.ok) throw new Error('Failed to delete character');
    return response.json();
  },

  async checkCharacterExists(character: string): Promise<{ character: string; exists: boolean }> {
    const response = await fetch(`${API_BASE_URL}/characters/check/${encodeURIComponent(character)}`);
    if (!response.ok) throw new Error('Failed to check character');
    return response.json();
  },

  // ==================== Stats API ====================
  async getLearningStats(): Promise<LearningStats> {
    const response = await fetch(`${API_BASE_URL}/stats`);
    if (!response.ok) throw new Error('Failed to fetch learning stats');
    return response.json();
  },

  // ==================== Settings APIs ====================
  async getSettings(): Promise<AISettings> {
    const response = await fetch(`${API_BASE_URL}/settings`);
    if (!response.ok) throw new Error('Failed to fetch settings');
    return response.json();
  },

  async saveSettings(settings: AISettings): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });
    if (!response.ok) throw new Error('Failed to save settings');
  },

  async testSettings(): Promise<{ valid: boolean; message: string }> {
    const response = await fetch(`${API_BASE_URL}/settings/test`, {
      method: 'POST',
    });
    if (!response.ok) throw new Error('Failed to test settings');
    return response.json();
  },

  // ==================== TTS APIs ====================
  async speak(text: string, engine?: string, voice?: string): Promise<{ audio_url: string }> {
    const response = await fetch(`${API_BASE_URL}/tts/speak`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, engine, voice }),
    });
    if (!response.ok) throw new Error('Failed to synthesize speech');
    const data: { audio_url: string } = await response.json();
    return { audio_url: `${API_ORIGIN}${data.audio_url}` };
  },

  // ==================== AI Generation APIs ====================
  async generateCharacterContent(character: string): Promise<AIGenerateResponse> {
    // Get settings from backend automatically
    const settings = await this.getSettings();
    
    const response = await fetch(`${API_BASE_URL}/ai/generate-content`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        character,
        provider: settings.provider,
        api_key: settings.apiKey,
        model: settings.model,
      }),
    });
    if (!response.ok) throw new Error('Failed to generate content');
    return response.json();
  },

  async generateCharacterImage(character: string, illustrationDesc: string): Promise<{ success: boolean; image_path?: string; error?: string }> {
    // Get settings from backend automatically
    const settings = await this.getSettings();
    
    const response = await fetch(`${API_BASE_URL}/ai/generate-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        character,
        illustration_desc: illustrationDesc,
        provider: settings.provider,
        api_key: settings.apiKey,
        model: settings.model,
      }),
    });
    if (!response.ok) throw new Error('Failed to generate image');
    return response.json();
  },

  async updateCharacterFull(characterId: number, data: Partial<Character>): Promise<{ id: number; message: string }> {
    const response = await fetch(`${API_BASE_URL}/characters/${characterId}/update`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error('Failed to update character');
    return response.json();
  },

  // ==================== Word Management APIs ====================
  async addWord(word: Partial<WordItem>): Promise<{ id: number; message: string }> {
    const response = await fetch(`${API_BASE_URL}/words`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(word),
    });
    if (!response.ok) throw new Error('Failed to add word');
    return response.json();
  },

  async getAllWords(): Promise<WordItem[]> {
    const response = await fetch(`${API_BASE_URL}/words`);
    if (!response.ok) throw new Error('Failed to fetch words');
    return response.json();
  },

  async getWordsByCharacter(characterId: number): Promise<WordItem[]> {
    const response = await fetch(`${API_BASE_URL}/words/character/${characterId}`);
    if (!response.ok) throw new Error('Failed to fetch character words');
    return response.json();
  },

  async getWordById(wordId: number): Promise<WordItem> {
    const response = await fetch(`${API_BASE_URL}/words/${wordId}`);
    if (!response.ok) throw new Error('Failed to fetch word');
    return response.json();
  },

  async updateWord(wordId: number, updates: Partial<WordItem>): Promise<{ message: string }> {
    const response = await fetch(`${API_BASE_URL}/words/${wordId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!response.ok) throw new Error('Failed to update word');
    return response.json();
  },

  async deleteWord(wordId: number): Promise<{ message: string }> {
    const response = await fetch(`${API_BASE_URL}/words/${wordId}`, {
      method: 'DELETE',
    });
    if (!response.ok) throw new Error('Failed to delete word');
    return response.json();
  },

  async generateWordContent(wordId: number): Promise<{ message: string; data?: any }> {
    const response = await fetch(`${API_BASE_URL}/words/${wordId}/generate`, {
      method: 'POST',
    });
    if (!response.ok) throw new Error('Failed to generate word content');
    return response.json();
  },

  // ==================== User Management APIs ====================
  async getUsers(): Promise<User[]> {
    const response = await fetch(`${API_BASE_URL}/users`);
    if (!response.ok) throw new Error('Failed to fetch users');
    return response.json();
  },

  async createUser(user: { username: string; display_name?: string; avatar?: string }): Promise<{ id: number; message: string }> {
    const response = await fetch(`${API_BASE_URL}/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(user),
    });
    if (!response.ok) throw new Error('Failed to create user');
    return response.json();
  },

  async getUser(userId: number): Promise<User> {
    const response = await fetch(`${API_BASE_URL}/users/${userId}`);
    if (!response.ok) throw new Error('Failed to fetch user');
    return response.json();
  },

  async updateUser(userId: number, updates: { display_name?: string; avatar?: string }): Promise<{ message: string }> {
    const response = await fetch(`${API_BASE_URL}/users/${userId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!response.ok) throw new Error('Failed to update user');
    return response.json();
  },

  async deleteUser(userId: number): Promise<{ message: string }> {
    const response = await fetch(`${API_BASE_URL}/users/${userId}`, {
      method: 'DELETE',
    });
    if (!response.ok) throw new Error('Failed to delete user');
    return response.json();
  },

  // ==================== User Word Progress APIs ====================
  async getUserWordProgress(userId: number): Promise<UserWordProgress[]> {
    const response = await fetch(`${API_BASE_URL}/users/${userId}/words/progress`);
    if (!response.ok) throw new Error('Failed to fetch word progress');
    return response.json();
  },

  async getUserLearnedWords(userId: number): Promise<LearnedWord[]> {
    const response = await fetch(`${API_BASE_URL}/users/${userId}/words/learned`);
    if (!response.ok) throw new Error('Failed to fetch learned words');
    return response.json();
  },

  async updateUserWordProgress(
    userId: number, 
    data: { word_text: string; word_id?: number; is_learned: boolean; proficiency?: number }
  ): Promise<{ message: string }> {
    const response = await fetch(`${API_BASE_URL}/users/${userId}/words/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error('Failed to update word progress');
    return response.json();
  },

  async isWordLearned(userId: number, wordText: string): Promise<{ word: string; is_learned: boolean }> {
    const response = await fetch(`${API_BASE_URL}/users/${userId}/words/${encodeURIComponent(wordText)}/learned`);
    if (!response.ok) throw new Error('Failed to check word learned status');
    return response.json();
  },

  // ==================== User Reading History APIs ====================
  async addReadingHistory(
    userId: number,
    data: {
      article_title?: string;
      sentence_id?: number;
      sentence_chinese?: string;
      duration_seconds?: number;
      words_encountered?: number;
      words?: string[];
    }
  ): Promise<{ id: number; message: string }> {
    const response = await fetch(`${API_BASE_URL}/users/${userId}/reading`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error('Failed to add reading history');
    return response.json();
  },

  async getUserReadingHistory(userId: number, limit?: number): Promise<ReadingHistory[]> {
    const url = limit 
      ? `${API_BASE_URL}/users/${userId}/reading?limit=${limit}`
      : `${API_BASE_URL}/users/${userId}/reading`;
    const response = await fetch(url);
    if (!response.ok) throw new Error('Failed to fetch reading history');
    return response.json();
  },

  async getUserReadingWords(userId: number, limit?: number): Promise<ReadingWord[]> {
    const url = limit 
      ? `${API_BASE_URL}/users/${userId}/reading/words?limit=${limit}`
      : `${API_BASE_URL}/users/${userId}/reading/words`;
    const response = await fetch(url);
    if (!response.ok) throw new Error('Failed to fetch reading words');
    return response.json();
  },

  async getUserReadingStats(userId: number): Promise<ReadingStats> {
    const response = await fetch(`${API_BASE_URL}/users/${userId}/reading/stats`);
    if (!response.ok) throw new Error('Failed to fetch reading stats');
    return response.json();
  },

  // ==================== User Added Characters APIs ====================
  async markCharacterAdded(userId: number, characterId: number): Promise<{ message: string }> {
    const response = await fetch(`${API_BASE_URL}/users/${userId}/characters/${characterId}/added`, {
      method: 'POST',
    });
    if (!response.ok) throw new Error('Failed to mark character as added');
    return response.json();
  },

  async getUserAddedCharacters(userId: number): Promise<UserAddedCharacter[]> {
    const response = await fetch(`${API_BASE_URL}/users/${userId}/characters/added`);
    if (!response.ok) throw new Error('Failed to fetch user added characters');
    return response.json();
  },

  async isCharacterAdded(userId: number, characterId: number): Promise<{ character_id: number; is_added: boolean }> {
    const response = await fetch(`${API_BASE_URL}/users/${userId}/characters/${characterId}/is-added`);
    if (!response.ok) throw new Error('Failed to check if character is added');
    return response.json();
  },

  // ==================== User Character Progress APIs ====================
  async getUserCharacterProgress(userId: number): Promise<any[]> {
    const response = await fetch(`${API_BASE_URL}/users/${userId}/progress`);
    if (!response.ok) throw new Error('Failed to fetch user character progress');
    return response.json();
  },

  async updateUserCharacterProgress(
    userId: number,
    data: { character_id: number; is_learned: boolean; proficiency?: number }
  ): Promise<{ message: string }> {
    const response = await fetch(`${API_BASE_URL}/users/${userId}/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error('Failed to update character progress');
    return response.json();
  },

  async getUserStats(userId: number): Promise<UserStats> {
    const response = await fetch(`${API_BASE_URL}/users/${userId}/stats`);
    if (!response.ok) throw new Error('Failed to fetch user stats');
    return response.json();
  },
};
