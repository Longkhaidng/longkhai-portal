export type PCCCCategory =
  | 'binh_bot' // 1. Bình Bột (33 thiết bị)
  | 'binh_co2' // 2. Bình CO2 (45 thiết bị)
  | 'nut_chuong' // 3. Nút & Chuông (12 thiết bị)
  | 'tu_voi_vach' // 4. Tủ Vòi Vách (19 thiết bị)
  | 'tram_bom' // 5. Trạm Bơm (1 thiết bị)
  | 'tu_trung_tam'; // 6. Tủ Trung Tâm (1 thiết bị)

export interface PCCCCategoryInfo {
  id: PCCCCategory;
  index: number;
  name: string;
  badgeTitle: string;
  shortName: string;
  count: number;
  iconName: string; // 'FireExtinguisher' | 'Snowflake' | 'Bell' | 'Truck' | 'Cog' | 'Monitor'
  color: string;
}

export const PCCC_CATEGORIES: Record<PCCCCategory, PCCCCategoryInfo> = {
  binh_bot: {
    id: 'binh_bot',
    index: 1,
    name: 'Bình Bột',
    badgeTitle: 'Bình Bột Chữa Cháy',
    shortName: 'Bình Bột',
    count: 33,
    iconName: 'Flame',
    color: 'text-rose-600',
  },
  binh_co2: {
    id: 'binh_co2',
    index: 2,
    name: 'Bình CO2',
    badgeTitle: 'Bình Khí CO2',
    shortName: 'Bình CO2',
    count: 45,
    iconName: 'Snowflake',
    color: 'text-sky-600',
  },
  nut_chuong: {
    id: 'nut_chuong',
    index: 3,
    name: 'Báo Cháy',
    badgeTitle: 'Tổ Hợp Nút & Chuông Báo Cháy',
    shortName: 'Nút & Chuông',
    count: 12,
    iconName: 'Bell',
    color: 'text-amber-500',
  },
  tu_voi_vach: {
    id: 'tu_voi_vach',
    index: 4,
    name: 'Tủ Vách Tường',
    badgeTitle: 'Tủ Vòi Chữa Cháy Vách Tường',
    shortName: 'Tủ Vòi Vách',
    count: 19,
    iconName: 'Box',
    color: 'text-red-500',
  },
  tram_bom: {
    id: 'tram_bom',
    index: 5,
    name: 'Trạm Bơm',
    badgeTitle: 'Trạm Bơm PCCC Định Kỳ',
    shortName: 'Trạm Bơm',
    count: 1,
    iconName: 'Cog',
    color: 'text-slate-700',
  },
  tu_trung_tam: {
    id: 'tu_trung_tam',
    index: 6,
    name: 'Tủ Trung Tâm',
    badgeTitle: 'Tủ Điều Khiển Báo Cháy Trung Tâm',
    shortName: 'Tủ Trung Tâm',
    count: 1,
    iconName: 'Monitor',
    color: 'text-blue-700',
  },
};

export interface PCCCDevice {
  id: string; // e.g. 'HT-CO2-01', 'HT-BOT-01'
  name: string; // e.g. 'Bình chữa cháy CO2 MT3 số 01'
  category: PCCCCategory;
  location: string; // e.g. 'PXHT - Khu vực đóng kiện'
  specs: string; // Chuẩn kỹ thuật, e.g. '10 kg', '4.0 kg'
  inspectionExpiry: string; // e.g. '2026-12-20' or '20/12/2026'
  qrCode?: string;
  notes?: string;
  lastInspection?: {
    status: 'pass' | 'fail';
    date: string; // '2026-09-30 09:09:46'
    inspectorId: string;
    inspectorName: string;
    lossPercent?: number;
    notes?: string;
  };
}

// 1. Checklist Bình Bột
export interface BinhBotChecklist {
  standardWeight: number; // default 4.0 kg
  pressureGauge: 'normal' | 'low' | 'high'; // Xanh: Đủ áp | Đỏ: Tụt áp | Vàng: Quá áp
  nozzleHose: 'pass' | 'fail'; // ĐẠT | HỎNG (Không nứt vỡ, không biến dạng)
  safetyPinSeal: 'pass' | 'fail'; // ĐẠT | HỎNG (Còn nguyên niêm phong, chưa bị giật)
}

// 2. Checklist Bình CO2
export interface BinhCO2Checklist {
  standardGrossWeight: number; // Cả vỏ chuẩn, e.g. 10 kg
  actualWeight: number; // Cân thực tế
  gasLossPercent: number; // Tỷ lệ hao hụt (%)
  isLossAcceptable: boolean; // Quy chuẩn HSE <= 10%
  co2Nozzle: 'pass' | 'fail'; // Loa to chịu lạnh, không nứt vỡ
  safetyPinSeal: 'pass' | 'fail'; // Cụm mỏ vịt nguyên vẹn
}

// 3. Checklist Nút & Chuông
export interface NutChuongChecklist {
  subType: string; // 'Tổ hợp Chuông/Đèn/Nút'
  emergencyButton: 'pass' | 'fail'; // Kính/màng bảo vệ, nút ấn nhạy (Đạt / K.Đạt)
  bellSiren: 'pass' | 'fail'; // Âm lượng to rõ, không rè tiếng (Đạt / K.Đạt)
  locationLight: 'pass' | 'fail'; // Đèn LED đỏ sáng bình thường (Đạt / K.Đạt)
  resetSwitch: 'pass' | 'fail'; // Phục hồi trạng thái bình thường tốt (Đạt / K.Đạt)
}

// 4. Checklist Tủ Vòi Vách
export interface TuVoiVachChecklist {
  angleValve: 'pass' | 'fail'; // Có nước, van đóng mở trơn tru (Đạt / K.Đạt)
  hoseLeak: 'pass' | 'fail'; // Vải bạt không rách, không mục (Đạt / Rò rỉ)
  hoseCoupling: 'pass' | 'fail'; // Ron cao su kín, ngàm không móp (Đạt / Hỏng)
  nozzleAvailability: 'pass' | 'fail'; // Đầy đủ số lượng trong tủ (Đạt / Thiếu)
  nozzleCoupling: 'pass' | 'fail'; // Khớp nối lắp vừa khít cuộn vòi (Đạt / K.Đạt)
}

// 5. Checklist Trạm Bơm
export interface TramBomChecklist {
  electricalControl: 'pass' | 'fail'; // Đủ 3 pha, chế độ Auto sẵn sàng (Đạt / Lỗi)
  mainPump1: 'pass' | 'fail'; // Khởi động êm, không quá nhiệt (Đạt / Lỗi)
  mainPump2: 'pass' | 'fail'; // Khởi động êm, không quá nhiệt (Đạt / Lỗi)
  jockeyPump: 'pass' | 'fail'; // Tự ngắt khi đủ áp lực cài đặt (Đạt / Lỗi)
  pressureGauge: 'pass' | 'fail'; // Duy trì đủ áp lực (7 - 9 bar) (Đạt / Tụt áp)
  waterLevel: 'pass' | 'fail'; // Đầy bể (>90% dung tích) (Đạt / Cạn)
}

// 6. Checklist Tủ Trung Tâm
export interface TuTrungTamChecklist {
  // Trạng thái đèn báo & nguồn
  acPowerLight: 'pass' | 'fail'; // 1. Đèn nguồn AC (Xanh) (Đạt / Lỗi)
  zoneDisplayLight: 'pass' | 'fail'; // 2. Đèn hiển thị Zone (Đạt / Lỗi)
  alarmLight: 'pass' | 'fail'; // 3. Đèn báo cháy tổng (Đạt / Lỗi)
  faultLight: 'pass' | 'fail'; // 4. Đèn báo lỗi hệ thống (B.Thường / Báo Lỗi)
  // Công tắc vận hành & ắc quy
  batterySwitch: 'pass' | 'fail'; // 5. Công tắc bình điện (Đạt / Lỗi)
  alarmSwitch: 'pass' | 'fail'; // 6. Công tắc còi báo động (Đạt / Lỗi)
  testSwitch: 'pass' | 'fail'; // 7. Công tắc Test cháy (Đạt / Lỗi)
  backupBattery: 'pass' | 'fail'; // 8. Ắc quy dự phòng (24VDC) (Đạt / Yếu)
}

export type PCCCChecklistDetails =
  | { type: 'binh_bot'; data: BinhBotChecklist }
  | { type: 'binh_co2'; data: BinhCO2Checklist }
  | { type: 'nut_chuong'; data: NutChuongChecklist }
  | { type: 'tu_voi_vach'; data: TuVoiVachChecklist }
  | { type: 'tram_bom'; data: TramBomChecklist }
  | { type: 'tu_trung_tam'; data: TuTrungTamChecklist };

export interface PCCCInspection {
  id: string; // e.g. 'INSP-20261028-001'
  deviceId: string; // 'HT-CO2-01'
  deviceName: string; // 'Bình chữa cháy CO2 MT3 số 01'
  category: PCCCCategory;
  location: string;
  inspectorId: string;
  inspectorName: string;
  inspectedAt: string; // '2026-09-30 09:09:46'
  overallResult: 'pass' | 'fail'; // ĐẠT TIÊU CHUẨN | KHÔNG ĐẠT / HỎNG
  notes?: string; // Ghi Chú / Đề Xuất Khắc Phục
  checklist: PCCCChecklistDetails;
  createdAt: string;
}

/**
 * Chuẩn hóa và định dạng ngày tháng sang dd/MM/yyyy (ví dụ: 20/12/2026)
 */
export function formatPCCCDate(val: any): string {
  if (!val) return '20/12/2026';
  if (val instanceof Date) {
    if (isNaN(val.getTime())) return '20/12/2026';
    const day = String(val.getDate()).padStart(2, '0');
    const month = String(val.getMonth() + 1).padStart(2, '0');
    const year = val.getFullYear();
    return `${day}/${month}/${year}`;
  }
  const str = String(val).trim();
  if (!str) return '20/12/2026';

  // Format: dd/MM/yyyy hoặc d/M/yyyy (có thể dùng dấu / hoặc -)
  const dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (dmyMatch) {
    const day = String(dmyMatch[1]).padStart(2, '0');
    const month = String(dmyMatch[2]).padStart(2, '0');
    const year = dmyMatch[3];
    return `${day}/${month}/${year}`;
  }

  // Format: yyyy-MM-dd hoặc yyyy/MM/dd
  const ymdMatch = str.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (ymdMatch) {
    const year = ymdMatch[1];
    const month = String(ymdMatch[2]).padStart(2, '0');
    const day = String(ymdMatch[3]).padStart(2, '0');
    return `${day}/${month}/${year}`;
  }

  // Thử parse Date thông thường (ví dụ: "Sun Dec 20 2026 07:00:00 GMT+0700...", ISO...)
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    const day = String(parsed.getDate()).padStart(2, '0');
    const month = String(parsed.getMonth() + 1).padStart(2, '0');
    const year = parsed.getFullYear();
    return `${day}/${month}/${year}`;
  }
  return str;
}


/**
 * Suy luận và chuẩn hóa chủng loại thiết bị PCCC một cách chính xác dựa trên
 * thông tin Chủng loại, Tên thiết bị, Mã thiết bị hoặc Quy cách kỹ thuật.
 * Khắc phục triệt để lỗi tất cả thiết bị bị gán về 'binh_bot' khi tải Excel.
 */
export function inferPCCCCategory(
  catStr?: string,
  nameStr?: string,
  idStr?: string,
  specsStr?: string
): PCCCCategory {
  const norm = (s?: string) =>
    (s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9]/g, '');

  const c = norm(catStr);
  const n = norm(nameStr);
  const i = norm(idStr);
  const sp = norm(specsStr);
  const combined = `${c} ${n} ${i} ${sp}`;

  // 1. Nhận diện theo Mã thiết bị (ID) - Độ chính xác cao nhất
  if (i.includes('tutt') || i.includes('trungtam')) return 'tu_trung_tam';
  if (i.includes('trambom') || (i.includes('bom') && !i.includes('bot'))) return 'tram_bom';
  if (i.includes('co2') || i.includes('mt3') || i.includes('mt5')) return 'binh_co2';
  if (i.includes('mfz') || i.includes('bot')) return 'binh_bot';
  if (i.includes('tu') || i.includes('vach') || i.includes('voi')) return 'tu_voi_vach';
  if (i.includes('chuong') || i.includes('nut') || i.includes('ch') || i.includes('bc')) return 'nut_chuong';

  // 2. Nhận diện theo Tên thiết bị (Name)
  if (n.includes('trungtam') || n.includes('tutt')) return 'tu_trung_tam';
  if (n.includes('trambom') || n.includes('maybom') || n.includes('bomchuachay')) return 'tram_bom';
  if (n.includes('co2') || n.includes('mt3') || n.includes('mt5') || n.includes('khico2')) return 'binh_co2';
  if (n.includes('vach') || n.includes('cuonvoi') || n.includes('langphun') || n.includes('tuvoi') || n.includes('tuchuachay')) return 'tu_voi_vach';
  if (n.includes('chuong') || n.includes('nutnhan') || n.includes('tohopchuong') || n.includes('denbaochay') || n.includes('baochay')) return 'nut_chuong';
  if (n.includes('mfz') || n.includes('bot') || n.includes('abc')) return 'binh_bot';

  // 3. Nếu cột Chủng loại (catStr) có giá trị hợp lệ
  if (c) {
    if (c === 'binhco2' || c.includes('co2') || c.includes('khico2')) return 'binh_co2';
    if (c === 'binhbot' || c.includes('bot') || c.includes('mfz')) return 'binh_bot';
    if (c === 'tuvoivach' || c.includes('vach') || c.includes('tuvoi') || c.includes('tuvachtuong')) return 'tu_voi_vach';
    if (c === 'nutchuong' || c.includes('chuong') || c.includes('nut') || c.includes('baochay')) return 'nut_chuong';
    if (c === 'trambom' || c.includes('trambom') || (c.includes('bom') && !c.includes('bot'))) return 'tram_bom';
    if (c === 'tutrungtam' || c.includes('trungtam') || c.includes('tutt')) return 'tu_trung_tam';
  }

  // 4. Nhận diện theo chuỗi kết hợp
  if (combined.includes('trungtam') || combined.includes('tutt')) return 'tu_trung_tam';
  if (combined.includes('trambom') || combined.includes('maybom')) return 'tram_bom';
  if (combined.includes('co2') || combined.includes('mt3') || combined.includes('mt5')) return 'binh_co2';
  if (combined.includes('vach') || combined.includes('cuonvoi') || combined.includes('langphun') || combined.includes('tuvoi')) return 'tu_voi_vach';
  if (combined.includes('chuong') || combined.includes('nutnhan') || combined.includes('tohop')) return 'nut_chuong';
  if (combined.includes('mfz') || combined.includes('bot') || combined.includes('abc')) return 'binh_bot';
  if (combined.includes('tu')) return 'tu_voi_vach';

  return 'binh_bot';
}

/**
 * Trích xuất tên khu vực từ cột "Vị trí đặt" bằng cách lấy phần chữ đứng trước dấu gạch ngang ("-").
 * Nếu không có dấu gạch ngang, ưu tiên khớp tiền tố khu vực đã biết (ví dụ "VP Cạnh cửa..." -> "VP"),
 * hoặc giữ nguyên chuỗi vị trí làm một khu vực riêng.
 */
export function extractPCCCArea(location?: string, knownAreas?: string[]): string {
  const cleaned = (location || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Khác';

  const dashMatch = cleaned.match(/^(.+?)\s*[-–—]\s*/);
  if (dashMatch && dashMatch[1].trim()) {
    return dashMatch[1].trim();
  }

  if (knownAreas && knownAreas.length > 0) {
    const sorted = [...knownAreas]
      .filter((a) => a && a.trim())
      .sort((a, b) => b.length - a.length);
    const cleanedLower = cleaned.toLowerCase();
    for (const area of sorted) {
      const areaLower = area.trim().toLowerCase();
      if (cleanedLower === areaLower || cleanedLower.startsWith(`${areaLower} `)) {
        return area.trim();
      }
    }
  }

  return cleaned;
}

/**
 * Tạo danh sách tất cả khu vực từ danh sách thiết bị PCCC, gom nhóm không phân biệt hoa thường
 * và giữ tên hiển thị chuẩn hóa, sắp xếp theo bảng chữ cái tiếng Việt.
 */
export function buildPCCCAreaList(devices: PCCCDevice[]): { area: string; count: number }[] {
  const dashAreaMap = new Map<string, string>();
  for (const d of devices) {
    const cleaned = (d.location || '').replace(/\s+/g, ' ').trim();
    const dashMatch = cleaned.match(/^(.+?)\s*[-–—]\s*/);
    if (dashMatch && dashMatch[1].trim()) {
      const prefix = dashMatch[1].trim();
      const key = prefix.toLowerCase();
      if (!dashAreaMap.has(key)) {
        dashAreaMap.set(key, prefix);
      }
    }
  }

  const knownDashAreas = Array.from(dashAreaMap.values());
  const areaCountMap = new Map<string, { area: string; count: number }>();

  for (const d of devices) {
    const rawArea = extractPCCCArea(d.location, knownDashAreas);
    const key = rawArea.toLowerCase();
    const displayArea = dashAreaMap.get(key) || rawArea;
    const existing = areaCountMap.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      areaCountMap.set(key, { area: displayArea, count: 1 });
    }
  }

  return Array.from(areaCountMap.values()).sort((a, b) =>
    a.area.localeCompare(b.area, 'vi', { sensitivity: 'base' })
  );
}
