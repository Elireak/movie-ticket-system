'use client';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User } from '@/types';

interface AuthContextType {
  user: User | null;
  login: (account: string, password: string) => Promise<boolean>;
  register: (userData: Omit<User, 'id' | 'createdAt' | 'updatedAt'>) => Promise<boolean>;
  logout: () => void;
  loading: boolean;
  updateUser: (userData: Partial<User>) => void;
  refreshUserInfo: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const normalizeUserDates = (userData: User): User => ({
  ...userData,
  createdAt: userData.createdAt ? new Date(userData.createdAt) : new Date(),
  updatedAt: userData.updatedAt ? new Date(userData.updatedAt) : new Date(),
  deactivatedAt: userData.deactivatedAt ? new Date(userData.deactivatedAt) : undefined,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    const bootstrapAuth = async () => {
      const savedUser = localStorage.getItem('user');
      if (savedUser) {
        try {
          const parsed = JSON.parse(savedUser) as User;
          if (mounted) {
            setUser(normalizeUserDates(parsed));
          }
        } catch (error) {
          console.error('解析用户数据失败:', error);
          localStorage.removeItem('user');
        }
      }

      try {
        const response = await fetch('/api/auth/me');
        if (!mounted) {
          return;
        }

        if (response.ok) {
          const userData = normalizeUserDates((await response.json()) as User);
          setUser(userData);
          localStorage.setItem('user', JSON.stringify(userData));
        } else {
          setUser(null);
          localStorage.removeItem('user');
        }
      } catch (error) {
        console.error('获取会话信息失败:', error);
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    void bootstrapAuth();

    return () => {
      mounted = false;
    };
  }, []);

  const login = async (account: string, password: string): Promise<boolean> => {
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ account, password }),
      });

      if (response.ok) {
        const userData = normalizeUserDates((await response.json()) as User);
        queueMicrotask(() => {
          setUser(userData);
        });
        localStorage.setItem('user', JSON.stringify(userData));
        return true;
      }
      return false;
    } catch (error) {
      console.error('Login error:', error);
      return false;
    }
  };

  const register = async (userData: Omit<User, 'id' | 'createdAt' | 'updatedAt'>): Promise<boolean> => {
    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(userData),
      });

      if (response.ok) {
        const newUser = normalizeUserDates((await response.json()) as User);
        setUser(newUser);
        localStorage.setItem('user', JSON.stringify(newUser));
        return true;
      }
      return false;
    } catch (error) {
      console.error('Register error:', error);
      return false;
    }
  };

  const logout = () => {
    void fetch('/api/auth/logout', { method: 'POST' }).catch((error) => {
      console.error('退出登录请求失败:', error);
    });
    setUser(null);
    localStorage.removeItem('user');
  };

  const updateUser = (userData: Partial<User>) => {
    if (user) {
      const updatedUser = { 
        ...user, 
        ...userData, 
        updatedAt: userData.updatedAt || new Date() 
      };
      setUser(updatedUser);
      localStorage.setItem('user', JSON.stringify(updatedUser));
    }
  };

  const refreshUserInfo = async () => {
    if (!user) return;
    
    try {
      const response = await fetch('/api/auth/me');
      if (response.ok) {
        const userData = normalizeUserDates((await response.json()) as User);
        queueMicrotask(() => {
          setUser(userData);
        });
        localStorage.setItem('user', JSON.stringify(userData));
      } else if (response.status === 401) {
        setUser(null);
        localStorage.removeItem('user');
      }
    } catch (error) {
      console.error('刷新用户信息失败:', error);
    }
  };

  return (
    <AuthContext.Provider value={{ user, login, register, logout, loading, updateUser, refreshUserInfo }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
