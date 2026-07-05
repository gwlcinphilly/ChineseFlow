import React, { useState } from 'react';
import { useUser } from '../contexts/UserContext';
import { UserPlus, ChevronDown } from 'lucide-react';

export function UserSelector() {
  const { currentUser, users, switchUser, createUser, isLoading } = useUser();
  const [isOpen, setIsOpen] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newUsername.trim()) {
      await createUser(newUsername.trim(), newDisplayName.trim() || undefined);
      setNewUsername('');
      setNewDisplayName('');
      setShowCreateForm(false);
    }
  };

  const handleSwitchUser = async (userId: number) => {
    await switchUser(userId);
    setIsOpen(false);
  };

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 text-gray-500">
        <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
        <span className="text-sm">加载中...</span>
      </div>
    );
  }

  return (
    <div className="relative">
      {/* Current User Display */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-gray-100 transition-colors"
      >
        <div className="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center text-white font-medium">
          {currentUser?.display_name?.[0] || currentUser?.username?.[0] || 'U'}
        </div>
        <span className="text-sm font-medium text-gray-700 hidden sm:block">
          {currentUser?.display_name || currentUser?.username || '用户'}
        </span>
        <ChevronDown className={`w-4 h-4 text-gray-500 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <>
          <div 
            className="fixed inset-0 z-40" 
            onClick={() => setIsOpen(false)}
          />
          <div className="absolute right-0 mt-2 w-64 bg-white rounded-xl shadow-lg border border-gray-200 z-50 overflow-hidden">
            {/* Current User Info */}
            <div className="px-4 py-3 bg-gray-50 border-b border-gray-100">
              <p className="text-xs text-gray-500 uppercase tracking-wide">当前用户</p>
              <p className="font-medium text-gray-900">
                {currentUser?.display_name || currentUser?.username}
              </p>
              <p className="text-xs text-gray-500">@{currentUser?.username}</p>
            </div>

            {/* User List */}
            <div className="max-h-48 overflow-y-auto">
              {users.map(user => (
                <button
                  key={user.id}
                  onClick={() => handleSwitchUser(user.id)}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 transition-colors text-left ${
                    user.id === currentUser?.id ? 'bg-blue-50 text-blue-700' : 'text-gray-700'
                  }`}
                >
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-medium ${
                    user.id === currentUser?.id 
                      ? 'bg-blue-500 text-white' 
                      : 'bg-gray-200 text-gray-600'
                  }`}>
                    {user.display_name?.[0] || user.username[0]}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">
                      {user.display_name || user.username}
                    </p>
                    {user.display_name && (
                      <p className="text-xs text-gray-500 truncate">@{user.username}</p>
                    )}
                  </div>
                  {user.id === currentUser?.id && (
                    <div className="w-2 h-2 rounded-full bg-blue-500" />
                  )}
                </button>
              ))}
            </div>

            {/* Create New User */}
            {!showCreateForm ? (
              <button
                onClick={() => setShowCreateForm(true)}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-blue-600 hover:bg-blue-50 transition-colors border-t border-gray-100"
              >
                <UserPlus className="w-4 h-4" />
                <span className="text-sm font-medium">创建新用户</span>
              </button>
            ) : (
              <form onSubmit={handleCreateUser} className="p-3 border-t border-gray-100 bg-gray-50">
                <input
                  type="text"
                  placeholder="用户名 (必填)"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md mb-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  autoFocus
                />
                <input
                  type="text"
                  placeholder="显示名称 (可选)"
                  value={newDisplayName}
                  onChange={(e) => setNewDisplayName(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md mb-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateForm(false)}
                    className="flex-1 px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-200 rounded-md transition-colors"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    disabled={!newUsername.trim()}
                    className="flex-1 px-3 py-1.5 text-xs bg-blue-500 text-white rounded-md hover:bg-blue-600 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
                  >
                    创建
                  </button>
                </div>
              </form>
            )}
          </div>
        </>
      )}
    </div>
  );
}
