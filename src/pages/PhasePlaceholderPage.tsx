import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { Layers, LayoutGrid } from 'lucide-react';

interface PhasePlaceholderProps {
  title: string;
  phase: string;
  description: string;
}

export const PhasePlaceholderPage: React.FC<PhasePlaceholderProps> = ({
  title,
  phase,
  description,
}) => {
  const params = useParams();
  const paramEntries = Object.entries(params).filter(([, v]) => Boolean(v));

  return (
    <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-6 space-y-4 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-600/20 border border-purple-200 dark:border-purple-500/30 flex items-center justify-center">
            <Layers className="w-5 h-5 text-purple-600 dark:text-purple-400" />
          </div>
          <div>
            <h1 className="text-lg font-black text-gray-900 dark:text-white">{title}</h1>
            <p className="text-xs text-purple-600 dark:text-purple-300 font-semibold">{phase}</p>
          </div>
        </div>
        <Link
          to="/dashboard"
          className="px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-800 dark:text-white hover:bg-gray-200 dark:hover:bg-zinc-700 inline-flex items-center gap-1.5"
        >
          <LayoutGrid className="w-3.5 h-3.5" /> Dashboard
        </Link>
      </div>

      <p className="text-sm text-gray-600 dark:text-zinc-300 leading-relaxed">{description}</p>

      {paramEntries.length > 0 && (
        <div className="p-3 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] text-xs text-gray-500 dark:text-zinc-400 font-mono">
          Route params:{' '}
          {paramEntries.map(([k, v]) => `${k}=${v}`).join(', ')}
        </div>
      )}
    </div>
  );
};
