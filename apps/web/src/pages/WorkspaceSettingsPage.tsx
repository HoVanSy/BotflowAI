import React, { useEffect, useState } from 'react';
import { Building2, UserPlus, Trash2, Shield, Save, Plus } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface MemberItem {
  userId: string;
  email: string;
  fullName: string;
  role: 'owner' | 'admin' | 'editor' | 'member';
  joinedAt: string;
}

export function WorkspaceSettingsPage() {
  const { user, workspaces, currentWorkspace, selectWorkspace, refreshWorkspaces } =
    useAuth() as any;

  const [wsName, setWsName] = useState('');
  const [savingName, setSavingName] = useState(false);

  const [newWsName, setNewWsName] = useState('');
  const [creatingWs, setCreatingWs] = useState(false);
  const [deletingWs, setDeletingWs] = useState(false);

  const [members, setMembers] = useState<MemberItem[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'admin' | 'editor' | 'member'>('member');
  const [inviting, setInviting] = useState(false);

  const wsId = currentWorkspace?.id || localStorage.getItem('botflow_workspace_id') || '';

  const ownMember = members.find((m) => m.userId === user?.id);
  const ownRole = (currentWorkspace?.role as 'owner' | 'admin' | 'editor' | 'member' | undefined)
    || ownMember?.role
    || null;
  const isOwner = ownRole === 'owner';
  const isMember = ownRole === 'member';
  const isEditor = ownRole === 'editor';
  const canManageWorkspace = ownRole === 'owner' || ownRole === 'admin';
  const canDeleteWorkspace = isOwner && (workspaces?.length || 0) > 1;

  useEffect(() => {
    if (currentWorkspace?.name) {
      setWsName(currentWorkspace.name);
    }
  }, [currentWorkspace?.name]);

  const loadMembers = async () => {
    if (!wsId) return;
    setLoadingMembers(true);
    try {
      const res = await apiFetch<{ members: MemberItem[] }>(
        `/api/v1/workspaces/${wsId}/members`
      );
      setMembers(res.members || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingMembers(false);
    }
  };

  useEffect(() => {
    loadMembers();
  }, [wsId]);

  const handleRenameWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageWorkspace) {
      alert('Tài khoản Member không có quyền đổi tên hoặc phân quyền Workspace.');
      return;
    }
    if (!wsId || !wsName.trim()) return;
    setSavingName(true);
    try {
      await apiFetch(`/api/v1/workspaces/${wsId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: wsName.trim() }),
      });
      await refreshWorkspaces?.();
      alert('Đã cập nhật tên Workspace!');
    } catch (err: any) {
      alert(err.message || 'Không thể đổi tên Workspace');
    } finally {
      setSavingName(false);
    }
  };

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWsName.trim()) return;
    setCreatingWs(true);
    try {
      const res = await apiFetch<{ workspace: { id: string } }>('/api/v1/workspaces', {
        method: 'POST',
        body: JSON.stringify({ name: newWsName.trim() }),
      });
      setNewWsName('');
      await refreshWorkspaces?.();
      if (res.workspace?.id && selectWorkspace) {
        selectWorkspace(res.workspace.id);
      }
      alert('Đã tạo Workspace mới!');
    } catch (err: any) {
      alert(err.message || 'Không thể tạo Workspace');
    } finally {
      setCreatingWs(false);
    }
  };

  const handleDeleteWorkspace = async () => {
    if (!wsId || !canDeleteWorkspace) return;
    const confirmed = confirm(
      `Bạn chắc chắn muốn xóa vĩnh viễn Workspace "${currentWorkspace?.name}"? Toàn bộ Chatbot, dữ liệu RAG và lịch sử hội thoại bên trong sẽ bị xóa.`
    );
    if (!confirmed) return;

    setDeletingWs(true);
    try {
      await apiFetch(`/api/v1/workspaces/${wsId}`, { method: 'DELETE' });
      const remaining = (workspaces || []).filter((w: any) => w.id !== wsId);
      await refreshWorkspaces?.();
      if (remaining[0]?.id && selectWorkspace) {
        selectWorkspace(remaining[0].id);
      }
      alert('Đã xóa Workspace!');
    } catch (err: any) {
      alert(err.message || 'Không thể xóa Workspace');
    } finally {
      setDeletingWs(false);
    }
  };

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageWorkspace) {
      alert('Tài khoản Member không có quyền mời hoặc phân quyền thành viên.');
      return;
    }
    if (!wsId || !inviteEmail.trim()) return;
    setInviting(true);
    try {
      await apiFetch(`/api/v1/workspaces/${wsId}/members`, {
        method: 'POST',
        body: JSON.stringify({ email: inviteEmail.trim(), role: inviteRole }),
      });
      setInviteEmail('');
      await loadMembers();
    } catch (err: any) {
      alert(err.message || 'Không thể mời thành viên');
    } finally {
      setInviting(false);
    }
  };

  const handleChangeRole = async (userId: string, role: 'admin' | 'editor' | 'member') => {
    if (!canManageWorkspace) {
      alert('Tài khoản Member không có quyền thay đổi vai trò thành viên.');
      return;
    }
    if (!wsId) return;
    try {
      await apiFetch(`/api/v1/workspaces/${wsId}/members/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      await loadMembers();
    } catch (err: any) {
      alert(err.message || 'Không thể đổi vai trò');
    }
  };

  const handleRemoveMember = async (userId: string, email: string) => {
    if (!canManageWorkspace) {
      alert('Tài khoản Member không có quyền xóa thành viên khỏi Workspace.');
      return;
    }
    if (!wsId || !confirm(`Xóa ${email} khỏi Workspace?`)) return;
    try {
      await apiFetch(`/api/v1/workspaces/${wsId}/members/${userId}`, {
        method: 'DELETE',
      });
      await loadMembers();
    } catch (err: any) {
      alert(err.message || 'Không thể xóa thành viên');
    }
  };

  return (
    <div className="botflow-page botflow-list-page text-slate-800 antialiased">
      <header className="botflow-page-header">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm"
            aria-hidden="true"
          >
            <Building2 className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[15px] font-bold tracking-tight text-slate-900">
              Workspace & thành viên
            </h1>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Quản lý không gian làm việc và quyền truy cập của đội ngũ
            </p>
          </div>
        </div>
        {currentWorkspace?.plan && (
          <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-blue-700">
            Gói {currentWorkspace.plan}
          </span>
        )}
      </header>

      {/* Đổi tên & Tạo mới Workspace */}
      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
        <form
          onSubmit={handleRenameWorkspace}
          className="space-y-3 rounded-xl border border-slate-200/90 bg-white p-3 shadow-xs"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-50 text-blue-600">
              <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <h2 className="text-[13px] font-bold text-slate-900">
              Thông tin Workspace hiện tại
            </h2>
          </div>
          <div>
            <label htmlFor="workspace-name" className="mb-1.5 block text-xs font-medium text-[#0f172a]">
              Tên Workspace
            </label>
            <input
              id="workspace-name"
              type="text"
              required
              value={wsName}
              onChange={(e) => setWsName(e.target.value)}
              disabled={!canManageWorkspace}
              className="w-full rounded-lg bg-[#f8fafc] border border-[#e2e8f0] px-3 py-2 text-xs text-[#0f172a] placeholder:text-[#94a3b8] focus:bg-white focus:border-[#2563eb] focus:outline-none transition-all disabled:cursor-not-allowed disabled:text-slate-500"
            />
          </div>
          {canManageWorkspace && (
            <button
              type="submit"
              disabled={savingName}
              className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#e2e8f0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0f172a] transition-colors hover:bg-[#f1f5f9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5 text-[#2563eb]" aria-hidden="true" />
              <span>{savingName ? 'Đang lưu...' : 'Lưu tên Workspace'}</span>
            </button>
          )}
        </form>

        <form
          onSubmit={handleCreateWorkspace}
          className="space-y-3 rounded-xl border border-slate-200/90 bg-white p-3 shadow-xs"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-50 text-emerald-600">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <h2 className="text-[13px] font-bold text-slate-900">Tạo Workspace mới</h2>
          </div>
          <div>
            <label htmlFor="new-workspace-name" className="mb-1.5 block text-xs font-medium text-[#0f172a]">
              Tên không gian làm việc mới
            </label>
            <input
              id="new-workspace-name"
              type="text"
              required
              value={newWsName}
              onChange={(e) => setNewWsName(e.target.value)}
              placeholder="Ví dụ: Chi nhánh Hà Nội"
              className="w-full rounded-lg bg-[#f8fafc] border border-[#e2e8f0] px-3 py-2 text-xs text-[#0f172a] placeholder:text-[#94a3b8] focus:bg-white focus:border-[#2563eb] focus:outline-none transition-all"
            />
          </div>
          <button
            type="submit"
            disabled={creatingWs}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#2563eb]/20 bg-[#eff6ff] px-3 py-1.5 text-xs font-semibold text-[#2563eb] transition-colors hover:bg-[#2563eb] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{creatingWs ? 'Đang tạo...' : 'Tạo Workspace'}</span>
          </button>
        </form>
      </div>

      {/* Mời & Quản lý thành viên */}
      <section className="mt-3 space-y-3 rounded-xl border border-slate-200/90 bg-white p-3 shadow-xs">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-blue-50 text-blue-600">
              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <h2 className="text-[13px] font-bold text-slate-900">
              Thành viên trong Workspace
            </h2>
          </div>
          <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
            {members.length}
          </span>
        </div>

        {canManageWorkspace ? (
          <form
            onSubmit={handleInviteMember}
            className="grid grid-cols-1 items-end gap-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,auto)_auto]"
          >
          <div className="min-w-0">
            <label htmlFor="invite-email" className="mb-1.5 block text-xs font-medium text-[#0f172a]">
              Email thành viên
            </label>
            <input
              id="invite-email"
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="Nhập email tài khoản đã đăng ký..."
              className="w-full rounded-lg bg-[#f8fafc] border border-[#e2e8f0] px-3 py-2 text-xs text-[#0f172a] placeholder:text-[#94a3b8] focus:bg-white focus:border-[#2563eb] focus:outline-none transition-all"
            />
          </div>
          <div>
            <label htmlFor="invite-role" className="mb-1.5 block text-xs font-medium text-[#0f172a]">
              Vai trò
            </label>
            <select
              id="invite-role"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as 'admin' | 'editor' | 'member')}
              className="w-full rounded-lg bg-[#f8fafc] border border-[#e2e8f0] px-3 py-2 text-xs text-[#0f172a] focus:bg-white focus:border-[#2563eb] focus:outline-none transition-all"
            >
              <option value="member">Member (Chỉ xem & chat)</option>
              <option value="editor">Editor (Tạo & chỉnh sửa chatbot)</option>
              <option value="admin">Admin (Quản lý bot & dữ liệu)</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={inviting}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#2563eb]/20 bg-[#eff6ff] px-3 py-[12px] text-xs font-semibold text-[#2563eb] transition-colors hover:bg-[#2563eb] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{inviting ? 'Đang thêm...' : 'Thêm thành viên'}</span>
          </button>
          </form>
        ) : (
          <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
            Chỉ Owner hoặc Admin mới có thể mời thành viên và phân quyền.
          </p>
        )}

        {loadingMembers ? (
          <p aria-live="polite" className="py-3 text-center text-xs text-slate-500">
            Đang tải danh sách...
          </p>
        ) : (
          members.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {members.map((m) => (
                <div
                  key={m.userId}
                  className="flex items-center justify-between gap-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-slate-900">{m.fullName}</p>
                    <p className="truncate text-xs text-slate-500">{m.email}</p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {m.role === 'owner' ? (
                      <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                        Owner
                      </span>
                    ) : !canManageWorkspace ? (
                      <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold capitalize text-slate-600">
                        {m.role === 'admin'
                          ? 'Admin'
                          : m.role === 'editor'
                            ? 'Editor'
                            : 'Member'}
                      </span>
                    ) : (
                      <>
                        <select
                          aria-label={`Vai trò của ${m.fullName}`}
                          value={m.role}
                          onChange={(e) =>
                            handleChangeRole(m.userId, e.target.value as 'admin' | 'editor' | 'member')
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px]"
                        >
                          <option value="admin">Admin</option>
                          <option value="editor">Editor</option>
                          <option value="member">Member</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(m.userId, m.email)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                          aria-label={`Xóa ${m.email} khỏi Workspace`}
                          title="Xóa thành viên"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-3 py-6 text-center">
              <p className="text-xs font-medium text-slate-700">Chưa có thành viên nào</p>
              <p className="mt-1 text-xs text-slate-500">
                Mời thành viên bằng email để cùng quản lý Workspace.
              </p>
            </div>
          )
        )}
      </section>

      {/* Danger Zone: Xóa Workspace */}
      {isOwner && (
        <section className="mt-3 flex flex-col justify-between gap-3 rounded-xl border border-red-200/80 bg-white p-3 shadow-xs sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-red-50 text-red-600">
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-[13px] font-bold text-red-700">Xóa Workspace này</h2>
              <p className="mt-0.5 text-xs text-slate-500">
              {canDeleteWorkspace
                ? 'Hành động này sẽ xóa vĩnh viễn Workspace cùng toàn bộ Chatbot và tài liệu RAG bên trong.'
                : 'Bạn cần có ít nhất 2 Workspace mới có thể xóa Workspace này.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={!canDeleteWorkspace || deletingWs}
            onClick={handleDeleteWorkspace}
            className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{deletingWs ? 'Đang xóa...' : 'Xóa Workspace'}</span>
          </button>
        </section>
      )}
    </div>
  );
}