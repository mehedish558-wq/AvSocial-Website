import React from 'react';
import { Wrench } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export const MaintenancePage: React.FC = () => {
  const { config } = useAuth();

  return (
    <div className="min-h-screen bg-[#F9FAFB] text-gray-900 dark:bg-[#0F1014] dark:text-gray-100 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-3xl p-8 text-center space-y-4 shadow-xl">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-100 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 flex items-center justify-center">
          <Wrench className="w-7 h-7 text-amber-600 dark:text-amber-400" />
        </div>
        <h1 className="text-2xl font-black text-gray-900 dark:text-white">Scheduled Maintenance</h1>
        <p className="text-sm text-gray-600 dark:text-zinc-300 leading-relaxed">
          {config.app.maintenance_msg}
        </p>
        <p className="text-xs text-gray-500 dark:text-zinc-500">
          Support: {config.website.support_email}
        </p>
      </div>
    </div>
  );
};
