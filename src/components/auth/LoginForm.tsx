'use client';

import React, { useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { Lock, User, AlertCircle, ArrowRight, Eye, EyeOff, FileText } from 'lucide-react';

export function LoginForm() {
  const { login } = useAuth();
  const [employeeId, setEmployeeId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [approvalDocInfo, setApprovalDocInfo] = useState<{
    id: string;
    type: string;
    typeName: string;
    action: string;
  } | null>(null);

  React.useEffect(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const id = sp.get('id');
      const type = sp.get('type');
      const action = sp.get('action') || 'approve';
      if (id && type) {
        const typeNameMap: Record<string, string> = {
          leave: 'Đơn xin nghỉ phép',
          attendance: 'Phiếu xác nhận công',
          gate_pass: 'Phiếu ra vào cổng',
          repair: 'Đề xuất sửa chữa',
          stationery: 'Đề xuất văn phòng phẩm',
          general: 'Đề xuất khác',
        };
        setApprovalDocInfo({
          id,
          type,
          typeName: typeNameMap[type] || 'Phiếu yêu cầu',
          action,
        });
      }
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await login(employeeId, password);
      if (!res.success) {
        setError(res.message);
      }
    } catch (err: any) {
      setError(err.message || 'Đã có lỗi xảy ra khi đăng nhập');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="relative overflow-hidden min-h-screen bg-slate-900 bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 flex flex-col justify-center items-center px-4 py-8"
      style={{
        backgroundColor: '#0f172a',
        backgroundImage: 'linear-gradient(to bottom right, #0f172a, #1e293b, #172554)',
      }}
    >
      {/* Background industrial decoration */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b_1px,transparent_1px),linear-gradient(to_bottom,#1e293b_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)] opacity-30 pointer-events-none" />

      <div className="relative w-full max-w-md">
        {/* Company Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-24 h-24 rounded-3xl bg-white/95 dark:bg-slate-900/90 shadow-2xl p-2.5 mb-4 border border-white/20 backdrop-blur-md">
            <img
              src="/logo.png"
              alt="Long Khai Corporation Logo"
              className="w-full h-full object-contain"
            />
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight">
            LONG KHẢI PORTAL
          </h1>
          <p className="text-sm font-medium text-emerald-300 mt-1 uppercase tracking-widest">
            Hệ Thống Thông Tin & Điều Hành Nhà Máy
          </p>
        </div>

        {/* Login Card */}
        <div className="bg-white/95 dark:bg-slate-900/90 backdrop-blur-md rounded-2xl shadow-2xl border border-slate-200/20 dark:border-slate-800 p-8">
          <div className="mb-6">
            <h2 className="text-xl font-bold text-slate-800 dark:text-white">
              Đăng nhập hệ thống
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Sử dụng <span className="font-semibold text-blue-600 dark:text-blue-400">Mã số nhân viên</span> do công ty cấp để đăng nhập.
            </p>
          </div>

          {approvalDocInfo && (
            <div className="mb-5 p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200 text-xs leading-relaxed animate-in fade-in duration-200">
              <div className="font-bold flex items-center gap-1.5 mb-1 text-blue-700 dark:text-blue-300">
                <FileText className="w-4 h-4 shrink-0" />
                <span>Yêu cầu phê duyệt {approvalDocInfo.typeName}</span>
              </div>
              <p className="text-slate-600 dark:text-slate-300">
                Bạn đang mở phiếu mã <b className="font-mono text-blue-800 dark:text-blue-100">{approvalDocInfo.id}</b>. Vui lòng đăng nhập bằng tài khoản Quản lý để xem chi tiết và thực hiện {approvalDocInfo.action === 'reject' ? 'từ chối' : 'phê duyệt'} trên website.
              </p>
            </div>
          )}

          {error && (
            <div className="mb-5 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 flex items-start gap-3 text-rose-700 dark:text-rose-300 text-xs leading-relaxed animate-in fade-in duration-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wide">
                Mã số nhân viên (Employee ID)
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <User className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  required
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  placeholder="Ví dụ: 2265, 1002..."
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all uppercase"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wide">
                Mật khẩu
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu..."
                  className="w-full pl-10 pr-10 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-3 px-4 bg-blue-600 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-semibold rounded-xl text-sm shadow-lg shadow-blue-500/25 flex items-center justify-center gap-2 transition-all disabled:opacity-50"
              style={{
                backgroundColor: '#2563eb',
                backgroundImage: 'linear-gradient(to right, #2563eb, #4f46e5)',
              }}
            >
              {loading ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <span>Đăng nhập hệ thống</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </div>

        {/* Footer info */}
        <p className="text-center text-xs text-slate-400 mt-6">
          &copy; 2026 LONG KHẢI INDUSTRIAL PORTAL &bull; GitHub Data Architecture
        </p>
      </div>
    </div>
  );
}
