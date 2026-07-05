import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../api';
import type { User, UserStats } from '../types';

interface UserContextType {
  currentUser: User | null;
  users: User[];
  userStats: UserStats | null;
  isLoading: boolean;
  switchUser: (userId: number) => Promise<void>;
  refreshUsers: () => Promise<void>;
  createUser: (username: string, displayName?: string) => Promise<void>;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

const CURRENT_USER_KEY = 'chineseflow_current_user_id';

export function UserProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [userStats, setUserStats] = useState<UserStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadUserStats = useCallback(async (userId: number) => {
    try {
      const stats = await api.getUserStats(userId);
      setUserStats(stats);
    } catch (error) {
      console.error('Failed to load user stats:', error);
    }
  }, []);

  const refreshUsers = useCallback(async () => {
    try {
      const userList = await api.getUsers();
      setUsers(userList);
      
      // Check if there's a saved current user
      const savedUserId = localStorage.getItem(CURRENT_USER_KEY);
      if (savedUserId) {
        const user = userList.find(u => u.id === parseInt(savedUserId));
        if (user) {
          setCurrentUser(user);
          await loadUserStats(user.id);
          return;
        }
      }
      
      // Default to first user (usually the default user)
      if (userList.length > 0 && !currentUser) {
        setCurrentUser(userList[0]);
        localStorage.setItem(CURRENT_USER_KEY, userList[0].id.toString());
        await loadUserStats(userList[0].id);
      }
    } catch (error) {
      console.error('Failed to load users:', error);
    } finally {
      setIsLoading(false);
    }
  }, [currentUser, loadUserStats]);

  useEffect(() => {
    refreshUsers();
  }, [refreshUsers]);

  const switchUser = useCallback(async (userId: number) => {
    const user = users.find(u => u.id === userId);
    if (user) {
      setCurrentUser(user);
      localStorage.setItem(CURRENT_USER_KEY, userId.toString());
      await loadUserStats(userId);
    }
  }, [users, loadUserStats]);

  const createUser = useCallback(async (username: string, displayName?: string) => {
    await api.createUser({ username, display_name: displayName || username });
    await refreshUsers();
  }, [refreshUsers]);

  const value: UserContextType = {
    currentUser,
    users,
    userStats,
    isLoading,
    switchUser,
    refreshUsers,
    createUser,
  };

  return (
    <UserContext.Provider value={value}>
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  const context = useContext(UserContext);
  if (context === undefined) {
    throw new Error('useUser must be used within a UserProvider');
  }
  return context;
}
