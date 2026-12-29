import { storage } from './storage';
import { SendEmailPayload, EmailConfig } from '@/types/email';
import { RepairProposal } from '@/types/repair';
import { StationeryProposal, GeneralProposal } from '@/types/proposal';
import { FoodRegistration } from '@/types/food-registration';
import { GatePass, getMaternitySubTypeLabel } from '@/types/gatePass';
import { isHRHead, isHROrITDepartment } from './permissions';
import { formatDate, formatDateTime } from './utils';

export function generateMailtoUrl(payload: SendEmailPayload, baseUrl: string): string {
  const typeTitle =
    payload.type === 'leave'
      ? 'ĐƠN XIN NGHỈ PHÉP'
      : payload.type === 'attendance'
      ? 'PHIẾU XÁC NHẬN CÔNG'
      : payload.type === 'gate_pass'
      ? 'PHIẾU RA - VÀO CỔNG'
      : payload.type === 'stationery'
      ? 'PHIẾU ĐỀ XUẤT VĂN PHÒNG PHẨM'
      : payload.type === 'general'
      ? 'PHIẾU ĐỀ XUẤT KHÁC'
      : payload.type === 'food_registration'
      ? 'PHIẾU ĐĂNG KÝ THỰC PHẨM'
      : 'PHIẾU ĐỀ XUẤT SỬA CHỮA';
  const subject = `[Long Khải Portal] Yêu cầu duyệt ${typeTitle}: ${payload.employeeName} (${payload.employeeId}) - Mã: ${payload.docId}`;

  const approveUrl = `${baseUrl}/?type=${payload.type}&id=${payload.docId}&action=approve`;
  const rejectUrl = `${baseUrl}/?type=${payload.type}&id=${payload.docId}&action=reject`;

  const detailsText = payload.details.items.map((i) => {
    if (typeof i.value === 'string' && i.value.includes('<table')) {
      const stripped = i.value
        .replace(/<thead[\s\S]*?<\/thead>/gi, '')
        .replace(/<tr[\s\S]*?>/gi, '\n  - ')
        .replace(/<td[\s\S]*?>/gi, ' ')
        .replace(/<\/?[^>]+(>|$)/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      return `• ${i.label}:\n${stripped}`;
    }
    return `• ${i.label}: ${i.value}`;
  }).join('\n');

  const body = `Kính gửi ${payload.managerName || 'Trưởng bộ phận'},

Nhân viên ${payload.employeeName} (Mã NV: ${payload.employeeId}) thuộc ${payload.department} vừa gửi yêu cầu: ${typeTitle} (Mã: ${payload.docId}).

CHI TIẾT YÊU CẦU:
${detailsText}

--------------------------------------------------
👉 BẤM VÀO ĐÂY ĐỂ ĐĂNG NHẬP VÀ PHÊ DUYỆT ĐƠN TẠI WEBSITE:
${approveUrl}

👉 BẤM VÀO ĐÂY ĐỂ ĐĂNG NHẬP VÀ TỪ CHỐI ĐƠN TẠI WEBSITE:
${rejectUrl}
--------------------------------------------------
* Quý Trưởng bộ phận vui lòng đăng nhập vào Cổng Thông Tin Long Khải để thực hiện phê duyệt / từ chối đơn.

Trân trọng,
Cổng Thông Tin Long Khải Portal
${baseUrl}`;

  return `mailto:${payload.toEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function renderAttachmentsEmailHtml(
  attachments?: {
    id?: string;
    name: string;
    size?: number;
    type?: string;
    data?: string;
    thumbnail?: string;
    url?: string;
  }[]
): string {
  if (!attachments || attachments.length === 0) return '';
  const imageAttachments = attachments.filter(
    (att) => att.type?.startsWith('image/') || att.data?.startsWith('data:image/') || att.thumbnail?.startsWith('data:image/')
  );
  const pdfAttachments = attachments.filter(
    (att) => att.type === 'application/pdf' || att.name?.toLowerCase().endsWith('.pdf')
  );

  if (imageAttachments.length === 0 && pdfAttachments.length === 0) return '';

  // Enforce both per-image limit (<= 45KB) and total cumulative base64 budget (<= 60KB)
  // so multi-photo emails never exceed Google Apps Script's htmlBody size limit.
  const MAX_SINGLE_IMG_LEN = 45000;
  const MAX_TOTAL_IMG_LEN = 60000;
  let remainingImgBudget = MAX_TOTAL_IMG_LEN;

  return `
    <!-- Attached Files Section -->
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #f8fafc; overflow: hidden;">
      <tr>
        <td style="padding: 14px 18px; border-bottom: 1px solid #e2e8f0; background-color: #f1f5f9;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td style="font-size: 13px; font-weight: 800; color: #1e293b; text-transform: uppercase; letter-spacing: 0.5px;">
                &#128206; HÌNH ẢNH &amp; TỆP ĐÍNH KÈM (${imageAttachments.length + pdfAttachments.length})
              </td>
              <td align="right" style="font-size: 11px; color: #d97706; font-weight: 600;">
                Tự động xóa sau 7 ngày
              </td>
            </tr>
          </table>
        </td>
      </tr>
      <tr>
        <td style="padding: 18px;">
          ${imageAttachments
            .map(
              (img, idx) => {
                const candidateSrc =
                  img.thumbnail && img.thumbnail.length <= MAX_SINGLE_IMG_LEN
                    ? img.thumbnail
                    : img.data && img.data.length <= MAX_SINGLE_IMG_LEN
                    ? img.data
                    : null;

                let previewSrc: string | null = null;
                if (candidateSrc && candidateSrc.length <= remainingImgBudget) {
                  previewSrc = candidateSrc;
                  remainingImgBudget -= candidateSrc.length;
                }

                return `
            <div style="margin-bottom: ${
              idx < imageAttachments.length - 1 || pdfAttachments.length > 0 ? '16px' : '0'
            }; background-color: #ffffff; padding: 12px; border: 1px solid #cbd5e1; border-radius: 10px; text-align: center;">
              <div style="font-size: 12px; font-weight: 700; color: #334155; margin-bottom: 10px; text-align: left;">
                &#128247; ${img.name} ${
                img.size
                  ? `<span style="font-weight: normal; color: #64748b; font-size: 11px;">(${(
                      img.size / 1024
                    ).toFixed(1)} KB)</span>`
                  : ''
              }
              </div>
              ${
                previewSrc
                  ? `<img src="${previewSrc}" alt="${img.name}" style="max-width: 100%; max-height: 420px; width: auto; height: auto; border-radius: 8px; border: 1px solid #e2e8f0; display: block; margin: 0 auto;" />`
                  : `<div style="font-size: 12px; color: #0284c7; background-color: #f0f9ff; border: 1px dashed #bae6fd; padding: 12px; border-radius: 8px; text-align: center;">
                      &#128247; <strong>Hình ảnh đính kèm độ phân giải cao</strong> &bull; Vui lòng truy cập Cổng Portal để mở xem chi tiết
                    </div>`
              }
            </div>
          `;
              }
            )
            .join('')}

          ${pdfAttachments
            .map(
              (pdf) => `
            <div style="padding: 12px 14px; background-color: #ffffff; border: 1px solid #cbd5e1; border-radius: 8px; margin-top: 10px; font-size: 12px; color: #1e293b;">
              &#128196; <strong>${pdf.name}</strong> ${
                pdf.size ? `<span style="color: #64748b; font-size: 11px;">(${(pdf.size / 1024).toFixed(1)} KB)</span>` : ''
              }
              <div style="font-size: 11px; color: #64748b; margin-top: 4px;">
                (Tệp tài liệu PDF &bull; Vui lòng mở xem trực tiếp trên Cổng Portal)
              </div>
            </div>
          `
            )
            .join('')}
        </td>
      </tr>
    </table>
  `;
}

export function generateApprovalEmailHtml(payload: SendEmailPayload, baseUrl: string): {
  subject: string;
  html: string;
  text: string;
  approveUrl: string;
  rejectUrl: string;
} {
  const typeTitle =
    payload.type === 'leave'
      ? 'ĐƠN XIN NGHỈ PHÉP'
      : payload.type === 'attendance'
      ? 'PHIẾU XÁC NHẬN CÔNG'
      : payload.type === 'gate_pass'
      ? 'PHIẾU RA - VÀO CỔNG'
      : payload.type === 'stationery'
      ? 'PHIẾU ĐỀ XUẤT VĂN PHÒNG PHẨM'
      : payload.type === 'general'
      ? 'PHIẾU ĐỀ XUẤT KHÁC'
      : payload.type === 'food_registration'
      ? 'PHIẾU ĐĂNG KÝ THỰC PHẨM'
      : 'PHIẾU ĐỀ XUẤT SỬA CHỮA';
  const subject = `[Long Khải Portal] Yêu cầu duyệt ${typeTitle}: ${payload.employeeName} (${payload.employeeId}) - Mã: ${payload.docId}`;

  const approveUrl = `${baseUrl}/?type=${payload.type}&id=${payload.docId}&action=approve`;
  const rejectUrl = `${baseUrl}/?type=${payload.type}&id=${payload.docId}&action=reject`;

  // Deduplicate items to avoid repeating employeeName and department
  const filteredItems = (payload.details?.items || []).filter((item) => {
    const l = (item.label || '').toLowerCase().trim();
    if (
      l === 'họ và tên nhân viên' ||
      l === 'họ và tên' ||
      l === 'nhân viên' ||
      l === 'nhân viên giải trình' ||
      l === 'nhân viên mất thẻ' ||
      l === 'nhân viên nghỉ phép' ||
      l === 'nhân viên ra cổng' ||
      l === 'mã số nhân viên' ||
      l === 'mã nv' ||
      l === 'mã nhân viên'
    ) {
      return false;
    }
    if (
      l === 'phòng ban' ||
      l === 'phòng ban / xưởng' ||
      l === 'phòng ban/xưởng' ||
      l === 'bộ phận' ||
      l === 'bộ phận / xưởng' ||
      l === 'bộ phận/xưởng'
    ) {
      return false;
    }
    if (l === 'đề xuất hướng khắc phục') {
      return false;
    }
    return true;
  });

  const attachmentsHtml = renderAttachmentsEmailHtml(payload.details?.attachments);

  // Table rows with alternating zebra background
  const allRows = [
    { label: 'Họ và tên nhân viên', value: `${payload.employeeName} (${payload.employeeId})`, isPrimary: true },
    { label: 'Phòng ban / Xưởng', value: payload.department, isPrimary: false },
    ...filteredItems.map((item) => ({ label: item.label, value: item.value, isPrimary: false })),
  ];

  const rowsHtml = allRows
    .map((item, idx) => {
      const isProposedSolution = item.label === 'Đề xuất hướng khắc phục';
      const displayVal = isProposedSolution
        ? `<span style="display: inline-block; background-color: #fef3c7; border: 1px solid #fde68a; color: #b45309; padding: 4px 10px; border-radius: 6px; font-weight: 700; font-size: 12px;">Chờ Trưởng bộ phận nhập khi duyệt trên website</span>`
        : (item.value || '-');

      return `
      <tr style="background-color: ${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
        <td style="padding: 11px 16px; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #475569; width: 36%; font-size: 13px; vertical-align: top;">
          ${item.label}
        </td>
        <td style="padding: 11px 16px; border-bottom: 1px solid #e2e8f0; color: ${item.isPrimary ? '#0284c7' : '#1e293b'}; font-weight: ${item.isPrimary ? '700' : '500'}; font-size: 13px;">
          ${displayVal}
        </td>
      </tr>
    `;
    })
    .join('');

  const html = `
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>${subject}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #334155; line-height: 1.6;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f1f5f9; width: 100%; margin: 0; padding: 24px 0;">
    <tr>
      <td align="center" style="padding: 12px;">
        <!--[if (gte mso 9)|(IE)]>
        <table width="600" align="center" cellpadding="0" cellspacing="0" border="0">
          <tr>
            <td>
        <![endif]-->
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 600px; width: 100%; background-color: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08);">
          
          <!-- Header -->
          <tr>
            <td style="background-color: #0f172a; padding: 26px 20px; text-align: center; color: #ffffff; border-bottom: 3px solid #10b981;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td align="center">
                    <img src="${baseUrl}/logo.png" alt="Long Khải Corporation Logo" width="56" height="56" style="display: block; margin: 0 auto 10px auto; width: 56px; height: 56px; border: 0;" />
                    <div style="font-size: 12px; font-weight: 800; letter-spacing: 1.2px; text-transform: uppercase; color: #94a3b8; margin-bottom: 6px;">
                      CN CÔNG TY CỔ PHẦN LONG KHẢI TẠI ĐÀ NẴNG
                    </div>
                    <h1 style="margin: 0; font-size: 20px; font-weight: 900; color: #ffffff; letter-spacing: 0.5px;">
                      YÊU CẦU PHÊ DUYỆT ${typeTitle}
                    </h1>
                    <div style="display: inline-block; margin-top: 10px; background-color: #1e293b; border: 1px solid #334155; padding: 4px 16px; border-radius: 14px; font-size: 12px; font-family: monospace; font-weight: 700; color: #38bdf8;">
                      MÃ HỒ SƠ: ${payload.docId}
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body Content -->
          <tr>
            <td style="padding: 26px 24px;">
              <p style="margin-top: 0; margin-bottom: 8px; font-size: 15px; color: #1e293b;">
                ${payload.managerName?.startsWith('(Anh/Chị):')
                  ? `Kính gửi (Anh/Chị): <strong>${payload.managerName.replace(/^\(Anh\/Chị\):\s*/i, '')}</strong>,`
                  : `Kính gửi <strong>${payload.managerName || 'Quý cấp Quản lý'}</strong>,`}
              </p>
              <p style="font-size: 14px; color: #475569; margin-top: 0; margin-bottom: 20px; line-height: 1.5;">
                Nhân viên <strong>${payload.employeeName}</strong> (Mã NV: <strong>${payload.employeeId}</strong>) thuộc <strong>${payload.department}</strong> vừa tạo yêu cầu cần được xem xét và phê duyệt:
              </p>

              <!-- Details Table -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse; font-size: 13px; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; margin-bottom: 24px;">
                <tbody>
                  ${rowsHtml}
                </tbody>
              </table>

              ${attachmentsHtml}

              <!-- Action Buttons Card -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; margin-bottom: 20px;">
                <tr>
                  <td style="padding: 22px 18px; text-align: center;">
                    <div style="font-size: 13px; font-weight: 800; color: #1e293b; letter-spacing: 0.5px; text-transform: uppercase; margin-bottom: 16px;">
                      BẤM NÚT ĐỂ DUYỆT HOẶC TỪ CHỐI TẠI WEBSITE:
                    </div>
                    
                    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 440px; margin: 0 auto;">
                      <tr>
                        <td align="center" style="padding: 6px;">
                          <!-- Approve Button -->
                          <a href="${approveUrl}" target="_blank" style="display: block; background-color: #059669; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-size: 13px; font-weight: 800; letter-spacing: 0.5px; text-align: center;">
                            &#10003; PHÊ DUYỆT ĐƠN
                          </a>
                        </td>
                        <td align="center" style="padding: 6px;">
                          <!-- Reject Button -->
                          <a href="${rejectUrl}" target="_blank" style="display: block; background-color: #e11d48; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-size: 13px; font-weight: 800; letter-spacing: 0.5px; text-align: center;">
                            &#10005; TỪ CHỐI ĐƠN
                          </a>
                        </td>
                      </tr>
                    </table>

                    <div style="font-size: 11px; color: #64748b; margin-top: 14px; font-style: italic;">
                      * Quý Trưởng bộ phận vui lòng đăng nhập vào Cổng Thông Tin Long Khải để xem chi tiết và thực hiện phê duyệt / từ chối đơn tại website.
                    </div>
                  </td>
                </tr>
              </table>


              <div style="text-align: center; font-size: 12px; color: #94a3b8;">
                Hoặc đăng nhập vào Cổng Thông Tin: <a href="${baseUrl}" style="color: #0284c7; text-decoration: underline;">${baseUrl}</a>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 16px 20px; text-align: center; font-size: 11px; color: #94a3b8;">
              Email này được gửi tự động từ Hệ thống Cổng Thông Tin Long Khải Portal. Vui lòng không trả lời trực tiếp email này.
            </td>
          </tr>

        </table>
        <!--[if (gte mso 9)|(IE)]>
            </td>
          </tr>
        </table>
        <![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>
  `;

  const plainText = `CN CÔNG TY CỔ PHẦN LONG KHẢI TẠI ĐÀ NẴNG
YÊU CẦU PHÊ DUYỆT ${typeTitle}
MÃ HỒ SƠ: ${payload.docId}

Kính gửi ${payload.managerName || 'Quý cấp Quản lý'},

Nhân viên ${payload.employeeName} (Mã NV: ${payload.employeeId}) thuộc ${payload.department} vừa tạo yêu cầu cần được xem xét và phê duyệt:

CHI TIẾT YÊU CẦU:
- Họ và tên nhân viên: ${payload.employeeName} (${payload.employeeId})
- Phòng ban / Xưởng: ${payload.department}
${filteredItems.map((i) => {
  if (typeof i.value === 'string' && i.value.includes('<table')) {
    const stripped = i.value
      .replace(/<thead[\s\S]*?<\/thead>/gi, '')
      .replace(/<tr[\s\S]*?>/gi, '\n  - ')
      .replace(/<td[\s\S]*?>/gi, ' ')
      .replace(/<\/?[^>]+(>|$)/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return `- ${i.label}:\n${stripped}`;
  }
  return `- ${i.label}: ${i.value || '-'}`;
}).join('\n')}

BẤM ĐƯỜNG LINK ĐỂ DUYỆT HOẶC TỪ CHỐI ĐƠN TẠI WEBSITE:
✓ PHÊ DUYỆT ĐƠN: ${approveUrl}
✕ TỪ CHỐI ĐƠN: ${rejectUrl}

* Quý Trưởng bộ phận vui lòng đăng nhập vào Cổng Thông Tin Long Khải để thực hiện phê duyệt / từ chối đơn tại website.
Hoặc đăng nhập vào Cổng Thông Tin: ${baseUrl}
Email này được gửi tự động từ Hệ thống Cổng Thông Tin Long Khải Portal. Vui lòng không trả lời trực tiếp email này.`;

  return { subject, html, text: plainText, approveUrl, rejectUrl };
}

export interface DispatchEmailResult {
  success: boolean;
  notConfigured?: boolean;
  message: string;
  approveUrl: string;
  rejectUrl: string;
  mailtoUrl: string;
  toEmail?: string;
}

/**
 * Resolve Department Head / Approver reliably for a repair proposal.
 * Always reads fresh users and departments from storage and avoids routing to the submitter.
 */
export function resolveRepairManager(
  submitter: {
    id: string;
    department?: string;
    departmentHeadId?: string;
    departmentHeadEmail?: string;
  },
  departmentName?: string
): { managerId?: string; managerName: string; managerEmail: string } {
  const freshUsers = storage.getUsers();
  const freshDepartments = storage.getDepartments();
  const submitterIdLower = (submitter.id || '').trim().toLowerCase();

  const freshSubmitter = freshUsers.find(
    (u) => u.id.trim().toLowerCase() === submitterIdLower
  );
  const userDept = (
    freshSubmitter?.department ||
    departmentName ||
    submitter.department ||
    'Chung'
  ).trim();
  const userDeptLower = userDept.toLowerCase();

  // Priority 1: Explicit departmentHeadId on fresh user (or passed submitter)
  const explicitHeadId = (
    freshSubmitter?.departmentHeadId ||
    submitter.departmentHeadId ||
    ''
  ).trim();
  let managerUser = explicitHeadId
    ? freshUsers.find((u) => u.id.trim().toLowerCase() === explicitHeadId.toLowerCase())
    : undefined;

  // Priority 2: Department's configured managerId
  if (!managerUser) {
    const dept = freshDepartments.find(
      (d) => d.name.trim().toLowerCase() === userDeptLower
    );
    if (dept?.managerId) {
      managerUser = freshUsers.find(
        (u) => u.id.trim().toLowerCase() === dept.managerId!.trim().toLowerCase()
      );
    }
  }

  // Priority 3: Same-department active manager (never the submitter himself)
  if (!managerUser) {
    managerUser = freshUsers.find(
      (u) =>
        u.role === 'manager' &&
        u.isActive !== false &&
        u.id.trim().toLowerCase() !== submitterIdLower &&
        (u.department || '').trim().toLowerCase() === userDeptLower
    );
  }

  // Priority 4: For HR / IT departments, default to HR Head (1867 - Trương Anh Như Quỳnh)
  if (!managerUser && isHROrITDepartment(userDept)) {
    managerUser = freshUsers.find((u) => u.id === '1867' || isHRHead(u));
  }

  // Resolve email (strictly trimmed & lowercased)
  const explicitEmail = (
    freshSubmitter?.departmentHeadEmail ||
    submitter.departmentHeadEmail ||
    ''
  )
    .trim()
    .toLowerCase();
  const userEmail = (managerUser?.email || '').trim().toLowerCase();

  let managerEmail = '';
  if (explicitEmail.includes('@')) {
    managerEmail = explicitEmail;
  } else if (userEmail.includes('@')) {
    managerEmail = userEmail;
  } else if (managerUser?.id === '1867' || isHROrITDepartment(userDept)) {
    managerEmail = 'quynh.truong@longkhai.com.vn';
  }

  const managerId =
    managerUser?.id ||
    (managerEmail === 'quynh.truong@longkhai.com.vn' ? '1867' : undefined);
  const managerName =
    managerUser?.name ||
    (managerEmail === 'quynh.truong@longkhai.com.vn'
      ? 'Trương Anh Như Quỳnh'
      : 'Trưởng bộ phận');

  return { managerId, managerName, managerEmail };
}

/**
 * Dispatch email via Next.js API route /api/send-email
 */
export async function dispatchApprovalEmail(payload: SendEmailPayload): Promise<DispatchEmailResult> {
  const config = storage.getEmailConfig();
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const baseUrl = config.portalBaseUrl || origin || 'https://longkhai-portal.vercel.app';
  const cleanToEmail = (payload.toEmail || '').trim().toLowerCase();
  const normalizedPayload: SendEmailPayload = {
    ...payload,
    toEmail: cleanToEmail,
  };

  const { subject, html, text, approveUrl, rejectUrl } = generateApprovalEmailHtml(normalizedPayload, baseUrl);
  const mailtoUrl = generateMailtoUrl(normalizedPayload, baseUrl);

  if (!cleanToEmail || !cleanToEmail.includes('@')) {
    return {
      success: false,
      notConfigured: false,
      message: 'Thiếu hoặc sai định dạng địa chỉ email người nhận.',
      approveUrl,
      rejectUrl,
      mailtoUrl,
      toEmail: cleanToEmail,
    };
  }

  try {
    const res = await fetch('/api/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        toEmail: cleanToEmail,
        subject,
        html,
        text,
        type: normalizedPayload.type,
        docId: normalizedPayload.docId,
        employeeName: normalizedPayload.employeeName,
        emailConfig: config,
      }),
    });

    let data: any = null;
    try {
      data = await res.json();
    } catch {
      return {
        success: false,
        notConfigured: false,
        message: `Máy chủ gửi email trả về phản hồi không hợp lệ (HTTP ${res.status}).`,
        approveUrl,
        rejectUrl,
        mailtoUrl,
        toEmail: cleanToEmail,
      };
    }

    const ok = res.ok && data?.success === true;
    return {
      success: ok,
      notConfigured: data?.notConfigured,
      message: data?.message || (ok ? 'Đã gửi email thành công' : `Không thể gửi email (HTTP ${res.status})`),
      approveUrl,
      rejectUrl,
      mailtoUrl,
      toEmail: cleanToEmail,
    };
  } catch (err: any) {
    console.error('Lỗi dispatch email:', err);
    return {
      success: false,
      notConfigured: false,
      message: err.message || 'Không thể kết nối đến máy chủ gửi email',
      approveUrl,
      rejectUrl,
      mailtoUrl,
      toEmail: cleanToEmail,
    };
  }
}

export interface DispatchCBPayload {
  type: 'attendance' | 'gate_pass';
  docId: string;
  employeeId: string;
  employeeName: string;
  department: string;
  title: string;
  summary: string;
  details: { label: string; value: string }[];
  itApproverName?: string;
}

/**
 * Dispatch completion notification email to C&B department
 */
export async function dispatchCBNotificationEmail(payload: DispatchCBPayload): Promise<{ success: boolean; count: number }> {
  const config = storage.getEmailConfig();
  const allUsers = storage.getUsers();

  // Find C&B / HR staff members
  const cbUsers = allUsers.filter(
    (u) =>
      u.role === 'cb' ||
      u.role === 'hr' ||
      (u.position && /c&b|tiền lương|chấm công|hành chính nhân sự/i.test(u.position)) ||
      (u.department && /nhân sự/i.test(u.department))
  );

  const targetEmails = Array.from(
    new Set(
      cbUsers
        .map((u) => (u.email || '').trim().toLowerCase())
        .filter((em) => em.includes('@'))
    )
  );

  // Fallback if no specific emails set
  if (targetEmails.length === 0) {
    targetEmails.push('tuyet.vo@longkhai.com.vn');
  }

  const subject = `[Long Khải Portal] Thông báo C&B: Hoàn tất phê duyệt ${payload.title} - ${payload.employeeName} (${payload.employeeId}) - Vui lòng cập nhật dữ liệu chấm công`;

  const rowsHtml = payload.details
    .map(
      (item) => `
      <tr>
        <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #475569; width: 35%; background-color: #f8fafc;">
          ${item.label}
        </td>
        <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; color: #1e293b; font-weight: 500;">
          ${item.value}
        </td>
      </tr>
    `
    )
    .join('');

  const html = `
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <title>${subject}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #334155; line-height: 1.6;">
  <div style="max-width: 600px; margin: 30px auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08); border: 1px solid #e2e8f0;">
    <div style="background: linear-gradient(135deg, #065f46 0%, #047857 100%); padding: 26px 20px; text-align: center; color: #ffffff;">
      <div style="font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; color: #a7f3d0; margin-bottom: 6px;">
        CN CÔNG TY CỔ PHẦN LONG KHẢI TẠI ĐÀ NẴNG
      </div>
      <h1 style="margin: 0; font-size: 20px; font-weight: 900; color: #ffffff;">
        THÔNG BÁO BỘ PHẬN C&B / TIỀN LƯƠNG & CHẤM CÔNG
      </h1>
      <div style="display: inline-block; margin-top: 10px; background-color: rgba(255, 255, 255, 0.2); border: 1px solid rgba(255, 255, 255, 0.3); padding: 4px 14px; border-radius: 16px; font-size: 12px; font-family: monospace; font-weight: bold;">
        MÃ HỒ SƠ: ${payload.docId}
      </div>
    </div>

    <div style="padding: 24px;">
      <p style="margin-top: 0; font-size: 14px; color: #1e293b;">
        Kính gửi <strong>Bộ phận C&B / Quản lý Tiền lương & Chấm công</strong>,
      </p>
      <div style="background-color: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 12px; padding: 14px; margin-bottom: 18px; color: #065f46; font-size: 13px;">
        <b>✓ Đơn đã được phê duyệt và hoàn tất xử lý IT:</b>
        <p style="margin: 6px 0 0 0;">
          Nhân viên CNTT (${payload.itApproverName || 'Bảo trợ IT'}) đã xác nhận hoàn thành hồ sơ <b>${payload.title}</b> của nhân viên <b>${payload.employeeName}</b>. Kính đề nghị Bộ phận C&B kiểm tra và cập nhật dữ liệu chấm công / giải trình công tương ứng.
        </p>
      </div>

      <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 20px; border-radius: 8px; overflow: hidden; border: 1px solid #e2e8f0;">
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>

      <div style="text-align: center; margin-top: 24px; padding-top: 18px; border-top: 1px dashed #cbd5e1; font-size: 12px; color: #64748b;">
        Hệ thống Quản trị & Điều hành Nội bộ Long Khải Portal &bull; Tự động thông báo
      </div>
    </div>
  </div>
</body>
</html>
`;

  let successCount = 0;
  for (const toEmail of targetEmails) {
    try {
      await fetch('/api/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          toEmail,
          subject,
          html,
          type: payload.type,
          docId: payload.docId,
          employeeName: payload.employeeName,
          emailConfig: config,
        }),
      });
      successCount++;
    } catch (e) {
      console.error('Lỗi gửi email C&B:', e);
    }
  }

  return { success: successCount > 0, count: successCount };
}

/**
 * Dispatch notification email to Head of Maintenance (Cơ điện & Bảo trì)
 * when Department Head has approved the repair proposal.
 */
export async function dispatchMaintenanceNotificationEmail(
  proposal: RepairProposal
): Promise<{ success: boolean; toEmail: string }> {
  const config = {
    ...storage.getEmailConfig(),
    googleScriptUrl: proposal.emailRelayUrl || proposal.emailConfig?.googleScriptUrl || storage.getEmailConfig().googleScriptUrl,
  };
  const allUsers = storage.getUsers();
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const baseUrl = config.portalBaseUrl || origin || 'https://longkhai-portal.vercel.app';

  // Find Maintenance Manager (Trưởng phòng Cơ điện / Cơ điện & Bảo trì)
  const maintenanceManager =
    allUsers.find(
      (u) =>
        (u.position && /trưởng phòng cơ điện|truong phong co dien/i.test(u.position)) ||
        (u.department && /cơ điện|co dien|bảo trì/i.test(u.department) && (u.role === 'manager' || u.role === 'admin'))
    ) || allUsers.find((u) => u.id === '2409');

  const toEmail = maintenanceManager?.email || 'tai.trinh@longkhai.com.vn';
  const managerName = maintenanceManager?.name || 'Trưởng phòng Cơ điện (Trịnh Anh Tài)';

  const subject = `[Long Khải Portal] Yêu cầu sửa chữa thiết bị: Mã ${proposal.id} - ${proposal.location} (${proposal.department})`;

  const viewUrl = `${baseUrl}`;

  const html = `
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <title>${subject}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #334155; line-height: 1.6;">
  <div style="max-width: 600px; margin: 30px auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08); border: 1px solid #e2e8f0;">
    <div style="background: linear-gradient(135deg, #d97706 0%, #b45309 100%); padding: 26px 20px; text-align: center; color: #ffffff;">
      <h1 style="margin: 0; font-size: 18px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px;">
        YÊU CẦU SỬA CHỮA THIẾT BỊ
      </h1>
      <p style="margin: 6px 0 0 0; font-size: 12px; opacity: 0.95;">
        Mã phiếu: <b>${proposal.id}</b> &bull; Đã được Trưởng bộ phận phê duyệt
      </p>
    </div>

    <div style="padding: 24px;">
      <p style="font-size: 14px; margin-top: 0;">
        Kính gửi <b>${managerName}</b>,
      </p>
      <p style="font-size: 13px; color: #475569;">
        Đề xuất sửa chữa từ nhân viên <b>${proposal.employeeName}</b> (${proposal.employeeId}) thuộc <b>${proposal.department}</b> đã được Trưởng bộ phận <b>${proposal.managerName || 'phê duyệt'}</b> vào lúc <b>${formatDateTime(proposal.managerApprovedAt)}</b>.
      </p>

      <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin: 18px 0; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
        <tbody>
          <tr style="background-color: #f8fafc;">
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #475569; width: 38%;">Mã phiếu</td>
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: bold; color: #d97706; font-family: monospace;">${proposal.id}</td>
          </tr>
          <tr>
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #475569;">Người đề xuất</td>
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: bold; color: #0284c7;">${proposal.employeeName} (${proposal.employeeId})</td>
          </tr>
          <tr style="background-color: #f8fafc;">
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #475569;">Tổ / Bộ phận</td>
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0;">${proposal.department}</td>
          </tr>
          <tr>
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #475569;">Khu vực thiết bị hỏng</td>
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #e11d48;">${proposal.location}</td>
          </tr>
          <tr style="background-color: #f8fafc;">
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #475569;">Tình trạng sự việc</td>
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; color: #1e293b; white-space: pre-line;">${proposal.issueDescription}</td>
          </tr>
          ${proposal.managerComment ? `
          <tr style="background-color: #fef3c7;">
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: 700; color: #92400e;">Ý kiến / Ghi chú của Trưởng BP</td>
            <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #92400e; white-space: pre-line;">${proposal.managerComment}</td>
          </tr>
          ` : ''}
          <tr>
            <td style="padding: 10px 14px; font-weight: 600; color: #475569;">Thời gian gửi</td>
            <td style="padding: 10px 14px; color: #64748b;">${formatDateTime(proposal.createdAt)}</td>
          </tr>
        </tbody>
      </table>

      ${renderAttachmentsEmailHtml(proposal.attachments)}

      <div style="text-align: center; margin: 26px 0 10px 0;">
        <a href="${viewUrl}" style="display: inline-block; background-color: #d97706; color: #ffffff; text-decoration: none; padding: 12px 28px; font-size: 13px; font-weight: 700; border-radius: 12px; box-shadow: 0 4px 12px rgba(217, 119, 6, 0.3);">
          TIẾP NHẬN & CẬP NHẬT KẾT QUẢ SỬA CHỮA
        </a>
      </div>

      <div style="text-align: center; margin-top: 24px; padding-top: 18px; border-top: 1px dashed #cbd5e1; font-size: 12px; color: #64748b;">
        Hệ thống Quản trị & Điều hành Nội bộ Long Khải Portal &bull; Tự động thông báo
      </div>
    </div>
  </div>
</body>
</html>
`;

  try {
    await fetch('/api/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        toEmail,
        subject,
        html,
        type: 'repair',
        docId: proposal.id,
        employeeName: proposal.employeeName,
        emailConfig: config,
      }),
    });
    return { success: true, toEmail };
  } catch (err: any) {
    console.warn('Lỗi dispatchMaintenanceNotificationEmail:', err);
    return { success: false, toEmail };
  }
}


/**
 * Dispatch informational notification email to Ban Giám Đốc (BOD)
 * when Department Head has approved the repair proposal.
 * NOTE: This email contains NO approve or reject buttons!
 */
export async function dispatchBODNotificationEmail(
  proposal: RepairProposal
): Promise<{ success: boolean; count: number }> {
  const config = {
    ...storage.getEmailConfig(),
    googleScriptUrl: proposal.emailRelayUrl || proposal.emailConfig?.googleScriptUrl || storage.getEmailConfig().googleScriptUrl,
  };
  const allUsers = storage.getUsers();
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const baseUrl = config.portalBaseUrl || origin || 'https://longkhai-portal.vercel.app';

  // Find Production Director (Giám đốc sản xuất - Phạm Đình Tú)
  const productionDirector = allUsers.find(
    (u) =>
      u.id === 'BOD' ||
      (u.position && /giám đốc sản xuất|giam doc san xuat/i.test(u.position)) ||
      (u.name && /phạm đình tú|pham dinh tu/i.test(u.name))
  );
  const productionDirectorEmail = productionDirector?.email || 'tu.pham@vitex.com.vn';

  // Default BOD emails according to company governance
  const defaultBODEmails = [
    productionDirectorEmail,
    'tu.pham@vitex.com.vn',
    'tu.pham@longkhai.com.vn',
    'buithuanh@vitex.com.vn',
  ];

  const targetEmails = Array.from(
    new Set([
      ...defaultBODEmails,
      ...(config.bodEmails || []),
    ])
  );

  const subject = `[THÔNG BÁO TIẾN ĐỘ] Đề xuất sửa chữa đã được Trưởng BP duyệt: Mã ${proposal.id} - ${proposal.location} (${proposal.department})`;

  const html = `
<!DOCTYPE html>
<html lang="vi">
<head><meta charset="utf-8"><title>${subject}</title></head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #334155; line-height: 1.6;">
  <div style="max-width: 600px; margin: 30px auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08); border: 1px solid #e2e8f0;">
    <div style="background: linear-gradient(135deg, #1e3a8a 0%, #0f172a 100%); padding: 26px 20px; text-align: center; color: #ffffff; border-bottom: 3px solid #38bdf8;">
      <h1 style="margin: 0; font-size: 18px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px;">BÁO CÁO TIẾN ĐỘ SỬA CHỮA THIẾT BỊ</h1>
      <p style="margin: 6px 0 0 0; font-size: 12px; opacity: 0.9;">Kính gửi Ban Giám Đốc (Báo cáo thông tin &bull; Không cần phê duyệt)</p>
    </div>
    <div style="padding: 24px;">
      <p style="font-size: 14px; margin-top: 0; color: #1e293b;">Kính gửi <b>Ban Giám Đốc Công Ty Long Khải</b>,</p>
      <p style="font-size: 13px; color: #475569;">
        Phiếu đề xuất sửa chữa thiết bị <b>${proposal.id}</b> từ nhân viên <b>${proposal.employeeName}</b> (${proposal.employeeId}) thuộc <b>${proposal.department}</b> đã được Trưởng bộ phận <b>${proposal.managerName || 'phê duyệt'}</b> chấp thuận và chuyển giao cho Bộ phận Cơ điện xử lý.
      </p>

      <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin: 18px 0; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
        <tbody>
          <tr style="background-color: #f8fafc;"><td style="padding: 10px 14px; font-weight: 600; width: 38%; border-bottom: 1px solid #e2e8f0;">Mã phiếu</td><td style="padding: 10px 14px; font-weight: bold; color: #d97706; font-family: monospace; border-bottom: 1px solid #e2e8f0;">${proposal.id}</td></tr>
          <tr><td style="padding: 10px 14px; font-weight: 600; border-bottom: 1px solid #e2e8f0;">Người đề xuất</td><td style="padding: 10px 14px; font-weight: bold; color: #0284c7; border-bottom: 1px solid #e2e8f0;">${proposal.employeeName} (${proposal.employeeId})</td></tr>
          <tr style="background-color: #f8fafc;"><td style="padding: 10px 14px; font-weight: 600; border-bottom: 1px solid #e2e8f0;">Tổ / Bộ phận</td><td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0;">${proposal.department}</td></tr>
          <tr><td style="padding: 10px 14px; font-weight: 600; border-bottom: 1px solid #e2e8f0;">Khu vực thiết bị hỏng</td><td style="padding: 10px 14px; font-weight: 600; color: #e11d48; border-bottom: 1px solid #e2e8f0;">${proposal.location}</td></tr>
          <tr style="background-color: #f8fafc;"><td style="padding: 10px 14px; font-weight: 600; border-bottom: 1px solid #e2e8f0;">Tình trạng sự việc</td><td style="padding: 10px 14px; white-space: pre-line; border-bottom: 1px solid #e2e8f0;">${proposal.issueDescription}</td></tr>
          ${proposal.managerComment ? `<tr style="background-color: #fef3c7;"><td style="padding: 10px 14px; font-weight: 700; color: #92400e; border-bottom: 1px solid #e2e8f0;">Ý kiến / Ghi chú của Trưởng BP</td><td style="padding: 10px 14px; font-weight: 600; color: #92400e; white-space: pre-line; border-bottom: 1px solid #e2e8f0;">${proposal.managerComment}</td></tr>` : ''}
          <tr><td style="padding: 10px 14px; font-weight: 600; border-bottom: 1px solid #e2e8f0;">Trưởng bộ phận phê duyệt</td><td style="padding: 10px 14px; color: #059669; font-weight: 600; border-bottom: 1px solid #e2e8f0;">${proposal.managerName || 'Trưởng bộ phận'} (${formatDateTime(proposal.managerApprovedAt || new Date().toISOString())})</td></tr>
          <tr style="background-color: #f8fafc;"><td style="padding: 10px 14px; font-weight: 600;">Bộ phận tiếp nhận sửa chữa</td><td style="padding: 10px 14px; color: #0284c7; font-weight: 600;">Phòng Cơ Điện (Trịnh Anh Tài - tai.trinh@longkhai.com.vn)</td></tr>
        </tbody>
      </table>

      ${renderAttachmentsEmailHtml(proposal.attachments)}

      <!-- Note for BOD: NO action buttons needed -->
      <div style="background-color: #f0fdf4; border: 1.5px solid #86efac; border-radius: 10px; padding: 12px 16px; margin: 20px 0; font-size: 12px; color: #166534; text-align: center;">
        ℹ️ <b>Báo cáo nắm tình hình:</b> Email này được gửi tự động để Quý Ban Giám Đốc theo dõi tiến độ sản xuất. <b>Không yêu cầu thao tác phê duyệt trên email này.</b>
      </div>

      <div style="text-align: center; margin: 20px 0 10px 0;">
        <a href="${baseUrl}" style="display: inline-block; background-color: #1e3a8a; color: #ffffff; text-decoration: none; padding: 11px 24px; font-size: 12.5px; font-weight: 700; border-radius: 10px; box-shadow: 0 2px 8px rgba(30, 58, 138, 0.25);">
          XEM TRÊN CỔNG THÔNG TIN LONG KHẢI
        </a>
      </div>

      <div style="text-align: center; margin-top: 24px; padding-top: 18px; border-top: 1px dashed #cbd5e1; font-size: 11.5px; color: #64748b;">
        Hệ thống Quản trị & Điều hành Nội bộ Long Khải Portal &bull; Tự động thông báo Ban Giám Đốc
      </div>
    </div>
  </div>
</body>
</html>
`;

  const results = await Promise.allSettled(
    targetEmails.map((toEmail) =>
      fetch('/api/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          toEmail,
          subject,
          html,
          type: 'repair',
          docId: proposal.id,
          employeeName: proposal.employeeName,
          emailConfig: config,
        }),
      })
    )
  );

  const sentCount = results.filter((r) => r.status === 'fulfilled').length;
  return { success: sentCount > 0, count: sentCount };
}

/**
 * Dispatch Stationery Proposal Approval Email
 * Step 'hr': to Chuyên viên HCNS (1139 - Võ Thị Tuyết)
 * Step 'manager': to Trưởng phòng HCNS (1867 - Trương Anh Như Quỳnh)
 */
export async function dispatchStationeryApprovalEmail(
  proposal: StationeryProposal,
  targetStep: 'hr' | 'manager'
): Promise<DispatchEmailResult> {
  const config = {
    ...storage.getEmailConfig(),
    googleScriptUrl: proposal.emailRelayUrl || proposal.emailConfig?.googleScriptUrl || storage.getEmailConfig().googleScriptUrl,
  };
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const baseUrl = config.portalBaseUrl || origin || 'https://longkhai-portal.vercel.app';

  const toEmail = targetStep === 'hr' ? 'tuyet.vo@longkhai.com.vn' : 'quynh.truong@longkhai.com.vn';
  const managerName = targetStep === 'hr' ? 'Chị Võ Thị Tuyết (HCNS)' : '(Anh/Chị): Trương Anh Như Quỳnh (Trưởng phòng HCNS)';

  // Lấy số lượng nhân viên hiện tại tại nhà máy (từ danh sách nhân sự thực tế)
  const allUsers = storage.getUsers();
  const currentTotalEmployees = allUsers && allUsers.length > 1 ? allUsers.length : 265;

  // Bảng 2 cột: "Tên mặt hàng" và "Số lượng" đề xuất
  const itemsTableHtml = `
    <table cellpadding="0" cellspacing="0" border="0" style="width: 100%; border-collapse: collapse; font-size: 13px; border: 1px solid #cbd5e1; border-radius: 6px; overflow: hidden; margin-top: 2px;">
      <thead>
        <tr style="background-color: #f1f5f9; border-bottom: 2px solid #cbd5e1;">
          <th style="padding: 8px 12px; border: 1px solid #cbd5e1; font-weight: 700; color: #1e293b; text-align: left;">Tên mặt hàng</th>
          <th style="padding: 8px 12px; border: 1px solid #cbd5e1; font-weight: 700; color: #1e293b; text-align: center; width: 35%;">Số lượng</th>
        </tr>
      </thead>
      <tbody>
        ${proposal.items
          .map(
            (item, idx) => `
          <tr style="background-color: ${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
            <td style="padding: 8px 12px; border: 1px solid #e2e8f0; color: #1e293b; font-weight: 500;">
              ${item.itemId ? `<span style="color: #64748b; font-weight: 700; font-family: monospace;">[${item.itemId}]</span> ` : ''}${item.itemName}
            </td>
            <td style="padding: 8px 12px; border: 1px solid #e2e8f0; text-align: center; font-weight: 700; color: #0284c7;">
              ${item.quantity} ${item.unit || ''}
            </td>
          </tr>`
          )
          .join('')}
      </tbody>
    </table>
  `.trim();

  const payload: SendEmailPayload = {
    toEmail,
    managerName,
    type: 'stationery',
    docId: proposal.id,
    employeeId: proposal.employeeId,
    employeeName: proposal.employeeName,
    department: proposal.department,
    details: {
      title: 'Chi tiết đề xuất văn phòng phẩm',
      items: [
        { label: 'Danh mục mặt hàng đề xuất', value: itemsTableHtml },
        { label: 'Ghi chú đề xuất', value: proposal.notes || 'Không có ghi chú' },
        { label: 'Số lượng nhân viên hiện tại', value: `${currentTotalEmployees} người` },
        { label: 'Thời gian gửi', value: formatDateTime(proposal.createdAt) },
      ],
    },
  };

  return dispatchApprovalEmail(payload);
}

/**
 * Dispatch General Proposal Approval Email
 */
export async function dispatchGeneralApprovalEmail(
  proposal: GeneralProposal,
  targetStep: 'receiver' | 'manager'
): Promise<DispatchEmailResult> {
  const config = {
    ...storage.getEmailConfig(),
    googleScriptUrl: proposal.emailRelayUrl || proposal.emailConfig?.googleScriptUrl || storage.getEmailConfig().googleScriptUrl,
  };
  const toEmail = targetStep === 'receiver' ? (proposal.receiverUserEmail || 'it@longkhai.com.vn') : (proposal.managerEmail || 'it@longkhai.com.vn');
  const managerName = targetStep === 'receiver' ? (proposal.receiverUserName || proposal.receiverDepartment) : (proposal.managerName || 'Trưởng bộ phận');

  const payload: SendEmailPayload = {
    toEmail,
    managerName,
    type: 'general',
    docId: proposal.id,
    employeeId: proposal.employeeId,
    employeeName: proposal.employeeName,
    department: proposal.department,
    details: {
      title: 'Chi tiết phiếu đề xuất',
      items: [
        { label: 'Tổ / Bộ phận', value: proposal.department },
        { label: 'Bộ phận tiếp nhận', value: proposal.receiverDepartment },
        { label: 'Tiêu đề đề xuất', value: proposal.title },
        { label: 'Nội dung chi tiết', value: proposal.content },
        { label: 'Thời gian gửi', value: formatDateTime(proposal.createdAt) },
      ],
      attachments: proposal.attachments,
    },
  };

  return dispatchApprovalEmail(payload);
}

/**
 * Dispatch Food Registration Approval Email (Mang thai & Nước thuốc)
 * - Step 'dept': Gửi Trưởng bộ phận của nhân viên
 * - Step 'hr': Gửi Trưởng phòng HCNS (1867 - Trương Anh Như Quỳnh)
 */
export async function dispatchFoodRegistrationApprovalEmail(
  registration: FoodRegistration,
  targetStep: 'dept' | 'hr',
  approverOverride?: { email: string; name?: string }
): Promise<DispatchEmailResult> {
  const config = storage.getEmailConfig();
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const baseUrl = config.portalBaseUrl || origin || 'https://longkhai-portal.vercel.app';

  const allUsers = storage.getUsers();
  const employeeUser = allUsers.find(
    (u) => u.id.toLowerCase() === registration.employeeId.toLowerCase()
  );

  let toEmail = (approverOverride?.email || '').trim();
  let managerName = approverOverride?.name || '';

  if (targetStep === 'dept') {
    // 1. Cấp Trưởng bộ phận của nhân viên
    if (!toEmail) {
      toEmail = (employeeUser?.departmentHeadEmail || '').trim();
    }
    if (!toEmail && employeeUser?.departmentHeadId) {
      const head = allUsers.find(
        (u) => u.id.toLowerCase() === employeeUser.departmentHeadId!.toLowerCase()
      );
      if (head?.email) toEmail = head.email.trim();
      if (head?.name && !managerName) managerName = head.name;
    }
    if (!toEmail) {
      // Tìm quản lý cùng bộ phận
      const deptMgr = allUsers.find(
        (u) =>
          u.department &&
          registration.department &&
          (u.department.toLowerCase().trim() === registration.department.toLowerCase().trim() ||
            registration.department.toLowerCase().includes(u.department.toLowerCase()) ||
            u.department.toLowerCase().includes(registration.department.toLowerCase())) &&
          u.role === 'manager' &&
          u.email
      );
      if (deptMgr?.email) {
        toEmail = deptMgr.email.trim();
        if (!managerName) managerName = deptMgr.name;
      }
    }
    if (!toEmail) {
      // Fallback: Nếu không tìm thấy Trưởng bộ phận riêng, gửi đến Trưởng phòng HCNS
      const hrHead = allUsers.find((u) => u.id === '1867' || (isHRHead(u) && u.email));
      if (hrHead?.email) {
        toEmail = hrHead.email.trim();
        if (!managerName) managerName = hrHead.name || 'Trưởng bộ phận';
      }
    }
    if (!managerName) managerName = 'Trưởng bộ phận';
  } else {
    // 2. Cấp Trưởng phòng HCNS (1867 - Trương Anh Như Quỳnh)
    const hrHead = allUsers.find(
      (u) => u.id === '1867' || (isHRHead(u) && u.email)
    );
    if (!toEmail) {
      toEmail = (hrHead?.email || 'quynh.truong@longkhai.com.vn').trim().toLowerCase();
    }
    if (!managerName) {
      managerName = '(Anh/Chị): Trương Anh Như Quỳnh (Trưởng phòng HCNS)';
    }
  }

  const categoryLabel =
    registration.category === 'pregnant'
      ? 'Thực phẩm cho người mang thai'
      : registration.category === 'medicine_drink'
      ? 'Nước thuốc'
      : 'Thực phẩm chay';

  const isDirect = registration.steps?.length === 1 || isHROrITDepartment(registration.department);
  const stepName =
    targetStep === 'dept'
      ? 'Bước 1/2: Trưởng bộ phận phê duyệt'
      : isDirect
      ? 'Trưởng phòng HCNS phê duyệt trực tiếp & Cấp mã QR'
      : 'Bước 2/2: Trưởng phòng HCNS phê duyệt & Cấp mã QR';

  const formatDateVN = (dateStr?: string): string => {
    if (!dateStr) return '-';
    const parts = dateStr.slice(0, 10).split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return formatDate(dateStr);
  };

  const timeRangeText = registration.toDate
    ? `${registration.durationDays || 14} ngày (Từ ${formatDateVN(registration.entryDate)} đến ${formatDateVN(registration.toDate)})`
    : `Ngày ${formatDateVN(registration.entryDate)}`;

  const detailItems: { label: string; value: string }[] = [
    { label: 'Cấp phê duyệt', value: stepName },
    { label: 'Nhóm thực phẩm', value: categoryLabel },
    { label: 'Chi tiết món ăn / thực phẩm', value: registration.foodDetails || 'Theo quy định' },
  ];

  if (registration.medicineReason) {
    detailItems.push({ label: 'Lý do mang nước thuốc vào', value: registration.medicineReason });
  }

  detailItems.push({ label: 'Thời gian mang vào', value: timeRangeText });

  if (targetStep === 'hr') {
    const deptStep = registration.steps?.find((s) => s.stepName.includes('Trưởng bộ phận'));
    if (deptStep?.approverName) {
      detailItems.push({
        label: 'Trưởng bộ phận đã duyệt',
        value: `${deptStep.approverName}${deptStep.comment ? ` (Ghi chú: ${deptStep.comment})` : ''}`,
      });
    } else if (isDirect) {
      detailItems.push({
        label: 'Quy trình',
        value: 'Duyệt trực tiếp cấp Trưởng phòng HCNS (Nhân sự phòng HCNS / CNTT)',
      });
    }
  }

  const payload: SendEmailPayload = {
    toEmail,
    managerName,
    type: 'food_registration',
    docId: registration.id,
    employeeId: registration.employeeId,
    employeeName: registration.employeeName,
    department: registration.department,
    details: {
      title: 'Chi tiết phiếu đăng ký thực phẩm',
      items: detailItems,
    },
  };

  return dispatchApprovalEmail(payload);
}

/**
 * Dispatch informational notification email to C&B staff (2818 - Nguyễn Thị Kim Yến)
 * when Trưởng phòng HCNS approves a "CN - Thai sản/Con nhỏ" gate pass, so C&B can track attendance.
 */
export async function dispatchMaternityCBNotificationEmail(
  pass: GatePass
): Promise<{ success: boolean; toEmail: string }> {
  const config = storage.getEmailConfig();
  const allUsers = storage.getUsers();
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const baseUrl = config.portalBaseUrl || origin || 'https://longkhai-portal.vercel.app';

  const cbUser =
    allUsers.find((u) => u.id === '2818') ||
    allUsers.find((u) => u.role === 'cb' && u.email);
  const toEmail = (cbUser?.email || 'hr.01@longkhai.com.vn').trim();
  const cbName = cbUser?.name || 'Nguyễn Thị Kim Yến';

  const subTypeLabel = getMaternitySubTypeLabel(pass.maternitySubType);
  const fromDateFmt = pass.fromDate ? formatDate(pass.fromDate) : '-';
  const toDateFmt = pass.toDate ? formatDate(pass.toDate) : '-';
  const tlStep = pass.steps?.find((s) => s.roleRequired === 'team_leader' && s.status === 'approved');
  const mgrStep = pass.steps?.find((s) => s.roleRequired === 'manager' && s.status === 'approved');
  const hrStep = pass.steps?.find((s) => s.roleRequired === 'hr' && s.status === 'approved');

  const subject = `[Long Khải Portal] Thông báo C&B (2818) tính công - Phiếu Ra/Vào Cổng (Thai sản/Con nhỏ): ${pass.employeeName} (${pass.employeeId}) - Mã: ${pass.id}`;

  const rows: { label: string; value: string; highlight?: boolean }[] = [
    { label: 'Mã phiếu', value: pass.id, highlight: true },
    { label: 'Họ và tên & MSNV', value: `${pass.employeeName} (${pass.employeeId})`, highlight: true },
    { label: 'Phòng ban / Bộ phận', value: pass.department },
    { label: 'Ca làm việc', value: pass.shift || '-' },
    { label: 'Lý do ra - vào cổng', value: pass.purpose || 'CN - Thai sản/Con nhỏ' },
    { label: 'Hình thức', value: subTypeLabel, highlight: true },
    { label: 'Thời gian áp dụng', value: `Từ ngày ${fromDateFmt} đến ngày ${toDateFmt}`, highlight: true },
  ];

  if (tlStep) {
    rows.push({
      label: 'Tổ trưởng đã duyệt',
      value: `${tlStep.approverName || pass.teamLeaderApproverName || 'Tổ trưởng'}${tlStep.actionAt ? ` (${formatDateTime(tlStep.actionAt)})` : ''}`,
    });
  }
  if (mgrStep || pass.managerApproverName) {
    rows.push({
      label: 'Trưởng bộ phận đã duyệt',
      value: `${mgrStep?.approverName || pass.managerApproverName || 'Trưởng bộ phận'}${mgrStep?.actionAt || pass.managerApprovedAt ? ` (${formatDateTime(mgrStep?.actionAt || pass.managerApprovedAt || '')})` : ''}`,
    });
  }
  rows.push({
    label: 'Trưởng phòng HCNS phê duyệt',
    value: `${hrStep?.approverName || pass.hrApproverName || 'Trương Anh Như Quỳnh'}${hrStep?.actionAt || pass.hrApprovedAt ? ` (${formatDateTime(hrStep?.actionAt || pass.hrApprovedAt || '')})` : ''}`,
  });
  rows.push({
    label: 'Trạng thái',
    value: 'Đã duyệt & Cấp mã QR cho nhân viên',
  });

  const rowsHtml = rows
    .map(
      (item, idx) => `
      <tr style="background-color: ${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
        <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #475569; width: 38%; font-size: 13px;">
          ${item.label}
        </td>
        <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; color: ${item.highlight ? '#047857' : '#1e293b'}; font-weight: ${item.highlight ? '700' : '500'}; font-size: 13px;">
          ${item.value}
        </td>
      </tr>
    `
    )
    .join('');

  const html = `
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <title>${subject}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #334155; line-height: 1.6;">
  <div style="max-width: 600px; margin: 30px auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08); border: 1px solid #e2e8f0;">
    <div style="background: linear-gradient(135deg, #065f46 0%, #047857 100%); padding: 26px 20px; text-align: center; color: #ffffff;">
      <div style="font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; color: #a7f3d0; margin-bottom: 6px;">
        CN CÔNG TY CỔ PHẦN LONG KHẢI TẠI ĐÀ NẴNG
      </div>
      <h1 style="margin: 0; font-size: 19px; font-weight: 900; color: #ffffff;">
        THÔNG BÁO C&amp;B (2818) TÍNH CÔNG - THAI SẢN / CON NHỎ
      </h1>
      <div style="display: inline-block; margin-top: 10px; background-color: rgba(255, 255, 255, 0.2); border: 1px solid rgba(255, 255, 255, 0.3); padding: 4px 14px; border-radius: 16px; font-size: 12px; font-family: monospace; font-weight: bold;">
        MÃ PHIẾU: ${pass.id}
      </div>
    </div>

    <div style="padding: 24px;">
      <p style="margin-top: 0; font-size: 14px; color: #1e293b;">
        Kính gửi nhân viên C&amp;B <strong>${cbName} (2818)</strong>,
      </p>
      <div style="background-color: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 12px; padding: 14px; margin-bottom: 18px; color: #065f46; font-size: 13px;">
        <b>✓ Phiếu đăng ký Thai sản / Con nhỏ đã được Trưởng phòng HCNS phê duyệt &amp; cấp mã QR:</b>
        <p style="margin: 6px 0 0 0;">
          Kính gửi nhân viên C&amp;B (2818 - ${cbName}) nắm thông tin để cập nhật và tính công cho nhân viên <b>${pass.employeeName} (${pass.employeeId})</b>. (Email thông tin &bull; Không yêu cầu thao tác phê duyệt).
        </p>
      </div>

      <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 20px; border-radius: 8px; overflow: hidden; border: 1px solid #e2e8f0;">
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>

      <div style="text-align: center; margin: 20px 0 10px 0;">
        <a href="${baseUrl}" style="display: inline-block; background-color: #047857; color: #ffffff; text-decoration: none; padding: 11px 24px; font-size: 12.5px; font-weight: 700; border-radius: 10px;">
          XEM CHI TIẾT TRÊN CỔNG PORTAL
        </a>
      </div>

      <div style="text-align: center; margin-top: 24px; padding-top: 18px; border-top: 1px dashed #cbd5e1; font-size: 12px; color: #64748b;">
        Hệ thống Quản trị &amp; Điều hành Nội bộ Long Khải Portal &bull; Tự động thông báo C&amp;B
      </div>
    </div>
  </div>
</body>
</html>
  `;

  try {
    await fetch('/api/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        toEmail,
        subject,
        html,
        text: rows.map((r) => `- ${r.label}: ${r.value}`).join('\n'),
        type: 'gate_pass',
        docId: pass.id,
        employeeName: pass.employeeName,
        emailConfig: config,
      }),
    });
    return { success: true, toEmail };
  } catch (err) {
    console.warn('Lỗi dispatchMaternityCBNotificationEmail:', err);
    return { success: false, toEmail };
  }
}
