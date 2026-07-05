import { useState, useEffect, useRef } from 'react';
import { api } from '../api';
import { useUser } from '../contexts/UserContext';
import { CharacterDetailModal } from './CharacterDetailModal';
import type { WordItem } from '../types';
import { CheckCircle, Circle, Sparkles } from 'lucide-react';

export function WordLearning() {
  const { currentUser } = useUser();
  const [words, setWords] = useState<WordItem[]>([]);
  const [selectedWord, setSelectedWord] = useState<WordItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [showAddInput, setShowAddInput] = useState(false);
  const [newWord, setNewWord] = useState('');
  const [newTranslation, setNewTranslation] = useState('');
  
  // Learned words tracking
  const [learnedWordIds, setLearnedWordIds] = useState<Set<string>>(new Set());
  const [isMarkingLearned, setIsMarkingLearned] = useState(false);
  
  // Character detail modal
  const [charModalOpen, setCharModalOpen] = useState(false);
  const [selectedCharForModal, setSelectedCharForModal] = useState('');
  
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadWords();
    if (currentUser) {
      loadLearnedWords();
    }
  }, [currentUser]);

  const loadWords = async () => {
    try {
      setLoading(true);
      const data = await api.getAllWords();
      setWords(data);
    } catch (err) {
      console.error('Failed to load words:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadLearnedWords = async () => {
    if (!currentUser) return;
    try {
      const learned = await api.getUserLearnedWords(currentUser.id);
      const learnedSet = new Set(learned.map(w => w.word_text));
      setLearnedWordIds(learnedSet);
    } catch (err) {
      console.error('Failed to load learned words:', err);
    }
  };

  const handleAddWord = async () => {
    if (!newWord.trim()) {
      setShowAddInput(false);
      return;
    }
    if (!/[\u4e00-\u9fff]/.test(newWord)) {
      alert('请输入包含中文的词语');
      return;
    }

    try {
      setLoading(true);
      await api.addWord({ 
        word: newWord.trim(), 
        translation: newTranslation.trim(),
        display: true 
      });
      setNewWord('');
      setNewTranslation('');
      setShowAddInput(false);
      await loadWords();
    } catch (err) {
      alert('添加词语失败');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectWord = async (word: WordItem) => {
    try {
      setLoading(true);
      const details = await api.getWordById(word.id);
      setSelectedWord(details);
      contentRef.current?.scrollTo(0, 0);
    } catch (err) {
      setSelectedWord(word);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleLearned = async () => {
    if (!currentUser || !selectedWord || isMarkingLearned) return;
    
    setIsMarkingLearned(true);
    try {
      const isLearned = learnedWordIds.has(selectedWord.word);
      await api.updateUserWordProgress(currentUser.id, {
        word_text: selectedWord.word,
        word_id: selectedWord.id,
        is_learned: !isLearned,
        proficiency: isLearned ? 0 : 100,
      });
      
      // Update local state
      setLearnedWordIds(prev => {
        const newSet = new Set(prev);
        if (isLearned) {
          newSet.delete(selectedWord.word);
        } else {
          newSet.add(selectedWord.word);
        }
        return newSet;
      });
    } catch (err) {
      console.error('Failed to toggle learned status:', err);
    } finally {
      setIsMarkingLearned(false);
    }
  };

  const handleSpeak = (text: string) => {
    if ('speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'zh-CN';
      utterance.rate = 0.8;
      window.speechSynthesis.speak(utterance);
    }
  };

  const isCurrentWordLearned = selectedWord && learnedWordIds.has(selectedWord.word);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-[calc(100vh-180px)]">
      {/* Left Content - Word Detail */}
      <div className="lg:col-span-9 order-2 lg:order-1" ref={contentRef}>
        {selectedWord ? (
          <div className="card h-full flex flex-col animate-fade-in overflow-hidden">
            {/* Scrollable Content */}
            <div className="flex-1 overflow-y-auto pr-2">
              {/* Word Header */}
              <div className="flex items-start gap-6 mb-6">
                <div className={`char-display w-24 h-28 flex flex-col items-center justify-center text-stone-800 dark:text-stone-100 flex-shrink-0 ${
                  isCurrentWordLearned ? 'bg-green-100 dark:bg-green-900/30 border-green-300' : ''
                }`}>
                  <span className="text-5xl font-bold">{selectedWord.word}</span>
                  {isCurrentWordLearned && (
                    <CheckCircle className="w-6 h-6 text-green-500 mt-2" />
                  )}
                </div>
                <div className="flex-1">
                  <div className="text-2xl font-medium text-amber-600 dark:text-amber-400 mb-2">
                    {selectedWord.pinyin || '拼音'}
                  </div>
                  {selectedWord.translation && (
                    <div className="text-stone-600 dark:text-stone-400">
                      {selectedWord.translation}
                    </div>
                  )}
                  
                  {/* Source Character */}
                  {selectedWord.related_character && (
                    <div className="mt-2 flex items-center gap-2">
                      <span className="text-xs text-stone-400">来源:</span>
                      <button
                        onClick={() => {
                          setSelectedCharForModal(selectedWord.related_character!);
                          setCharModalOpen(true);
                        }}
                        className="px-2 py-1 bg-stone-100 dark:bg-stone-800 hover:bg-amber-100 dark:hover:bg-amber-900/30 rounded text-stone-700 dark:text-stone-300 text-sm font-bold transition-colors"
                      >
                        {selectedWord.related_character}
                      </button>
                    </div>
                  )}
                  
                  <div className="flex items-center gap-3 mt-3">
                    <button 
                      onClick={() => handleSpeak(selectedWord.word)}
                      className="btn btn-secondary text-sm"
                    >
                      🔊 朗读
                    </button>
                    
                    {currentUser && (
                      <button
                        onClick={handleToggleLearned}
                        disabled={isMarkingLearned}
                        className={`btn text-sm flex items-center gap-2 ${
                          isCurrentWordLearned
                            ? 'bg-green-100 text-green-700 hover:bg-green-200 dark:bg-green-900/30 dark:text-green-400'
                            : 'bg-blue-100 text-blue-700 hover:bg-blue-200 dark:bg-blue-900/30 dark:text-blue-400'
                        }`}
                      >
                        {isMarkingLearned ? (
                          <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                        ) : isCurrentWordLearned ? (
                          <>
                            <CheckCircle className="w-4 h-4" />
                            已学会
                          </>
                        ) : (
                          <>
                            <Circle className="w-4 h-4" />
                            标记为已学会
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Chinese Meaning */}
              {selectedWord.chinese_meaning && (
                <div className="mb-6">
                  <h3 className="text-sm font-medium text-stone-400 mb-2">中文解释</h3>
                  <p className="text-stone-700 dark:text-stone-300">{selectedWord.chinese_meaning}</p>
                </div>
              )}

              {/* English Translation */}
              {selectedWord.english_translation && (
                <div className="mb-6">
                  <h3 className="text-sm font-medium text-stone-400 mb-2">English</h3>
                  <p className="text-stone-700 dark:text-stone-300">{selectedWord.english_translation}</p>
                </div>
              )}

              {/* Example Sentence */}
              {selectedWord.example_sentence && (
                <div className="mb-6">
                  <h3 className="text-sm font-medium text-stone-400 mb-2">例句</h3>
                  <div className="bg-stone-50 dark:bg-stone-800 rounded-xl p-4">
                    <p className="text-lg text-stone-800 dark:text-stone-100 mb-2">{selectedWord.example_sentence}</p>
                    <button 
                      onClick={() => handleSpeak(selectedWord.example_sentence!)}
                      className="text-sm text-amber-600 hover:text-amber-700"
                    >
                      🔊 朗读例句
                    </button>
                  </div>
                </div>
              )}

              {/* Character Breakdown */}
              <div>
                <h3 className="text-sm font-medium text-stone-400 mb-2">字词分析</h3>
                <div className="flex flex-wrap gap-2">
                  {selectedWord.word.split('').map((char, idx) => (
                    <button
                      key={idx}
                      onClick={() => window.dispatchEvent(new CustomEvent('navigate-to-character', { detail: char }))}
                      className="w-14 h-14 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-amber-100 dark:hover:bg-amber-900/30 flex items-center justify-center text-xl font-bold text-stone-700 dark:text-stone-300 transition-colors"
                    >
                      {char}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="card h-full flex items-center justify-center">
            <div className="text-center text-stone-400">
              <div className="text-4xl mb-2">📚</div>
              <p>从右侧选择一个词语开始学习</p>
              {currentUser && (
                <p className="text-sm mt-2 text-stone-300">
                  已学会 {learnedWordIds.size} 个词语
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Right Sidebar - Word List */}
      <div className="lg:col-span-3 order-1 lg:order-2 flex flex-col">
        <div className="card flex-1 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-4">
            <h3 className="section-title mb-0">词语表</h3>
            <div className="flex items-center gap-2">
              <span className="badge badge-secondary">{words.length} 个</span>
              <button 
                onClick={() => setShowAddInput(true)}
                className="w-7 h-7 rounded-full bg-amber-500 hover:bg-amber-600 text-white flex items-center justify-center text-lg"
                title="添加词语"
              >
                +
              </button>
            </div>
          </div>
          
          {/* User Progress Summary */}
          {currentUser && (
            <div className="mb-4 p-3 bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/20 dark:to-indigo-900/20 rounded-lg">
              <div className="flex items-center gap-2 text-sm">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span className="text-gray-600 dark:text-gray-400">
                  已学会: <span className="font-bold text-green-600">{learnedWordIds.size}</span> / {words.length}
                </span>
              </div>
            </div>
          )}
          
          {showAddInput && (
            <div className="space-y-2 mb-4">
              <input
                type="text"
                value={newWord}
                onChange={(e) => setNewWord(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddWord();
                  if (e.key === 'Escape') { setShowAddInput(false); setNewWord(''); setNewTranslation(''); }
                }}
                placeholder="中文词语..."
                autoFocus
                className="input text-sm"
              />
              <input
                type="text"
                value={newTranslation}
                onChange={(e) => setNewTranslation(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddWord()}
                placeholder="英文翻译 (可选)..."
                className="input text-sm"
              />
              <div className="flex gap-2">
                <button onClick={handleAddWord} disabled={loading} className="btn btn-primary text-sm flex-1">
                  {loading ? '添加中...' : '添加'}
                </button>
                <button 
                  onClick={() => { setShowAddInput(false); setNewWord(''); setNewTranslation(''); }}
                  className="btn btn-secondary text-sm"
                >
                  取消
                </button>
              </div>
            </div>
          )}
          
          {words.length === 0 ? (
            <div className="text-center py-8 text-stone-400 flex-1">
              <div className="text-3xl mb-2">📝</div>
              <p className="text-sm">还没有词语</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 overflow-y-auto" style={{ maxHeight: '500px' }}>
              {words.map((word) => {
                const isLearned = learnedWordIds.has(word.word);
                return (
                  <button
                    key={word.id}
                    onClick={() => handleSelectWord(word)}
                    className={`p-2 rounded-lg transition-all duration-200 text-center relative ${
                      selectedWord?.id === word.id
                        ? 'bg-amber-100 dark:bg-amber-900/30 border-2 border-amber-400'
                        : isLearned
                          ? 'bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800'
                          : 'bg-stone-50 dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700'
                    }`}
                  >
                    {isLearned && (
                      <CheckCircle className="absolute top-1 right-1 w-3 h-3 text-green-500" />
                    )}
                    <span className={`font-bold text-base block truncate ${
                      selectedWord?.id === word.id
                        ? 'text-amber-800 dark:text-amber-200'
                        : isLearned
                          ? 'text-green-800 dark:text-green-200'
                          : 'text-stone-800 dark:text-stone-100'
                    }`}>
                      {word.word}
                    </span>
                    {word.pinyin && (
                      <span className={`text-xs block truncate ${
                        selectedWord?.id === word.id
                          ? 'text-amber-600 dark:text-amber-400'
                          : isLearned
                            ? 'text-green-600 dark:text-green-400'
                            : 'text-stone-400'
                      }`}>
                        {word.pinyin}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
      
      {/* Character Detail Modal */}
      <CharacterDetailModal
        isOpen={charModalOpen}
        onClose={() => setCharModalOpen(false)}
        character={selectedCharForModal}
      />
    </div>
  );
}
