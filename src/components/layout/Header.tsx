'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Search,
  Menu,
  LogOut,
  X,
  Bell,
} from 'lucide-react';
import { useAuth } from '@/lib/auth/auth-context';
import { useNotifications } from '@/components/layout/NotificationContext';

export function Header({ onMenuClick }: { onMenuClick?: () => void }) {
  const router = useRouter();
  const { currentUser, logout } = useAuth();
  const { unreadCount } = useNotifications();
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setMobileSearchOpen(false);
    router.push(`/projects?search=${encodeURIComponent(searchQuery.trim())}`);
  };

  return (
    <header className="relative h-14 sm:h-16 bg-white border-b border-[#e5dac8] px-2 sm:px-5 lg:px-7 flex items-center justify-between sticky top-0 z-30 shadow-2xs gap-1.5 sm:gap-3 shrink-0">
      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0 sm:flex-1 sm:min-w-0 sm:max-w-2xl">
        {onMenuClick && (
          <button
            type="button"
            onClick={onMenuClick}
            className="lg:hidden p-2 rounded-md hover:bg-[#f8f4ec] text-[#4d301c] transition cursor-pointer shrink-0 min-w-[40px] min-h-[40px] flex items-center justify-center"
            aria-label="Open Navigation Menu"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}

        <Link href="/" className="hidden sm:flex lg:hidden items-center shrink-0 hover:opacity-90 transition">
          <div className="bg-[#120b06] px-2 py-1 rounded-md flex items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="ALOKHANDWALA" className="h-6 w-auto max-w-[115px] object-contain" />
          </div>
        </Link>

        {/* Desktop & Tablet Inline Search Bar */}
        <form onSubmit={handleSearchSubmit} className="hidden sm:block relative flex-1 min-w-[140px] max-w-xl">
          <Search className="w-4 h-4 text-[#9c826e] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search projects, customers, sites..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-7 py-1.5 sm:py-2 text-xs sm:text-sm bg-[#faf6ee]/70 border border-[#d8c8b4] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#8c5e39]/20 focus:border-[#8c5e39] focus:bg-white text-[#24160c] placeholder:text-[#9c826e] transition truncate"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </form>
      </div>

      {/* Centered Mobile Logo (< 640px) */}
      <Link href="/" className="sm:hidden flex-1 flex items-center justify-center min-w-0 hover:opacity-90 transition">
        <div className="bg-[#120b06] px-2 py-1 rounded-md flex items-center justify-center max-w-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="ALOKHANDWALA" className="h-5 w-auto max-w-[88px] object-contain" />
        </div>
      </Link>

      <div className="flex items-center gap-0.5 sm:gap-2.5 shrink-0">
        {/* Mobile Search Toggle */}
        <button
          type="button"
          onClick={() => setMobileSearchOpen((v) => !v)}
          className="sm:hidden p-2 rounded-lg text-[#4d301c] hover:bg-[#faf6ee] border border-transparent hover:border-[#e5dac8] transition shrink-0 min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer"
          aria-label="Toggle Search"
        >
          {mobileSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
        </button>

        {currentUser.role === 'ADMIN' && (
          <Link
            href="/notifications"
            title="Notification Center"
            className="relative p-2 rounded-lg text-[#4d301c] hover:bg-[#faf6ee] border border-transparent hover:border-[#e5dac8] transition shrink-0 min-w-[40px] min-h-[40px] flex items-center justify-center"
            aria-label="Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#24160c] text-[#f3c669] text-[9px] font-mono font-bold flex items-center justify-center border border-white">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </Link>
        )}

        {/* User Pill */}
        <div className="flex items-center gap-0.5 sm:gap-2.5">
          <div
            title={`${currentUser.fullName} (${currentUser.role.replace('_', ' ')})`}
            className="w-8 h-8 rounded-lg bg-[#24150c] text-[#fdf8f4] flex items-center justify-center font-bold text-xs sm:text-sm shrink-0 border border-[#4d301c]"
          >
            {currentUser.fullName ? currentUser.fullName[0] : 'U'}
          </div>
          <div className="hidden md:block text-left min-w-0 max-w-[120px] lg:max-w-[160px]">
            <div className="text-xs sm:text-sm font-semibold text-[#24160c] truncate leading-tight">
              {currentUser.fullName}
            </div>
            <div className="text-[10px] text-[#7d6553] font-mono uppercase tracking-tight leading-tight mt-0.5 truncate">
              {currentUser.role.replace('_', ' ')}
            </div>
          </div>

          <button
            type="button"
            onClick={logout}
            title="Sign Out"
            className="p-2 rounded-md text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition cursor-pointer shrink-0 min-w-[40px] min-h-[40px] flex items-center justify-center"
            aria-label="Sign Out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Expandable Mobile Search Bar */}
      {mobileSearchOpen && (
        <form
          onSubmit={handleSearchSubmit}
          className="sm:hidden absolute top-full left-0 right-0 bg-white border-b border-[#e5dac8] px-3 py-2.5 shadow-md z-30 flex items-center gap-2"
        >
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-[#9c826e] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              autoFocus
              placeholder="Search projects, customers, sites..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-2 text-xs bg-[#faf6ee]/80 border border-[#d8c8b4] rounded-lg focus:outline-none focus:border-[#8c5e39] text-[#24160c]"
            />
          </div>
          <button
            type="submit"
            className="px-3 py-2 rounded-lg bg-[#24160c] text-[#f3c669] text-xs font-bold shrink-0 cursor-pointer"
          >
            Search
          </button>
        </form>
      )}
    </header>
  );
}
