import React, { useState, useEffect, useRef, useCallback } from 'react';
import type { Article, ArticleListItem, Word } from '../types';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import { useSpeech } from '../hooks/useSpeech';
import { WordTooltip } from './WordTooltip';
import { useUser } from '../contexts/UserContext';
import { api } from '../api';

interface ArticleReaderProps {
  article: Article;
  onArticleChanged?: () => void;
}

export const ArticleReader: React.FC<ArticleReaderProps> = ({ article, onArticleChanged }) => {
  const { currentUser } = useUser();
  const [showPinyin, setShowPinyin] = useState(true);
  const [showTranslation, setShowTranslation] = useState(true);
  const [selectedWord, setSelectedWord] = useState<{
    word: Word;
    position: { x: number; y: number };
  } | null>(null);
  const [highlightedCharIndex, setHighlightedCharIndex] = useState<number>(-1);
  const [readStartTime, setReadStartTime] = useState<number | null>(null);
  const [encounteredWords, setEncounteredWords] = useState<Set<string>>(new Set());
  const [showGenerator, setShowGenerator] = useState(false);
  const [generateText, setGenerateText] = useState('');
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);

  const [showLibrary, setShowLibrary] = useState(false);
  const [library, setLibrary] = useState<ArticleListItem[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [libraryBusyId, setLibraryBusyId] = useState<number | null>(null);

  const [editingSentenceId, setEditingSentenceId] = useState<number | null>(null);
  const [editChinese, setEditChinese] = useState('');
  const [editTranslation, setEditTranslation] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const {
    isListening,
    transcript,
    startListening,
    stopListening,
    isSupported: speechRecognitionSupported,
    error: recognitionError,
  } = useSpeechRecognition();

  const { speak, pause: pauseSpeaking, resume: resumeSpeaking, isSpeaking, isPaused } = useSpeech();

  const articleRef = useRef<HTMLDivElement>(null);

  // Record reading start time
  useEffect(() => {
    setReadStartTime(Date.now());
    return () => {
      // Record reading history when component unmounts
      if (readStartTime && currentUser) {
        const duration = Math.floor((Date.now() - readStartTime) / 1000);
        if (duration > 5) {
          recordReadingSession(duration);
        }
      }
    };
  }, [currentUser]);

  const recordReadingSession = useCallback(async (duration: number) => {
    if (!currentUser) return;
    
    try {
      // Get all words from article
      const allWords = article.sentences.flatMap(s => s.words.map(w => w.text));
      const uniqueWords = Array.from(new Set(allWords));
      
      await api.addReadingHistory(currentUser.id, {
        article_title: article.title,
        duration_seconds: duration,
        words_encountered: uniqueWords.length,
        words: uniqueWords,
      });
    } catch (error) {
      console.error('Failed to record reading history:', error);
    }
  }, [currentUser, article]);

  // Record word when clicked
  const recordWordEncounter = useCallback(async (wordText: string) => {
    if (!currentUser) return;
    
    setEncounteredWords(prev => {
      const newSet = new Set(prev);
      newSet.add(wordText);
      return newSet;
    });
  }, [currentUser]);

  // Highlight matching text based on speech recognition transcript
  useEffect(() => {
    if (transcript) {
      const cleanTranscript = transcript.replace(/[^\u4e00-\u9fa5]/g, '');
      const fullText = article.sentences.map(s => s.chinese).join('');
      const cleanFullText = fullText.replace(/[^\u4e00-\u9fa5]/g, '');

      const matchIndex = cleanFullText.indexOf(cleanTranscript);
      if (matchIndex !== -1) {
        setHighlightedCharIndex(matchIndex + cleanTranscript.length - 1);
      }
    }
  }, [transcript, article]);

  const handleWordClick = (e: React.MouseEvent, word: Word) => {
    e.stopPropagation();
    const rect = (e.target as HTMLElement).getBoundingClientRect();
    setSelectedWord({
      word,
      position: {
        x: rect.left + rect.width / 2,
        y: rect.top,
      },
    });
    
    // Record word encounter
    recordWordEncounter(word.text);
  };

  const handleSpeakSentence = (sentenceIndex: number) => {
    const sentence = article.sentences[sentenceIndex];
    speak(sentence.chinese, (charIndex) => {
      let absoluteIndex = 0;
      for (let i = 0; i < sentenceIndex; i++) {
        absoluteIndex += article.sentences[i].chinese.length;
      }
      setHighlightedCharIndex(absoluteIndex + charIndex);
    });
  };

  const handleSpeakAll = () => {
    const fullText = article.sentences.map(s => s.chinese).join('');
    speak(fullText, (charIndex) => {
      setHighlightedCharIndex(charIndex);
    });
  };

  const handlePlayPauseToggle = () => {
    if (!isSpeaking) {
      handleSpeakAll();
    } else if (isPaused) {
      resumeSpeaking();
    } else {
      pauseSpeaking();
    }
  };

  const handleGenerateArticle = async () => {
    if (!generateText.trim()) {
      setGenerateError('请输入中文段落');
      return;
    }

    setGenerating(true);
    setGenerateError(null);

    try {
      await api.generateArticle(generateText.trim());
      setGenerateText('');
      setShowGenerator(false);
      onArticleChanged?.();
    } catch (err) {
      setGenerateError(err instanceof Error ? err.message : '生成文章失败，请重试。');
    } finally {
      setGenerating(false);
    }
  };

  const loadLibrary = useCallback(async () => {
    setLibraryLoading(true);
    setLibraryError(null);
    try {
      const items = await api.listArticles();
      setLibrary(items);
    } catch (err) {
      setLibraryError(err instanceof Error ? err.message : '加载文章库失败。');
    } finally {
      setLibraryLoading(false);
    }
  }, []);

  const toggleLibrary = () => {
    const next = !showLibrary;
    setShowLibrary(next);
    if (next) {
      loadLibrary();
    }
  };

  const handleSelectArticle = async (articleId: number) => {
    if (articleId === article.id) return;
    setLibraryBusyId(articleId);
    setLibraryError(null);
    try {
      await api.selectArticle(articleId);
      onArticleChanged?.();
      await loadLibrary();
    } catch (err) {
      setLibraryError(err instanceof Error ? err.message : '切换文章失败。');
    } finally {
      setLibraryBusyId(null);
    }
  };

  const handleDeleteArticle = async (articleId: number, title: string) => {
    if (!window.confirm(`确定要删除文章「${title}」吗？此操作不可恢复。`)) return;
    setLibraryBusyId(articleId);
    setLibraryError(null);
    try {
      await api.deleteArticle(articleId);
      onArticleChanged?.();
      await loadLibrary();
    } catch (err) {
      setLibraryError(err instanceof Error ? err.message : '删除文章失败。');
    } finally {
      setLibraryBusyId(null);
    }
  };

  const handleStartEdit = (sentenceId: number, chinese: string, translation: string) => {
    setEditingSentenceId(sentenceId);
    setEditChinese(chinese);
    setEditTranslation(translation);
    setEditError(null);
  };

  const handleCancelEdit = () => {
    setEditingSentenceId(null);
    setEditError(null);
  };

  const handleSaveEdit = async (sentenceId: number) => {
    if (!article.id) return;
    if (!editChinese.trim()) {
      setEditError('句子内容不能为空');
      return;
    }

    setSavingEdit(true);
    setEditError(null);
    try {
      await api.updateArticleSentence(article.id, sentenceId, editChinese.trim(), editTranslation.trim());
      setEditingSentenceId(null);
      onArticleChanged?.();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : '保存失败，请重试。');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteSentence = async (sentenceId: number) => {
    if (!article.id) return;
    if (!window.confirm('确定要删除这句话吗？')) return;

    try {
      await api.deleteArticleSentence(article.id, sentenceId);
      onArticleChanged?.();
    } catch (err) {
      alert(err instanceof Error ? err.message : '删除句子失败。');
    }
  };

  const getCharacterIndex = (sentenceIndex: number, wordIndex: number, charIndex: number) => {
    let index = 0;
    for (let i = 0; i < sentenceIndex; i++) {
      index += article.sentences[i].chinese.length;
    }
    for (let j = 0; j < wordIndex; j++) {
      index += article.sentences[sentenceIndex].words[j].text.length;
    }
    index += charIndex;
    return index;
  };

  const isCharHighlighted = (sentenceIndex: number, wordIndex: number, charIndex: number) => {
    const index = getCharacterIndex(sentenceIndex, wordIndex, charIndex);
    return index <= highlightedCharIndex;
  };

  return (
    <div className="space-y-6">
      {/* Reading Stats */}
      {currentUser && encounteredWords.size > 0 && (
        <div className="glass-card bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/20 dark:to-indigo-900/20">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">本次阅读已记录词语</p>
              <p className="text-2xl font-bold text-blue-600 dark:text-blue-400">
                {encounteredWords.size} <span className="text-sm font-normal text-gray-500">个</span>
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-gray-500">点击词语可查看详情并标记为已学习</p>
            </div>
          </div>
        </div>
      )}

      {/* AI Article Generator */}
      <div className="glass-card">
        <button
          onClick={() => setShowGenerator(!showGenerator)}
          className="flex items-center justify-between w-full text-left"
        >
          <span className="font-semibold text-surface-700 dark:text-surface-300 flex items-center gap-2">
            <span>✨</span>
            AI 生成阅读文章
          </span>
          <span className="text-surface-400 transition-transform" style={{ transform: showGenerator ? 'rotate(180deg)' : 'none' }}>
            ▾
          </span>
        </button>

        {showGenerator && (
          <div className="mt-4 space-y-3">
            <p className="text-sm text-surface-500 dark:text-surface-400">
              粘贴一段中文，AI 会自动生成拼音、逐词释义和整句翻译，保存为新文章并设为当前阅读内容。
            </p>
            <textarea
              value={generateText}
              onChange={(e) => setGenerateText(e.target.value)}
              placeholder="例如：秋天到了，树叶变黄了，天气也凉快了..."
              rows={5}
              className="input chinese-text text-lg"
              disabled={generating}
            />

            {generateError && (
              <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl text-red-600 dark:text-red-400 text-sm">
                {generateError}
              </div>
            )}

            <button
              onClick={handleGenerateArticle}
              disabled={generating}
              className={`btn btn-primary ${generating ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              {generating ? (
                <>
                  <span className="spinner mr-2 w-4 h-4 border-2" />
                  生成中...
                </>
              ) : (
                <>
                  <span className="mr-2">✨</span>
                  生成文章
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Article Library */}
      <div className="glass-card">
        <button
          onClick={toggleLibrary}
          className="flex items-center justify-between w-full text-left"
        >
          <span className="font-semibold text-surface-700 dark:text-surface-300 flex items-center gap-2">
            <span>📚</span>
            我的文章库
          </span>
          <span className="text-surface-400 transition-transform" style={{ transform: showLibrary ? 'rotate(180deg)' : 'none' }}>
            ▾
          </span>
        </button>

        {showLibrary && (
          <div className="mt-4 space-y-3">
            {libraryError && (
              <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl text-red-600 dark:text-red-400 text-sm">
                {libraryError}
              </div>
            )}

            {libraryLoading ? (
              <p className="text-sm text-surface-400">加载中...</p>
            ) : library.length === 0 ? (
              <p className="text-sm text-surface-400">暂无保存的文章。</p>
            ) : (
              <div className="space-y-2">
                {library.map((item) => (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between p-3 rounded-xl border ${
                      item.is_current
                        ? 'border-primary-300 bg-primary-50 dark:bg-primary-900/20 dark:border-primary-800'
                        : 'border-surface-200 dark:border-surface-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="chinese-text font-medium truncate">{item.title}</span>
                        {item.is_current && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-primary-500 text-white shrink-0">当前</span>
                        )}
                      </div>
                      <p className="text-xs text-surface-400 mt-0.5">
                        {item.sentence_count} 句 · {item.source === 'ai_generated' ? 'AI 生成' : item.source === 'sample' ? '示例' : '手动上传'}
                      </p>
                    </div>
                    <div className="flex gap-2 shrink-0 ml-3">
                      {!item.is_current && (
                        <button
                          onClick={() => handleSelectArticle(item.id)}
                          disabled={libraryBusyId === item.id}
                          className="text-sm text-primary-500 hover:text-primary-600 font-medium disabled:opacity-50"
                        >
                          切换
                        </button>
                      )}
                      <button
                        onClick={() => handleDeleteArticle(item.id, item.title)}
                        disabled={libraryBusyId === item.id}
                        className="text-sm text-red-400 hover:text-red-500 font-medium disabled:opacity-50"
                      >
                        删除
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="glass-card">
        <div className="flex flex-wrap gap-4 items-center justify-between">
          <div className="flex flex-wrap gap-3">
            {speechRecognitionSupported ? (
              <button
                onClick={isListening ? stopListening : startListening}
                className={`btn ${isListening ? 'bg-red-500 hover:bg-red-600 text-white shadow-lg shadow-red-500/30' : 'btn-primary'}`}
              >
                {isListening ? (
                  <>
                    <span className="pulse-dot mr-2"></span>
                    停止录音
                  </>
                ) : (
                  <>
                    <span className="mr-2">🎤</span>
                    开始朗读
                  </>
                )}
              </button>
            ) : (
              <div className="text-red-500 text-sm flex items-center gap-2">
                <span>⚠️</span>
                浏览器不支持语音识别，请使用 Chrome 或 Edge
              </div>
            )}
            
            <button
              onClick={handlePlayPauseToggle}
              className={`btn ${isSpeaking ? 'bg-orange-500 hover:bg-orange-600 text-white' : 'btn-secondary'}`}
            >
              {isSpeaking && !isPaused ? (
                <>
                  <span className="mr-2">⏸️</span>
                  暂停
                </>
              ) : isPaused ? (
                <>
                  <span className="mr-2">▶️</span>
                  继续
                </>
              ) : (
                <>
                  <span className="mr-2">🔊</span>
                  播放全部
                </>
              )}
            </button>
          </div>

          <div className="flex gap-4">
            <label className="flex items-center gap-2 cursor-pointer group">
              <div className={`w-10 h-6 rounded-full transition-colors relative ${showPinyin ? 'bg-primary-500' : 'bg-surface-300 dark:bg-surface-700'}`}>
                <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${showPinyin ? 'translate-x-5' : 'translate-x-1'}`} />
              </div>
              <input
                type="checkbox"
                checked={showPinyin}
                onChange={(e) => setShowPinyin(e.target.checked)}
                className="hidden"
              />
              <span className="text-sm font-medium text-surface-700 dark:text-surface-300 group-hover:text-primary-500 transition-colors">
                显示拼音
              </span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer group">
              <div className={`w-10 h-6 rounded-full transition-colors relative ${showTranslation ? 'bg-primary-500' : 'bg-surface-300 dark:bg-surface-700'}`}>
                <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${showTranslation ? 'translate-x-5' : 'translate-x-1'}`} />
              </div>
              <input
                type="checkbox"
                checked={showTranslation}
                onChange={(e) => setShowTranslation(e.target.checked)}
                className="hidden"
              />
              <span className="text-sm font-medium text-surface-700 dark:text-surface-300 group-hover:text-primary-500 transition-colors">
                显示翻译
              </span>
            </label>
          </div>
        </div>

        {recognitionError && (
          <div className="mt-4 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl text-red-600 dark:text-red-400 text-sm">
            {recognitionError}
          </div>
        )}

        {isListening && transcript && (
          <div className="mt-4 p-4 bg-gradient-to-r from-primary-50 to-accent-50 dark:from-primary-900/20 dark:to-accent-900/20 rounded-xl border border-primary-200 dark:border-primary-800">
            <div className="text-sm font-medium text-surface-600 dark:text-surface-400 mb-1">识别结果：</div>
            <div className="text-lg chinese-text gradient-text">{transcript}</div>
          </div>
        )}
      </div>

      {/* Article Content */}
      <div className="glass-card" ref={articleRef} onClick={() => setSelectedWord(null)}>
        <h2 className="text-3xl md:text-4xl font-bold mb-10 text-center chinese-text gradient-text">
          {article.title}
        </h2>

        {/* Chinese text flows as one continuous paragraph across all sentences */}
        <div className="text-2xl md:text-3xl leading-relaxed mb-4 chinese-text">
          {article.sentences.map((sentence, sentenceIndex) => (
            <React.Fragment key={sentence.id}>
              {sentence.words.map((word, wordIndex) => (
                <span
                  key={`${sentenceIndex}-${wordIndex}`}
                  className="word-hover inline-block"
                  onClick={(e) => handleWordClick(e, word)}
                >
                  {word.text.split('').map((char, charIndex) => (
                    <span
                      key={charIndex}
                      className={isCharHighlighted(sentenceIndex, wordIndex, charIndex) ? 'highlight' : ''}
                    >
                      {char}
                    </span>
                  ))}
                </span>
              ))}
            </React.Fragment>
          ))}
        </div>

        {/* Combined pinyin for the whole paragraph */}
        {showPinyin && (
          <div className="text-sm md:text-base text-primary-600 dark:text-primary-400 mb-3 font-medium tracking-wide">
            {article.sentences.map(s => s.pinyin).join(' ')}
          </div>
        )}

        {/* Combined translation for the whole paragraph */}
        {showTranslation && (
          <div className="text-base text-surface-500 dark:text-surface-400 mb-2">
            {article.sentences.map(s => s.translation).join(' ')}
          </div>
        )}

        {/* Per-sentence management: edit/delete/play individual sentences without breaking the paragraph flow above */}
        <div className="mt-6 pt-4 border-t border-surface-200 dark:border-surface-800">
          <p className="text-xs text-surface-400 mb-2">句子管理</p>
          <div className="space-y-1">
            {article.sentences.map((sentence, sentenceIndex) => (
              <div key={sentence.id} onClick={(e) => e.stopPropagation()}>
                {editingSentenceId === sentence.id ? (
                  <div className="space-y-2 py-2">
                    <textarea
                      value={editChinese}
                      onChange={(e) => setEditChinese(e.target.value)}
                      rows={2}
                      className="input chinese-text text-lg"
                      disabled={savingEdit}
                    />
                    <textarea
                      value={editTranslation}
                      onChange={(e) => setEditTranslation(e.target.value)}
                      rows={2}
                      className="input"
                      placeholder="英文翻译"
                      disabled={savingEdit}
                    />
                    {editError && (
                      <div className="p-2 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-600 dark:text-red-400 text-sm">
                        {editError}
                      </div>
                    )}
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleSaveEdit(sentence.id)}
                        disabled={savingEdit}
                        className="btn btn-primary text-sm"
                      >
                        {savingEdit ? '保存中...' : '保存'}
                      </button>
                      <button
                        onClick={handleCancelEdit}
                        disabled={savingEdit}
                        className="btn btn-secondary text-sm"
                      >
                        取消
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="group flex items-center justify-between gap-3 py-1.5">
                    <span className="chinese-text text-sm text-surface-600 dark:text-surface-400 truncate flex-1">
                      {sentenceIndex + 1}. {sentence.chinese}
                    </span>
                    <div className="flex items-center gap-3 text-sm opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                      <button
                        onClick={() => handleSpeakSentence(sentenceIndex)}
                        className="text-primary-500 hover:text-primary-600"
                        title="播放此句"
                      >
                        🔊
                      </button>
                      <button
                        onClick={() => handleStartEdit(sentence.id, sentence.chinese, sentence.translation)}
                        className="text-surface-500 hover:text-surface-700 dark:hover:text-surface-300"
                        title="编辑"
                      >
                        ✏️
                      </button>
                      <button
                        onClick={() => handleDeleteSentence(sentence.id)}
                        className="text-red-400 hover:text-red-500"
                        title="删除"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Word Tooltip */}
      {selectedWord && (
        <WordTooltip
          word={selectedWord.word}
          position={selectedWord.position}
        />
      )}
    </div>
  );
};
