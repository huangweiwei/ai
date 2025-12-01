

import React from 'react';
import { LayoutDashboard, Microscope, History, Settings, LogOut, Aperture, Network, Sun, Moon } from 'lucide-react';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isDarkMode: boolean;
  setIsDarkMode: (isDark: boolean) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ activeTab, setActiveTab, isDarkMode, setIsDarkMode }) => {
  const menuItems = [
    { id: 'dashboard', label: '生产概览', icon: LayoutDashboard },
    { id: 'inspection', label: '精密检测', icon: Microscope },
    { id: 'mes', label: 'MES 集成', icon: Network },
    { id: 'history', label: '历史记录', icon: History },
    { id: 'settings', label: '系统设置', icon: Settings },
  ];

  return (
    <div className={`w-64 border-r h-screen flex flex-col fixed left-0 top-0 z-50 shadow-2xl transition-colors ${isDarkMode ? 'bg-industrial-900 border-industrial-800' : 'bg-white border-slate-200'}`}>
      <div className={`p-6 flex items-center gap-3 border-b ${isDarkMode ? 'border-industrial-800' : 'border-slate-100'}`}>
        <div className="w-10 h-10 bg-accent rounded-lg flex items-center justify-center shadow-lg shadow-accent/20">
          <Aperture className="text-white w-6 h-6 animate-spin-slow" />
        </div>
        <div>
          <h1 className={`font-bold text-lg tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>PrecisionAI</h1>
          <p className="text-industrial-500 text-xs font-mono">v2.6.0 PRO</p>
        </div>
      </div>

      <nav className="flex-1 py-6 px-4 space-y-2">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-all duration-200 group ${
                isActive 
                  ? 'bg-gradient-to-r from-accent/20 to-transparent text-accent border-l-4 border-accent' 
                  : (isDarkMode ? 'text-industrial-400 hover:bg-industrial-800 hover:text-white' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900')
              }`}
            >
              <Icon className={`w-5 h-5 ${isActive ? 'text-accent' : (isDarkMode ? 'text-industrial-500 group-hover:text-white' : 'text-slate-400 group-hover:text-slate-700')}`} />
              <span className="font-medium">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className={`p-4 border-t ${isDarkMode ? 'border-industrial-800' : 'border-slate-100'} flex flex-col gap-2`}>
        {/* Theme Toggle */}
        <button 
          onClick={() => setIsDarkMode(!isDarkMode)}
          className={`w-full flex items-center gap-3 px-4 py-2 rounded-lg transition-colors text-sm ${isDarkMode ? 'bg-black/30 text-industrial-400 hover:text-white' : 'bg-slate-100 text-slate-600 hover:text-slate-900'}`}
        >
          {isDarkMode ? <Sun size={16} /> : <Moon size={16} />}
          <span>{isDarkMode ? '切换亮色模式' : '切换深色模式'}</span>
        </button>

        <button className="w-full flex items-center gap-3 px-4 py-3 text-industrial-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors">
          <LogOut className="w-5 h-5" />
          <span>退出系统</span>
        </button>
      </div>
    </div>
  );
};