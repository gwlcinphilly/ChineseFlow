import React, { useState, useEffect } from 'react';
import type { Word } from '../types';
import { useUser } from '../contexts/UserContext';
import { api } from '../api';
import { CheckCircle, Circle, BookOpen, GraduationCap } from 'lucide-react';

interface WordTooltipProps {
  word: Word;
  position: { x: number; y: number };
}

export const WordTooltip: React.FC<WordTooltipProps> = ({ word, position }) => {
  const { currentUser } = useUser();
  const [isLearned, setIsLearned] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  // Check if word is already learned
  useEffect(() => {
    if (!currentUser) return;
    
    const checkLearnedStatus = async () => {
      try {
        const result = await api.isWordLearned(currentUser.id, word.text);
        setIsLearned(result.is_learned);
      } catch (error) {
        console.error('Failed to check word learned status:', error);
      }
    };
    
    checkLearnedStatus();
  }, [currentUser, word.text]);

  const handleToggleLearned = async () => {
    if (!currentUser || isLoading) return;
    
    setIsLoading(true);
    try {
      await api.updateUserWordProgress(currentUser.id, {
        word_text: word.text,
        is_learned: !isLearned,
        proficiency: isLearned ? 0 : 100,
      });
      
      setIsLearned(!isLearned);
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 1500);
    } catch (error) {
      console.error('Failed to update word progress:', error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="tooltip-modern"
      style={{
        left: `${position.x}px`,
        top: `${position.y}px`,
        transform: 'translate(-50%, -100%) translateY(-12px)',
      }}
    >
      {/* Arrow */}
      <div 
        className="absolute left-1/2 -translate-x-1/2 w-3 h-3 rotate-45 -bottom-1.5"
        style={{
          background: 'var(--glass-bg)',
          borderRight: '1px solid var(--glass-border)',
          borderBottom: '1px solid var(--glass-border)',
        }}
      />
      
      <div className="relative space-y-3">
        {/* Word */}
        <div className="text-4xl font-bold chinese-text text-center gradient-text">
          {word.text}
        </div>
        
        {/* Pinyin */}
        <div className="text-center text-primary-500 font-medium text-lg">
          {word.pinyin}
        </div>
        
        {/* Translation */}
        {word.translation && (
          <div className="text-sm text-surface-600 dark:text-surface-300 pt-2 border-t border-surface-200 dark:border-surface-700 text-center">
            {word.translation}
          </div>
        )}

        {/* Actions */}
        {currentUser && (
          <div className="pt-3 border-t border-surface-200 dark:border-surface-700 space-y-2">
            {/* Mark as Learned Button */}
            <button
              onClick={handleToggleLearned}
              disabled={isLoading}
              className={`w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                isLearned
                  ? 'bg-green-100 text-green-700 hover:bg-green-200 dark:bg-green-900/30 dark:text-green-400'
                  : 'bg-blue-100 text-blue-700 hover:bg-blue-200 dark:bg-blue-900/30 dark:text-blue-400'
              } disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              {isLoading ? (
                <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
              ) : isLearned ? (
                <>
                  <CheckCircle className="w-4 h-4" />
                  <span>已学会</span>
                </>
              ) : (
                <>
                  <Circle className="w-4 h-4" />
                  <span>标记为已学会</span>
                </>
              )}
            </button>

            {/* Success Message */}
            {showSuccess && (
              <div className="text-center text-xs text-green-600 dark:text-green-400 animate-pulse">
                {isLearned ? '✓ 已标记为已学会' : '✓ 已取消标记'}
              </div>
            )}

            {/* Stats */}
            <div className="flex items-center justify-center gap-4 text-xs text-gray-500">
              <div className="flex items-center gap-1">
                <BookOpen className="w-3 h-3" />
                <span>阅读中遇到</span>
              </div>
              <div className="flex items-center gap-1">
                <GraduationCap className="w-3 h-3" />
                <span>可标记学习</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
