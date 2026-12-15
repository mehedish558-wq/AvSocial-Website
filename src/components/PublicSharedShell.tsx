import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LogIn, Moon, Sparkles, Sun } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';

export const PublicSharedShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { config } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const redirectTarget = `${location.pathname}${location.search}`;

  return (
    <div className="min-h-screen bg-[#F9FAFB] text-[#111827] dark:bg-[#0F1014] dark:text-gray-100 flex flex-col">
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0F1014]/95 backdrop-blur-md border-b border-gray-200 dark:border-[#2D303A] px-4 lg:px-8 py-3 flex items-center justify-between gap-3">
        <Link to="/auth" className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#7000FF] to-[#E1306C] flex items-center justify-center shadow-md shadow-purple-500/20">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <span className="text-lg font-black tracking-tight bg-gradient-to-r from-[#7000FF] to-[#E1306C] dark:from-white dark:via-purple-200 dark:to-pink-300 bg-clip-text text-transparent">
            {config.website.site_title || 'AvSocial'}
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            title={theme === 'light' ? 'Dark Mode' : 'Light Mode'}
            className="p-2 rounded-full bg-gray-100 dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-gray-700 dark:text-zinc-300"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>

          <Link
            to={`/auth?redirect=${encodeURIComponent(redirectTarget)}`}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
          >
            <LogIn className="w-3.5 h-3.5" /> Sign In / Join
          </Link>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 lg:px-8 py-6">
        {children}
      </main>
    </div>
  );
};
