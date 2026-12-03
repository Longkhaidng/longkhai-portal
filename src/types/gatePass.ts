import { ApprovalStep } from './leave';

export type GatePassStatus =
  | 'pending' // Chờ quản lý duyệt
  | 'approved' // Quản lý đã duyệt, phiếu có hiệu lực
  | 'departed' // Bảo vệ đã xác nhận ra cổng
  | 'completed' // Đã về lại công ty (hoặc phiếu đi một chiều hoàn tất)
  | 'rejected' // Bị từ chối
  | 'expired'; // Quá hạn mà không sử dụng

export type GatePassTimeType = 'nghi_dau_gio' | 'nghi_giua_gio' | 'nghi_cuoi_gio';
export type GatePassReasonCategory = 'ca_nhan' | 'cong_ty' | 'khac';
export type MaternitySubType = 'di_tre' | 've_som';

export const MATERNITY_REASON = 'CN - Thai sản/Con nhỏ' as const;

export const PERSONAL_REASONS = [
  'CN - Đi trễ/Về sớm',
  'CN - Ra vào trong giờ làm việc',
  'CN - Ra vào trong giờ nghỉ trưa',
  'CN - Vào làm và Ra dưới 2 tiếng',
  'CN - Nghỉ 1/2 ngày - đầu/sau',
  'CN - Nghỉ bù - trong giờ làm việc',
  'CN - Nghỉ bù 1/2 ngày đầu/sau',
  'CN - Ra & vào lại trong giờ tăng ca (NT)',
  'CN - Trễ/sớm & ra vào tăng ca (CN)',
  MATERNITY_REASON,
] as const;

export const GATE_PASS_SHIFTS = [
  'Ca HC (08:00 - 16:30)',
  'Ca 1 (06:00 - 14:00)',
  'Ca 2 (14:00 - 22:00)',
  'Ca 3 (22:00 - 06:00)',
  'Ca khác',
] as const;

export const OTHER_GATE_PASS_SHIFTS = [
  'Ca HC_V : 07:00 – 15:30',
  'Ca HC_V1 : 06:30 – 15:00',
  'Ca HC_KT : 07:30 – 16:00',
  'Ca LH : 12:00 – 20:00',
  'Ca BK1 : 07:00 – 15:00',
  'Ca BK2 : 08:00 – 16:00',
  'Ca BK3 : 18:00 – 02:00',
  'Ca BK4 : 10:00 – 18:00',
  'Ca BK5 : 07:30 – 15:30',
] as const;

export interface GatePassAsset {
  id: string;
  name: string; // Tên thiết bị, mẫu hàng mang ra
  quantity: number;
  unit: string; // cái, bộ, kiện...
  serialNumber?: string;
  note?: string;
}

export interface GatePassScanLog {
  id: string;
  action: 'depart' | 'return';
  guardId?: string;
  guardName: string;
  timestamp: string;
  note?: string;
}

export interface GatePass {
  id: string; // GP000001
  employeeId: string;
  employeeName: string;
  department: string;
  purpose: string; // Lý do ra - vào cổng
  passType: 'business' | 'personal'; // Công tác hoặc Việc riêng
  timeType?: GatePassTimeType; // Nghỉ đầu giờ, nghỉ giữa giờ, nghỉ cuối giờ
  reasonCategory?: GatePassReasonCategory; // 'ca_nhan' | 'cong_ty' | 'khac'
  specificReason?: string; // Tên lý do cụ thể khi chọn Cá nhân
  customReason?: string; // Nội dung nhập khi chọn Lý do khác hoặc Công ty
  maternitySubType?: MaternitySubType; // 'di_tre' | 've_som' khi chọn CN - Thai sản/Con nhỏ
  fromDate?: string; // YYYY-MM-DD (Áp dụng cho CN - Thai sản/Con nhỏ)
  toDate?: string; // YYYY-MM-DD (Áp dụng cho CN - Thai sản/Con nhỏ)
  shift?: string; // Ca làm việc: Ca Hành chính (08:00 - 16:30), Ca 1, Ca 2...
  hasAssets: boolean;
  assets: GatePassAsset[];
  estimatedDepartureTime?: string; // ISO datetime (có khi nghỉ giữa giờ, nghỉ cuối giờ)
  estimatedReturnTime?: string; // ISO datetime (có khi nghỉ đầu giờ, nghỉ giữa giờ)
  actualDepartureTime?: string; // Giờ bảo vệ bấm xác nhận ra
  actualReturnTime?: string; // Giờ bảo vệ bấm xác nhận vào
  managerApproverId?: string;
  managerApproverName?: string;
  managerApprovedAt?: string;
  requireTeamLeader?: boolean;
  requireManager?: boolean;
  teamLeaderApproverId?: string;
  teamLeaderApproverName?: string;
  teamLeaderApprovedAt?: string;
  hrApproverId?: string;
  hrApproverName?: string;
  hrApprovedAt?: string;
  cbNotifiedAt?: string;
  cbNotifiedEmail?: string;
  maternityScanLogs?: GatePassScanLog[];
  currentStepIndex?: number;
  steps?: ApprovalStep[];
  securityDepartureGuardId?: string;
  securityReturnGuardId?: string;
  itConfirmedAt?: string;
  itConfirmedBy?: string;
  status: GatePassStatus;
  rejectionReason?: string;
  qrCodeData: string; // Chuỗi token xác thực mã QR
  createdAt: string;
  updatedAt: string;
}

export function isMaternityGatePass(pass?: Partial<GatePass> | null): boolean {
  if (!pass) return false;
  return (
    pass.specificReason === MATERNITY_REASON ||
    pass.purpose === MATERNITY_REASON ||
    Boolean(pass.maternitySubType)
  );
}

export function getMaternitySubTypeLabel(subType?: MaternitySubType): string {
  if (subType === 'di_tre') return 'Đi trễ';
  if (subType === 've_som') return 'Về sớm';
  return 'Đi trễ / Về sớm';
}

export function checkMaternityGatePassValidity(pass?: Partial<GatePass> | null): {
  isValid: boolean;
  isExpired: boolean;
  isNotStarted: boolean;
  message?: string;
} {
  if (!pass) {
    return { isValid: false, isExpired: false, isNotStarted: false, message: 'Không tìm thấy thông tin phiếu.' };
  }
  if (pass.status === 'pending') {
    return { isValid: false, isExpired: false, isNotStarted: false, message: 'Phiếu đang chờ Trưởng phòng HCNS phê duyệt.' };
  }
  if (pass.status === 'rejected' || pass.status === 'expired') {
    return { isValid: false, isExpired: pass.status === 'expired', isNotStarted: false, message: 'Phiếu đã bị từ chối hoặc hết hiệu lực.' };
  }

  let todayVN = '';
  try {
    todayVN = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    todayVN = new Date().toISOString().slice(0, 10);
  }

  const fromD = (pass.fromDate || '').slice(0, 10);
  const toD = (pass.toDate || '').slice(0, 10);

  if (fromD && todayVN < fromD) {
    return {
      isValid: false,
      isExpired: false,
      isNotStarted: true,
      message: `Phiếu chưa đến ngày áp dụng (Từ ngày ${fromD.split('-').reverse().join('/')}).`,
    };
  }
  if (toD && todayVN > toD) {
    return {
      isValid: false,
      isExpired: true,
      isNotStarted: false,
      message: `Phiếu đã hết thời hạn áp dụng (Đến hết ngày ${toD.split('-').reverse().join('/')}).`,
    };
  }
  return { isValid: true, isExpired: false, isNotStarted: false };
}
