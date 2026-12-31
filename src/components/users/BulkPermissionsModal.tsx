'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  User,
  Department,
  WebIntegration,
  CategoryPermission,
  CATEGORY_DEFINITIONS,
  UserRole,
} from '@/types/user';
import {
  ShieldCheck,
  Search,
  Globe,
  Plus,
  RefreshCw,
  MinusCircle,
  Lock,
  Users,
  X,
} from 'lucide-react';

export type BulkPermissionMode = 'add' | 'replace' | 'remove';

export interface BulkPermissionParams {
  userIds: string[];
  mode: BulkPermissionMode;
  permissions: CategoryPermission[];
  webIntegrations: string[];
  applyWebIntegrations: boolean;
}

export function isProtectedRootAdmin(userId: string): boolean {
  const norm = (userId || '').trim().toLowerCase();
  return norm === '2265' || norm === 'admin01';
}

export function applyBulkPermissions(
  users: User[],
  params: BulkPermissionParams
): { updatedUsers: User[]; affectedCount: number } {
  const targetSet = new Set(
    params.userIds
      .map((id) => (id || '').trim().toLowerCase())
      .filter((id) => id && !isProtectedRootAdmin(id))
  );

  if (targetSet.size === 0) {
    return { updatedUsers: users, affectedCount: 0 };
  }

  const now = new Date().toISOString();
  const permList = Array.from(new Set(params.permissions));
  const permRemoveSet = new Set(permList);
  const webList = Array.from(new Set(params.webIntegrations));
  const webRemoveSet = new Set(webList);
  let affectedCount = 0;

  const updatedUsers = users.map((u) => {
    const uid = (u.id || '').trim().toLowerCase();
    if (!targetSet.has(uid)) return u;

    const currentPerms = Array.isArray(u.permissions) ? u.permissions : [];
    const currentWebs = Array.isArray(u.allowedWebIntegrations) ? u.allowedWebIntegrations : [];
    let nextPerms: CategoryPermission[] = currentPerms;
    let nextWebs: string[] = currentWebs;

    if (params.mode === 'add') {
      nextPerms = Array.from(new Set([...currentPerms, ...permList]));
      if (webList.length > 0) {
        nextWebs = Array.from(new Set([...currentWebs, ...webList]));
      }
    } else if (params.mode === 'replace') {
      nextPerms = [...permList];
      if (params.applyWebIntegrations) {
        nextWebs = [...webList];
      }
    } else if (params.mode === 'remove') {
      nextPerms = currentPerms.filter((p) => !permRemoveSet.has(p));
      if (webList.length > 0) {
        nextWebs = currentWebs.filter((w) => !webRemoveSet.has(w));
      }
    }

    affectedCount += 1;
    return {
      ...u,
      permissions: nextPerms,
      allowedWebIntegrations: nextWebs,
      updatedAt: now,
    };
  });

  return { updatedUsers, affectedCount };
}

const ROLE_SHORT_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  manager: 'Trưởng BP',
  team_leader: 'Tổ trưởng',
  hr: 'HCNS',
  cb: 'C&B',
  ehs: 'EHS',
  security: 'Bảo vệ',
  accountant: 'Kế toán',
  it: 'CNTT',
  employee: 'Nhân viên',
};

interface BulkPermissionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  users: User[];
  departments: Department[];
  websites: WebIntegration[];
  initialSelectedIds: string[];
  onApply: (params: BulkPermissionParams) => void;
}

export function BulkPermissionsModal({
  isOpen,
  onClose,
  users,
  departments,
  websites,
  initialSelectedIds,
  onApply,
}: BulkPermissionsModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [mode, setMode] = useState<BulkPermissionMode>('add');
  const [selectedPermissions, setSelectedPermissions] = useState<CategoryPermission[]>([]);
  const [selectedWebs, setSelectedWebs] = useState<string[]>([]);
  const [applyWebsInReplace, setApplyWebsInReplace] = useState(false);

  const [userSearch, setUserSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');

  useEffect(() => {
    if (!isOpen) return;
    setSelectedIds(initialSelectedIds.filter((id) => !isProtectedRootAdmin(id)));
    setMode('add');
    setSelectedPermissions([]);
    setSelectedWebs([]);
    setApplyWebsInReplace(false);
    setUserSearch('');
    setDeptFilter('all');
    setRoleFilter('all');
  }, [isOpen, initialSelectedIds]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      const matchesSearch =
        !q ||
        u.id.toLowerCase().includes(q) ||
        u.name.toLowerCase().includes(q) ||
        (u.position || '').toLowerCase().includes(q) ||
        (u.department || '').toLowerCase().includes(q);
      const matchesDept = deptFilter === 'all' || u.department === deptFilter;
      const matchesRole = roleFilter === 'all' || u.role === roleFilter;
      return matchesSearch && matchesDept && matchesRole;
    });
  }, [users, userSearch, deptFilter, roleFilter]);

  const selectableFilteredIds = useMemo(
    () => filteredUsers.filter((u) => !isProtectedRootAdmin(u.id)).map((u) => u.id),
    [filteredUsers]
  );

  if (!isOpen) return null;

  const toggleUser = (userId: string) => {
    if (isProtectedRootAdmin(userId)) return;
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const selectAllFiltered = () => {
    setSelectedIds((prev) => Array.from(new Set([...prev, ...selectableFilteredIds])));
  };

  const unselectFiltered = () => {
    const filteredSet = new Set(selectableFilteredIds);
    setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)));
  };

  const togglePermission = (catId: CategoryPermission) => {
    setSelectedPermissions((prev) =>
      prev.includes(catId) ? prev.filter((p) => p !== catId) : [...prev, catId]
    );
  };

  const toggleAllPermissions = () => {
    if (selectedPermissions.length === CATEGORY_DEFINITIONS.length) {
      setSelectedPermissions([]);
    } else {
      setSelectedPermissions(CATEGORY_DEFINITIONS.map((c) => c.id));
    }
  };

  const toggleWeb = (siteId: string) => {
    setSelectedWebs((prev) =>
      prev.includes(siteId) ? prev.filter((id) => id !== siteId) : [...prev, siteId]
    );
  };

  const toggleAllWebs = () => {
    if (selectedWebs.length === websites.length) {
      setSelectedWebs([]);
    } else {
      setSelectedWebs(websites.map((w) => w.id));
    }
  };

  const canSubmit =
    selectedIds.length > 0 &&
    (mode === 'replace' || selectedPermissions.length > 0 || selectedWebs.length > 0);

  const handleSubmit = () => {
    if (!canSubmit) return;
    onApply({
      userIds: selectedIds,
      mode,
      permissions: selectedPermissions,
      webIntegrations: selectedWebs,
      applyWebIntegrations: mode === 'replace' ? applyWebsInReplace : selectedWebs.length > 0,
    });
  };

  const modeActionLabel =
    mode === 'add' ? 'Thêm quyền' : mode === 'replace' ? 'Thay thế quyền' : 'Gỡ quyền';

  return (
    <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs z-50 flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-6xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col my-auto max-h-[94vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-600 text-white shadow-sm">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                Phân Quyền Hàng Loạt Cho Nhiều Nhân Viên
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Chọn nhiều nhân viên cùng lúc để thêm mới, thay thế hoặc gỡ bớt danh mục &amp; website tích hợp
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body: 2-Column Layout */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* LEFT COLUMN: Select Employees */}
          <div className="lg:col-span-5 flex flex-col gap-3 min-w-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>1. Chọn nhân viên áp dụng</span>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                Đã chọn: {selectedIds.length}
              </span>
            </div>

            {/* Filters */}
            <div className="space-y-2 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200 dark:border-slate-700/60">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Tìm Mã NV, Họ tên, Chức vụ..."
                  className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  className="py-1.5 px-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] text-slate-800 dark:text-white focus:outline-none"
                >
                  <option value="all">Tất cả phòng ban</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="py-1.5 px-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] text-slate-800 dark:text-white focus:outline-none"
                >
                  <option value="all">Tất cả vai trò</option>
                  <option value="manager">Trưởng bộ phận</option>
                  <option value="team_leader">Tổ trưởng</option>
                  <option value="hr">Nhân sự (HR)</option>
                  <option value="cb">Nhân viên C&amp;B</option>
                  <option value="ehs">An toàn (EHS)</option>
                  <option value="security">Bảo vệ cổng</option>
                  <option value="accountant">Kế toán</option>
                  <option value="it">CNTT (IT)</option>
                  <option value="employee">Công nhân / NV</option>
                  <option value="admin">Admin</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
                <button
                  type="button"
                  onClick={selectAllFiltered}
                  className="px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-semibold border border-indigo-200 dark:border-indigo-800 cursor-pointer"
                >
                  Chọn tất cả đang lọc ({selectableFilteredIds.length})
                </button>
                <button
                  type="button"
                  onClick={unselectFiltered}
                  className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Bỏ chọn đang lọc
                </button>
                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="px-2 py-1 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-semibold cursor-pointer"
                  >
                    Xóa hết chọn
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable Employee List */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-y-auto max-h-[340px] lg:max-h-[430px] divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
              {filteredUsers.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400 px-3">
                  Không tìm thấy nhân viên phù hợp với bộ lọc.
                </div>
              ) : (
                filteredUsers.map((u) => {
                  const isRoot = isProtectedRootAdmin(u.id);
                  const isChecked = !isRoot && selectedIds.includes(u.id);
                  const permCount = u.role === 'admin' ? CATEGORY_DEFINITIONS.length : u.permissions?.length || 0;

                  return (
                    <label
                      key={u.id}
                      className={`flex items-start gap-2.5 px-3 py-2.5 text-xs transition-colors ${
                        isRoot
                          ? 'opacity-60 bg-slate-50/70 dark:bg-slate-800/30 cursor-not-allowed'
                          : isChecked
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/30 cursor-pointer'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        disabled={isRoot}
                        onChange={() => toggleUser(u.id)}
                        className="mt-0.5 rounded text-indigo-600 focus:ring-indigo-500 disabled:opacity-50"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-mono font-bold text-[11px] text-blue-600 dark:text-blue-400 shrink-0">
                              {u.id}
                            </span>
                            <span className="font-bold text-slate-900 dark:text-white truncate">
                              {u.name}
                            </span>
                          </div>
                          {isRoot ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 shrink-0">
                              <Lock className="w-2.5 h-2.5" />
                              Quản trị gốc
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                              {ROLE_SHORT_LABELS[u.role] || u.role}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                          <span className="truncate">{u.department}</span>
                          <span className="shrink-0 font-medium">{permCount} mục</span>
                        </div>
                      </div>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: Mode & Permissions */}
          <div className="lg:col-span-7 flex flex-col gap-3 min-w-0">
            {/* Mode Selector */}
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                2. Chọn chế độ cập nhật quyền
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('add')}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    mode === 'add'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-700 text-emerald-950 dark:text-emerald-200 ring-1 ring-emerald-400/50'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs">
                    <Plus className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Thêm quyền</span>
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    Giữ nguyên quyền cũ, bổ sung thêm các mục chọn.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setMode('replace')}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    mode === 'replace'
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 dark:border-amber-700 text-amber-950 dark:text-amber-200 ring-1 ring-amber-400/50'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs">
                    <RefreshCw className="w-3.5 h-3.5 text-amber-600" />
                    <span>Thay thế toàn bộ</span>
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    Ghi đè toàn bộ danh mục quyền của nhân viên đã chọn.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setMode('remove')}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    mode === 'remove'
                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-400 dark:border-rose-700 text-rose-950 dark:text-rose-200 ring-1 ring-rose-400/50'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs">
                    <MinusCircle className="w-3.5 h-3.5 text-rose-600" />
                    <span>Gỡ bớt quyền</span>
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    Chỉ gỡ bỏ các mục được tích, giữ nguyên mục khác.
                  </p>
                </button>
              </div>
            </div>

            {/* Category Permissions */}
            <div className="space-y-2 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200 dark:border-slate-700/60">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800 dark:text-white">
                  3. Chọn danh mục menu ({selectedPermissions.length} / {CATEGORY_DEFINITIONS.length}):
                </span>
                <button
                  type="button"
                  onClick={toggleAllPermissions}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                >
                  {selectedPermissions.length === CATEGORY_DEFINITIONS.length
                    ? 'Bỏ chọn tất cả'
                    : 'Chọn tất cả'}
                </button>
              </div>

              {/* Quick Presets */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-slate-200/60 dark:border-slate-700/60 text-[11px]">
                <span className="text-slate-400 font-medium">Gán nhanh:</span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedPermissions([
                      'dashboard',
                      'leave',
                      'attendance',
                      'gate_pass',
                      'overtime',
                      'food_registration',
                      'repair',
                      'announcements',
                    ])
                  }
                  className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-blue-400 text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
                >
                  Mặc định Nhân viên (8 mục)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const base = new Set(selectedPermissions);
                    base.add('pccc');
                    base.add('periodic_inspection');
                    setSelectedPermissions(Array.from(base));
                  }}
                  className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-emerald-400 text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
                >
                  + An toàn EHS
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const base = new Set(selectedPermissions);
                    base.add('reports');
                    setSelectedPermissions(Array.from(base));
                  }}
                  className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
                >
                  + Báo cáo
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedPermissions(CATEGORY_DEFINITIONS.map((c) => c.id))}
                  className="px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900 text-blue-700 dark:text-blue-300 font-bold cursor-pointer"
                >
                  Toàn bộ ({CATEGORY_DEFINITIONS.length} mục)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
              {CATEGORY_DEFINITIONS.map((cat) => {
                const isChecked = selectedPermissions.includes(cat.id);
                return (
                  <label
                    key={cat.id}
                    className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-all ${
                      isChecked
                        ? 'bg-blue-50/70 dark:bg-blue-950/40 border-blue-300 dark:border-blue-800 text-blue-950 dark:text-blue-200 shadow-xs'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => togglePermission(cat.id)}
                      className="mt-0.5 rounded text-blue-600"
                    />
                    <div className="min-w-0">
                      <div className="font-bold text-xs">{cat.name}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                        {cat.description}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>

            {/* Website Integrations Section */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-indigo-50/70 dark:bg-indigo-950/40 px-3 py-2 rounded-xl border border-indigo-200 dark:border-indigo-900/50">
                <div className="flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    4. Website tích hợp ({selectedWebs.length} / {websites.length}):
                  </span>
                </div>
                <button
                  type="button"
                  onClick={toggleAllWebs}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  {selectedWebs.length === websites.length && websites.length > 0
                    ? 'Bỏ chọn tất cả'
                    : 'Chọn tất cả'}
                </button>
              </div>

              {mode === 'replace' && (
                <label className="flex items-center gap-2 text-[11px] font-medium text-amber-800 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 px-3 py-2 rounded-xl cursor-pointer">
                  <input
                    type="checkbox"
                    checked={applyWebsInReplace}
                    onChange={(e) => setApplyWebsInReplace(e.target.checked)}
                    className="rounded text-amber-600"
                  />
                  <span>Đồng thời thay thế danh sách Website tích hợp của các nhân viên đã chọn</span>
                </label>
              )}

              {websites.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-2 text-center">
                  Chưa có website nào được tích hợp trong hệ thống.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto pr-1">
                  {websites.map((site) => {
                    const isChecked = selectedWebs.includes(site.id);
                    return (
                      <label
                        key={site.id}
                        className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-all ${
                          isChecked
                            ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-800 text-indigo-950 dark:text-indigo-200'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleWeb(site.id)}
                          className="mt-0.5 rounded text-indigo-600"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-xs truncate">{site.title}</div>
                          <div className="text-[10px] text-slate-400 truncate">{site.url}</div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 shrink-0">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {selectedIds.length === 0
              ? 'Vui lòng chọn ít nhất 1 nhân viên để áp dụng.'
              : `Sẽ ${modeActionLabel.toLowerCase()} (${selectedPermissions.length} danh mục${
                  mode === 'replace'
                    ? applyWebsInReplace
                      ? `, thay thế ${selectedWebs.length} website`
                      : ', giữ nguyên website'
                    : selectedWebs.length > 0
                    ? `, ${selectedWebs.length} website`
                    : ''
                }) cho ${selectedIds.length} nhân viên.`}
          </p>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 rounded-xl text-xs cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={!canSubmit}
              onClick={handleSubmit}
              className={`px-5 py-2 font-bold text-white rounded-xl text-xs shadow-md transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                mode === 'remove'
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : mode === 'replace'
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              {modeActionLabel} cho {selectedIds.length} nhân viên
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
