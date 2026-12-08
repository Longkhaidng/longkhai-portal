'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { AuthProvider, useAuth } from '@/lib/auth-context';
import { LoginForm } from '@/components/auth/LoginForm';
import { Sidebar } from '@/components/layout/Sidebar';
import { Header } from '@/components/layout/Header';
import { checkFoodQrValidity } from '@/types/food-registration';
import { CategoryPermission, WebIntegration } from '@/types/user';
import { ShieldAlert, Lock } from 'lucide-react';
import { storage } from '@/lib/storage';
import {
  filterUserLeaves,
  filterUserAttendances,
  filterUserGatePasses,
  filterUserRepairProposals,
  filterUserStationeryProposals,
  filterUserGeneralProposals,
  isApproverRole,
  isSecurityRole,
  isMaintenanceStaff,
  isITStaff,
  isHRHead,
  canApproveFoodDept,
  canApproveFoodHR,
} from '@/lib/permissions';

function TabLoadingFallback() {
  return (
    <div className="min-h-[40vh] flex flex-col items-center justify-center text-center p-8">
      <div className="w-8 h-8 border-2 border-blue-500/30 border-t-blue-600 rounded-full animate-spin mb-3" />
      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
        Đang tải phân hệ...
      </p>
    </div>
  );
}

const DashboardView = dynamic(
  () => import('@/components/dashboard/DashboardView').then((m) => m.DashboardView),
  { ssr: false, loading: () => <TabLoadingFallback /> }
);
const DepartmentManagementView = dynamic(
  () => import('@/components/departments/DepartmentManagementView').then((m) => m.DepartmentManagementView),
  { ssr: false, loading: () => <TabLoadingFallback /> }
);
const LeaveView = dynamic(
  () => import('@/components/leave/LeaveView').then((m) => m.LeaveView),
  { ssr: false, loading: () => <TabLoadingFallback /> }
);
const AttendanceView = dynamic(
  () => import('@/components/attendance/AttendanceView').then((m) => m.AttendanceView),
  { ssr: false, loading: () => <TabLoadingFallback /> }
);
const GatePassView = dynamic(
  () => import('@/components/gatepass/GatePassView').then((m) => m.GatePassView),
  { ssr: false, loading: () => <TabLoadingFallback /> }
);
const OvertimeView = dynamic(
  () => import('@/components/overtime/OvertimeView').then((m) => m.OvertimeView),
  { ssr: false, loading: () => <TabLoadingFallback /> }
);
const ProposalHubView = dynamic(
  () => import('@/components/proposals/ProposalHubView').then((m) => m.ProposalHubView),
  { ssr: false, loading: () => <TabLoadingFallback /> }
);
const PCCCInspectionView = dynamic(
  () => import('@/components/pccc/PCCCInspectionView').then((m) => m.PCCCInspectionView),
  { ssr: false, loading: () => <TabLoadingFallback /> }
);
const GasInspectionView = dynamic(
  () => import('@/components/gas-inspection/GasInspectionView').then((m) => m.GasInspectionView),
  { ssr: false, loading: () => <TabLoadingFallback /> }
);
const PeriodicInspectionView = dynamic(
  () => import('@/components/periodic-inspection/PeriodicInspectionView').then((m) => m.PeriodicInspectionView),
  { ssr: false, loading: () => <TabLoadingFallback /> }
);
const FoodRegistrationView = dynamic(
  () => import('@/components/food-registration/FoodRegistrationView').then((m) => m.FoodRegistrationView),
  { ssr: false, loading: () => <TabLoadingFallback /> }
);
const FoodInspection3StepView = dynamic(
  () => import('@/components/food-inspection/FoodInspection3StepView').then((m) => m.FoodInspection3StepView),
  { ssr: false, loading: () => <TabLoadingFallback /> }
);
const CameraSurveillanceView = dynamic(
  () => import('@/components/camera/CameraSurveillanceView').then((m) => m.CameraSurveillanceView),
  { ssr: false, loading: () => <TabLoadingFallback /> }
);
const AnnouncementView = dynamic(
  () => import('@/components/announcements/AnnouncementView').then((m) => m.AnnouncementView),
  { ssr: false, loading: () => <TabLoadingFallback /> }
);
const DynamicFormsView = dynamic(
  () => import('@/components/forms/DynamicFormsView').then((m) => m.DynamicFormsView),
  { ssr: false, loading: () => <TabLoadingFallback /> }
);
const ReportsView = dynamic(
  () => import('@/components/reports/ReportsView').then((m) => m.ReportsView),
  { ssr: false, loading: () => <TabLoadingFallback /> }
);
const WebIntegrationManagementView = dynamic(
  () => import('@/components/web-integrations/WebIntegrationManagementView').then((m) => m.WebIntegrationManagementView),
  { ssr: false, loading: () => <TabLoadingFallback /> }
);
const EmbeddedWebView = dynamic(
  () => import('@/components/web-integrations/EmbeddedWebView').then((m) => m.EmbeddedWebView),
  { ssr: false, loading: () => <TabLoadingFallback /> }
);
const PluginsView = dynamic(
  () => import('@/components/plugins/PluginsView').then((m) => m.PluginsView),
  { ssr: false, loading: () => <TabLoadingFallback /> }
);
const UserManagementView = dynamic(
  () => import('@/components/users/UserManagementView').then((m) => m.UserManagementView),
  { ssr: false, loading: () => <TabLoadingFallback /> }
);
const SettingsView = dynamic(
  () => import('@/components/settings/SettingsView').then((m) => m.SettingsView),
  { ssr: false, loading: () => <TabLoadingFallback /> }
);
const DeploymentGuideView = dynamic(
  () => import('@/components/guide/DeploymentGuideView').then((m) => m.DeploymentGuideView),
  { ssr: false, loading: () => <TabLoadingFallback /> }
);

function PortalAppContent() {
  const { currentUser, isLoading, hasPermission, reloadCurrentUser } = useAuth();
  const [currentTab, setCurrentTab] = useState<string>('dashboard');
  const [viewingWebSite, setViewingWebSite] = useState<WebIntegration | null>(null);
  const [dataVersion, setDataVersion] = useState(0);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [gasScanFromUrl, setGasScanFromUrl] = useState(false);
  const [gasStationFromUrl, setGasStationFromUrl] = useState<string | undefined>(undefined);
  const [showSlowBootActions, setShowSlowBootActions] = useState(false);

  React.useEffect(() => {
    try {
      (window as unknown as { __LK_BOOTED__?: boolean }).__LK_BOOTED__ = true;
    } catch {}
  }, []);

  React.useEffect(() => {
    if (!isLoading) {
      setShowSlowBootActions(false);
      return;
    }
    const timer = setTimeout(() => {
      setShowSlowBootActions(true);
    }, 4500);
    return () => clearTimeout(timer);
  }, [isLoading]);

  React.useEffect(() => {
    const handleStorageChange = () => {
      setDataVersion((v) => v + 1);
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  // Close mobile sidebar drawer upon device orientation change (e.g. rotating horizontal)
  React.useEffect(() => {
    const handleOrientationChange = () => {
      setIsMobileMenuOpen(false);
    };
    window.addEventListener('orientationchange', handleOrientationChange);
    const orientationObj = typeof window !== 'undefined' ? window.screen?.orientation : undefined;
    if (orientationObj && typeof orientationObj.addEventListener === 'function') {
      orientationObj.addEventListener('change', handleOrientationChange);
    }
    return () => {
      window.removeEventListener('orientationchange', handleOrientationChange);
      if (orientationObj && typeof orientationObj.removeEventListener === 'function') {
        orientationObj.removeEventListener('change', handleOrientationChange);
      }
    };
  }, []);
  React.useEffect(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const tabParam = urlParams.get('tab');
      if (tabParam === 'gas_inspection' || urlParams.get('gas') || urlParams.get('type') === 'gas') {
        setCurrentTab('gas_inspection');
        if (urlParams.get('scan') === 'true') {
          setGasScanFromUrl(true);
        }
        if (urlParams.get('stationId')) {
          setGasStationFromUrl(urlParams.get('stationId') || undefined);
        }
      } else if (tabParam) {
        setCurrentTab(tabParam);
      } else if (urlParams.get('pccc')) {
        setCurrentTab('pccc');
      } else {
        const targetType = urlParams.get('type');
        if (targetType) {
          if (targetType === 'leave') setCurrentTab('leave');
          else if (targetType === 'attendance') setCurrentTab('attendance');
          else if (targetType === 'gate_pass') setCurrentTab('gate_pass');
          else if (targetType === 'repair') setCurrentTab('proposals_repair');
          else if (targetType === 'stationery') setCurrentTab('proposals_stationery');
          else if (targetType === 'general') setCurrentTab('proposals_general');
          else if (targetType === 'food' || targetType === 'food_registration') setCurrentTab('food_registration');
        } else {
          // Mặc định khi người lao động đăng nhập vào hệ thống luôn chuyển đến trang chủ dashboard
          setCurrentTab('dashboard');
        }
      }
    }
  }, [currentUser?.id]);

  // Loading state
  if (isLoading) {
    return (
      <div
        id="lk-boot-screen"
        className="min-h-screen bg-slate-900 flex flex-col items-center justify-center text-white px-4 text-center"
      >
        <div className="w-10 h-10 border-3 border-blue-500/30 border-t-blue-500 rounded-full animate-spin mb-4" />
        <p className="text-xs uppercase tracking-widest text-slate-400 font-bold">
          Đang khởi động Cổng Thông Tin Long Khải...
        </p>
        {showSlowBootActions && (
          <div className="mt-6 flex flex-col sm:flex-row items-center gap-2.5 animate-in fade-in duration-200">
            <button
              type="button"
              onClick={() => reloadCurrentUser()}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-md transition-colors cursor-pointer"
            >
              Vào hệ thống ngay
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold border border-slate-700 transition-colors cursor-pointer"
            >
              Tải lại trang
            </button>
          </div>
        )}
      </div>
    );
  }

  // If not logged in -> Show Login Page
  if (!currentUser) {
    return <LoginForm />;
  }

  // Calculate pending counts for badges based on user role and permissions
  const isSecurity = isSecurityRole(currentUser);
  const canManageOthers = isApproverRole(currentUser);
  const canManageGatePass = canManageOthers || isHRHead(currentUser) || currentUser.role === 'hr';
  const userLeaves = filterUserLeaves(storage.getLeaveRequests(), currentUser, canManageOthers ? 'approver' : 'my');
  const userAtts = filterUserAttendances(
    storage.getAttendanceConfirms(),
    currentUser,
    canManageOthers || isSecurity ? 'approver' : 'my'
  );
  const userGps = filterUserGatePasses(
    storage.getGatePasses(),
    currentUser,
    canManageGatePass || isSecurity ? 'approver' : 'my'
  );
  const userRepairs = filterUserRepairProposals(
    storage.getRepairProposals(),
    currentUser,
    canManageOthers || isMaintenanceStaff(currentUser) ? 'approver' : 'my'
  );
  const userStationeries = filterUserStationeryProposals(
    storage.getStationeryProposals(),
    currentUser,
    canManageOthers ? 'approver' : 'my'
  );
  const userGenerals = filterUserGeneralProposals(
    storage.getGeneralProposals(),
    currentUser,
    canManageOthers ? 'approver' : 'my'
  );

  const pendingLeaves = userLeaves.filter((l) => l.status === 'pending').length;
  const pendingAtts = userAtts.filter((a) => a.status === 'pending').length;
  const activeGps = userGps.filter((g) =>
    isSecurity
      ? g.status === 'approved' || g.status === 'departed'
      : canManageGatePass
      ? g.status === 'pending' || g.status === 'approved' || g.status === 'departed'
      : g.status === 'approved' || g.status === 'departed'
  ).length;

  let pendingOvertime = 0;
  try {
    const all = storage.getOvertimeRegistrations();
    if (Array.isArray(all)) {
      all.forEach((reg) => {
        if (!reg || !Array.isArray(reg.items)) return;
        reg.items.forEach((it) => {
          if (!it) return;
          if (it.employeeId === currentUser.id && it.employeeConfirmStatus === 'pending') {
            pendingOvertime++;
          } else if (
            (currentUser.role === 'admin' ||
              currentUser.role === 'manager' ||
              (Boolean(currentUser.position) && (
                currentUser.position!.toLowerCase().includes('trưởng') ||
                currentUser.position!.toLowerCase().includes('phụ trách')
              ))) &&
            it.approvalStatus === 'pending'
          ) {
            pendingOvertime++;
          }
        });
      });
    }
  } catch {}

  const pendingRepairs = userRepairs.filter((r) => {
    if (currentUser?.role === 'manager' || currentUser?.role === 'team_leader') return r.status === 'pending_manager';
    if (isMaintenanceStaff(currentUser)) return r.status === 'maintenance_pending';
    if (r.employeeId.toLowerCase() === currentUser?.id.toLowerCase()) return r.status === 'pending_confirmation';
    return false;
  }).length;

  const isHRStaff =
    currentUser?.id === '1139' ||
    currentUser?.role === 'hr' ||
    (Boolean(currentUser?.department) && /hcns|nhân sự/i.test(currentUser!.department) && currentUser?.role !== 'manager');
  const isHRManager =
    currentUser?.id === '1867' ||
    (currentUser?.role === 'manager' && Boolean(currentUser?.department) && /hcns|nhân sự/i.test(currentUser!.department));

  const pendingStationeries = userStationeries.filter((s) => {
    if (isHRStaff && s.status === 'pending_hr') return true;
    if (isHRManager && s.status === 'pending_manager') return true;
    return false;
  }).length;

  const pendingGenerals = userGenerals.filter((g) => {
    if (g.status === 'pending_receiver') {
      const isTarget = g.receiverUserId?.toLowerCase() === currentUser?.id.toLowerCase();
      const isIT = (currentUser?.role === 'admin' || /cntt|it/i.test(currentUser?.department || '')) && /cntt|it/i.test(g.receiverDepartment);
      return isTarget || isIT;
    }
    if (g.status === 'pending_manager') {
      return (currentUser?.role === 'manager' || currentUser?.role === 'team_leader') && g.receiverDepartment.toLowerCase() === (currentUser?.department || '').toLowerCase();
    }
    return false;
  }).length;

  const totalPendingProposals = pendingRepairs + pendingStationeries + pendingGenerals;

  let pendingFoods = 0;
  try {
    const allFoods = storage.getFoodRegistrations();
    if (Array.isArray(allFoods)) {
      if (isSecurity) {
        pendingFoods = allFoods.filter((f) => (f.status === 'approved' || f.status === 'confirmed') && !checkFoodQrValidity(f).isExpired).length;
      } else if (currentUser.role === 'admin') {
        pendingFoods = allFoods.filter((f) => f.status === 'pending_dept' || f.status === 'pending_hr').length;
      } else if (isHRHead(currentUser)) {
        pendingFoods = allFoods.filter((f) => f.status === 'pending_hr').length;
      } else if (currentUser.role === 'manager') {
        pendingFoods = allFoods.filter((f) => canApproveFoodDept(currentUser, f)).length;
      } else {
        pendingFoods = allFoods.filter(
          (f) => f.employeeId.toLowerCase() === currentUser.id.toLowerCase() && (f.status === 'pending_dept' || f.status === 'pending_hr')
        ).length;
      }
    }
  } catch {}

  let pendingCameras = 0;
  try {
    const allCamReqs = storage.getCameraRequests();
    if (Array.isArray(allCamReqs)) {
      if (currentUser.role === 'admin') {
        pendingCameras = allCamReqs.filter((r) => r.status === 'pending_it' || r.status === 'pending_hr').length;
      } else if (isHRHead(currentUser) || currentUser.role === 'hr') {
        pendingCameras = allCamReqs.filter((r) => r.status === 'pending_hr').length;
      } else if (isITStaff(currentUser)) {
        pendingCameras = allCamReqs.filter((r) => r.status === 'pending_it').length;
      } else {
        pendingCameras = allCamReqs.filter(
          (r) => r.employeeId.toLowerCase() === currentUser.id.toLowerCase() && (r.status === 'pending_it' || r.status === 'pending_hr')
        ).length;
      }
    }
  } catch {}

  // Render view by tab with RBAC Guard
  const renderActiveView = () => {
    // If viewing an integrated website
    if (viewingWebSite) {
      const isAllowed =
        currentUser.role === 'admin' ||
        currentUser.allowedWebIntegrations?.includes(viewingWebSite.id);

      if (!isAllowed) {
        return (
          <div className="min-h-[50vh] flex flex-col items-center justify-center text-center p-8 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
            <div className="p-4 bg-rose-50 dark:bg-rose-950/60 text-rose-600 rounded-2xl mb-3">
              <Lock className="w-8 h-8" />
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Quyền truy cập bị giới hạn
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mt-1">
              Bạn không có quyền truy cập vào website tích hợp <b className="text-slate-800 dark:text-slate-200">{viewingWebSite.title}</b>. Vui lòng liên hệ Quản trị viên để được cấp quyền.
            </p>
            <button
              onClick={() => setViewingWebSite(null)}
              className="mt-4 px-4 py-2 bg-blue-600 text-white font-bold text-xs rounded-xl shadow-xs"
            >
              Quay lại Dashboard
            </button>
          </div>
        );
      }

      return (
        <EmbeddedWebView
          site={viewingWebSite}
          onBack={() => setViewingWebSite(null)}
        />
      );
    }

    // Guide is only accessible to Admin
    if (currentTab === 'guide') {
      if (currentUser.role !== 'admin') {
        return (
          <div className="min-h-[50vh] flex flex-col items-center justify-center text-center p-8 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
            <div className="p-4 bg-rose-50 dark:bg-rose-950/60 text-rose-600 rounded-2xl mb-3">
              <Lock className="w-8 h-8" />
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Quyền truy cập bị giới hạn
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mt-1">
              Mục Hướng dẫn triển khai GitHub chỉ dành riêng cho Quản trị viên hệ thống (Admin).
            </p>
            <button
              onClick={() => setCurrentTab('dashboard')}
              className="mt-4 px-4 py-2 bg-blue-600 text-white font-bold text-xs rounded-xl shadow-xs"
            >
              Quay lại Dashboard
            </button>
          </div>
        );
      }
      return <DeploymentGuideView />;
    }

    // Proposal Hub RBAC Guard (preserves backward compatibility with 'repair' permission)
    if (currentTab === 'proposals' || currentTab.startsWith('proposals_')) {
      if (!hasPermission('repair')) {
        return (
          <div className="min-h-[50vh] flex flex-col items-center justify-center text-center p-8 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
            <div className="p-4 bg-rose-50 dark:bg-rose-950/60 text-rose-600 rounded-2xl mb-3">
              <Lock className="w-8 h-8" />
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Từ chối truy cập danh mục
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mt-1">
              Tài khoản <b className="text-slate-800 dark:text-slate-200">{currentUser.name}</b> ({currentUser.id}) chưa được phân quyền truy cập danh mục Phiếu đề xuất. Vui lòng liên hệ Quản trị viên để được cấp quyền.
            </p>
            <button
              onClick={() => setCurrentTab('dashboard')}
              className="mt-4 px-4 py-2 bg-blue-600 text-white font-bold text-xs rounded-xl shadow-xs"
            >
              Quay lại Dashboard
            </button>
          </div>
        );
      }
    }

    // Permission check for protected categories
    const isCategory = (tab: string): tab is CategoryPermission => {
      return [
        'dashboard',
        'departments',
        'leave',
        'attendance',
        'gate_pass',
        'food_registration',
        'food_inspection',
        'camera',
        'repair',
        'announcements',
        'forms',
        'reports',
        'users',
        'web_integrations',
        'plugins',
        'settings',
      ].includes(tab);
    };

    if (isCategory(currentTab) && !hasPermission(currentTab)) {
      return (
        <div className="min-h-[50vh] flex flex-col items-center justify-center text-center p-8 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div className="p-4 bg-rose-50 dark:bg-rose-950/60 text-rose-600 rounded-2xl mb-3">
            <Lock className="w-8 h-8" />
          </div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Từ chối truy cập danh mục
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mt-1">
            Tài khoản <b className="text-slate-800 dark:text-slate-200">{currentUser.name}</b> ({currentUser.id}) chưa được phân quyền truy cập danh mục này. Vui lòng liên hệ Quản trị viên để được cấp quyền qua file Excel hoặc ma trận phân quyền.
          </p>
          <button
            onClick={() => setCurrentTab('dashboard')}
            className="mt-4 px-4 py-2 bg-blue-600 text-white font-bold text-xs rounded-xl shadow-xs"
          >
            Quay lại Dashboard
          </button>
        </div>
      );
    }

    switch (currentTab) {
      case 'dashboard':
        return <DashboardView onNavigateTab={(tab) => {
          setViewingWebSite(null);
          setCurrentTab(tab);
        }} />;
      case 'departments':
        return <DepartmentManagementView />;
      case 'food_registration':
        return <FoodRegistrationView />;
      case 'food_inspection':
        return <FoodInspection3StepView />;
      case 'camera':
        return <CameraSurveillanceView />;
      case 'overtime':
        return <OvertimeView />;
      case 'leave':
        return <LeaveView />;
      case 'attendance':
        return <AttendanceView />;
      case 'gate_pass':
        return <GatePassView />;
      case 'proposals':
      case 'repair':
        return <ProposalHubView initialCategory="repair" />;
      case 'proposals_repair':
        return <ProposalHubView initialCategory="repair" />;
      case 'proposals_stationery':
        return <ProposalHubView initialCategory="stationery" />;
      case 'proposals_general':
        return <ProposalHubView initialCategory="general" />;
      case 'pccc':
        if (!hasPermission('pccc')) return <DashboardView onNavigateTab={(tab: string) => setCurrentTab(tab)} />;
        return <PCCCInspectionView />;
      case 'gas_inspection':
        if (!hasPermission('gas_inspection')) return <DashboardView onNavigateTab={(tab: string) => setCurrentTab(tab)} />;
        return (
          <GasInspectionView
            initialScan={gasScanFromUrl}
            initialStationId={gasStationFromUrl}
          />
        );
      case 'periodic_inspection':
      case 'periodic_first_aid':
      case 'periodic_eyewash':
      case 'periodic_stormwater':
      case 'periodic_groundwater_soil':
        return <PeriodicInspectionView initialSubTab={currentTab} />;
      case 'announcements':
        return <AnnouncementView />;
      case 'forms':
        return <DynamicFormsView />;
      case 'reports':
        return <ReportsView />;
      case 'users':
        return <UserManagementView />;
      case 'web_integrations':
        return (
          <WebIntegrationManagementView
            onSelectSiteToView={(site) => setViewingWebSite(site)}
          />
        );
      case 'plugins':
        return <PluginsView />;
      case 'settings':
        return <SettingsView />;
      default:
        // Check if tab is an integrated website id (web_WEB-xxx)
        if (currentTab.startsWith('web_')) {
          const siteId = currentTab.replace('web_', '');
          const site = storage.getWebIntegrations().find((w) => w.id === siteId);
          if (site) {
            const isAllowed =
              currentUser.role === 'admin' ||
              currentUser.allowedWebIntegrations?.includes(site.id);

            if (!isAllowed) {
              return (
                <div className="min-h-[50vh] flex flex-col items-center justify-center text-center p-8 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <div className="p-4 bg-rose-50 dark:bg-rose-950/60 text-rose-600 rounded-2xl mb-3">
                    <Lock className="w-8 h-8" />
                  </div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Quyền truy cập bị giới hạn
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mt-1">
                    Bạn không có quyền truy cập vào website tích hợp <b className="text-slate-800 dark:text-slate-200">{site.title}</b>. Vui lòng liên hệ Quản trị viên để được cấp quyền.
                  </p>
                  <button
                    onClick={() => setCurrentTab('dashboard')}
                    className="mt-4 px-4 py-2 bg-blue-600 text-white font-bold text-xs rounded-xl shadow-xs"
                  >
                    Quay lại Dashboard
                  </button>
                </div>
              );
            }

            return (
              <EmbeddedWebView
                site={site}
                onBack={() => setCurrentTab('dashboard')}
              />
            );
          }
        }
        return <DashboardView onNavigateTab={(tab) => {
          setViewingWebSite(null);
          setCurrentTab(tab);
        }} />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex transition-colors">
      {/* Sidebar Navigation */}
      <Sidebar
        currentTab={viewingWebSite ? `web_${viewingWebSite.id}` : currentTab}
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
        onSelectTab={(tabId) => {
          setViewingWebSite(null);
          setCurrentTab(tabId);
          setIsMobileMenuOpen(false);
        }}
        pendingCounts={{
          leave: pendingLeaves,
          attendance: pendingAtts,
          overtime: pendingOvertime,
          gatePassActive: activeGps,
          repair: totalPendingProposals,
          proposals: totalPendingProposals,
          foodRegistration: pendingFoods,
          camera: pendingCameras,
        }}
        onSelectIntegratedWeb={(site) => {
          setViewingWebSite(site);
          setIsMobileMenuOpen(false);
        }}
      />

      {/* Main App Container */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <Header
          onToggleSidebar={() => setIsMobileMenuOpen((prev) => !prev)}
          onOpenGitHubSettings={() => {
            setCurrentTab('settings');
          }}
        />
        {/* Placeholder spacer for fixed top header */}
        <div className="h-16 shrink-0" aria-hidden="true" />

        <main className="flex-1 p-3 sm:p-5 lg:p-8 max-w-7xl mx-auto w-full pb-8">
          {renderActiveView()}
        </main>
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <AuthProvider>
      <PortalAppContent />
    </AuthProvider>
  );
}
