import React from 'react';
import { UserSelector } from './UserSelector';

export const Header: React.FC = () => {
  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-white/80 dark:bg-stone-900/80 backdrop-blur-md border-b border-stone-200 dark:border-stone-800">
      <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-amber-500 flex items-center justify-center text-lg text-white shadow-sm">
            汉
          </div>
          <h1 className="text-lg font-semibold text-stone-800 dark:text-stone-100">
            ChineseFlow
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <span className="px-2 py-0.5 text-xs font-medium bg-amber-100 text-amber-800 rounded-full">
            中级
          </span>
          <UserSelector />
        </div>
      </div>
    </header>
  );
};
