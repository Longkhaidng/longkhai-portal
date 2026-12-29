import { User, CATEGORY_DEFINITIONS, Department, WebIntegration, Position } from '@/types/user';
import { LeaveRequest } from '@/types/leave';
import { AttendanceConfirm } from '@/types/attendance';
import { GatePass } from '@/types/gatePass';
import { RepairProposal, isProposalAttachmentExpired } from '@/types/repair';
import { PCCCDevice, PCCCInspection, formatPCCCDate, inferPCCCCategory } from '@/types/pccc';
import { INITIAL_PCCC_DEVICES, INITIAL_PCCC_INSPECTIONS } from './pccc-data';
import {
  FirstAidInspection,
  FirstAidItemStandard,
  EyewashInspection,
  StormwaterInspection,
  GroundwaterSoilInspection,
} from '@/types/periodic-inspection';
import {
  INITIAL_FIRST_AID_INSPECTIONS,
  INITIAL_EYEWASH_INSPECTIONS,
  INITIAL_STORMWATER_INSPECTIONS,
  INITIAL_GROUNDWATER_SOIL_INSPECTIONS,
  FIRST_AID_ITEMS_BY_LOCATION,
  OLD_TO_NEW_PERIODIC_IDS,
} from './periodic-inspection-data';
import {
  GasInspectionRecord,
  GasStation,
  DEFAULT_GAS_STATIONS,
} from '@/types/gas-inspection';
import { INITIAL_GAS_INSPECTIONS } from './gas-inspection-data';
import { StationeryItem, StationeryProposal, GeneralProposal } from '@/types/proposal';
import { INITIAL_STATIONERY_ITEMS } from './initial-data';
import { Announcement } from '@/types/announcement';
import { DynamicFormSchema, DynamicFormSubmission } from '@/types/dynamicForm';
import { PluginModule, INITIAL_PLUGINS } from '@/types/plugin';
import { GitHubConfig, AuditLog, SyncStatus } from '@/types/github';
import { EmailConfig } from '@/types/email';
import {
  INITIAL_ROOT_ADMIN,
  INITIAL_DEPARTMENTS,
  INITIAL_POSITIONS,
  INITIAL_WEB_INTEGRATIONS,
  INITIAL_ANNOUNCEMENTS,
  INITIAL_DYNAMIC_FORMS,
} from './initial-data';
import { OvertimeRegistration, OvertimeMealMenu, OvertimeItem, OvertimeApprovalStatus, OvertimeConfirmStatus } from '@/types/overtime';
import { INITIAL_OVERTIME_MENUS, INITIAL_OVERTIME_REGISTRATIONS } from './overtime-data';
import { FoodRegistration, INITIAL_FOOD_REGISTRATIONS, compareFoodRegistrationsNewestFirst } from '@/types/food-registration';
import {
  FoodInspectionStore,
  createInitialFoodInspectionStore,
  stripSampleFoodInspectionRecords,
  stripSampleCookingTemplates,
  stripSampleServingTemplates,
  stripSampleSampleFoodTemplates,
} from '@/types/food-inspection';
import { CameraItem, CameraRequest, DEFAULT_CAMERAS, INITIAL_CAMERA_REQUESTS } from '@/types/camera';
import { GitHubService } from './github-api';
import { formatDocId, sortNewestFirst } from './utils';

const STORAGE_KEYS = {
  USERS: 'lk_portal_users',
  DEPARTMENTS: 'lk_portal_departments',
  POSITIONS: 'lk_portal_positions',
  WEB_INTEGRATIONS: 'lk_portal_web_integrations',
  LEAVE_REQUESTS: 'lk_portal_leave_requests',
  ATTENDANCE_CONFIRMS: 'lk_portal_attendance_confirms',
  GATE_PASSES: 'lk_portal_gate_passes',
  REPAIR_PROPOSALS: 'lk_portal_repair_proposals',
  STATIONERY_ITEMS: 'lk_portal_stationery_items',
  STATIONERY_PROPOSALS: 'lk_portal_stationery_proposals',
  PCCC_DEVICES: 'lk_portal_pccc_devices',
  PCCC_INSPECTIONS: 'lk_portal_pccc_inspections',
  GAS_INSPECTIONS: 'lk_portal_gas_inspections',
  GAS_STATIONS: 'lk_portal_gas_stations',
  PERIODIC_FIRST_AID: 'lk_portal_periodic_first_aid_v3',
  PERIODIC_FIRST_AID_STANDARDS: 'lk_portal_periodic_first_aid_standards_v2',
  PERIODIC_EYEWASH: 'lk_portal_periodic_eyewash_v3',
  PERIODIC_STORMWATER: 'lk_portal_periodic_stormwater_v3',
  PERIODIC_GROUNDWATER_SOIL: 'lk_portal_periodic_groundwater_soil_v3',
  GENERAL_PROPOSALS: 'lk_portal_general_proposals',
  ANNOUNCEMENTS: 'lk_portal_announcements',
  DYNAMIC_FORMS: 'lk_portal_dynamic_forms',
  FORM_SUBMISSIONS: 'lk_portal_form_submissions',
  PLUGINS: 'lk_portal_plugins',
  GITHUB_CONFIG: 'lk_portal_github_config',
  EMAIL_CONFIG: 'lk_portal_email_config',
  OVERTIME_REGISTRATIONS: 'lk_portal_overtime_registrations',
  OVERTIME_MEAL_MENUS: 'lk_portal_overtime_meal_menus',
  FOOD_REGISTRATIONS: 'lk_portal_food_registrations',
  FOOD_INSPECTION_3STEP: 'lk_portal_food_inspection_3step_v2',
  CAMERAS: 'lk_portal_cameras',
  CAMERA_REQUESTS: 'lk_portal_camera_requests',
  AUDIT_LOGS: 'lk_portal_audit_logs',
  CURRENT_USER_SESSION: 'lk_portal_current_user_session',
  LAST_BACKUP_DATE: 'lk_portal_last_backup_date',
  BACKUP_INTERVAL_DAYS: 'lk_portal_backup_interval_days',
};

class StorageService {
  private activeSyncPromise: Promise<boolean> | null = null;
  private lastSyncSuccessAt = 0;

  private isClient(): boolean {
    return typeof window !== 'undefined';
  }

  private safeSetItem(key: string, value: string): boolean {
    if (!this.isClient()) return false;
    try {
      localStorage.setItem(key, value);
      return true;
    } catch (e) {
      console.warn(`localStorage.setItem failed for ${key}:`, e);
      return false;
    }
  }

  // --- GITHUB CONFIG ---
  getGitHubConfig(): GitHubConfig {
    if (!this.isClient()) {
      return { owner: '', repo: '', branch: 'main', token: '', basePath: 'company-data' };
    }
    try {
      const data = localStorage.getItem(STORAGE_KEYS.GITHUB_CONFIG);
      if (data) return JSON.parse(data);
    } catch (e) {
      console.warn('Failed to get GitHub config from storage', e);
    }
    return {
      owner: process.env.NEXT_PUBLIC_GITHUB_OWNER || '',
      repo: process.env.NEXT_PUBLIC_GITHUB_REPO || '',
      branch: process.env.NEXT_PUBLIC_GITHUB_BRANCH || 'main',
      token: process.env.NEXT_PUBLIC_GITHUB_TOKEN || '',
      basePath: 'company-data',
    };
  }

  saveGitHubConfig(config: GitHubConfig): void {
    if (!this.isClient()) return;
    localStorage.setItem(STORAGE_KEYS.GITHUB_CONFIG, JSON.stringify(config));
    this.addAuditLog('update', 'settings', 'github_config', 'ADMIN', 'Quản trị viên', 'Cập nhật cấu hình GitHub kết nối cơ sở dữ liệu');
  }

  getGitHubClient(): GitHubService | null {
    const config = this.getGitHubConfig();
    if (config.owner && config.repo && config.token) {
      return new GitHubService(config);
    }
    return null;
  }

  // --- EMAIL CONFIG ---
  getEmailConfig(): EmailConfig {
    const defaultConfig: EmailConfig = {
      provider: 'google_relay',
      googleScriptUrl:
        'https://script.google.com/macros/s/AKfycbwae17eQ6M6fj6SG3o_n3z8AdDCIdt4Ki_pqkjt4XkccWpMtb6OHSmjvvtyzPbU3_bOLQ/exec',
      smtpHost: 'smtp.office365.com',
      smtpPort: 587,
      smtpSecure: false,
      smtpUser: '',
      smtpPassword: '',
      senderName: 'Cổng Thông Tin Long Khải',
      senderEmail: 'no-reply@longkhai.com.vn',
      isEnabled: true,
      portalBaseUrl:
        typeof window !== 'undefined' ? window.location.origin : 'https://longkhai-portal.vercel.app',
    };
    if (!this.isClient()) return defaultConfig;
    try {
      const data = localStorage.getItem(STORAGE_KEYS.EMAIL_CONFIG);
      if (data) {
        const parsed = JSON.parse(data);
        return {
          ...defaultConfig,
          ...parsed,
          googleScriptUrl: parsed.googleScriptUrl || defaultConfig.googleScriptUrl,
        };
      }
    } catch {}
    return defaultConfig;
  }

  saveEmailConfig(config: EmailConfig, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    localStorage.setItem(STORAGE_KEYS.EMAIL_CONFIG, JSON.stringify(config));
    this.addAuditLog(
      'update',
      'settings',
      'email_config',
      byUser?.id || 'ADMIN',
      byUser?.name || 'Quản trị viên',
      'Cập nhật cấu hình gửi email thông báo phê duyệt'
    );
    this.syncFileToGitHub('settings/email-config.json', JSON.stringify(config, null, 2), 'Update email configuration');
    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'email_config', data: config, githubToken: this.getGitHubConfig().token }),
    }).catch(() => {});
  }

  // --- AUDIT LOGS ---
  getAuditLogs(): AuditLog[] {
    if (!this.isClient()) return [];
    try {
      const data = localStorage.getItem(STORAGE_KEYS.AUDIT_LOGS);
      if (data) return JSON.parse(data);
    } catch {}
    return [];
  }

  addAuditLog(
    action: AuditLog['action'],
    module: string,
    documentId: string,
    userId: string,
    userName: string,
    details: string
  ): void {
    if (!this.isClient()) return;
    const logs = this.getAuditLogs();
    const newLog: AuditLog = {
      id: `LOG-${Date.now()}`,
      action,
      module,
      documentId,
      userId,
      userName,
      details,
      timestamp: new Date().toISOString(),
    };
    logs.unshift(newLog);
    if (logs.length > 500) logs.pop();
    localStorage.setItem(STORAGE_KEYS.AUDIT_LOGS, JSON.stringify(logs));
  }


  // --- POSITIONS (CHỨC VỤ) ---
  getPositions(): Position[] {
    if (!this.isClient()) return INITIAL_POSITIONS;
    try {
      const data = localStorage.getItem(STORAGE_KEYS.POSITIONS);
      if (data) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed) && parsed.length > 0) return sortNewestFirst(parsed);
      }
    } catch {}
    this.safeSetItem(STORAGE_KEYS.POSITIONS, JSON.stringify(INITIAL_POSITIONS));
    return INITIAL_POSITIONS;
  }

  savePositions(positions: Position[], byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    localStorage.setItem(STORAGE_KEYS.POSITIONS, JSON.stringify(positions));
    this.addAuditLog(
      'update',
      'positions',
      'settings/positions.json',
      byUser?.id || 'SYSTEM',
      byUser?.name || 'Hệ thống',
      `Cập nhật danh mục chức vụ (${positions.length} chức vụ)`
    );
    this.syncFileToGitHub('settings/positions.json', JSON.stringify(positions, null, 2), `Update positions directory`);
  }

  // --- DEPARTMENTS (PHÒNG BAN) ---
  getDepartments(): Department[] {
    if (!this.isClient()) return INITIAL_DEPARTMENTS;
    try {
      const data = localStorage.getItem(STORAGE_KEYS.DEPARTMENTS);
      if (data) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    this.safeSetItem(STORAGE_KEYS.DEPARTMENTS, JSON.stringify(INITIAL_DEPARTMENTS));
    return INITIAL_DEPARTMENTS;
  }

  saveDepartments(departments: Department[], byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    localStorage.setItem(STORAGE_KEYS.DEPARTMENTS, JSON.stringify(departments));
    this.addAuditLog(
      'update',
      'departments',
      'settings/departments.json',
      byUser?.id || 'SYSTEM',
      byUser?.name || 'Hệ thống',
      `Cập nhật danh mục phòng ban (${departments.length} phòng ban)`
    );
    this.syncFileToGitHub('settings/departments.json', JSON.stringify(departments, null, 2), `Update departments directory`);
  }

  // --- WEB INTEGRATIONS (TÍCH HỢP TRANG WEB) ---
  getWebIntegrations(): WebIntegration[] {
    if (!this.isClient()) return INITIAL_WEB_INTEGRATIONS;
    try {
      const data = localStorage.getItem(STORAGE_KEYS.WEB_INTEGRATIONS);
      if (data) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    this.safeSetItem(STORAGE_KEYS.WEB_INTEGRATIONS, JSON.stringify(INITIAL_WEB_INTEGRATIONS));
    return INITIAL_WEB_INTEGRATIONS;
  }

  saveWebIntegrations(items: WebIntegration[], byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    localStorage.setItem(STORAGE_KEYS.WEB_INTEGRATIONS, JSON.stringify(items));
    this.addAuditLog(
      'update',
      'web_integrations',
      'settings/web_integrations.json',
      byUser?.id || 'SYSTEM',
      byUser?.name || 'Hệ thống',
      `Cập nhật danh sách trang web tích hợp (${items.length} website)`
    );
    this.syncFileToGitHub('settings/web_integrations.json', JSON.stringify(items, null, 2), `Update web integrations list`);
  }

  // --- USERS & PERMISSIONS ---
  getUsers(): User[] {
    if (!this.isClient()) return [INITIAL_ROOT_ADMIN];
    try {
      const data = localStorage.getItem(STORAGE_KEYS.USERS);
      if (data) {
        const users = JSON.parse(data);
        if (Array.isArray(users) && users.length > 0) return users;
      }
    } catch {}
    this.safeSetItem(STORAGE_KEYS.USERS, JSON.stringify([INITIAL_ROOT_ADMIN]));
    return [INITIAL_ROOT_ADMIN];
  }

  saveUsers(users: User[], byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
    this.addAuditLog(
      'update',
      'users',
      'settings/users.json',
      byUser?.id || 'SYSTEM',
      byUser?.name || 'Hệ thống',
      `Cập nhật danh sách người dùng (${users.length} tài khoản)`
    );
    this.syncFileToGitHub('settings/users.json', JSON.stringify(users, null, 2), `Update users list (${users.length} accounts)`);
    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'users', data: users }),
    }).catch(() => {});
  }

  // --- LEAVE REQUESTS ---
  getLeaveRequests(): LeaveRequest[] {
    if (!this.isClient()) return [];
    try {
      const data = localStorage.getItem(STORAGE_KEYS.LEAVE_REQUESTS);
      if (data) {
        const list: LeaveRequest[] = JSON.parse(data);
        const map = new Map<string, LeaveRequest>();
        for (const r of list) {
          const normId = formatDocId(r.id);
          const existing = map.get(normId);
          if (!existing) {
            map.set(normId, { ...r, id: normId });
          } else {
            const existingTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
            const newTime = new Date(r.updatedAt || r.createdAt || 0).getTime();
            if (newTime >= existingTime) {
              map.set(normId, { ...r, id: normId });
            }
          }
        }
        return sortNewestFirst(Array.from(map.values()));
      }
    } catch {}
    return [];
  }

  saveLeaveRequest(request: LeaveRequest, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    const requests = this.getLeaveRequests();
    const existingIndex = requests.findIndex((r) => r.id === request.id);
    const isNew = existingIndex < 0;

    if (isNew) {
      requests.unshift(request);
    } else {
      requests[existingIndex] = request;
    }
    localStorage.setItem(STORAGE_KEYS.LEAVE_REQUESTS, JSON.stringify(requests));

    this.addAuditLog(
      isNew ? 'create' : 'update',
      'leave',
      request.id,
      byUser?.id || request.employeeId,
      byUser?.name || request.employeeName,
      `${isNew ? 'Tạo' : 'Cập nhật'} đơn nghỉ phép ${request.id} (${request.totalDays} ngày) - Trạng thái: ${request.status}`
    );

    const year = new Date().getFullYear();
    this.syncFileToGitHub(`leave-request/${year}/${request.id}.json`, JSON.stringify(request, null, 2), `Update Leave Request ${request.id}`);
    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'leave_request', data: request }),
    }).catch(() => {});
  }

  // --- ATTENDANCE CONFIRMS ---
  getAttendanceConfirms(): AttendanceConfirm[] {
    if (!this.isClient()) return [];
    try {
      const data = localStorage.getItem(STORAGE_KEYS.ATTENDANCE_CONFIRMS);
      if (data) {
        const parsed: AttendanceConfirm[] = JSON.parse(data);
        const map = new Map<string, AttendanceConfirm>();
        let modified = false;
        for (const c of parsed) {
          const normId = formatDocId(c.id);
          c.steps?.forEach((s) => {
            if (s.roleRequired === 'accountant' && (s.approverName === 'Bộ phận Kế toán Tiền lương' || !s.approverName)) {
              s.approverName = 'Bộ phận Kế toán Tài chính';
              modified = true;
            }
          });
          const existing = map.get(normId);
          if (!existing) {
            map.set(normId, { ...c, id: normId });
          } else {
            const existingTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
            const newTime = new Date(c.updatedAt || c.createdAt || 0).getTime();
            if (newTime >= existingTime) {
              map.set(normId, { ...c, id: normId });
            }
          }
        }
        const result = Array.from(map.values());
        if (modified || result.length !== parsed.length) {
          localStorage.setItem(STORAGE_KEYS.ATTENDANCE_CONFIRMS, JSON.stringify(result));
        }
        return sortNewestFirst(result);
      }
    } catch {}
    return [];
  }

  saveAttendanceConfirm(confirm: AttendanceConfirm, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    const confirms = this.getAttendanceConfirms();
    const existingIndex = confirms.findIndex((c) => c.id === confirm.id);
    const isNew = existingIndex < 0;

    if (isNew) {
      confirms.unshift(confirm);
    } else {
      confirms[existingIndex] = confirm;
    }
    localStorage.setItem(STORAGE_KEYS.ATTENDANCE_CONFIRMS, JSON.stringify(confirms));

    this.addAuditLog(
      isNew ? 'create' : 'update',
      'attendance',
      confirm.id,
      byUser?.id || confirm.employeeId,
      byUser?.name || confirm.employeeName,
      `${isNew ? 'Tạo' : 'Cập nhật'} phiếu xác nhận công ${confirm.id} (${confirm.issueType}) - Trạng thái: ${confirm.status}`
    );

    const year = new Date().getFullYear();
    this.syncFileToGitHub(`attendance/${year}/${confirm.id}.json`, JSON.stringify(confirm, null, 2), `Update Attendance Confirm ${confirm.id}`);
    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'attendance', data: confirm }),
    }).catch(() => {});
  }

  // --- GATE PASSES ---
  getGatePasses(): GatePass[] {
    if (!this.isClient()) return [];
    try {
      const data = localStorage.getItem(STORAGE_KEYS.GATE_PASSES);
      if (data) {
        const passes: GatePass[] = JSON.parse(data);
        const map = new Map<string, GatePass>();
        for (const p of passes) {
          const normId = formatDocId(p.id);
          const existing = map.get(normId);
          if (!existing) {
            map.set(normId, { ...p, id: normId });
          } else {
            const existingTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
            const newTime = new Date(p.updatedAt || p.createdAt || 0).getTime();
            if (newTime >= existingTime) {
              map.set(normId, { ...p, id: normId });
            }
          }
        }
        return sortNewestFirst(Array.from(map.values()));
      }
    } catch {}
    return [];
  }

  saveGatePass(pass: GatePass, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    const passes = this.getGatePasses();
    const existingIndex = passes.findIndex((p) => p.id === pass.id);
    const isNew = existingIndex < 0;

    if (isNew) {
      passes.unshift(pass);
    } else {
      passes[existingIndex] = pass;
    }
    localStorage.setItem(STORAGE_KEYS.GATE_PASSES, JSON.stringify(passes));

    this.addAuditLog(
      isNew ? 'create' : 'update',
      'gate_pass',
      pass.id,
      byUser?.id || pass.employeeId,
      byUser?.name || pass.employeeName,
      `${isNew ? 'Tạo' : 'Cập nhật'} phiếu ra vào cổng ${pass.id} - Trạng thái: ${pass.status}`
    );

    const year = new Date().getFullYear();
    this.syncFileToGitHub(`gate-pass/${year}/${pass.id}.json`, JSON.stringify(pass, null, 2), `Update Gate Pass ${pass.id}`);
    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'gate_pass', data: pass }),
    }).catch(() => {});
  }

  // --- REPAIR PROPOSALS ---
  getRepairProposals(): RepairProposal[] {
    if (!this.isClient()) return [];
    try {
      const data = localStorage.getItem(STORAGE_KEYS.REPAIR_PROPOSALS);
      if (data) {
        const proposals: RepairProposal[] = JSON.parse(data);
        let hasExpired = false;
        const map = new Map<string, RepairProposal>();
        for (const p of proposals) {
          const normId = formatDocId(p.id);
          // Tự động dọn dẹp các tệp đính kèm quá 7 ngày
          let item = p;
          if (Array.isArray(item.attachments) && item.attachments.length > 0) {
            let attChanged = false;
            const cleanedAtts = item.attachments.map((att) => {
              if (isProposalAttachmentExpired(att) && att.data) {
                attChanged = true;
                return { ...att, data: '', isExpired: true };
              }
              return att;
            });
            if (attChanged) {
              hasExpired = true;
              item = { ...item, attachments: cleanedAtts };
            }
          }

          const existing = map.get(normId);
          if (!existing) {
            map.set(normId, { ...item, id: normId });
          } else {
            const existingTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
            const newTime = new Date(item.updatedAt || item.createdAt || 0).getTime();
            if (newTime >= existingTime) {
              map.set(normId, { ...item, id: normId });
            }
          }
        }
        const result = sortNewestFirst(Array.from(map.values()));
        if (hasExpired) {
          try {
            localStorage.setItem(STORAGE_KEYS.REPAIR_PROPOSALS, JSON.stringify(result));
          } catch {}
        }
        return result;
      }
    } catch {}
    return [];
  }

  saveRepairProposal(proposal: RepairProposal, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    const proposals = this.getRepairProposals();
    const existingIndex = proposals.findIndex((p) => p.id === proposal.id);
    const isNew = existingIndex < 0;

    if (isNew) {
      proposals.unshift(proposal);
    } else {
      proposals[existingIndex] = proposal;
    }
    if (!this.safeSetItem(STORAGE_KEYS.REPAIR_PROPOSALS, JSON.stringify(proposals))) {
      // Strip large base64 attachment data (> 50KB) from older proposals to free localStorage quota
      const compacted = proposals.map((p) => {
        if (p.id === proposal.id || !Array.isArray(p.attachments) || p.attachments.length === 0) {
          return p;
        }
        return {
          ...p,
          attachments: p.attachments.map((att) =>
            att.data && att.data.length > 50000 ? { ...att, data: '' } : att
          ),
        };
      });
      this.safeSetItem(STORAGE_KEYS.REPAIR_PROPOSALS, JSON.stringify(compacted));
    }

    this.addAuditLog(
      isNew ? 'create' : 'update',
      'repair_proposal',
      proposal.id,
      byUser?.id || proposal.employeeId,
      byUser?.name || proposal.employeeName,
      `${isNew ? 'Tạo' : 'Cập nhật'} phiếu đề xuất sửa chữa ${proposal.id} - Trạng thái: ${proposal.status}`
    );

    const year = new Date().getFullYear();
    this.syncFileToGitHub(`repair-proposal/${year}/${proposal.id}.json`, JSON.stringify(proposal, null, 2), `Update Repair Proposal ${proposal.id}`);
    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'repair_proposal', data: proposal }),
    }).catch(() => {});
  }

  deleteRepairProposal(id: string): void {
    if (!this.isClient()) return;
    const proposals = this.getRepairProposals().filter((p) => p.id !== id);
    this.safeSetItem(STORAGE_KEYS.REPAIR_PROPOSALS, JSON.stringify(proposals));
  }

  // --- STATIONERY ITEMS CATALOG (DANH MỤC VĂN PHÒNG PHẨM) ---
  getStationeryItems(): StationeryItem[] {
    if (!this.isClient()) return (INITIAL_STATIONERY_ITEMS as StationeryItem[]) || [];
    try {
      const data = localStorage.getItem(STORAGE_KEYS.STATIONERY_ITEMS);
      if (data) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const defaultMap = new Map((INITIAL_STATIONERY_ITEMS as StationeryItem[]).map((i) => [i.id, i.monthlyQuota]));
          return parsed.map((item: StationeryItem) => ({
            ...item,
            monthlyQuota: item.monthlyQuota !== undefined ? item.monthlyQuota : defaultMap.get(item.id),
          }));
        }
      }
    } catch {}
    const defaults = (INITIAL_STATIONERY_ITEMS as StationeryItem[]) || [];
    localStorage.setItem(STORAGE_KEYS.STATIONERY_ITEMS, JSON.stringify(defaults));
    return defaults;
  }

  saveStationeryItem(item: StationeryItem, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    const items = this.getStationeryItems();
    const existingIndex = items.findIndex((i) => i.id === item.id);
    const isNew = existingIndex < 0;

    if (existingIndex >= 0) {
      items[existingIndex] = { ...items[existingIndex], ...item, updatedAt: new Date().toISOString() };
    } else {
      items.push({ ...item, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    }

    localStorage.setItem(STORAGE_KEYS.STATIONERY_ITEMS, JSON.stringify(items));
    this.addAuditLog(
      isNew ? 'create' : 'update',
      'proposals',
      'stationery_items',
      byUser?.id || 'ADMIN',
      byUser?.name || 'Quản trị viên',
      `${isNew ? 'Thêm' : 'Cập nhật'} mặt hàng VPP: ${item.name} (${item.id})`
    );

    this.syncFileToGitHub('settings/stationery-items.json', JSON.stringify(items, null, 2), `Update stationery catalog (${items.length} items)`);
    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'stationery_items', data: items, githubToken: this.getGitHubConfig().token }),
    }).catch(() => {});
  }

  saveStationeryItems(newItems: StationeryItem[], byUser?: { id: string; name: string }): void {
    if (!this.isClient() || newItems.length === 0) return;
    const items = this.getStationeryItems();
    const now = new Date().toISOString();

    for (const item of newItems) {
      const idx = items.findIndex((i) => i.id.toUpperCase() === item.id.toUpperCase());
      if (idx >= 0) {
        items[idx] = { ...items[idx], ...item, updatedAt: now };
      } else {
        items.push({ ...item, createdAt: now, updatedAt: now });
      }
    }

    localStorage.setItem(STORAGE_KEYS.STATIONERY_ITEMS, JSON.stringify(items));
    this.addAuditLog(
      'update',
      'proposals',
      'stationery_items',
      byUser?.id || 'ADMIN',
      byUser?.name || 'Quản trị viên',
      `Nhập ${newItems.length} mặt hàng VPP từ file Excel mẫu`
    );

    this.syncFileToGitHub('settings/stationery-items.json', JSON.stringify(items, null, 2), `Import ${newItems.length} stationery items from Excel`);
    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'stationery_items', data: items, githubToken: this.getGitHubConfig().token }),
    }).catch(() => {});
  }

  replaceStationeryItems(newItems: StationeryItem[], byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    const now = new Date().toISOString();
    const items: StationeryItem[] = newItems.map((item) => ({
      ...item,
      createdAt: item.createdAt || now,
      updatedAt: now,
    }));

    localStorage.setItem(STORAGE_KEYS.STATIONERY_ITEMS, JSON.stringify(items));
    this.addAuditLog(
      'update',
      'proposals',
      'stationery_items',
      byUser?.id || 'ADMIN',
      byUser?.name || 'Quản trị viên',
      `Thay thế toàn bộ danh mục VPP bằng ${items.length} mặt hàng từ file Excel`
    );

    this.syncFileToGitHub('settings/stationery-items.json', JSON.stringify(items, null, 2), `Replace stationery catalog (${items.length} items) from Excel`);
    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'stationery_items', data: items, githubToken: this.getGitHubConfig().token }),
    }).catch(() => {});
  }

  deleteStationeryItem(id: string, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    const items = this.getStationeryItems().filter((i) => i.id !== id);
    localStorage.setItem(STORAGE_KEYS.STATIONERY_ITEMS, JSON.stringify(items));
    this.addAuditLog(
      'delete',
      'proposals',
      'stationery_items',
      byUser?.id || 'ADMIN',
      byUser?.name || 'Quản trị viên',
      `Xóa mặt hàng VPP: ${id}`
    );
    this.syncFileToGitHub('settings/stationery-items.json', JSON.stringify(items, null, 2), `Delete stationery item ${id}`);
    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'stationery_items', data: items, githubToken: this.getGitHubConfig().token }),
    }).catch(() => {});
  }

  // --- STATIONERY PROPOSALS (ĐỀ XUẤT VĂN PHÒNG PHẨM) ---
  getStationeryProposals(): StationeryProposal[] {
    if (!this.isClient()) return [];
    try {
      const data = localStorage.getItem(STORAGE_KEYS.STATIONERY_PROPOSALS);
      if (data) {
        const proposals: StationeryProposal[] = JSON.parse(data);
        const map = new Map<string, StationeryProposal>();
        proposals.forEach((p) => {
          const fid = formatDocId(p.id);
          map.set(fid, { ...p, id: fid });
        });
        return sortNewestFirst(Array.from(map.values()));
      }
    } catch {}
    return [];
  }

  saveStationeryProposal(proposal: StationeryProposal, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    const proposals = this.getStationeryProposals();
    const existingIndex = proposals.findIndex((p) => p.id === proposal.id);
    const isNew = existingIndex < 0;

    if (existingIndex >= 0) {
      proposals[existingIndex] = proposal;
    } else {
      proposals.unshift(proposal);
    }

    localStorage.setItem(STORAGE_KEYS.STATIONERY_PROPOSALS, JSON.stringify(proposals));
    this.addAuditLog(
      isNew ? 'create' : 'update',
      'proposals',
      'stationery_proposal',
      byUser?.id || proposal.employeeId,
      byUser?.name || proposal.employeeName,
      `${isNew ? 'Tạo' : 'Cập nhật'} phiếu đề xuất VPP ${proposal.id} - Trạng thái: ${proposal.status}`
    );

    const year = new Date().getFullYear();
    this.syncFileToGitHub(`stationery-proposal/${year}/${proposal.id}.json`, JSON.stringify(proposal, null, 2), `Update Stationery Proposal ${proposal.id}`);
    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'stationery_proposal', data: proposal, githubToken: this.getGitHubConfig().token }),
    }).catch(() => {});
  }

  deleteStationeryProposal(id: string): void {
    if (!this.isClient()) return;
    const proposals = this.getStationeryProposals().filter((p) => p.id !== id);
    localStorage.setItem(STORAGE_KEYS.STATIONERY_PROPOSALS, JSON.stringify(proposals));
  }

  // --- GENERAL PROPOSALS (ĐỀ XUẤT KHÁC) ---
  getGeneralProposals(): GeneralProposal[] {
    if (!this.isClient()) return [];
    try {
      const data = localStorage.getItem(STORAGE_KEYS.GENERAL_PROPOSALS);
      if (data) {
        const proposals: GeneralProposal[] = JSON.parse(data);
        let hasExpired = false;
        const map = new Map<string, GeneralProposal>();
        proposals.forEach((p) => {
          const fid = formatDocId(p.id);
          let item = p;
          if (Array.isArray(item.attachments) && item.attachments.length > 0) {
            let attChanged = false;
            const cleanedAtts = item.attachments.map((att) => {
              if (isProposalAttachmentExpired(att) && att.data) {
                attChanged = true;
                return { ...att, data: '', isExpired: true };
              }
              return att;
            });
            if (attChanged) {
              hasExpired = true;
              item = { ...item, attachments: cleanedAtts };
            }
          }
          map.set(fid, { ...item, id: fid });
        });
        const result = sortNewestFirst(Array.from(map.values()));
        if (hasExpired) {
          try {
            localStorage.setItem(STORAGE_KEYS.GENERAL_PROPOSALS, JSON.stringify(result));
          } catch {}
        }
        return result;
      }
    } catch {}
    return [];
  }

  saveGeneralProposal(proposal: GeneralProposal, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    const proposals = this.getGeneralProposals();
    const existingIndex = proposals.findIndex((p) => p.id === proposal.id);
    const isNew = existingIndex < 0;

    if (existingIndex >= 0) {
      proposals[existingIndex] = proposal;
    } else {
      proposals.unshift(proposal);
    }

    localStorage.setItem(STORAGE_KEYS.GENERAL_PROPOSALS, JSON.stringify(proposals));
    this.addAuditLog(
      isNew ? 'create' : 'update',
      'proposals',
      'general_proposal',
      byUser?.id || proposal.employeeId,
      byUser?.name || proposal.employeeName,
      `${isNew ? 'Tạo' : 'Cập nhật'} phiếu đề xuất khác ${proposal.id} - Trạng thái: ${proposal.status}`
    );

    const year = new Date().getFullYear();
    this.syncFileToGitHub(`general-proposal/${year}/${proposal.id}.json`, JSON.stringify(proposal, null, 2), `Update General Proposal ${proposal.id}`);
    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'general_proposal', data: proposal, githubToken: this.getGitHubConfig().token }),
    }).catch(() => {});
  }

  deleteGeneralProposal(id: string): void {
    if (!this.isClient()) return;
    const proposals = this.getGeneralProposals().filter((p) => p.id !== id);
    localStorage.setItem(STORAGE_KEYS.GENERAL_PROPOSALS, JSON.stringify(proposals));
  }


  // --- ANNOUNCEMENTS ---
  getAnnouncements(): Announcement[] {
    if (!this.isClient()) return INITIAL_ANNOUNCEMENTS;
    try {
      const data = localStorage.getItem(STORAGE_KEYS.ANNOUNCEMENTS);
      if (data) return JSON.parse(data);
    } catch {}
    localStorage.setItem(STORAGE_KEYS.ANNOUNCEMENTS, JSON.stringify(INITIAL_ANNOUNCEMENTS));
    return INITIAL_ANNOUNCEMENTS;
  }

  saveAnnouncements(announcements: Announcement[], byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    localStorage.setItem(STORAGE_KEYS.ANNOUNCEMENTS, JSON.stringify(announcements));
    this.addAuditLog(
      'update',
      'announcements',
      'announcements/announcements.json',
      byUser?.id || 'SYSTEM',
      byUser?.name || 'Hệ thống',
      `Cập nhật danh sách thông báo (${announcements.length} bài viết)`
    );
    this.syncFileToGitHub('announcements/announcements.json', JSON.stringify(announcements, null, 2), `Update announcements`);
  }

  // --- DYNAMIC FORMS ---
  getDynamicForms(): DynamicFormSchema[] {
    if (!this.isClient()) return INITIAL_DYNAMIC_FORMS;
    try {
      const data = localStorage.getItem(STORAGE_KEYS.DYNAMIC_FORMS);
      if (data) return JSON.parse(data);
    } catch {}
    localStorage.setItem(STORAGE_KEYS.DYNAMIC_FORMS, JSON.stringify(INITIAL_DYNAMIC_FORMS));
    return INITIAL_DYNAMIC_FORMS;
  }

  saveDynamicForms(forms: DynamicFormSchema[], byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    localStorage.setItem(STORAGE_KEYS.DYNAMIC_FORMS, JSON.stringify(forms));
    this.addAuditLog(
      'update',
      'forms',
      'forms/forms.json',
      byUser?.id || 'SYSTEM',
      byUser?.name || 'Hệ thống',
      `Cập nhật danh mục biểu mẫu động (${forms.length} biểu mẫu)`
    );
    this.syncFileToGitHub('forms/forms.json', JSON.stringify(forms, null, 2), `Update dynamic forms definitions`);
  }

  getFormSubmissions(): DynamicFormSubmission[] {
    if (!this.isClient()) return [];
    try {
      const data = localStorage.getItem(STORAGE_KEYS.FORM_SUBMISSIONS);
      if (data) return JSON.parse(data);
    } catch {}
    return [];
  }

  saveFormSubmission(submission: DynamicFormSubmission, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    const subs = this.getFormSubmissions();
    const existingIndex = subs.findIndex((s) => s.id === submission.id);
    const isNew = existingIndex < 0;

    if (isNew) {
      subs.unshift(submission);
    } else {
      subs[existingIndex] = submission;
    }
    localStorage.setItem(STORAGE_KEYS.FORM_SUBMISSIONS, JSON.stringify(subs));

    this.addAuditLog(
      isNew ? 'create' : 'update',
      'forms',
      submission.id,
      byUser?.id || submission.employeeId,
      byUser?.name || submission.employeeName,
      `${isNew ? 'Nộp' : 'Cập nhật'} phiếu biểu mẫu ${submission.formTitle} (${submission.id}) - Trạng thái: ${submission.status}`
    );

    const year = new Date().getFullYear();
    this.syncFileToGitHub(`forms/submissions/${year}/${submission.id}.json`, JSON.stringify(submission, null, 2), `Form Submission ${submission.id}`);
  }

  // --- PLUGINS ---
  getPlugins(): PluginModule[] {
    if (!this.isClient()) return INITIAL_PLUGINS;
    try {
      const data = localStorage.getItem(STORAGE_KEYS.PLUGINS);
      if (data) return JSON.parse(data);
    } catch {}
    localStorage.setItem(STORAGE_KEYS.PLUGINS, JSON.stringify(INITIAL_PLUGINS));
    return INITIAL_PLUGINS;
  }

  savePlugins(plugins: PluginModule[], byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    localStorage.setItem(STORAGE_KEYS.PLUGINS, JSON.stringify(plugins));
    this.addAuditLog(
      'update',
      'plugins',
      'settings/plugins.json',
      byUser?.id || 'SYSTEM',
      byUser?.name || 'Hệ thống',
      `Cập nhật trạng thái tiện ích mở rộng (${plugins.filter((p) => p.isEnabled).length} đang bật)`
    );
    this.syncFileToGitHub('settings/plugins.json', JSON.stringify(plugins, null, 2), `Update plugins settings`);
  }

  // --- SYNC ENGINE TO GITHUB ---
  private async syncFileToGitHub(relativeFilePath: string, content: string, commitMessage: string) {
    const client = this.getGitHubClient();
    if (!client) return;
    const config = this.getGitHubConfig();
    const fullPath = `${config.basePath || 'company-data'}/${relativeFilePath}`;
    try {
      await client.saveFile(fullPath, content, commitMessage);
    } catch (e) {
      console.warn(`[Storage Sync] Background push failed for ${fullPath}:`, e);
    }
  }

  /**
   * Pull all data from GitHub into LocalStorage (Full Sync)
   */
  async pullAllFromGitHub(): Promise<{ success: boolean; message: string }> {
    const client = this.getGitHubClient();
    if (!client) {
      return { success: false, message: 'Chưa cấu hình thông tin GitHub Token hoặc Repository.' };
    }
    const config = this.getGitHubConfig();
    const basePath = config.basePath || 'company-data';

    try {
      let pulledCount = 0;

      // 1. Users
      const usersFile = await client.getFile(`${basePath}/settings/users.json`);
      if (usersFile?.content) {
        try {
          const parsed = JSON.parse(usersFile.content);
          if (Array.isArray(parsed) && parsed.length > 0) {
            localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(parsed));
            pulledCount++;
          }
        } catch {}
      }

      // 2. Departments
      const deptsFile = await client.getFile(`${basePath}/settings/departments.json`);
      if (deptsFile?.content) {
        try {
          const parsed = JSON.parse(deptsFile.content);
          if (Array.isArray(parsed) && parsed.length > 0) {
            localStorage.setItem(STORAGE_KEYS.DEPARTMENTS, JSON.stringify(parsed));
            pulledCount++;
          }
        } catch {}
      }

      // 3. Web Integrations
      const webFile = await client.getFile(`${basePath}/settings/web_integrations.json`);
      if (webFile?.content) {
        try {
          const parsed = JSON.parse(webFile.content);
          if (Array.isArray(parsed) && parsed.length > 0) {
            localStorage.setItem(STORAGE_KEYS.WEB_INTEGRATIONS, JSON.stringify(parsed));
            pulledCount++;
          }
        } catch {}
      }

      // 4. Announcements
      const annFile = await client.getFile(`${basePath}/announcements/announcements.json`);
      if (annFile?.content) {
        try {
          const parsed = JSON.parse(annFile.content);
          if (Array.isArray(parsed)) {
            localStorage.setItem(STORAGE_KEYS.ANNOUNCEMENTS, JSON.stringify(parsed));
            pulledCount++;
          }
        } catch {}
      }

      // 5. Dynamic Forms
      const formsFile = await client.getFile(`${basePath}/forms/forms.json`);
      if (formsFile?.content) {
        try {
          const parsed = JSON.parse(formsFile.content);
          if (Array.isArray(parsed)) {
            localStorage.setItem(STORAGE_KEYS.DYNAMIC_FORMS, JSON.stringify(parsed));
            pulledCount++;
          }
        } catch {}
      }

      // 6. Plugins
      const pluginsFile = await client.getFile(`${basePath}/settings/plugins.json`);
      if (pluginsFile?.content) {
        try {
          const parsed = JSON.parse(pluginsFile.content);
          if (Array.isArray(parsed)) {
            localStorage.setItem(STORAGE_KEYS.PLUGINS, JSON.stringify(parsed));
            pulledCount++;
          }
        } catch {}
      }

      return {
        success: true,
        message: `Đã đồng bộ thành công dữ liệu từ GitHub (${pulledCount} tệp cấu hình chính).`,
      };
    } catch (err: any) {
      return { success: false, message: `Lỗi kéo dữ liệu từ GitHub: ${err.message}` };
    }
  }

  /**
   * Push all current local data up to GitHub repository (Seed/Initial Push)
   */
  async pushAllToGitHub(): Promise<{ success: boolean; message: string }> {
    const client = this.getGitHubClient();
    if (!client) {
      return { success: false, message: 'Chưa cấu hình thông tin GitHub Token hoặc Repository.' };
    }
    const config = this.getGitHubConfig();
    const basePath = config.basePath || 'company-data';

    try {
      await client.saveFile(
        `${basePath}/settings/users.json`,
        JSON.stringify(this.getUsers(), null, 2),
        'Init/Update users directory'
      );
      await client.saveFile(
        `${basePath}/settings/departments.json`,
        JSON.stringify(this.getDepartments(), null, 2),
        'Init/Update departments directory'
      );
      await client.saveFile(
        `${basePath}/settings/web_integrations.json`,
        JSON.stringify(this.getWebIntegrations(), null, 2),
        'Init/Update web integrations list'
      );
      await client.saveFile(
        `${basePath}/announcements/announcements.json`,
        JSON.stringify(this.getAnnouncements(), null, 2),
        'Init/Update announcements'
      );
      await client.saveFile(
        `${basePath}/forms/forms.json`,
        JSON.stringify(this.getDynamicForms(), null, 2),
        'Init/Update forms schemas'
      );
      await client.saveFile(
        `${basePath}/settings/plugins.json`,
        JSON.stringify(this.getPlugins(), null, 2),
        'Init/Update plugins state'
      );

      return {
        success: true,
        message: `Đã đẩy toàn bộ dữ liệu cấu trúc (${basePath}/...) lên GitHub Repository thành công!`,
      };
    } catch (err: any) {
      return { success: false, message: `Lỗi đẩy dữ liệu lên GitHub: ${err.message}` };
    }
  }

  /**
   * Automatically fetch latest server data and populate localStorage
   * (Solves multi-browser and multi-computer synchronization)
   */
  async syncFromServer(options?: { force?: boolean }): Promise<boolean> {
    if (!this.isClient()) return false;
    if (this.activeSyncPromise) {
      return this.activeSyncPromise;
    }
    if (!options?.force && Date.now() - this.lastSyncSuccessAt < 5000) {
      return true;
    }

    this.activeSyncPromise = this._executeSyncFromServer().finally(() => {
      this.activeSyncPromise = null;
    });
    return this.activeSyncPromise;
  }

  private async _executeSyncFromServer(): Promise<boolean> {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = setTimeout(() => {
      try {
        controller?.abort();
      } catch {}
    }, 8000);

    try {
      const res = await fetch('/api/sync', {
        cache: 'no-store',
        signal: controller?.signal,
      });
      if (!res.ok) return false;
      const json = await res.json();
      if (!json.success || !json.data) return false;

      const {
        users,
        departments,
        positions,
        webIntegrations,
        leaveRequests,
        gatePasses,
        attendanceConfirms,
        repairProposals,
        stationeryProposals,
        generalProposals,
        stationeryItems,
        pcccDevices,
        pcccInspections,
        periodicFirstAid,
        periodicEyewash,
        periodicStormwater,
        periodicGroundwaterSoil,
        emailConfig,
        githubConfig,
        foodRegistrations,
        foodInspection3Step,
        overtimeRegistrations,
        overtimeMealMenus,
        cameras,
        cameraRequests,
      } = json.data;

      const clearedMap = this.getClearedCollections();
      if (json.data.clearedCollections && typeof json.data.clearedCollections === 'object') {
        Object.assign(clearedMap, json.data.clearedCollections);
        this.setClearedCollections(clearedMap);
      }

      const deletedIds = this.getDeletedDocIds();
      if (Array.isArray(json.data.deletedDocIds)) {
        json.data.deletedDocIds.forEach((id: string) => deletedIds.add(id));
        try {
          localStorage.setItem('lk_deleted_doc_ids', JSON.stringify(Array.from(deletedIds)));
        } catch {}
      }

      // Helper to filter out any server/local items that were created before clearance
      const filterCleared = <T extends { createdAt?: string; updatedAt?: string }>(
        list: T[],
        targetKey: string
      ): T[] => {
        const clearedAt = clearedMap[targetKey];
        if (!clearedAt) return list;
        return list.filter((item) => {
          const t = new Date(item.createdAt || item.updatedAt || 0).getTime();
          return t > clearedAt;
        });
      };

      const mergeWithRecentLocal = <T extends { id: string; createdAt?: string; updatedAt?: string; status?: string }>(
        serverList: T[],
        localList: T[],
        targetKey?: string,
        formatFn?: (id: string) => string
      ): T[] => {
        const validServer = targetKey ? filterCleared(serverList, targetKey) : serverList;
        const validLocal = targetKey ? filterCleared(localList, targetKey) : localList;

        const map = new Map<string, T>();

        // 1. Nạp các phiếu hợp lệ từ máy chủ
        validServer.forEach((item) => {
          if ((item as any).status === 'cancelled' || (item as any).isDeleted) return;
          const id = formatFn ? formatFn(item.id) : item.id;
          if (deletedIds.has(id)) return;
          map.set(id, { ...item, id });
        });

        // 2. Hợp nhất phiếu cục bộ: Luôn bảo toàn phiếu người dùng tạo, không tự động xóa sau timeout
        validLocal.forEach((item) => {
          if ((item as any).status === 'cancelled' || (item as any).isDeleted) return;
          const id = formatFn ? formatFn(item.id) : item.id;
          if (deletedIds.has(id)) return;

          if (!map.has(id)) {
            // Phiếu mới tạo ở máy khách chưa kịp ghi vào file máy chủ -> GIỮ LẠI, KHÔNG BAO GIỜ XÓA
            map.set(id, { ...item, id });
          } else {
            // Cả hai cùng có: nếu bản ghi ở máy khách có updatedAt mới hơn thì ưu tiên máy khách
            const serverItem = map.get(id)!;
            const serverTime = new Date(serverItem.updatedAt || serverItem.createdAt || 0).getTime();
            const localTime = new Date(item.updatedAt || item.createdAt || 0).getTime();
            if (targetKey === 'food_registration') {
              const serverLogs = Array.isArray((serverItem as any).entryLogs) ? (serverItem as any).entryLogs : [];
              const localLogs = Array.isArray((item as any).entryLogs) ? (item as any).entryLogs : [];
              if (serverLogs.length > 0 || localLogs.length > 0) {
                const logMap = new Map<string, any>();
                [...serverLogs, ...localLogs].forEach((l: any) => {
                  const key = l.id || `${l.timestamp}_${l.action}`;
                  if (!logMap.has(key)) logMap.set(key, l);
                });
                const mergedLogs = Array.from(logMap.values());
                const winner = localTime > serverTime ? { ...item } : { ...serverItem };
                (winner as any).entryLogs = mergedLogs;
                map.set(id, winner);
                return;
              }
            }
            if (localTime > serverTime) {
              map.set(id, { ...item, id });
            }
          }
        });

        return Array.from(map.values());
      };

      const compactAttachments = <T extends { attachments?: any[] }>(list: T[]): T[] =>
        list.map((item) => {
          if (!Array.isArray(item.attachments) || item.attachments.length === 0) return item;
          return {
            ...item,
            attachments: item.attachments.map((att: any) =>
              att?.data && att.data.length > 50000 ? { ...att, data: '' } : att
            ),
          };
        });

      if (Array.isArray(users) && users.length > 0) {
        this.safeSetItem(STORAGE_KEYS.USERS, JSON.stringify(users));
      }
      if (Array.isArray(departments) && departments.length > 0) {
        this.safeSetItem(STORAGE_KEYS.DEPARTMENTS, JSON.stringify(departments));
      }
      if (Array.isArray(positions) && positions.length > 0) {
        this.safeSetItem(STORAGE_KEYS.POSITIONS, JSON.stringify(positions));
      }
      if (Array.isArray(webIntegrations) && webIntegrations.length > 0) {
        this.safeSetItem(STORAGE_KEYS.WEB_INTEGRATIONS, JSON.stringify(webIntegrations));
      }
      if (Array.isArray(foodRegistrations)) {
        const local = this.getFoodRegistrations();
        const merged = mergeWithRecentLocal(foodRegistrations, local, 'food_registration', formatDocId);
        this.safeSetItem(STORAGE_KEYS.FOOD_REGISTRATIONS, JSON.stringify(merged));
        try {
          window.dispatchEvent(new Event('food_registrations_updated'));
        } catch {}
      }
      if (Array.isArray(leaveRequests)) {
        const local = this.getLeaveRequests();
        const merged = mergeWithRecentLocal(leaveRequests, local, 'leave_request', formatDocId);
        this.safeSetItem(STORAGE_KEYS.LEAVE_REQUESTS, JSON.stringify(merged));
      }
      if (Array.isArray(gatePasses)) {
        const local = this.getGatePasses();
        const merged = mergeWithRecentLocal(gatePasses, local, 'gate_pass', formatDocId);
        this.safeSetItem(STORAGE_KEYS.GATE_PASSES, JSON.stringify(merged));
      }
      if (Array.isArray(attendanceConfirms)) {
        const local = this.getAttendanceConfirms();
        const merged = mergeWithRecentLocal(attendanceConfirms, local, 'attendance', formatDocId);
        this.safeSetItem(STORAGE_KEYS.ATTENDANCE_CONFIRMS, JSON.stringify(merged));
      }
      if (Array.isArray(repairProposals)) {
        const local = this.getRepairProposals();
        const merged = mergeWithRecentLocal(repairProposals, local, 'repair', formatDocId);
        if (!this.safeSetItem(STORAGE_KEYS.REPAIR_PROPOSALS, JSON.stringify(merged))) {
          this.safeSetItem(STORAGE_KEYS.REPAIR_PROPOSALS, JSON.stringify(compactAttachments(merged)));
        }
      }
      if (Array.isArray(stationeryProposals)) {
        const local = this.getStationeryProposals();
        const merged = mergeWithRecentLocal(stationeryProposals, local, 'stationery', formatDocId);
        this.safeSetItem(STORAGE_KEYS.STATIONERY_PROPOSALS, JSON.stringify(merged));
      }
      if (Array.isArray(generalProposals)) {
        const local = this.getGeneralProposals();
        const merged = mergeWithRecentLocal(generalProposals, local, 'general_proposal', formatDocId);
        if (!this.safeSetItem(STORAGE_KEYS.GENERAL_PROPOSALS, JSON.stringify(merged))) {
          this.safeSetItem(STORAGE_KEYS.GENERAL_PROPOSALS, JSON.stringify(compactAttachments(merged)));
        }
      }
      if (Array.isArray(overtimeRegistrations)) {
        const local = this.getOvertimeRegistrations();
        const merged = mergeWithRecentLocal(overtimeRegistrations, local, 'overtime');
        this.safeSetItem(STORAGE_KEYS.OVERTIME_REGISTRATIONS, JSON.stringify(merged));
      }
      if (Array.isArray(overtimeMealMenus) && overtimeMealMenus.length > 0) {
        this.safeSetItem(STORAGE_KEYS.OVERTIME_MEAL_MENUS, JSON.stringify(overtimeMealMenus));
      }
      if (Array.isArray(cameras) && cameras.length > 0) {
        this.safeSetItem(STORAGE_KEYS.CAMERAS, JSON.stringify(cameras));
        try {
          window.dispatchEvent(new Event('cameras_updated'));
        } catch {}
      }
      if (foodInspection3Step && typeof foodInspection3Step === 'object' && foodInspection3Step.settings) {
        const clearedFoodInsp = clearedMap['food_inspection_3step'] || 0;
        const serverTime = new Date(foodInspection3Step?.updatedAt || 0).getTime();
        if (!clearedFoodInsp || serverTime > clearedFoodInsp) {
          let localRaw: string | null = null;
          try {
            localRaw = localStorage.getItem(STORAGE_KEYS.FOOD_INSPECTION_3STEP);
          } catch {}
          let shouldOverwrite = true;
          if (localRaw) {
            try {
              const localParsed = JSON.parse(localRaw);
              const localTime = new Date(localParsed?.updatedAt || 0).getTime();
              if (localTime > 0 && (localTime >= serverTime || Date.now() - localTime < 60000)) {
                shouldOverwrite = false;
              }
            } catch {}
          }
          if (shouldOverwrite) {
            this.safeSetItem(STORAGE_KEYS.FOOD_INSPECTION_3STEP, JSON.stringify(foodInspection3Step));
            try {
              window.dispatchEvent(new Event('food_inspection_updated'));
            } catch {}
          }
        }
      }
      if (Array.isArray(cameraRequests)) {
        const local = this.getCameraRequests();
        const merged = mergeWithRecentLocal(cameraRequests, local, 'camera_request');
        this.safeSetItem(STORAGE_KEYS.CAMERA_REQUESTS, JSON.stringify(merged));
        try {
          window.dispatchEvent(new Event('camera_requests_updated'));
        } catch {}
      }
      if (Array.isArray(stationeryItems) && stationeryItems.length > 0) {
        this.safeSetItem(STORAGE_KEYS.STATIONERY_ITEMS, JSON.stringify(stationeryItems));
      }
      if (Array.isArray(pcccDevices) && pcccDevices.length > 0) {
        const clean = pcccDevices.map((d: any) => ({
          ...d,
          category: inferPCCCCategory(d.category, d.name, d.id, d.specs),
          inspectionExpiry: formatPCCCDate(d.inspectionExpiry),
        }));
        this.safeSetItem(STORAGE_KEYS.PCCC_DEVICES, JSON.stringify(clean));
      }
      if (Array.isArray(pcccInspections)) {
        const local = this.getPCCCInspections();
        const merged = mergeWithRecentLocal(pcccInspections, local, 'pccc_inspections');
        this.safeSetItem(STORAGE_KEYS.PCCC_INSPECTIONS, JSON.stringify(merged));
      }
      const clearedPeriodic = clearedMap['periodic_inspections'] || 0;
      if (Array.isArray(periodicFirstAid)) {
        const local = this.getFirstAidInspections();
        const map = new Map<string, FirstAidInspection>();
        local.forEach((it) => {
          const t = new Date((it as any).createdAt || (it as any).updatedAt || 0).getTime();
          if (!clearedPeriodic || t > clearedPeriodic) map.set(it.id, it);
        });
        periodicFirstAid.forEach((it: FirstAidInspection) => {
          const t = new Date((it as any).createdAt || (it as any).updatedAt || 0).getTime();
          if (!clearedPeriodic || t > clearedPeriodic) {
            const id = OLD_TO_NEW_PERIODIC_IDS[it.id] || it.id;
            map.set(id, { ...it, id });
          }
        });
        this.safeSetItem(STORAGE_KEYS.PERIODIC_FIRST_AID, JSON.stringify(Array.from(map.values())));
      }
      if (Array.isArray(periodicEyewash)) {
        const local = this.getEyewashInspections();
        const map = new Map<string, EyewashInspection>();
        local.forEach((it) => {
          const t = new Date((it as any).createdAt || (it as any).updatedAt || 0).getTime();
          if (!clearedPeriodic || t > clearedPeriodic) map.set(it.id, it);
        });
        periodicEyewash.forEach((it: EyewashInspection) => {
          const t = new Date((it as any).createdAt || (it as any).updatedAt || 0).getTime();
          if (!clearedPeriodic || t > clearedPeriodic) {
            const id = OLD_TO_NEW_PERIODIC_IDS[it.id] || it.id;
            map.set(id, { ...it, id });
          }
        });
        this.safeSetItem(STORAGE_KEYS.PERIODIC_EYEWASH, JSON.stringify(Array.from(map.values())));
      }
      if (Array.isArray(periodicStormwater)) {
        const local = this.getStormwaterInspections();
        const map = new Map<string, StormwaterInspection>();
        local.forEach((it) => {
          const t = new Date((it as any).createdAt || (it as any).updatedAt || 0).getTime();
          if (!clearedPeriodic || t > clearedPeriodic) map.set(it.id, it);
        });
        periodicStormwater.forEach((it: StormwaterInspection) => {
          const t = new Date((it as any).createdAt || (it as any).updatedAt || 0).getTime();
          if (!clearedPeriodic || t > clearedPeriodic) {
            const id = OLD_TO_NEW_PERIODIC_IDS[it.id] || it.id;
            map.set(id, { ...it, id });
          }
        });
        this.safeSetItem(STORAGE_KEYS.PERIODIC_STORMWATER, JSON.stringify(Array.from(map.values())));
      }
      if (Array.isArray(periodicGroundwaterSoil)) {
        const local = this.getGroundwaterSoilInspections();
        const map = new Map<string, GroundwaterSoilInspection>();
        local.forEach((it) => {
          const t = new Date((it as any).createdAt || (it as any).updatedAt || 0).getTime();
          if (!clearedPeriodic || t > clearedPeriodic) map.set(it.id, it);
        });
        periodicGroundwaterSoil.forEach((it: GroundwaterSoilInspection) => {
          const t = new Date((it as any).createdAt || (it as any).updatedAt || 0).getTime();
          if (!clearedPeriodic || t > clearedPeriodic) {
            const id = OLD_TO_NEW_PERIODIC_IDS[it.id] || it.id;
            map.set(id, { ...it, id });
          }
        });
        this.safeSetItem(STORAGE_KEYS.PERIODIC_GROUNDWATER_SOIL, JSON.stringify(Array.from(map.values())));
      }
      if (emailConfig) {
        const local = this.getEmailConfig();
        const merged = { ...local, ...emailConfig };
        if (!merged.googleScriptUrl) {
          merged.googleScriptUrl =
            'https://script.google.com/macros/s/AKfycbwae17eQ6M6fj6SG3o_n3z8AdDCIdt4Ki_pqkjt4XkccWpMtb6OHSmjvvtyzPbU3_bOLQ/exec';
        }
        this.safeSetItem(STORAGE_KEYS.EMAIL_CONFIG, JSON.stringify(merged));
      }
      if (githubConfig && githubConfig.token) {
        this.safeSetItem(STORAGE_KEYS.GITHUB_CONFIG, JSON.stringify(githubConfig));
      }

      this.lastSyncSuccessAt = Date.now();

      // Notify any listening components in current window to re-render
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('storage'));
      }

      return true;
    } catch (e) {
      console.warn('syncFromServer error:', e);
      return false;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  // --- BACKUP & DATA MANAGEMENT ---
  getLastBackupDate(): string | null {
    if (!this.isClient()) return null;
    return localStorage.getItem(STORAGE_KEYS.LAST_BACKUP_DATE);
  }

  setLastBackupDate(dateStr?: string): void {
    if (!this.isClient()) return;
    const now = dateStr || new Date().toISOString();
    localStorage.setItem(STORAGE_KEYS.LAST_BACKUP_DATE, now);
  }

  getBackupIntervalDays(): number {
    if (!this.isClient()) return 7;
    const val = localStorage.getItem(STORAGE_KEYS.BACKUP_INTERVAL_DAYS);
    return val !== null ? Number(val) : 7;
  }

  setBackupIntervalDays(days: number): void {
    if (!this.isClient()) return;
    localStorage.setItem(STORAGE_KEYS.BACKUP_INTERVAL_DAYS, String(days));
  }

  isBackupDue(): boolean {
    if (!this.isClient()) return false;
    const intervalDays = this.getBackupIntervalDays();
    if (intervalDays <= 0) return false;
    const lastBackup = this.getLastBackupDate();
    if (!lastBackup) return true;
    const lastTime = new Date(lastBackup).getTime();
    const now = Date.now();
    const diffDays = (now - lastTime) / (1000 * 60 * 60 * 24);
    return diffDays >= intervalDays;
  }

  exportFullBackupData() {
    const leaveRequests = this.getLeaveRequests();
    const gatePasses = this.getGatePasses();
    const attendanceConfirms = this.getAttendanceConfirms();
    const repairProposals = this.getRepairProposals();
    const users = this.getUsers();
    const departments = this.getDepartments();
    const positions = this.getPositions();
    const webIntegrations = this.getWebIntegrations();
    const announcements = this.getAnnouncements();
    const dynamicForms = this.getDynamicForms();
    const formSubmissions = this.getFormSubmissions();
    const plugins = this.getPlugins();
    const emailConfig = this.getEmailConfig();
    const githubConfig = this.getGitHubConfig();
    const foodRegistrations = this.getFoodRegistrations();
    const cameras = this.getCameras();
    const cameraRequests = this.getCameraRequests();

    this.setLastBackupDate();

    return {
      version: '1.0',
      portal: 'Long Khải Portal',
      exportedAt: new Date().toISOString(),
      summary: {
        leaveRequests: leaveRequests.length,
        gatePasses: gatePasses.length,
        attendanceConfirms: attendanceConfirms.length,
        repairProposals: repairProposals.length,
        users: users.length,
        departments: departments.length,
        positions: positions.length,
        webIntegrations: webIntegrations.length,
        announcements: announcements.length,
        dynamicForms: dynamicForms.length,
        formSubmissions: formSubmissions.length,
        foodRegistrations: foodRegistrations.length,
        cameras: cameras.length,
        cameraRequests: cameraRequests.length,
      },
      data: {
        leaveRequests,
        gatePasses,
        attendanceConfirms,
        repairProposals,
        users,
        departments,
        positions,
        webIntegrations,
        announcements,
        dynamicForms,
        formSubmissions,
        plugins,
        emailConfig,
        githubConfig,
        foodRegistrations,
        cameras,
        cameraRequests,
      },
    };
  }

  async restoreFullBackupData(
    backup: any,
    byUser?: { id: string; name: string }
  ): Promise<{ success: boolean; message: string; counts?: any }> {
    if (!this.isClient()) return { success: false, message: 'Chỉ hỗ trợ trên trình duyệt' };
    if (!backup || !backup.data) {
      return { success: false, message: 'Tệp sao lưu không đúng định dạng chuẩn của Long Khải Portal.' };
    }

    const {
      leaveRequests,
      gatePasses,
      attendanceConfirms,
      repairProposals,
      users,
      departments,
      positions,
      webIntegrations,
      announcements,
      dynamicForms,
      formSubmissions,
      plugins,
      emailConfig,
      githubConfig,
      foodRegistrations,
      cameras,
      cameraRequests,
    } = backup.data;

    let restoredCount = 0;

    if (Array.isArray(leaveRequests)) {
      localStorage.setItem(STORAGE_KEYS.LEAVE_REQUESTS, JSON.stringify(leaveRequests));
      restoredCount += leaveRequests.length;
    }
    if (Array.isArray(gatePasses)) {
      localStorage.setItem(STORAGE_KEYS.GATE_PASSES, JSON.stringify(gatePasses));
      restoredCount += gatePasses.length;
    }
    if (Array.isArray(attendanceConfirms)) {
      localStorage.setItem(STORAGE_KEYS.ATTENDANCE_CONFIRMS, JSON.stringify(attendanceConfirms));
      restoredCount += attendanceConfirms.length;
    }
    if (Array.isArray(foodRegistrations)) {
      localStorage.setItem(STORAGE_KEYS.FOOD_REGISTRATIONS, JSON.stringify(foodRegistrations));
      restoredCount += foodRegistrations.length;
    }
    if (Array.isArray(repairProposals)) {
      localStorage.setItem(STORAGE_KEYS.REPAIR_PROPOSALS, JSON.stringify(repairProposals));
      restoredCount += repairProposals.length;
    }
    if (Array.isArray(users) && users.length > 0) {
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
    }
    if (Array.isArray(departments) && departments.length > 0) {
      localStorage.setItem(STORAGE_KEYS.DEPARTMENTS, JSON.stringify(departments));
    }
    if (Array.isArray(positions) && positions.length > 0) {
      localStorage.setItem(STORAGE_KEYS.POSITIONS, JSON.stringify(positions));
    }
    if (Array.isArray(webIntegrations)) {
      localStorage.setItem(STORAGE_KEYS.WEB_INTEGRATIONS, JSON.stringify(webIntegrations));
    }
    if (Array.isArray(foodRegistrations)) {
      localStorage.setItem(STORAGE_KEYS.FOOD_REGISTRATIONS, JSON.stringify(foodRegistrations));
      restoredCount += foodRegistrations.length;
    }
    if (Array.isArray(cameras)) {
      localStorage.setItem(STORAGE_KEYS.CAMERAS, JSON.stringify(cameras));
    }
    if (Array.isArray(cameraRequests)) {
      localStorage.setItem(STORAGE_KEYS.CAMERA_REQUESTS, JSON.stringify(cameraRequests));
      restoredCount += cameraRequests.length;
    }
    if (Array.isArray(announcements)) {
      localStorage.setItem(STORAGE_KEYS.ANNOUNCEMENTS, JSON.stringify(announcements));
    }
    if (Array.isArray(dynamicForms)) {
      localStorage.setItem(STORAGE_KEYS.DYNAMIC_FORMS, JSON.stringify(dynamicForms));
    }
    if (Array.isArray(formSubmissions)) {
      localStorage.setItem(STORAGE_KEYS.FORM_SUBMISSIONS, JSON.stringify(formSubmissions));
    }
    if (Array.isArray(plugins)) {
      localStorage.setItem(STORAGE_KEYS.PLUGINS, JSON.stringify(plugins));
    }
    if (emailConfig) {
      localStorage.setItem(STORAGE_KEYS.EMAIL_CONFIG, JSON.stringify(emailConfig));
    }
    if (githubConfig) {
      localStorage.setItem(STORAGE_KEYS.GITHUB_CONFIG, JSON.stringify(githubConfig));
    }

    this.addAuditLog(
      'update',
      'settings',
      'system_restore',
      byUser?.id || 'ADMIN',
      byUser?.name || 'Quản trị viên',
      `Khôi phục dữ liệu từ tệp sao lưu máy tính (${restoredCount} phiếu & dữ liệu cấu hình)`
    );

    this.setLastBackupDate();

    // Sync restored core datasets to server
    try {
      if (Array.isArray(users) && users.length > 0) {
        await fetch('/api/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'users', data: users }),
        });
      }
      if (Array.isArray(departments) && departments.length > 0) {
        await fetch('/api/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'departments', data: departments }),
        });
      }
    } catch {}

    return {
      success: true,
      message: `Đã khôi phục thành công toàn bộ dữ liệu từ tệp sao lưu!`,
      counts: backup.summary,
    };
  }


  // --- PCCC MASTER DATA & INSPECTIONS ---
  getPCCCDevices(): PCCCDevice[] {
    if (!this.isClient()) return INITIAL_PCCC_DEVICES;
    try {
      const data = localStorage.getItem(STORAGE_KEYS.PCCC_DEVICES);
      if (data) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((d: PCCCDevice) => ({
            ...d,
            category: inferPCCCCategory(d.category, d.name, d.id, d.specs),
            inspectionExpiry: formatPCCCDate(d.inspectionExpiry),
          }));
        }
      }
    } catch {}
    this.savePCCCDevices(INITIAL_PCCC_DEVICES);
    return INITIAL_PCCC_DEVICES;
  }

  savePCCCDevices(devices: PCCCDevice[]): void {
    if (!this.isClient()) return;
    const cleanDevices = devices.map((d) => ({
      ...d,
      category: inferPCCCCategory(d.category, d.name, d.id, d.specs),
      inspectionExpiry: formatPCCCDate(d.inspectionExpiry),
    }));
    localStorage.setItem(STORAGE_KEYS.PCCC_DEVICES, JSON.stringify(cleanDevices));
    this.syncFileToGitHub('pccc/master_devices.json', JSON.stringify(cleanDevices, null, 2), 'Update PCCC Master Devices');
    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'pccc_devices',
        data: cleanDevices,
        githubToken: this.getGitHubConfig().token,
      }),
    }).catch(() => {});
  }

  updatePCCCDevice(updated: PCCCDevice): void {
    const devices = this.getPCCCDevices();
    const idx = devices.findIndex((d) => d.id === updated.id);
    if (idx >= 0) {
      devices[idx] = updated;
    } else {
      devices.push(updated);
    }
    this.savePCCCDevices(devices);
  }

  getPCCCInspections(): PCCCInspection[] {
    if (!this.isClient()) return INITIAL_PCCC_INSPECTIONS;
    try {
      const data = localStorage.getItem(STORAGE_KEYS.PCCC_INSPECTIONS);
      if (data !== null) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed)) {
          return sortNewestFirst(parsed);
        }
      }
    } catch {}
    if (INITIAL_PCCC_INSPECTIONS.length > 0) {
      localStorage.setItem(STORAGE_KEYS.PCCC_INSPECTIONS, JSON.stringify(INITIAL_PCCC_INSPECTIONS));
    }
    return INITIAL_PCCC_INSPECTIONS;
  }

  savePCCCInspection(inspection: PCCCInspection, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    const inspections = this.getPCCCInspections();
    inspections.unshift(inspection);
    localStorage.setItem(STORAGE_KEYS.PCCC_INSPECTIONS, JSON.stringify(inspections));

    // Update device's lastInspection in master data
    const devices = this.getPCCCDevices();
    const deviceIndex = devices.findIndex((d) => d.id === inspection.deviceId);
    if (deviceIndex >= 0) {
      devices[deviceIndex].lastInspection = {
        status: inspection.overallResult,
        date: inspection.inspectedAt,
        inspectorId: inspection.inspectorId,
        inspectorName: inspection.inspectorName,
        notes: inspection.notes,
      };
      this.savePCCCDevices(devices);
    }

    this.addAuditLog(
      'create',
      'pccc',
      inspection.id,
      byUser?.id || inspection.inspectorId,
      byUser?.name || inspection.inspectorName,
      `Kiểm tra thiết bị PCCC ${inspection.deviceId} (${inspection.deviceName}) - Kết quả: ${inspection.overallResult === 'pass' ? 'ĐẠT' : 'KHÔNG ĐẠT'}`
    );

    const year = new Date().getFullYear();
    this.syncFileToGitHub(`pccc/inspections/${year}/${inspection.id}.json`, JSON.stringify(inspection, null, 2), `Save PCCC Inspection ${inspection.id}`);
    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'pccc_inspections',
        data: inspection,
        githubToken: this.getGitHubConfig().token,
      }),
    }).catch(() => {});
  }

  // --- GAS INSPECTION (KIỂM TRA HỆ THỐNG GAS) ---
  getGasStations(): GasStation[] {
    if (!this.isClient()) return DEFAULT_GAS_STATIONS;
    try {
      const data = localStorage.getItem(STORAGE_KEYS.GAS_STATIONS);
      if (data) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {}
    this.saveGasStations(DEFAULT_GAS_STATIONS);
    return DEFAULT_GAS_STATIONS;
  }

  saveGasStations(stations: GasStation[]): void {
    if (!this.isClient()) return;
    localStorage.setItem(STORAGE_KEYS.GAS_STATIONS, JSON.stringify(stations));
  }

  getGasInspections(): GasInspectionRecord[] {
    if (!this.isClient()) return INITIAL_GAS_INSPECTIONS;
    try {
      const data = localStorage.getItem(STORAGE_KEYS.GAS_INSPECTIONS);
      if (data !== null) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed)) {
          return sortNewestFirst(parsed);
        }
      }
    } catch {}
    if (INITIAL_GAS_INSPECTIONS.length > 0) {
      localStorage.setItem(STORAGE_KEYS.GAS_INSPECTIONS, JSON.stringify(INITIAL_GAS_INSPECTIONS));
    }
    return INITIAL_GAS_INSPECTIONS;
  }

  saveGasInspection(inspection: GasInspectionRecord, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    const inspections = this.getGasInspections();
    const existingIndex = inspections.findIndex((i) => i.id === inspection.id);
    if (existingIndex >= 0) {
      inspections[existingIndex] = {
        ...inspection,
        updatedAt: new Date().toISOString(),
      };
    } else {
      inspections.unshift(inspection);
    }
    localStorage.setItem(STORAGE_KEYS.GAS_INSPECTIONS, JSON.stringify(inspections));

    this.addAuditLog(
      existingIndex >= 0 ? 'update' : 'create',
      'gas_inspection' as any,
      inspection.id,
      byUser?.id || inspection.inspector.id,
      byUser?.name || inspection.inspector.name,
      `Kiểm tra hệ thống Gas [${inspection.stationName}] - Mã: ${inspection.id} - Đánh giá: ${inspection.overallResult.toUpperCase()}`
    );

    const year = new Date().getFullYear();
    this.syncFileToGitHub(
      `gas/inspections/${year}/${inspection.id}.json`,
      JSON.stringify(inspection, null, 2),
      `Save Gas Inspection ${inspection.id}`
    );
    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'gas_inspections',
        data: inspection,
        githubToken: this.getGitHubConfig().token,
      }),
    }).catch(() => {});
  }

  deleteGasInspection(id: string, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    const inspections = this.getGasInspections();
    const filtered = inspections.filter((i) => i.id !== id);
    localStorage.setItem(STORAGE_KEYS.GAS_INSPECTIONS, JSON.stringify(filtered));

    this.addAuditLog(
      'delete',
      'gas_inspection' as any,
      id,
      byUser?.id || 'admin',
      byUser?.name || 'Quản trị viên',
      `Xóa phiếu kiểm tra hệ thống Gas mã: ${id}`
    );
  }

  getClearedCollections(): Record<string, number> {
    if (!this.isClient()) return {};
    try {
      const raw = localStorage.getItem('lk_cleared_collections');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  setClearedCollections(map: Record<string, number>): void {
    if (!this.isClient()) return;
    try {
      localStorage.setItem('lk_cleared_collections', JSON.stringify(map));
    } catch {}
  }

  getDeletedDocIds(): Set<string> {
    if (!this.isClient()) return new Set();
    try {
      const raw = localStorage.getItem('lk_deleted_doc_ids');
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return new Set(arr);
      }
    } catch {
      return new Set();
    }
    return new Set();
  }

  addDeletedDocId(id: string): void {
    if (!this.isClient() || !id) return;
    try {
      const set = this.getDeletedDocIds();
      set.add(id);
      localStorage.setItem('lk_deleted_doc_ids', JSON.stringify(Array.from(set)));
    } catch {}
  }

  async clearAllDocuments(
    targets: (
      | 'gate_pass'
      | 'leave_request'
      | 'attendance'
      | 'food_registration'
      | 'overtime'
      | 'repair'
      | 'stationery'
      | 'general_proposal'
      | 'pccc_inspections'
      | 'gas_inspections'
      | 'camera_request'
      | 'periodic_inspections'
      | 'food_inspection_3step'
      | 'announcements'
    )[],
    byUser?: { id: string; name: string }
  ): Promise<{ success: boolean; message: string; deletedCounts?: any }> {
    if (!this.isClient()) return { success: false, message: 'Chỉ hỗ trợ trên trình duyệt' };

    const clearedLabels: string[] = [];
    const now = Date.now();
    const clearedMap = this.getClearedCollections();

    for (const t of targets) {
      clearedMap[t] = now;
    }
    this.setClearedCollections(clearedMap);

    if (targets.includes('gate_pass')) {
      localStorage.setItem(STORAGE_KEYS.GATE_PASSES, '[]');
      clearedLabels.push('Phiếu ra vào cổng');
    }
    if (targets.includes('leave_request')) {
      localStorage.setItem(STORAGE_KEYS.LEAVE_REQUESTS, '[]');
      clearedLabels.push('Đơn xin nghỉ phép');
    }
    if (targets.includes('attendance')) {
      localStorage.setItem(STORAGE_KEYS.ATTENDANCE_CONFIRMS, '[]');
      clearedLabels.push('Phiếu xác nhận công');
    }
    if (targets.includes('food_registration')) {
      localStorage.setItem(STORAGE_KEYS.FOOD_REGISTRATIONS, '[]');
      clearedLabels.push('Đăng ký thực phẩm mang vào');
      try {
        window.dispatchEvent(new Event('food_registrations_updated'));
      } catch {}
    }
    if (targets.includes('overtime')) {
      localStorage.setItem(STORAGE_KEYS.OVERTIME_REGISTRATIONS, '[]');
      clearedLabels.push('Đăng ký tăng ca');
    }
    if (targets.includes('repair')) {
      localStorage.setItem(STORAGE_KEYS.REPAIR_PROPOSALS, '[]');
      clearedLabels.push('Đề xuất sửa chữa');
    }
    if (targets.includes('stationery')) {
      localStorage.setItem(STORAGE_KEYS.STATIONERY_PROPOSALS, '[]');
      clearedLabels.push('Đề xuất VPP');
    }
    if (targets.includes('general_proposal')) {
      localStorage.setItem(STORAGE_KEYS.GENERAL_PROPOSALS, '[]');
      clearedLabels.push('Đề xuất chung');
    }
    if (targets.includes('pccc_inspections')) {
      localStorage.setItem(STORAGE_KEYS.PCCC_INSPECTIONS, '[]');
      clearedLabels.push('Kiểm tra PCCC');
    }
    if (targets.includes('gas_inspections')) {
      localStorage.setItem(STORAGE_KEYS.GAS_INSPECTIONS, '[]');
      clearedLabels.push('Kiểm tra hệ thống Gas');
    }
    if (targets.includes('camera_request')) {
      localStorage.setItem(STORAGE_KEYS.CAMERA_REQUESTS, '[]');
      clearedLabels.push('Đăng ký xem Camera');
      try {
        window.dispatchEvent(new Event('camera_requests_updated'));
      } catch {}
    }
    if (targets.includes('periodic_inspections')) {
      localStorage.setItem(STORAGE_KEYS.PERIODIC_FIRST_AID, '[]');
      localStorage.setItem(STORAGE_KEYS.PERIODIC_EYEWASH, '[]');
      localStorage.setItem(STORAGE_KEYS.PERIODIC_STORMWATER, '[]');
      localStorage.setItem(STORAGE_KEYS.PERIODIC_GROUNDWATER_SOIL, '[]');
      clearedLabels.push('Kiểm tra an toàn định kỳ');
    }
    if (targets.includes('food_inspection_3step')) {
      try {
        const curStore = this.getFoodInspectionStore();
        const resetStore: FoodInspectionStore = {
          ...curStore,
          updatedAt: new Date().toISOString(),
          STEP1_FRESH: [],
          STEP1_DRY: [],
          STEP2_COOKING: [],
          STEP3_SERVING: [],
          STEP4_SAMPLE: [],
        };
        this.saveFoodInspectionStore(resetStore, byUser);
      } catch {}
      clearedLabels.push('Kiểm tra thực phẩm 3 bước');
      try {
        window.dispatchEvent(new Event('food_inspection_updated'));
      } catch {}
    }
    if (targets.includes('announcements')) {
      localStorage.setItem(STORAGE_KEYS.ANNOUNCEMENTS, '[]');
      clearedLabels.push('Thông báo & Bản tin');
    }

    try {
      window.dispatchEvent(new Event('storage'));
    } catch {}

    let serverRes: any = null;
    try {
      const res = await fetch('/api/clear-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targets }),
      });
      serverRes = await res.json();
      if (serverRes?.clearedMap) {
        this.setClearedCollections({ ...clearedMap, ...serverRes.clearedMap });
      }
    } catch (e: any) {
      console.warn('Lỗi gọi /api/clear-data:', e);
    }

    this.addAuditLog(
      'delete',
      'settings',
      'bulk_clear_documents',
      byUser?.id || 'ADMIN',
      byUser?.name || 'Quản trị viên',
      `Dọn dẹp xóa sạch dữ liệu: ${clearedLabels.join(', ')}`
    );

    return {
      success: true,
      message: `Đã xóa sạch sẽ toàn bộ dữ liệu ${clearedLabels.join(', ')} trên trình duyệt và máy chủ thành công!`,
      deletedCounts: serverRes?.deletedCounts,
    };
  }

  // --- PERIODIC INSPECTIONS: FIRST AID ---
  getFirstAidInspections(): FirstAidInspection[] {
    if (!this.isClient()) return INITIAL_FIRST_AID_INSPECTIONS;
    try {
      let data = localStorage.getItem(STORAGE_KEYS.PERIODIC_FIRST_AID);
      if (!data) {
        data = localStorage.getItem('lk_portal_periodic_first_aid');
      }
      if (data) {
        const parsed: FirstAidInspection[] = JSON.parse(data);
        let changed = false;
        const migrated = parsed.map((item) => {
          const newId = OLD_TO_NEW_PERIODIC_IDS[item.id];
          if (newId && newId !== item.id) {
            changed = true;
            return { ...item, id: newId };
          }
          return item;
        });
        if (changed || !localStorage.getItem(STORAGE_KEYS.PERIODIC_FIRST_AID)) {
          this.saveFirstAidInspections(migrated);
        }
        return migrated;
      }
    } catch {}
    this.saveFirstAidInspections(INITIAL_FIRST_AID_INSPECTIONS);
    return INITIAL_FIRST_AID_INSPECTIONS;
  }

  saveFirstAidInspections(list: FirstAidInspection[]): void {
    if (!this.isClient()) return;
    localStorage.setItem(STORAGE_KEYS.PERIODIC_FIRST_AID, JSON.stringify(list));
  }

  saveFirstAidInspection(inspection: FirstAidInspection, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    const list = this.getFirstAidInspections();
    list.unshift(inspection);
    localStorage.setItem(STORAGE_KEYS.PERIODIC_FIRST_AID, JSON.stringify(list));

    this.addAuditLog(
      'create',
      'periodic_inspection',
      inspection.id,
      byUser?.id || inspection.maNV,
      byUser?.name || inspection.hoTen,
      `Kiểm tra định kỳ Tủ sơ cấp cứu tại ${inspection.diaDiem} - Trạng thái: ${inspection.summaryStatus || 'Đã kiểm tra'}`
    );

    const year = new Date().getFullYear();
    this.syncFileToGitHub(
      `periodic-inspections/first-aid/${year}/${inspection.id}.json`,
      JSON.stringify(inspection, null, 2),
      `Save First Aid Inspection ${inspection.id}`
    );

    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'periodic_first_aid',
        data: inspection,
        githubToken: this.getGitHubConfig().token,
      }),
    }).catch(() => {});
  }

  // --- FIRST AID STANDARDS ---
  getFirstAidStandards(): Record<string, FirstAidItemStandard[]> {
    if (!this.isClient()) return FIRST_AID_ITEMS_BY_LOCATION;
    try {
      const data = localStorage.getItem(STORAGE_KEYS.PERIODIC_FIRST_AID_STANDARDS);
      if (data) return JSON.parse(data);
    } catch {}
    return FIRST_AID_ITEMS_BY_LOCATION;
  }

  saveFirstAidStandards(standards: Record<string, FirstAidItemStandard[]>, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    localStorage.setItem(STORAGE_KEYS.PERIODIC_FIRST_AID_STANDARDS, JSON.stringify(standards));

    this.addAuditLog(
      'update',
      'periodic_inspection',
      'FIRST_AID_STANDARDS',
      byUser?.id || 'admin',
      byUser?.name || 'Quản trị viên',
      'Cập nhật định mức số lượng chuẩn vật tư y tế'
    );

    this.syncFileToGitHub(
      'periodic-inspections/first-aid-standards.json',
      JSON.stringify(standards, null, 2),
      'Update First Aid Item Standards'
    );

    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'periodic_first_aid_standards',
        data: standards,
        githubToken: this.getGitHubConfig().token,
      }),
    }).catch(() => {});
  }

  resetFirstAidStandards(): void {
    if (!this.isClient()) return;
    localStorage.removeItem(STORAGE_KEYS.PERIODIC_FIRST_AID_STANDARDS);
  }

  // --- PERIODIC INSPECTIONS: EYEWASH ---
  getEyewashInspections(): EyewashInspection[] {
    if (!this.isClient()) return INITIAL_EYEWASH_INSPECTIONS;
    try {
      let data = localStorage.getItem(STORAGE_KEYS.PERIODIC_EYEWASH);
      if (!data) {
        data = localStorage.getItem('lk_portal_periodic_eyewash');
      }
      if (data) {
        const parsed: EyewashInspection[] = JSON.parse(data);
        let changed = false;
        const migrated = parsed.map((item) => {
          const newId = OLD_TO_NEW_PERIODIC_IDS[item.id];
          if (newId && newId !== item.id) {
            changed = true;
            return { ...item, id: newId };
          }
          return item;
        });
        if (changed || !localStorage.getItem(STORAGE_KEYS.PERIODIC_EYEWASH)) {
          this.saveEyewashInspections(migrated);
        }
        return migrated;
      }
    } catch {}
    this.saveEyewashInspections(INITIAL_EYEWASH_INSPECTIONS);
    return INITIAL_EYEWASH_INSPECTIONS;
  }

  saveEyewashInspections(list: EyewashInspection[]): void {
    if (!this.isClient()) return;
    localStorage.setItem(STORAGE_KEYS.PERIODIC_EYEWASH, JSON.stringify(list));
  }

  saveEyewashInspection(inspection: EyewashInspection, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    const list = this.getEyewashInspections();
    list.unshift(inspection);
    localStorage.setItem(STORAGE_KEYS.PERIODIC_EYEWASH, JSON.stringify(list));

    this.addAuditLog(
      'create',
      'periodic_inspection',
      inspection.id,
      byUser?.id || inspection.maNV,
      byUser?.name || inspection.hoTen,
      `Kiểm tra máy rửa mắt tại ${inspection.diaDiem} - Đánh giá: ${inspection.danhGiaTongQuat}`
    );

    const year = new Date().getFullYear();
    this.syncFileToGitHub(
      `periodic-inspections/eyewash/${year}/${inspection.id}.json`,
      JSON.stringify(inspection, null, 2),
      `Save Eyewash Inspection ${inspection.id}`
    );

    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'periodic_eyewash',
        data: inspection,
        githubToken: this.getGitHubConfig().token,
      }),
    }).catch(() => {});
  }

  // --- PERIODIC INSPECTIONS: STORMWATER ---
  getStormwaterInspections(): StormwaterInspection[] {
    if (!this.isClient()) return INITIAL_STORMWATER_INSPECTIONS;
    try {
      let data = localStorage.getItem(STORAGE_KEYS.PERIODIC_STORMWATER);
      if (!data) {
        data = localStorage.getItem('lk_portal_periodic_stormwater');
      }
      if (data) {
        const parsed: StormwaterInspection[] = JSON.parse(data);
        let changed = false;
        const migrated = parsed.map((item) => {
          const newId = OLD_TO_NEW_PERIODIC_IDS[item.id];
          if (newId && newId !== item.id) {
            changed = true;
            return { ...item, id: newId };
          }
          return item;
        });
        if (changed || !localStorage.getItem(STORAGE_KEYS.PERIODIC_STORMWATER)) {
          this.saveStormwaterInspections(migrated);
        }
        return migrated;
      }
    } catch {}
    this.saveStormwaterInspections(INITIAL_STORMWATER_INSPECTIONS);
    return INITIAL_STORMWATER_INSPECTIONS;
  }

  saveStormwaterInspections(list: StormwaterInspection[]): void {
    if (!this.isClient()) return;
    localStorage.setItem(STORAGE_KEYS.PERIODIC_STORMWATER, JSON.stringify(list));
  }

  saveStormwaterInspection(inspection: StormwaterInspection, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    const list = this.getStormwaterInspections();
    list.unshift(inspection);
    localStorage.setItem(STORAGE_KEYS.PERIODIC_STORMWATER, JSON.stringify(list));

    this.addAuditLog(
      'create',
      'periodic_inspection',
      inspection.id,
      byUser?.id || inspection.maNV,
      byUser?.name || inspection.hoTen,
      `Kiểm tra hệ thống nước mưa - Kết quả: ${inspection.danhGiaTongQuat}`
    );

    const year = new Date().getFullYear();
    this.syncFileToGitHub(
      `periodic-inspections/stormwater/${year}/${inspection.id}.json`,
      JSON.stringify(inspection, null, 2),
      `Save Stormwater Inspection ${inspection.id}`
    );

    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'periodic_stormwater',
        data: inspection,
        githubToken: this.getGitHubConfig().token,
      }),
    }).catch(() => {});
  }

  // --- PERIODIC INSPECTIONS: GROUNDWATER & SOIL ---
  getGroundwaterSoilInspections(): GroundwaterSoilInspection[] {
    if (!this.isClient()) return INITIAL_GROUNDWATER_SOIL_INSPECTIONS;
    try {
      let data = localStorage.getItem(STORAGE_KEYS.PERIODIC_GROUNDWATER_SOIL);
      if (!data) {
        data = localStorage.getItem('lk_portal_periodic_groundwater_soil');
      }
      if (data) {
        const parsed: GroundwaterSoilInspection[] = JSON.parse(data);
        let changed = false;
        const migrated = parsed.map((item) => {
          const newId = OLD_TO_NEW_PERIODIC_IDS[item.id];
          if (newId && newId !== item.id) {
            changed = true;
            return { ...item, id: newId };
          }
          return item;
        });
        if (changed || !localStorage.getItem(STORAGE_KEYS.PERIODIC_GROUNDWATER_SOIL)) {
          this.saveGroundwaterSoilInspections(migrated);
        }
        return migrated;
      }
    } catch {}
    this.saveGroundwaterSoilInspections(INITIAL_GROUNDWATER_SOIL_INSPECTIONS);
    return INITIAL_GROUNDWATER_SOIL_INSPECTIONS;
  }

  saveGroundwaterSoilInspections(list: GroundwaterSoilInspection[]): void {
    if (!this.isClient()) return;
    localStorage.setItem(STORAGE_KEYS.PERIODIC_GROUNDWATER_SOIL, JSON.stringify(list));
  }

  saveGroundwaterSoilInspection(inspection: GroundwaterSoilInspection, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    const list = this.getGroundwaterSoilInspections();
    list.unshift(inspection);
    localStorage.setItem(STORAGE_KEYS.PERIODIC_GROUNDWATER_SOIL, JSON.stringify(list));

    this.addAuditLog(
      'create',
      'periodic_inspection',
      inspection.id,
      byUser?.id || inspection.maNV,
      byUser?.name || inspection.hoTen,
      `Khảo sát nước ngầm và đất - Kết quả sơ bộ: ${inspection.tongHop.ketQuaSoBo}`
    );

    const year = new Date().getFullYear();
    this.syncFileToGitHub(
      `periodic-inspections/groundwater-soil/${year}/${inspection.id}.json`,
      JSON.stringify(inspection, null, 2),
      `Save Groundwater & Soil Inspection ${inspection.id}`
    );

    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'periodic_groundwater_soil',
        data: inspection,
        githubToken: this.getGitHubConfig().token,
      }),
    }).catch(() => {});
  }

  // --- OVERTIME REGISTRATIONS ---
  getOvertimeRegistrations(): OvertimeRegistration[] {
    if (!this.isClient()) return INITIAL_OVERTIME_REGISTRATIONS;
    try {
      const data = localStorage.getItem(STORAGE_KEYS.OVERTIME_REGISTRATIONS);
      if (data !== null) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed)) {
          return parsed.map((reg: OvertimeRegistration) => ({
            ...reg,
            status: reg.status === 'rejected' ? 'rejected' : 'approved',
            items: (reg.items || []).map((it) => ({
              ...it,
              employeeConfirmStatus: it.employeeConfirmStatus === 'rejected' ? 'rejected' : 'confirmed',
              employeeConfirmTime: it.employeeConfirmTime || `${it.fromTime} - ${it.toTime}`,
              employeeConfirmHours: it.employeeConfirmHours !== undefined ? it.employeeConfirmHours : it.hours,
              approvalStatus: it.approvalStatus === 'rejected' ? 'rejected' : 'approved',
            })),
          }));
        }
      }
    } catch {}
    if (INITIAL_OVERTIME_REGISTRATIONS.length > 0) {
      try {
        localStorage.setItem(STORAGE_KEYS.OVERTIME_REGISTRATIONS, JSON.stringify(INITIAL_OVERTIME_REGISTRATIONS));
      } catch {}
    }
    return INITIAL_OVERTIME_REGISTRATIONS;
  }

  saveOvertimeRegistration(registration: OvertimeRegistration, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    const list = this.getOvertimeRegistrations();
    const existingIndex = list.findIndex((r) => r.id === registration.id);
    const isNew = existingIndex < 0;

    if (isNew) {
      if (byUser && !registration.createdById) {
        registration.createdById = byUser.id;
        registration.createdByName = byUser.name;
      }
      list.unshift(registration);
    } else {
      list[existingIndex] = registration;
    }
    localStorage.setItem(STORAGE_KEYS.OVERTIME_REGISTRATIONS, JSON.stringify(list));

    this.addAuditLog(
      isNew ? 'create' : 'update',
      'overtime',
      registration.id,
      byUser?.id || registration.createdById,
      byUser?.name || registration.createdByName,
      `${isNew ? 'Tạo' : 'Cập nhật'} đơn đăng ký làm thêm giờ ${registration.id} (${registration.items.length} người) - Ngày ${registration.registrationDate}`
    );

    const year = new Date().getFullYear();
    this.syncFileToGitHub(
      `overtime/${year}/${registration.id}.json`,
      JSON.stringify(registration, null, 2),
      `Save Overtime Registration ${registration.id}`
    );

    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'overtime_registration',
        data: registration,
        githubToken: this.getGitHubConfig().token,
      }),
    }).catch(() => {});
  }

  deleteOvertimeRegistration(id: string, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    const list = this.getOvertimeRegistrations().filter((r) => r.id !== id);
    localStorage.setItem(STORAGE_KEYS.OVERTIME_REGISTRATIONS, JSON.stringify(list));

    this.addAuditLog(
      'delete',
      'overtime',
      id,
      byUser?.id || 'admin',
      byUser?.name || 'Quản trị viên',
      `Xóa đơn đăng ký làm thêm giờ ${id}`
    );
  }

  updateOvertimeItemConfirm(
    registrationId: string,
    itemId: string,
    confirmData: {
      confirmHours?: number;
      confirmTime?: string;
      status: OvertimeConfirmStatus;
      note?: string;
    },
    byUser?: { id: string; name: string }
  ): void {
    if (!this.isClient()) return;
    const list = this.getOvertimeRegistrations();
    const reg = list.find((r) => r.id === registrationId);
    if (!reg) return;

    const item = reg.items.find((it) => it.id === itemId);
    if (!item) return;

    if (confirmData.confirmHours !== undefined) item.employeeConfirmHours = confirmData.confirmHours;
    if (confirmData.confirmTime !== undefined) item.employeeConfirmTime = confirmData.confirmTime;
    item.employeeConfirmStatus = confirmData.status;
    if (confirmData.note !== undefined) item.employeeConfirmNote = confirmData.note;
    item.employeeConfirmedAt = new Date().toISOString();
    reg.updatedAt = new Date().toISOString();

    this.saveOvertimeRegistration(reg, byUser);
  }

  updateOvertimeItemApproval(
    registrationId: string,
    itemId: string,
    approvalStatus: OvertimeApprovalStatus,
    note?: string,
    byUser?: { id: string; name: string }
  ): void {
    if (!this.isClient()) return;
    const list = this.getOvertimeRegistrations();
    const reg = list.find((r) => r.id === registrationId);
    if (!reg) return;

    const item = reg.items.find((it) => it.id === itemId);
    if (!item) return;

    item.approvalStatus = approvalStatus;
    item.approvedBy = byUser?.id;
    item.approvedByName = byUser?.name;
    item.approvedAt = new Date().toISOString();
    if (note) item.approvalNote = note;

    const allApproved = reg.items.every((it) => it.approvalStatus === 'approved');
    const anyRejected = reg.items.some((it) => it.approvalStatus === 'rejected');
    if (allApproved) {
      reg.status = 'approved';
    } else if (anyRejected && reg.items.every((it) => it.approvalStatus !== 'pending')) {
      reg.status = 'rejected';
    } else {
      reg.status = 'pending';
    }
    reg.updatedAt = new Date().toISOString();

    this.saveOvertimeRegistration(reg, byUser);
  }

  // --- OVERTIME MEAL MENUS ---
  getOvertimeMealMenus(): OvertimeMealMenu[] {
    if (!this.isClient()) return INITIAL_OVERTIME_MENUS;
    try {
      const data = localStorage.getItem(STORAGE_KEYS.OVERTIME_MEAL_MENUS);
      if (data) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    try {
      localStorage.setItem(STORAGE_KEYS.OVERTIME_MEAL_MENUS, JSON.stringify(INITIAL_OVERTIME_MENUS));
    } catch {}
    return INITIAL_OVERTIME_MENUS;
  }

  saveOvertimeMealMenu(menu: OvertimeMealMenu, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    const list = this.getOvertimeMealMenus();
    const existingIndex = list.findIndex((m) => m.id === menu.id);
    const isNew = existingIndex < 0;

    if (isNew) {
      list.unshift(menu);
    } else {
      list[existingIndex] = menu;
    }
    localStorage.setItem(STORAGE_KEYS.OVERTIME_MEAL_MENUS, JSON.stringify(list));

    this.addAuditLog(
      isNew ? 'create' : 'update',
      'overtime',
      menu.id,
      byUser?.id || 'admin',
      byUser?.name || 'HCNS',
      `${isNew ? 'Thêm' : 'Cập nhật'} món ăn thực đơn tăng ca: ${menu.dishName} - Ngày ${menu.date}`
    );

    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'overtime_meal_menu',
        data: menu,
        githubToken: this.getGitHubConfig().token,
      }),
    }).catch(() => {});
  }

  deleteOvertimeMealMenu(id: string, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    const list = this.getOvertimeMealMenus().filter((m) => m.id !== id);
    localStorage.setItem(STORAGE_KEYS.OVERTIME_MEAL_MENUS, JSON.stringify(list));

    this.addAuditLog(
      'delete',
      'overtime',
      id,
      byUser?.id || 'admin',
      byUser?.name || 'HCNS',
      `Xóa món ăn thực đơn tăng ca ${id}`
    );
  }


  // --- FOOD INTAKE REGISTRATIONS (ĐĂNG KÝ THỰC PHẨM MANG VÀO NHÀ MÁY) ---
  getFoodRegistrations(): FoodRegistration[] {
    if (!this.isClient()) return INITIAL_FOOD_REGISTRATIONS;
    try {
      const data = localStorage.getItem(STORAGE_KEYS.FOOD_REGISTRATIONS);
      if (data !== null) {
        const parsed: FoodRegistration[] = JSON.parse(data);
        if (Array.isArray(parsed)) {
          const now = new Date();
          let changed = false;
          const normalized = parsed.map((r) => {
            let updated = { ...r };
            if (!updated.shift || updated.shift === 'Theo đợt') {
              updated.shift = 'Ca HC (08:00 - 16:30)';
              changed = true;
            }
            if (updated.status === 'confirmed' && updated.entryDate) {
              const startOfDay = new Date(`${updated.entryDate}T00:00:00.000`);
              if (now < startOfDay) {
                changed = true;
                updated = {
                  ...updated,
                  status: 'approved' as const,
                  confirmedAt: undefined,
                  guardName: undefined,
                  guardNote: undefined,
                  entryLogs: [],
                };
              }
            }
            return updated;
          });
          if (changed) {
            try {
              localStorage.setItem(STORAGE_KEYS.FOOD_REGISTRATIONS, JSON.stringify(normalized));
            } catch {}
          }
          return [...normalized].sort(compareFoodRegistrationsNewestFirst);
        }
      }
    } catch {}
    try {
      localStorage.setItem(STORAGE_KEYS.FOOD_REGISTRATIONS, JSON.stringify(INITIAL_FOOD_REGISTRATIONS));
    } catch {}
    return [...INITIAL_FOOD_REGISTRATIONS].sort(compareFoodRegistrationsNewestFirst);
  }

  saveFoodRegistration(registration: FoodRegistration, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    if (!registration.shift || registration.shift === 'Theo đợt') {
      registration.shift = 'Ca HC (08:00 - 16:30)';
    }
    const list = this.getFoodRegistrations();
    const existingIndex = list.findIndex((r) => r.id === registration.id);
    const isNew = existingIndex < 0;

    if (isNew) {
      if (byUser && !registration.createdById) {
        registration.createdById = byUser.id;
        registration.createdByName = byUser.name;
      }
      list.unshift(registration);
    } else {
      list[existingIndex] = {
        ...list[existingIndex],
        ...registration,
        updatedAt: new Date().toISOString(),
      };
    }
    localStorage.setItem(STORAGE_KEYS.FOOD_REGISTRATIONS, JSON.stringify(list));

    this.addAuditLog(
      isNew ? 'create' : 'update',
      'food_registration',
      registration.id,
      byUser?.id || registration.employeeId,
      byUser?.name || registration.employeeName,
      `${isNew ? 'Đăng ký mang thực phẩm vào nhà máy' : 'Cập nhật đăng ký thực phẩm'} - Mã ${registration.id} (${registration.employeeName})`
    );

    const year = new Date().getFullYear();
    const filePath = `food-registration/${year}/${registration.id}.json`;
    this.syncFileToGitHub(filePath, JSON.stringify(registration, null, 2), `Update food registration ${registration.id}`);

    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'food_registration',
        data: registration,
        githubToken: this.getGitHubConfig().token,
      }),
    }).catch(() => {});

    try {
      window.dispatchEvent(new Event('food_registrations_updated'));
    } catch {}
  }

  deleteFoodRegistration(id: string, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    this.addDeletedDocId(id);
    const list = this.getFoodRegistrations();
    const item = list.find((r) => r.id === id);
    const updated = list.filter((r) => r.id !== id);
    localStorage.setItem(STORAGE_KEYS.FOOD_REGISTRATIONS, JSON.stringify(updated));

    this.addAuditLog(
      'delete',
      'food_registration',
      id,
      byUser?.id || 'admin',
      byUser?.name || 'Admin',
      `Xóa hoàn toàn phiếu đăng ký thực phẩm ${id} khỏi hệ thống`
    );

    try {
      window.dispatchEvent(new Event('food_registrations_updated'));
      window.dispatchEvent(new Event('storage'));
    } catch {}

    const year = item?.entryDate ? new Date(item.entryDate).getFullYear() : new Date().getFullYear();
    const relFilePath = `food-registration/${year}/${id}.json`;

    // 1. Delete on GitHub
    const ghClient = this.getGitHubClient();
    const ghConfig = this.getGitHubConfig();
    if (ghClient) {
      const fullPath = `${ghConfig.basePath || 'company-data'}/${relFilePath}`;
      ghClient.deleteFile(fullPath, `Permanently delete Food Registration ${id}`).catch(() => {});
    }

    // 2. Delete on server (local disk + /tmp) via /api/sync
    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'delete',
        type: 'food_registration',
        id,
        year,
        githubToken: ghConfig.token,
      }),
    }).catch(() => {});
  }

  approveFoodRegistrationByDept(
    id: string,
    approver: { id: string; name: string },
    comment?: string
  ): void {
    if (!this.isClient()) return;
    const list = this.getFoodRegistrations();
    const item = list.find((r) => r.id === id);
    if (!item) return;

    if (!item.steps || item.steps.length === 0) {
      item.steps = [
        { stepName: 'Trưởng bộ phận', roleRequired: 'manager', status: 'pending' },
        { stepName: 'Trưởng phòng HCNS', roleRequired: 'hr', status: 'pending' },
      ];
    }

    item.steps[0] = {
      stepName: 'Trưởng bộ phận',
      roleRequired: 'manager',
      approverId: approver.id,
      approverName: approver.name,
      status: 'approved',
      comment: comment || 'Đã duyệt',
      actionAt: new Date().toISOString(),
    };

    item.status = 'pending_hr';
    item.currentStepIndex = 1;
    item.updatedAt = new Date().toISOString();

    this.saveFoodRegistration(item, approver);
  }

  approveFoodRegistrationByHR(
    id: string,
    approver: { id: string; name: string },
    comment?: string
  ): void {
    if (!this.isClient()) return;
    const list = this.getFoodRegistrations();
    const item = list.find((r) => r.id === id);
    if (!item) return;

    if (!item.steps || item.steps.length === 0) {
      item.steps = [
        { stepName: 'Trưởng bộ phận', roleRequired: 'manager', status: 'approved' },
        { stepName: 'Trưởng phòng HCNS', roleRequired: 'hr', status: 'pending' },
      ];
    }

    const hrStepIdx = item.steps.findIndex((st) => st.roleRequired === 'hr');
    const targetIdx = hrStepIdx >= 0 ? hrStepIdx : item.steps.length - 1;

    item.steps[targetIdx] = {
      stepName: 'Trưởng phòng HCNS',
      roleRequired: 'hr',
      approverId: approver.id,
      approverName: approver.name,
      status: 'approved',
      comment: comment || 'Đồng ý phê duyệt',
      actionAt: new Date().toISOString(),
    };

    item.status = 'approved';
    item.currentStepIndex = item.steps.length;
    item.updatedAt = new Date().toISOString();

    this.saveFoodRegistration(item, approver);
  }

  rejectFoodRegistrationByApprover(
    id: string,
    approver: { id: string; name: string },
    reason: string
  ): void {
    if (!this.isClient()) return;
    const list = this.getFoodRegistrations();
    const item = list.find((r) => r.id === id);
    if (!item) return;

    item.status = 'rejected';
    item.rejectedReason = reason;
    item.rejectedBy = approver.name;
    item.rejectedAt = new Date().toISOString();
    item.updatedAt = new Date().toISOString();

    this.saveFoodRegistration(item, approver);
  }

  confirmFoodRegistration(
    id: string,
    guardName: string,
    guardNote?: string,
    guardId?: string
  ): void {
    if (!this.isClient()) return;
    const list = this.getFoodRegistrations();
    const item = list.find((r) => r.id === id);
    if (!item) return;

    const now = new Date().toISOString();
    const newLog = {
      id: "LOG-" + Date.now(),
      guardId,
      guardName,
      action: 'confirmed' as const,
      note: guardNote,
      timestamp: now,
    };

    item.status = 'confirmed';
    item.guardName = guardName;
    item.guardId = guardId || item.guardId;
    item.guardNote = guardNote || item.guardNote;
    item.confirmedAt = now;
    if (item.category === 'vegetarian') {
      item.expiresAt = now;
    }
    item.entryLogs = [...(item.entryLogs || []), newLog];
    item.updatedAt = now;

    this.saveFoodRegistration(item, { id: guardId || 'guard', name: guardName });
  }

  rejectFoodRegistration(
    id: string,
    guardName: string,
    reason: string,
    guardId?: string
  ): void {
    if (!this.isClient()) return;
    const list = this.getFoodRegistrations();
    const item = list.find((r) => r.id === id);
    if (!item) return;

    const now = new Date().toISOString();
    const newLog = {
      id: "LOG-" + Date.now(),
      guardId,
      guardName,
      action: 'rejected' as const,
      reason,
      timestamp: now,
    };

    item.status = 'guard_rejected';
    item.guardName = guardName;
    item.guardId = guardId || item.guardId;
    item.rejectedReason = reason;
    item.entryLogs = [...(item.entryLogs || []), newLog];
    item.updatedAt = now;

    this.saveFoodRegistration(item, { id: guardId || 'guard', name: guardName });
  }

  cancelFoodRegistration(id: string, byUser?: { id: string; name: string }): void {
    // Những phiếu người lao động nhấn hủy sẽ bị xóa hoàn toàn trên hệ thống
    this.deleteFoodRegistration(id, byUser);
  }

  // --- CAMERA MASTER DATA ---
  getCameras(): CameraItem[] {
    if (!this.isClient()) return DEFAULT_CAMERAS;
    try {
      const data = localStorage.getItem(STORAGE_KEYS.CAMERAS);
      if (data !== null) {
        const parsed: CameraItem[] = JSON.parse(data);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {}
    try {
      localStorage.setItem(STORAGE_KEYS.CAMERAS, JSON.stringify(DEFAULT_CAMERAS));
    } catch {}
    return DEFAULT_CAMERAS;
  }

  saveCamera(item: CameraItem, byUser?: { id: string; name: string }, originalId?: string): void {
    if (!this.isClient()) return;
    const list = this.getCameras();
    const normalizedCode = item.code.trim().toUpperCase();
    const normalizedItem: CameraItem = {
      ...item,
      id: normalizedCode,
      code: normalizedCode,
    };

    if (originalId) {
      const normOrig = originalId.trim().toUpperCase();
      const duplicateOther = list.some(
        (c) =>
          (c.id.trim().toUpperCase() === normalizedCode || c.code.trim().toUpperCase() === normalizedCode) &&
          c.id.trim().toUpperCase() !== normOrig &&
          c.code.trim().toUpperCase() !== normOrig
      );
      if (duplicateOther) {
        throw new Error(`Mã camera "${normalizedCode}" đã tồn tại trên hệ thống!`);
      }
      const existingIdx = list.findIndex(
        (c) => c.id.trim().toUpperCase() === normOrig || c.code.trim().toUpperCase() === normOrig
      );
      if (existingIdx >= 0) {
        list[existingIdx] = {
          ...list[existingIdx],
          ...normalizedItem,
          updatedAt: new Date().toISOString(),
        };
      } else {
        list.push(normalizedItem);
      }
    } else {
      const isDuplicate = list.some(
        (c) => c.id.trim().toUpperCase() === normalizedCode || c.code.trim().toUpperCase() === normalizedCode
      );
      if (isDuplicate) {
        throw new Error(`Mã camera "${normalizedCode}" đã tồn tại trên hệ thống!`);
      }
      list.push(normalizedItem);
    }

    const isNew = !originalId;
    localStorage.setItem(STORAGE_KEYS.CAMERAS, JSON.stringify(list));

    this.addAuditLog(
      isNew ? 'create' : 'update',
      'settings',
      normalizedItem.id,
      byUser?.id || 'admin',
      byUser?.name || 'Admin',
      `${isNew ? 'Thêm mới camera' : 'Cập nhật thông tin camera'} ${normalizedItem.code} (${normalizedItem.name})`
    );

    this.syncFileToGitHub('settings/cameras.json', JSON.stringify(list, null, 2), `Update cameras list (${list.length} items)`);

    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'cameras',
        data: list,
        githubToken: this.getGitHubConfig().token,
      }),
    }).catch(() => {});

    try {
      window.dispatchEvent(new Event('cameras_updated'));
    } catch {}
  }

  saveCameras(items: CameraItem[], byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    localStorage.setItem(STORAGE_KEYS.CAMERAS, JSON.stringify(items));

    this.addAuditLog(
      'update',
      'settings',
      'bulk',
      byUser?.id || 'admin',
      byUser?.name || 'Admin',
      `Cập nhật danh sách camera (${items.length} thiết bị)`
    );

    this.syncFileToGitHub('settings/cameras.json', JSON.stringify(items, null, 2), `Update cameras master list (${items.length} items)`);

    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'cameras',
        data: items,
        githubToken: this.getGitHubConfig().token,
      }),
    }).catch(() => {});

    try {
      window.dispatchEvent(new Event('cameras_updated'));
    } catch {}
  }

  deleteCamera(id: string, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    const list = this.getCameras().filter((c) => c.id !== id && c.code !== id);
    localStorage.setItem(STORAGE_KEYS.CAMERAS, JSON.stringify(list));

    this.addAuditLog(
      'delete',
      'settings',
      id,
      byUser?.id || 'admin',
      byUser?.name || 'Admin',
      `Xóa camera ${id} khỏi hệ thống`
    );

    this.syncFileToGitHub('settings/cameras.json', JSON.stringify(list, null, 2), `Delete camera ${id}`);

    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'cameras',
        data: list,
        githubToken: this.getGitHubConfig().token,
      }),
    }).catch(() => {});

    try {
      window.dispatchEvent(new Event('cameras_updated'));
    } catch {}
  }

  // --- CAMERA REQUESTS (ĐĂNG KÝ XEM CAMERA) ---
  getCameraRequests(): CameraRequest[] {
    if (!this.isClient()) return INITIAL_CAMERA_REQUESTS;
    try {
      const data = localStorage.getItem(STORAGE_KEYS.CAMERA_REQUESTS);
      if (data !== null) {
        const parsed: CameraRequest[] = JSON.parse(data);
        if (Array.isArray(parsed)) {
          return sortNewestFirst(parsed);
        }
      }
    } catch {}
    try {
      localStorage.setItem(STORAGE_KEYS.CAMERA_REQUESTS, JSON.stringify(INITIAL_CAMERA_REQUESTS));
    } catch {}
    return sortNewestFirst(INITIAL_CAMERA_REQUESTS);
  }

  saveCameraRequest(request: CameraRequest, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    const list = this.getCameraRequests();
    const existingIndex = list.findIndex((r) => r.id === request.id);
    const isNew = existingIndex < 0;

    if (isNew) {
      list.unshift(request);
    } else {
      list[existingIndex] = {
        ...list[existingIndex],
        ...request,
        updatedAt: new Date().toISOString(),
      };
    }
    localStorage.setItem(STORAGE_KEYS.CAMERA_REQUESTS, JSON.stringify(list));

    this.addAuditLog(
      isNew ? 'create' : 'update',
      'camera' as any,
      request.id,
      byUser?.id || request.employeeId,
      byUser?.name || request.employeeName,
      `${isNew ? 'Tạo phiếu đăng ký xem camera' : 'Cập nhật phiếu xem camera'} - Mã ${request.id} (${request.employeeName})`
    );

    const year = new Date().getFullYear();
    const filePath = `camera-request/${year}/${request.id}.json`;
    this.syncFileToGitHub(filePath, JSON.stringify(request, null, 2), `Update camera request ${request.id}`);

    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'camera_request',
        data: request,
        githubToken: this.getGitHubConfig().token,
      }),
    }).catch(() => {});

    try {
      window.dispatchEvent(new Event('camera_requests_updated'));
    } catch {}
  }

  approveCameraRequestHR(
    requestId: string,
    approver: { id: string; name: string },
    comment?: string
  ): CameraRequest | null {
    if (!this.isClient()) return null;
    const list = this.getCameraRequests();
    const item = list.find((r) => r.id === requestId);
    if (!item) return null;

    const now = new Date().toISOString();
    if (!item.steps || item.steps.length === 0) {
      item.steps = [
        {
          stepIndex: 0,
          stepName: 'Trưởng phòng HCNS phê duyệt',
          roleRequired: 'hr',
          status: 'approved',
          approverId: approver.id,
          approverName: approver.name,
          comment: comment || 'Đã phê duyệt xem camera',
          actionAt: now,
        },
        {
          stepIndex: 1,
          stepName: 'Nhân viên IT mở camera cho xem',
          roleRequired: 'it',
          status: 'pending',
        },
      ];
    } else {
      item.steps[0] = {
        ...item.steps[0],
        status: 'approved',
        approverId: approver.id,
        approverName: approver.name,
        comment: comment || 'Đã phê duyệt xem camera',
        actionAt: now,
      };
      if (item.steps.length > 1) {
        item.steps[1] = {
          ...item.steps[1],
          status: 'pending',
        };
      }
    }

    item.status = 'pending_it';
    item.currentStepIndex = 1;
    item.updatedAt = now;

    this.saveCameraRequest(item, approver);
    this.addAuditLog(
      'update',
      'camera' as any,
      item.id,
      approver.id,
      approver.name,
      `Trưởng phòng HCNS ${approver.name} đã phê duyệt yêu cầu xem camera ${item.id}. Chuyển Bộ phận IT mở camera cho nhân viên xem.`
    );
    return item;
  }

  approveCameraRequestIT(
    requestId: string,
    approver: { id: string; name: string },
    comment?: string
  ): CameraRequest | null {
    if (!this.isClient()) return null;
    const list = this.getCameraRequests();
    const item = list.find((r) => r.id === requestId);
    if (!item) return null;

    const now = new Date().toISOString();
    if (!item.steps || item.steps.length < 2) {
      item.steps = [
        item.steps?.[0] || {
          stepIndex: 0,
          stepName: 'Trưởng phòng HCNS phê duyệt',
          roleRequired: 'hr',
          status: 'approved',
        },
        {
          stepIndex: 1,
          stepName: 'Nhân viên IT mở camera cho xem',
          roleRequired: 'it',
          status: 'approved',
          approverId: approver.id,
          approverName: approver.name,
          comment: comment || 'Đã mở camera cho nhân viên xem',
          actionAt: now,
        },
      ];
    } else {
      item.steps[1] = {
        ...item.steps[1],
        status: 'approved',
        approverId: approver.id,
        approverName: approver.name,
        comment: comment || 'Đã mở camera cho nhân viên xem',
        actionAt: now,
      };
    }

    item.status = 'approved';
    item.currentStepIndex = 2;
    item.updatedAt = now;

    this.saveCameraRequest(item, approver);
    this.addAuditLog(
      'update',
      'camera' as any,
      item.id,
      approver.id,
      approver.name,
      `Bộ phận IT (${approver.name}) đã mở camera cho nhân viên xem phiếu ${item.id}. Hoàn tất quy trình.`
    );
    return item;
  }

  rejectCameraRequest(
    requestId: string,
    approver: { id: string; name: string; role: string },
    reason?: string
  ): CameraRequest | null {
    if (!this.isClient()) return null;
    const list = this.getCameraRequests();
    const item = list.find((r) => r.id === requestId);
    if (!item) return null;

    const now = new Date().toISOString();
    const stepIdx = item.currentStepIndex >= 1 ? 1 : 0;
    item.status = 'rejected';
    item.rejectionReason = reason || 'Không chấp thuận yêu cầu xem dữ liệu camera';
    item.rejectedBy = approver;
    item.updatedAt = now;

    if (item.steps && item.steps[stepIdx]) {
      item.steps[stepIdx] = {
        ...item.steps[stepIdx],
        status: 'rejected',
        approverId: approver.id,
        approverName: approver.name,
        comment: reason,
        actionAt: now,
      };
    }

    this.saveCameraRequest(item, approver);
    return item;
  }

  deleteCameraRequest(id: string, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    const list = this.getCameraRequests().filter((r) => r.id !== id);
    localStorage.setItem(STORAGE_KEYS.CAMERA_REQUESTS, JSON.stringify(list));

    this.addAuditLog(
      'delete',
      'camera' as any,
      id,
      byUser?.id || 'user',
      byUser?.name || 'User',
      `Xóa phiếu xem camera ${id}`
    );

    try {
      window.dispatchEvent(new Event('camera_requests_updated'));
    } catch {}
  }

  // --- KIỂM THỰC 3 BƯỚC & LƯU MẪU THỨC ĂN (QĐ 1246/QĐ-BYT) ---
  getFoodInspectionStore(): FoodInspectionStore {
    const initial = createInitialFoodInspectionStore();
    if (!this.isClient()) return initial;
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.FOOD_INSPECTION_3STEP);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const store: FoodInspectionStore = {
            ...initial,
            ...parsed,
            settings: { ...initial.settings, ...(parsed.settings || {}) },
            STEP1_FRESH: stripSampleFoodInspectionRecords(parsed.STEP1_FRESH),
            STEP1_DRY: stripSampleFoodInspectionRecords(parsed.STEP1_DRY),
            STEP2_COOKING: stripSampleFoodInspectionRecords(parsed.STEP2_COOKING),
            STEP3_SERVING: stripSampleFoodInspectionRecords(parsed.STEP3_SERVING),
            STEP4_SAMPLE: stripSampleFoodInspectionRecords(parsed.STEP4_SAMPLE),
            cookingTemplates: stripSampleCookingTemplates(parsed.cookingTemplates),
            servingTemplates: stripSampleServingTemplates(parsed.servingTemplates),
            sampleFoodTemplates: stripSampleSampleFoodTemplates(parsed.sampleFoodTemplates),
          };
          if (
            (parsed.cookingTemplates && parsed.cookingTemplates.length !== store.cookingTemplates.length) ||
            (parsed.servingTemplates && parsed.servingTemplates.length !== store.servingTemplates.length) ||
            (parsed.sampleFoodTemplates && parsed.sampleFoodTemplates.length !== store.sampleFoodTemplates.length)
          ) {
            try {
              localStorage.setItem(STORAGE_KEYS.FOOD_INSPECTION_3STEP, JSON.stringify(store));
            } catch {}
          }
          return store;
        }
      }
    } catch {}
    try {
      localStorage.setItem(STORAGE_KEYS.FOOD_INSPECTION_3STEP, JSON.stringify(initial));
    } catch {}
    return initial;
  }

  saveFoodInspectionStore(storeData: FoodInspectionStore, byUser?: { id: string; name: string }): void {
    if (!this.isClient()) return;
    const payload: FoodInspectionStore = {
      ...storeData,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(STORAGE_KEYS.FOOD_INSPECTION_3STEP, JSON.stringify(payload));

    this.addAuditLog(
      'update',
      'food_inspection',
      'settings/food-inspection-3step.json',
      byUser?.id || '1139',
      byUser?.name || payload.settings.inspector || 'Kiểm thực',
      'Cập nhật dữ liệu Kiểm thực 3 bước & Lưu mẫu thức ăn'
    );

    this.syncFileToGitHub(
      'settings/food-inspection-3step.json',
      JSON.stringify(payload, null, 2),
      'Update Food Inspection 3-Step data'
    );

    fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'food_inspection_3step',
        data: payload,
        githubToken: this.getGitHubConfig().token,
      }),
    }).catch(() => {});

    try {
      window.dispatchEvent(new Event('food_inspection_updated'));
    } catch {}
  }

}

export const storage = new StorageService();
