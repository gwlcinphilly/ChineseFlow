import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { useUser } from '../contexts/UserContext';
import type { 
  ProgressSession, 
  LearnedWord, 
  ReadingHistory, 
  ReadingStats,

  UserProgress
} from '../types';
import { 
  BookOpen, 
  Clock, 
  Target, 
  TrendingUp, 
  Award,
  Calendar,
  CheckCircle,
  Brain,
  RefreshCw,
  Sparkles,
  BarChart3,
  Flame,

  BookMarked,
  ScrollText
} from 'lucide-react';

// Progress Bar Component
const ProgressBar: React.FC<{ current: number; total: number; color?: string }> = ({ 
  current, 
  total, 
  color = 'bg-blue-500' 
}) => {
  const percentage = total > 0 ? Math.round((current / total) * 100) : 0;
  return (
    <div className="w-full">
      <div className="flex justify-between text-sm mb-1">
        <span className="text-gray-600 dark:text-gray-400">{current} / {total}</span>
        <span className="font-medium text-gray-800 dark:text-gray-200">{percentage}%</span>
      </div>
      <div className="w-full h-3 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
        <div 
          className={`h-full ${color} transition-all duration-500 ease-out`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
};

// Stat Card Component
const StatCard: React.FC<{ 
  icon: React.ReactNode; 
  label: string; 
  value: string | number; 
  subtext?: string;
  color?: string;
}> = ({ icon, label, value, subtext, color = 'bg-blue-100 text-blue-600' }) => (
  <div className="glass-card p-4 hover:shadow-lg transition-shadow">
    <div className="flex items-start justify-between">
      <div>
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-1">{label}</p>
        <p className="text-2xl font-bold text-gray-800 dark:text-gray-100">{value}</p>
        {subtext && <p className="text-xs text-gray-400 mt-1">{subtext}</p>}
      </div>
      <div className={`w-12 h-12 rounded-xl ${color} flex items-center justify-center`}>
        {icon}
      </div>
    </div>
  </div>
);

export const ProgressTracker: React.FC = () => {
  const { currentUser, userStats, isLoading: userLoading } = useUser();
  
  // Basic progress
  const [sessions, setSessions] = useState<ProgressSession[]>([]);
  
  // Character progress
  const [characterProgress, setCharacterProgress] = useState<UserProgress[]>([]);
  
  // Word progress
  const [learnedWords, setLearnedWords] = useState<LearnedWord[]>([]);
  const [allWordProgress, setAllWordProgress] = useState<any[]>([]);
  
  // Reading progress
  const [readingHistory, setReadingHistory] = useState<ReadingHistory[]>([]);
  const [readingStats, setReadingStats] = useState<ReadingStats | null>(null);
  
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [debug, setDebug] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'overview' | 'characters' | 'words' | 'reading'>('overview');

  // Load data when component mounts or currentUser changes
  useEffect(() => {
    console.log('ProgressTracker: currentUser changed', currentUser);
    setDebug(prev => prev + `User: ${currentUser?.username || 'null'}\n`);
    if (currentUser) {
      loadAllProgress();
    } else if (!userLoading) {
      // Only set loading to false if user context is done loading
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id]);

  const loadAllProgress = async () => {
    if (!currentUser) return;
    
    console.log('Loading progress for user:', currentUser.id);
    setDebug(prev => prev + `Loading for user ${currentUser.id}...\n`);
    setLoading(true);
    setError(null);
    try {
      // Load basic progress
      const sessionsData = await api.getProgress();
      console.log('Sessions:', sessionsData);
      setSessions(sessionsData);
      
      // Load character progress
      const charProgressData = await api.getUserCharacterProgress(currentUser.id);
      console.log('Character progress:', charProgressData);
      setDebug(prev => prev + `Chars: ${charProgressData.length}\n`);
      setCharacterProgress(charProgressData);
      
      // Load learned words
      const wordsData = await api.getUserLearnedWords(currentUser.id);
      console.log('Learned words:', wordsData);
      setDebug(prev => prev + `Words: ${wordsData.length}\n`);
      setLearnedWords(wordsData);
      
      // Load all word progress
      const allWordsData = await api.getUserWordProgress(currentUser.id);
      console.log('All word progress:', allWordsData);
      setAllWordProgress(allWordsData);
      
      // Load reading history
      const historyData = await api.getUserReadingHistory(currentUser.id, 20);
      console.log('Reading history:', historyData);
      setReadingHistory(historyData);
      
      // Load reading stats
      const statsData = await api.getUserReadingStats(currentUser.id);
      console.log('Reading stats:', statsData);
      setReadingStats(statsData);
      
      setDebug(prev => prev + 'Load complete!\n');
    } catch (err: any) {
      console.error('Failed to load progress:', err);
      setError(err.message || '加载数据失败');
      setDebug(prev => prev + `Error: ${err.message}\n`);
    } finally {
      setLoading(false);
    }
  };

  const totalMinutes = sessions.reduce((sum, s) => sum + s.duration_seconds, 0) / 60;
  const totalSentences = sessions.reduce((sum, s) => sum + s.sentences_practiced, 0);
  
  // Calculate stats
  const learnedChars = characterProgress.filter(p => p.is_learned);
  const learningChars = characterProgress.filter(p => !p.is_learned);
  const learnedWordsList = allWordProgress.filter(w => w.is_learned);
  const learningWordsList = allWordProgress.filter(w => !w.is_learned);
  
  // Calculate streak (consecutive days with activity)
  const calculateStreak = () => {
    if (sessions.length === 0) return 0;
    const dates = [...new Set(sessions.map(s => new Date(s.timestamp).toDateString()))].sort((a, b) => 
      new Date(b).getTime() - new Date(a).getTime()
    );
    
    let streak = 0;
    const today = new Date().toDateString();
    const yesterday = new Date(Date.now() - 86400000).toDateString();
    
    if (dates[0] === today || dates[0] === yesterday) {
      streak = 1;
      for (let i = 1; i < dates.length; i++) {
        const current = new Date(dates[i - 1]);
        const prev = new Date(dates[i]);
        const diffDays = (current.getTime() - prev.getTime()) / (1000 * 3600 * 24);
        if (diffDays === 1) {
          streak++;
        } else {
          break;
        }
      }
    }
    return streak;
  };
  
  const streak = calculateStreak();

  if (userLoading || loading) {
    return (
      <div className="glass-card">
        <div className="flex items-center justify-center py-12">
          <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
          <span className="ml-3 text-gray-500">
            {userLoading ? '加载用户...' : '加载进度...'}
          </span>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="glass-card">
        <div className="text-center py-8">
          <div className="text-4xl mb-3">👋</div>
          <p className="text-surface-500 dark:text-surface-400">
            请先选择或创建一个用户来查看学习进度
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="glass-card">
        <div className="text-center py-8">
          <div className="text-4xl mb-3">⚠️</div>
          <p className="text-red-500 mb-4">{error}</p>
          <button 
            onClick={loadAllProgress}
            className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
          >
            重试
          </button>
          <pre className="mt-4 text-xs text-left bg-gray-100 p-2 rounded">{debug}</pre>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header with Refresh */}
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold flex items-center gap-2">
          <BarChart3 className="w-6 h-6 text-blue-500" />
          学习进度
        </h2>
        <button
          onClick={loadAllProgress}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-gray-800 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          刷新
        </button>
      </div>

      {/* User Stats Header */}
      <div className="glass-card bg-gradient-to-r from-blue-500 to-indigo-600 text-white">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-white/20 flex items-center justify-center text-2xl">
            {currentUser.display_name?.[0] || currentUser.username[0]}
          </div>
          <div>
            <h2 className="text-2xl font-bold">{currentUser.display_name || currentUser.username}</h2>
            <p className="text-blue-100">@{currentUser.username}</p>
          </div>
          {streak > 0 && (
            <div className="ml-auto flex items-center gap-2 bg-orange-500/80 px-4 py-2 rounded-full">
              <Flame className="w-5 h-5" />
              <span className="font-bold">{streak} 天连续学习</span>
            </div>
          )}
        </div>
        
        {userStats && (
          <div className="grid grid-cols-4 gap-4 mt-6 pt-6 border-t border-white/20">
            <div className="text-center">
              <div className="text-3xl font-bold">{userStats.learned}</div>
              <div className="text-xs text-blue-100">已学会字</div>
            </div>
            <div className="text-center">
              <div className="text-3xl font-bold">{learnedWords.length}</div>
              <div className="text-xs text-blue-100">已学会词</div>
            </div>
            <div className="text-center">
              <div className="text-3xl font-bold">{userStats.in_progress}</div>
              <div className="text-xs text-blue-100">学习中</div>
            </div>
            <div className="text-center">
              <div className="text-3xl font-bold">{Math.round(totalMinutes)}</div>
              <div className="text-xs text-blue-100">学习分钟</div>
            </div>
          </div>
        )}
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {[
          { id: 'overview', label: '总览', icon: TrendingUp },
          { id: 'characters', label: '生字进度', icon: BookMarked },
          { id: 'words', label: '词语进度', icon: BookOpen },
          { id: 'reading', label: '阅读记录', icon: ScrollText },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              activeTab === tab.id
                ? 'bg-blue-500 text-white'
                : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'
            }`}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Overview Tab */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Learning Progress Overview */}
          <div className="glass-card">
            <h4 className="text-lg font-bold mb-4 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-500" />
              学习进度概览
            </h4>
            
            <div className="space-y-4">
              {/* Character Progress */}
              <div className="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-xl">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <BookMarked className="w-5 h-5 text-amber-600" />
                    <span className="font-medium">生字学习进度</span>
                  </div>
                  <span className="text-sm text-gray-500">
                    {learnedChars.length} / {characterProgress.length || learnedChars.length + learningChars.length} 已学会
                  </span>
                </div>
                <ProgressBar 
                  current={learnedChars.length} 
                  total={characterProgress.length || learnedChars.length + learningChars.length} 
                  color="bg-amber-500"
                />
              </div>
              
              {/* Word Progress */}
              <div className="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-xl">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-5 h-5 text-green-600" />
                    <span className="font-medium">词语学习进度</span>
                  </div>
                  <span className="text-sm text-gray-500">
                    {learnedWordsList.length} / {allWordProgress.length || learnedWordsList.length + learningWordsList.length} 已学会
                  </span>
                </div>
                <ProgressBar 
                  current={learnedWordsList.length} 
                  total={allWordProgress.length || learnedWordsList.length + learningWordsList.length} 
                  color="bg-green-500"
                />
              </div>
            </div>
          </div>

          {/* Quick Stats Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatCard
              icon={<Target className="w-6 h-6" />}
              label="练习次数"
              value={sessions.length}
              subtext="总练习记录"
              color="bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400"
            />
            <StatCard
              icon={<Clock className="w-6 h-6" />}
              label="学习时长"
              value={`${Math.round(totalMinutes)} 分`}
              subtext="累计学习时间"
              color="bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-400"
            />
            <StatCard
              icon={<Award className="w-6 h-6" />}
              label="练习句子"
              value={totalSentences}
              subtext="朗读句子数"
              color="bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400"
            />
            <StatCard
              icon={<Flame className="w-6 h-6" />}
              label="连续学习"
              value={`${streak} 天`}
              subtext="当前连续天数"
              color="bg-orange-100 text-orange-600 dark:bg-orange-900/30 dark:text-orange-400"
            />
          </div>

          {/* Reading Stats */}
          {readingStats && (
            <div className="glass-card">
              <h4 className="text-lg font-bold mb-4 flex items-center gap-2">
                <ScrollText className="w-5 h-5 text-blue-500" />
                阅读统计
              </h4>
              <div className="grid grid-cols-3 gap-4">
                <div className="text-center p-4 bg-blue-50 dark:bg-blue-900/20 rounded-xl">
                  <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
                    {readingStats.total_sessions}
                  </div>
                  <div className="text-xs text-gray-500">阅读次数</div>
                </div>
                <div className="text-center p-4 bg-green-50 dark:bg-green-900/20 rounded-xl">
                  <div className="text-2xl font-bold text-green-600 dark:text-green-400">
                    {Math.round(readingStats.total_time_seconds / 60)}
                  </div>
                  <div className="text-xs text-gray-500">阅读时长(分)</div>
                </div>
                <div className="text-center p-4 bg-amber-50 dark:bg-amber-900/20 rounded-xl">
                  <div className="text-2xl font-bold text-amber-600 dark:text-amber-400">
                    {readingStats.unique_words_encountered}
                  </div>
                  <div className="text-xs text-gray-500">遇到词语</div>
                </div>
              </div>
              
              {readingStats.top_words.length > 0 && (
                <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
                  <p className="text-sm font-medium text-gray-600 dark:text-gray-400 mb-2">
                    最常遇到的词语
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {readingStats.top_words.slice(0, 5).map((item, idx) => (
                      <span 
                        key={idx}
                        className="px-3 py-1 bg-gray-100 dark:bg-gray-800 rounded-full text-sm"
                      >
                        {item.word} ({item.count}次)
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Characters Tab */}
      {activeTab === 'characters' && (
        <div className="space-y-6">
          {/* Character Progress Summary */}
          <div className="glass-card">
            <h4 className="text-lg font-bold mb-4 flex items-center gap-2">
              <BookMarked className="w-5 h-5 text-amber-500" />
              生字学习进度
            </h4>
            
            <div className="grid grid-cols-3 gap-4 mb-6">
              <div className="text-center p-4 bg-amber-50 dark:bg-amber-900/20 rounded-xl">
                <div className="text-3xl font-bold text-amber-600 dark:text-amber-400">
                  {learnedChars.length}
                </div>
                <div className="text-xs text-gray-500">已学会</div>
              </div>
              <div className="text-center p-4 bg-blue-50 dark:bg-blue-900/20 rounded-xl">
                <div className="text-3xl font-bold text-blue-600 dark:text-blue-400">
                  {learningChars.length}
                </div>
                <div className="text-xs text-gray-500">学习中</div>
              </div>
              <div className="text-center p-4 bg-purple-50 dark:bg-purple-900/20 rounded-xl">
                <div className="text-3xl font-bold text-purple-600 dark:text-purple-400">
                  {userStats?.average_proficiency || 0}%
                </div>
                <div className="text-xs text-gray-500">平均熟练度</div>
              </div>
            </div>
            
            <ProgressBar 
              current={learnedChars.length} 
              total={characterProgress.length || 1} 
              color="bg-amber-500"
            />
          </div>
          
          {/* Learned Characters List */}
          <div className="glass-card">
            <h4 className="text-lg font-bold mb-4 flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-green-500" />
              已学会的生字
              <span className="text-sm font-normal text-gray-500">({learnedChars.length} 个)</span>
            </h4>
            
            {learnedChars.length === 0 ? (
              <div className="text-center py-8">
                <div className="text-4xl mb-3">📚</div>
                <p className="text-gray-500 dark:text-gray-400">
                  还没有学会的生字，去"识字"标签页开始学习吧！
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-3 max-h-96 overflow-y-auto">
                {learnedChars.map((char) => (
                  <div 
                    key={char.id}
                    className="aspect-square flex flex-col items-center justify-center p-2 bg-green-50 dark:bg-green-900/20 rounded-xl border border-green-200 dark:border-green-800"
                  >
                    <span className="text-2xl font-bold text-gray-800 dark:text-gray-200">
                      {char.character}
                    </span>
                    <span className="text-xs text-gray-500">{char.pinyin}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          
          {/* Learning Characters List */}
          {learningChars.length > 0 && (
            <div className="glass-card">
              <h4 className="text-lg font-bold mb-4 flex items-center gap-2">
                <Brain className="w-5 h-5 text-blue-500" />
                学习中的生字
                <span className="text-sm font-normal text-gray-500">({learningChars.length} 个)</span>
              </h4>
              
              <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-3 max-h-96 overflow-y-auto">
                {learningChars.map((char) => (
                  <div 
                    key={char.id}
                    className="aspect-square flex flex-col items-center justify-center p-2 bg-blue-50 dark:bg-blue-900/20 rounded-xl border border-blue-200 dark:border-blue-800"
                  >
                    <span className="text-2xl font-bold text-gray-800 dark:text-gray-200">
                      {char.character}
                    </span>
                    <span className="text-xs text-gray-500">{char.pinyin}</span>
                    <div className="w-full h-1 bg-gray-200 rounded-full mt-1">
                      <div 
                        className="h-full bg-blue-500 rounded-full"
                        style={{ width: `${char.proficiency || 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Words Tab */}
      {activeTab === 'words' && (
        <div className="space-y-6">
          {/* Word Progress Summary */}
          <div className="glass-card">
            <h4 className="text-lg font-bold mb-4 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-green-500" />
              词语学习进度
            </h4>
            
            <div className="grid grid-cols-3 gap-4 mb-6">
              <div className="text-center p-4 bg-green-50 dark:bg-green-900/20 rounded-xl">
                <div className="text-3xl font-bold text-green-600 dark:text-green-400">
                  {learnedWordsList.length}
                </div>
                <div className="text-xs text-gray-500">已学会</div>
              </div>
              <div className="text-center p-4 bg-blue-50 dark:bg-blue-900/20 rounded-xl">
                <div className="text-3xl font-bold text-blue-600 dark:text-blue-400">
                  {learningWordsList.length}
                </div>
                <div className="text-xs text-gray-500">学习中</div>
              </div>
              <div className="text-center p-4 bg-purple-50 dark:bg-purple-900/20 rounded-xl">
                <div className="text-3xl font-bold text-purple-600 dark:text-purple-400">
                  {allWordProgress.length}
                </div>
                <div className="text-xs text-gray-500">总词语数</div>
              </div>
            </div>
            
            <ProgressBar 
              current={learnedWordsList.length} 
              total={allWordProgress.length || 1} 
              color="bg-green-500"
            />
          </div>
          
          {/* Learned Words List */}
          <div className="glass-card">
            <h4 className="text-lg font-bold mb-4 flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-green-500" />
              已学会的词语
              <span className="text-sm font-normal text-gray-500">({learnedWords.length} 个)</span>
            </h4>
            
            {learnedWords.length === 0 ? (
              <div className="text-center py-8">
                <div className="text-4xl mb-3">📚</div>
                <p className="text-gray-500 dark:text-gray-400">
                  还没有标记学会的词语，在阅读时点击词语标记为已学习吧！
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-96 overflow-y-auto">
                {learnedWords.map((word) => (
                  <div 
                    key={word.id}
                    className="p-4 bg-green-50 dark:bg-green-900/20 rounded-xl border border-green-200 dark:border-green-800"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="text-xl font-bold text-gray-800 dark:text-gray-200">
                          {word.word_text}
                        </div>
                        <div className="text-sm text-gray-500">{word.pinyin}</div>
                      </div>
                      <CheckCircle className="w-5 h-5 text-green-500" />
                    </div>
                    {word.english_translation && (
                      <div className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                        {word.english_translation}
                      </div>
                    )}
                    <div className="mt-2 text-xs text-gray-400">
                      学会于 {new Date(word.learned_date).toLocaleDateString('zh-CN')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          
          {/* Learning Words List */}
          {learningWordsList.length > 0 && (
            <div className="glass-card">
              <h4 className="text-lg font-bold mb-4 flex items-center gap-2">
                <Brain className="w-5 h-5 text-blue-500" />
                学习中的词语
                <span className="text-sm font-normal text-gray-500">({learningWordsList.length} 个)</span>
              </h4>
              
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-96 overflow-y-auto">
                {learningWordsList.map((word) => (
                  <div 
                    key={word.id}
                    className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-xl border border-blue-200 dark:border-blue-800"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="text-xl font-bold text-gray-800 dark:text-gray-200">
                          {word.word_text}
                        </div>
                        <div className="text-sm text-gray-500">{word.pinyin}</div>
                      </div>
                      <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-800 flex items-center justify-center">
                        <span className="text-xs font-bold text-blue-600 dark:text-blue-300">
                          {word.proficiency || 0}%
                        </span>
                      </div>
                    </div>
                    {word.english_translation && (
                      <div className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                        {word.english_translation}
                      </div>
                    )}
                    <div className="w-full h-2 bg-gray-200 rounded-full mt-3">
                      <div 
                        className="h-full bg-blue-500 rounded-full transition-all"
                        style={{ width: `${word.proficiency || 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Reading Tab */}
      {activeTab === 'reading' && (
        <div className="glass-card">
          <h4 className="text-lg font-bold mb-4 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-blue-500" />
            阅读历史
          </h4>
          
          {readingHistory.length === 0 ? (
            <div className="text-center py-8">
              <div className="text-4xl mb-3">📖</div>
              <p className="text-gray-500 dark:text-gray-400">
                还没有阅读记录，开始阅读文章来追踪进度吧！
              </p>
            </div>
          ) : (
            <div className="space-y-3 max-h-96 overflow-y-auto">
              {readingHistory.map((history) => (
                <div 
                  key={history.id}
                  className="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
                        <BookOpen className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                      </div>
                      <div>
                        <div className="font-medium text-gray-800 dark:text-gray-200">
                          {history.article_title || '阅读练习'}
                        </div>
                        <div className="text-sm text-gray-500">
                          {new Date(history.read_date).toLocaleString('zh-CN')}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-bold text-blue-600 dark:text-blue-400">
                        {Math.round(history.duration_seconds / 60)} 分钟
                      </div>
                      <div className="text-xs text-gray-500">
                        {history.words_encountered} 个词语
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      
      {/* Debug Info */}
      {import.meta.env.DEV && (
        <div className="mt-8 p-4 bg-gray-100 dark:bg-gray-800 rounded-lg">
          <p className="text-xs font-bold mb-2">Debug Info:</p>
          <pre className="text-xs whitespace-pre-wrap">{debug}</pre>
          <p className="text-xs mt-2">User Loading: {userLoading ? 'true' : 'false'}</p>
          <p className="text-xs">Data Loading: {loading ? 'true' : 'false'}</p>
          <p className="text-xs">Current User: {currentUser?.username || 'null'}</p>
          <p className="text-xs">Character Progress: {characterProgress.length}</p>
          <p className="text-xs">Learned Words: {learnedWords.length}</p>
        </div>
      )}
    </div>
  );
};
