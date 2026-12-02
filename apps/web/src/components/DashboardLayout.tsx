import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { Bot, LogOut, Layers, Menu, X, Settings, BarChart3, MessageCircle } from 'lucide-react';
import {CreditCard, Check, Sparkles} from 'lucide-react';
export function DashboardLayout() {
  const { user, workspaces, currentWorkspace, selectWorkspace, logout } = useAuth();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [handoffCount, setHandoffCount] = useState(0);

  useEffect(() => {
    if (!currentWorkspace) {
      setHandoffCount(0);
      return;
    }

    let cancelled = false;
    const loadHandoffCount = async () => {
      try {
        const data = await apiFetch<{
          conversations?: Array<{ status: string; unreadCount?: number }>;
        }>(
          `/api/v1/chat/inbox?workspaceId=${currentWorkspace.id}`
        );
        if (cancelled) return;
        const unreadCount = (data.conversations || []).reduce(
          (total, conversation) =>
            total +
            (conversation.status === 'waiting_human' ||
            conversation.status === 'human'
              ? Number(conversation.unreadCount ?? 0)
              : 0),
          0
        );
        setHandoffCount(unreadCount);
      } catch {
        if (!cancelled) setHandoffCount(0);
      }
    };

    void loadHandoffCount();
    const interval = window.setInterval(() => void loadHandoffCount(), 5000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [currentWorkspace?.id]);

  const sidebarContent = (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="h-14 px-4 flex items-center justify-between border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div
              className="w-6 h-6 rounded-md bg-blue-600 text-white flex items-center justify-center text-xs font-bold shrink-0"
              aria-hidden="true"
            >
              B
            </div>
            <span className="font-bold text-sm tracking-tight text-slate-900">
              BotFlow AI
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Đóng thanh điều hướng"
            className="md:hidden p-2 -mr-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Workspace Switcher */}
        <div className="p-3 border-b border-slate-100">
          <label
            htmlFor="workspace-switcher"
            className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 mb-1.5"
          >
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            Workspace
          </label>
          <select
            id="workspace-switcher"
            value={currentWorkspace?.id || ''}
            onChange={(e) => selectWorkspace(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            {workspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name}
              </option>
            ))}
          </select>
        </div>

        {/* Nav Links */}
        <nav aria-label="Điều hướng chính" className="p-2 space-y-1">
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              location.pathname === '/' || location.pathname.startsWith('/chatbots')
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Bot className="w-4 h-4 shrink-0" aria-hidden="true" />
            Chatbots
          </Link>

          <Link
            to="/workspace"
            onClick={() => setMobileMenuOpen(false)}
            className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              location.pathname.startsWith('/workspace')
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
            Workspace
          </Link>

          <Link
            to="/inbox"
            onClick={() => setMobileMenuOpen(false)}
            className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              location.pathname.startsWith('/inbox')
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">Hỗ trợ trực tiếp</span>
            {handoffCount > 0 && (
              <span
                className="flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white"
                aria-label={`${handoffCount} yêu cầu hỗ trợ`}
              >
                {handoffCount > 99 ? '99+' : handoffCount}
              </span>
            )}
          </Link>

          <Link
            to="/analytics"
            onClick={() => setMobileMenuOpen(false)}
            className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              location.pathname.startsWith('/analytics')
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-4 h-4 shrink-0" aria-hidden="true" />
            Thống kê
          </Link>

          <Link
            to="/billing"
            onClick={() => setMobileMenuOpen(false)}
            className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              location.pathname.startsWith('/billing')
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <CreditCard className="w-4 h-4 shrink-0" aria-hidden="true" />
             Gói & Nâng cấp
          </Link>
          
        </nav>
      </div>

      {/* User Footer */}
      <div className="shrink-0 p-3 border-t border-slate-100 flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-slate-800 truncate">
            {user?.fullName || 'Admin'}
          </p>
          <p className="text-xs text-slate-500 truncate">{user?.email}</p>
        </div>
        <button
          type="button"
          onClick={logout}
          title="Đăng xuất"
          aria-label="Đăng xuất"
          className="p-2.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 cursor-pointer shrink-0"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </>
  );

  return (
    <div className="botflow-dashboard h-dvh overflow-hidden flex flex-col md:flex-row bg-slate-50">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:bg-blue-600 focus:text-white focus:px-4 focus:py-2 focus:rounded-lg focus:text-sm focus:font-medium"
      >
        Chuyển tới nội dung chính
      </a>

      {/* Mobile Header */}
      <header className="md:hidden h-14 px-4 bg-white border-b border-slate-200 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-2.5">
          <div
            className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-sm"
            aria-hidden="true"
          >
            B
          </div>
          <span className="font-bold text-base tracking-tight text-slate-900">
            BotFlow AI
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Mở thanh điều hướng"
          aria-expanded={mobileMenuOpen}
          className="p-2 -mr-2 text-slate-600 hover:bg-slate-100 rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
        </button>
      </header>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-900/40 z-40 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar (Desktop fixed, Mobile drawer) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 md:w-44 bg-white border-r border-slate-200 flex flex-col justify-between overflow-hidden transition-transform duration-200 md:sticky md:top-0 md:h-dvh md:translate-x-0 shrink-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Main Content */}
      <main id="main-content" className="min-h-0 flex-1 min-w-0 overflow-y-auto overscroll-contain">
        <div className="w-full px-3">
          <Outlet />
        </div>
      </main>
    </div>
  );
}