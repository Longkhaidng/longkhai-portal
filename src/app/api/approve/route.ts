import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { resolveServerGitHubConfig } from '@/lib/server-github';
import { GitHubService } from '@/lib/github-api';

const BASE_DIR = path.join(process.cwd(), 'company-data');
const TMP_DIR = path.join('/tmp', 'company-data');
const DEFAULT_GOOGLE_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbwae17eQ6M6fj6SG3o_n3z8AdDCIdt4Ki_pqkjt4XkccWpMtb6OHSmjvvtyzPbU3_bOLQ/exec';

function ensureDir(dirPath: string) {
  try {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
  } catch {}
}

function findAndLoadDoc(type: 'leave' | 'gate_pass' | 'attendance' | 'repair' | 'stationery' | 'general' | 'food_registration', docId: string): { doc: any; relPath: string } | null {
  const cleanId = docId.toUpperCase();
  const subDir =
    type === 'leave'
      ? 'leave-request'
      : type === 'gate_pass'
      ? 'gate-pass'
      : type === 'attendance'
      ? 'attendance'
      : type === 'stationery'
      ? 'stationery-proposal'
      : type === 'general'
      ? 'general-proposal'
      : type === 'food_registration'
      ? 'food-registration'
      : 'repair-proposal';

  // Helper search in a root directory
  const searchInDir = (rootDir: string): { doc: any; relPath: string } | null => {
    const targetDir = path.join(rootDir, subDir);
    if (!fs.existsSync(targetDir)) return null;

    const findRecursive = (dir: string): { doc: any; relPath: string } | null => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          const res = findRecursive(full);
          if (res) return res;
        } else if (entry.isFile() && entry.name.endsWith('.json')) {
          if (entry.name.toUpperCase().includes(cleanId)) {
            try {
              const content = fs.readFileSync(full, 'utf-8');
              const parsed = JSON.parse(content);
              if (parsed.id?.toUpperCase() === cleanId) {
                const rel = path.relative(rootDir, full).replace(/\\/g, '/');
                return { doc: parsed, relPath: rel };
              }
            } catch {}
          }
        }
      }
      return null;
    };

    return findRecursive(targetDir);
  };

  // 1. Check /tmp first (has latest runtime updates)
  const tmpRes = searchInDir(TMP_DIR);
  if (tmpRes) return tmpRes;

  // 2. Check process.cwd()/company-data
  const baseRes = searchInDir(BASE_DIR);
  if (baseRes) return baseRes;

  return null;
}


async function sendBODNotificationEmailServer(doc: any, clientEmailConfig?: any) {
  try {
    let emailConfig: any = clientEmailConfig || null;
    const cfgPath = fs.existsSync(path.join('/tmp', 'email-config.json'))
      ? path.join('/tmp', 'email-config.json')
      : path.join(BASE_DIR, 'settings', 'email-config.json');
    if (fs.existsSync(cfgPath)) {
      try {
        const fileCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
        emailConfig = { ...fileCfg, ...(clientEmailConfig || {}) };
      } catch {}
    }

    const defaultBODEmails = [
      'tu.pham@vitex.com.vn',
      'tu.pham@longkhai.com.vn',
      'buithuanh@vitex.com.vn',
    ];

    const subject = `[THÔNG BÁO TIẾN ĐỘ] Đề xuất sửa chữa đã được Trưởng BP duyệt: Mã ${doc.id} - ${doc.location} (${doc.department})`;
    const baseUrl = emailConfig?.portalBaseUrl || 'https://longkhai-portal.vercel.app';
    const solutionText = doc.proposedSolution || doc.managerComment || 'Đồng ý phê duyệt sửa chữa';

    const html = `
<!DOCTYPE html>
<html lang="vi">
<head><meta charset="utf-8"><title>${subject}</title></head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #334155; line-height: 1.6;">
  <div style="max-width: 600px; margin: 30px auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08); border: 1px solid #e2e8f0;">
    <div style="background: linear-gradient(135deg, #1e3a8a 0%, #0f172a 100%); padding: 26px 20px; text-align: center; color: #ffffff; border-bottom: 3px solid #38bdf8;">
      <h1 style="margin: 0; font-size: 18px; font-weight: 800; text-transform: uppercase;">BÁO CÁO TIẾN ĐỘ SỬA CHỮA THIẾT BỊ</h1>
      <p style="margin: 6px 0 0 0; font-size: 12px; opacity: 0.9;">Kính gửi Ban Giám Đốc (Báo cáo thông tin &bull; Không cần phê duyệt)</p>
    </div>
    <div style="padding: 24px;">
      <p style="font-size: 14px; margin-top: 0; color: #1e293b;">Kính gửi <b>Quý Ban Giám Đốc & Giám đốc sản xuất (Anh Phạm Đình Tú)</b>,</p>
      <p style="font-size: 13px; color: #475569;">
        Hệ thống xin trân trọng thông báo: Phiếu đề xuất sửa chữa thiết bị <b>${doc.id}</b> từ nhân viên <b>${doc.employeeName}</b> (${doc.employeeId}) thuộc <b>${doc.department}</b> đã được Trưởng bộ phận <b>${doc.managerName || 'phê duyệt'}</b> chấp thuận và chuyển giao cho Bộ phận Cơ điện xử lý.
      </p>

      <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin: 18px 0; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
        <tbody>
          <tr style="background-color: #f8fafc;"><td style="padding: 10px 14px; font-weight: 600; width: 38%;">Mã phiếu</td><td style="padding: 10px 14px; font-weight: bold; color: #d97706; font-family: monospace;">${doc.id}</td></tr>
          <tr><td style="padding: 10px 14px; font-weight: 600;">Người đề xuất</td><td style="padding: 10px 14px; font-weight: bold; color: #0284c7;">${doc.employeeName} (${doc.employeeId})</td></tr>
          <tr style="background-color: #f8fafc;"><td style="padding: 10px 14px; font-weight: 600;">Tổ / Bộ phận</td><td style="padding: 10px 14px;">${doc.department}</td></tr>
          <tr><td style="padding: 10px 14px; font-weight: 600;">Khu vực thiết bị hỏng</td><td style="padding: 10px 14px; font-weight: 600; color: #e11d48;">${doc.location}</td></tr>
          <tr style="background-color: #f8fafc;"><td style="padding: 10px 14px; font-weight: 600;">Tình trạng sự việc</td><td style="padding: 10px 14px; white-space: pre-line;">${doc.issueDescription}</td></tr>
          <tr style="background-color: #fef3c7;"><td style="padding: 10px 14px; font-weight: 700; color: #92400e;">Đề xuất hướng khắc phục (Trưởng BP duyệt)</td><td style="padding: 10px 14px; font-weight: 600; color: #92400e; white-space: pre-line;">${solutionText}</td></tr>
          <tr><td style="padding: 10px 14px; font-weight: 600;">Trưởng bộ phận phê duyệt</td><td style="padding: 10px 14px; color: #059669; font-weight: 600;">${doc.managerName || 'Trưởng bộ phận'}</td></tr>
          <tr style="background-color: #f8fafc;"><td style="padding: 10px 14px; font-weight: 600;">Bộ phận tiếp nhận</td><td style="padding: 10px 14px; color: #0284c7; font-weight: 600;">Phòng Cơ Điện (Trịnh Anh Tài - tai.trinh@longkhai.com.vn)</td></tr>
        </tbody>
      </table>

      <!-- Note for BOD: NO action buttons needed -->
      <div style="background-color: #f0fdf4; border: 1.5px solid #86efac; border-radius: 10px; padding: 12px 16px; margin: 20px 0; font-size: 12px; color: #166534; text-align: center;">
        ℹ️ <b>Báo cáo nắm tình hình:</b> Email này gửi tự động để Quý Ban Giám Đốc theo dõi tiến độ sản xuất. <b>Không yêu cầu thao tác phê duyệt trên email này.</b>
      </div>

      <div style="text-align: center; margin: 20px 0 10px 0;">
        <a href="${baseUrl}" style="display: inline-block; background-color: #1e3a8a; color: #ffffff; text-decoration: none; padding: 11px 24px; font-size: 12.5px; font-weight: 700; border-radius: 10px;">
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

    const googleScriptUrl =
      clientEmailConfig?.googleScriptUrl ||
      doc.emailRelayUrl ||
      doc.emailConfig?.googleScriptUrl ||
      emailConfig?.googleScriptUrl ||
      process.env.GOOGLE_SCRIPT_URL ||
      DEFAULT_GOOGLE_SCRIPT_URL;

    for (const toEmail of defaultBODEmails) {
      if (googleScriptUrl && googleScriptUrl.trim()) {
        try {
          await fetch(googleScriptUrl.trim(), {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
              toEmail,
              subject,
              html,
              text: `Báo cáo tiến độ sửa chữa thiết bị: Mã ${doc.id} - ${doc.location}`,
              senderName: emailConfig?.senderName || 'Cổng Thông Tin Long Khải',
            }),
            redirect: 'follow',
          });
        } catch (e) {}
      }
    }
  } catch (err: any) {
    console.warn('Lỗi sendBODNotificationEmailServer:', err.message);
  }
}

async function sendMaternityCBEmailServer(doc: any, clientEmailConfig?: any) {
  try {
    let emailConfig: any = clientEmailConfig || null;
    const cfgPath = fs.existsSync(path.join('/tmp', 'email-config.json'))
      ? path.join('/tmp', 'email-config.json')
      : path.join(BASE_DIR, 'settings', 'email-config.json');
    if (fs.existsSync(cfgPath)) {
      try {
        const fileCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
        emailConfig = { ...fileCfg, ...(clientEmailConfig || {}) };
      } catch {}
    }

    let toEmail = 'hr.01@longkhai.com.vn';
    let cbName = 'Nguyễn Thị Kim Yến';

    const usersPath = fs.existsSync(path.join(TMP_DIR, 'settings', 'users.json'))
      ? path.join(TMP_DIR, 'settings', 'users.json')
      : path.join(BASE_DIR, 'settings', 'users.json');
    if (fs.existsSync(usersPath)) {
      try {
        const users = JSON.parse(fs.readFileSync(usersPath, 'utf-8'));
        if (Array.isArray(users)) {
          const foundCB =
            users.find((u) => u.id === '2818') ||
            users.find((u) => u.role === 'cb' && u.email);
          if (foundCB?.email) {
            toEmail = foundCB.email.trim();
            cbName = foundCB.name || cbName;
          }
        }
      } catch {}
    }

    const fmtDate = (d?: string) => {
      if (!d) return '-';
      const p = d.slice(0, 10).split('-');
      return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : d;
    };
    const subTypeLabel = doc.maternitySubType === 'di_tre' ? 'Đi trễ' : 'Về sớm';
    const baseUrl = emailConfig?.portalBaseUrl || 'https://longkhai-portal.vercel.app';
    const subject = `[Long Khải Portal] Thông báo C&B (2818) tính công - Phiếu Ra/Vào Cổng (Thai sản/Con nhỏ): ${doc.employeeName} (${doc.employeeId}) - Mã: ${doc.id}`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
        <h2 style="color: #065f46; margin-top: 0;">CN CÔNG TY CỔ PHẦN LONG KHẢI TẠI ĐÀ NẴNG</h2>
        <h3 style="color: #047857; margin-top: 0;">THÔNG BÁO C&amp;B (2818) TÍNH CÔNG - THAI SẢN / CON NHỎ</h3>
        <p>Kính gửi nhân viên C&amp;B <strong>${cbName} (2818)</strong>,</p>
        <p>Phiếu đăng ký <b>CN - Thai sản/Con nhỏ</b> mã <b>${doc.id}</b> đã được Trưởng phòng HCNS phê duyệt và cấp mã QR cho nhân viên <b>${doc.employeeName} (${doc.employeeId})</b>.</p>
        <table style="width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 13px;">
          <tr><td style="padding: 8px; border: 1px solid #cbd5e1; font-weight: bold; width: 38%;">Mã phiếu</td><td style="padding: 8px; border: 1px solid #cbd5e1;">${doc.id}</td></tr>
          <tr><td style="padding: 8px; border: 1px solid #cbd5e1; font-weight: bold;">Nhân viên</td><td style="padding: 8px; border: 1px solid #cbd5e1;">${doc.employeeName} (${doc.employeeId})</td></tr>
          <tr><td style="padding: 8px; border: 1px solid #cbd5e1; font-weight: bold;">Phòng ban</td><td style="padding: 8px; border: 1px solid #cbd5e1;">${doc.department}</td></tr>
          <tr><td style="padding: 8px; border: 1px solid #cbd5e1; font-weight: bold;">Ca làm việc</td><td style="padding: 8px; border: 1px solid #cbd5e1;">${doc.shift || '-'}</td></tr>
          <tr><td style="padding: 8px; border: 1px solid #cbd5e1; font-weight: bold;">Hình thức</td><td style="padding: 8px; border: 1px solid #cbd5e1; color: #047857; font-weight: bold;">${subTypeLabel}</td></tr>
          <tr><td style="padding: 8px; border: 1px solid #cbd5e1; font-weight: bold;">Thời gian áp dụng</td><td style="padding: 8px; border: 1px solid #cbd5e1; font-weight: bold;">Từ ngày ${fmtDate(doc.fromDate)} đến ngày ${fmtDate(doc.toDate)}</td></tr>
          <tr><td style="padding: 8px; border: 1px solid #cbd5e1; font-weight: bold;">Trưởng phòng HCNS duyệt</td><td style="padding: 8px; border: 1px solid #cbd5e1;">${doc.hrApproverName || 'Trương Anh Như Quỳnh'}</td></tr>
        </table>
        <p style="font-size: 12px; color: #475569;">Kính gửi nhân viên C&amp;B (2818) nắm thông tin để cập nhật và tính công cho nhân viên.</p>
        <p style="text-align: center; margin-top: 16px;"><a href="${baseUrl}" style="background-color: #047857; color: #ffffff; padding: 10px 20px; border-radius: 8px; text-decoration: none; font-weight: bold;">Xem trên Cổng Portal</a></p>
      </div>
    `;

    const googleScriptUrl =
      clientEmailConfig?.googleScriptUrl ||
      doc.emailRelayUrl ||
      doc.emailConfig?.googleScriptUrl ||
      emailConfig?.googleScriptUrl ||
      process.env.GOOGLE_SCRIPT_URL ||
      DEFAULT_GOOGLE_SCRIPT_URL;

    if (googleScriptUrl && googleScriptUrl.trim()) {
      await fetch(googleScriptUrl.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          toEmail,
          subject,
          html,
          text: `Thông báo C&B (2818): Phiếu ${doc.id} - ${doc.employeeName} (${doc.employeeId}) - ${subTypeLabel} từ ${fmtDate(doc.fromDate)} đến ${fmtDate(doc.toDate)}`,
          senderName: emailConfig?.senderName || 'Cổng Thông Tin Long Khải',
        }),
        redirect: 'follow',
      });
      return toEmail;
    }
  } catch (err: any) {
    console.warn('Lỗi sendMaternityCBEmailServer:', err.message);
  }
  return '';
}

// Background email sender to Head of Maintenance
async function sendMaintenanceEmailServer(doc: any, clientEmailConfig?: any) {
  try {
    let emailConfig: any = clientEmailConfig || null;
    const cfgPath = fs.existsSync(path.join('/tmp', 'email-config.json'))
      ? path.join('/tmp', 'email-config.json')
      : path.join(BASE_DIR, 'settings', 'email-config.json');
    if (fs.existsSync(cfgPath)) {
      try {
        const fileCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
        emailConfig = { ...fileCfg, ...(clientEmailConfig || {}) };
      } catch {}
    }

    let toEmail = 'tai.trinh@longkhai.com.vn';
    let managerName = 'Trưởng phòng Cơ điện (Trịnh Anh Tài)';

    // Find maintenance manager from users.json
    const usersPath = fs.existsSync(path.join(TMP_DIR, 'settings', 'users.json'))
      ? path.join(TMP_DIR, 'settings', 'users.json')
      : path.join(BASE_DIR, 'settings', 'users.json');
    if (fs.existsSync(usersPath)) {
      try {
        const users = JSON.parse(fs.readFileSync(usersPath, 'utf-8'));
        if (Array.isArray(users)) {
          const foundM =
            users.find((u) => u.position && /trưởng phòng cơ điện|truong phong co dien/i.test(u.position)) ||
            users.find((u) => u.department && /cơ điện|co dien|bảo trì/i.test(u.department) && u.role === 'manager') ||
            users.find((u) => u.id === '2409');
          if (foundM?.email) {
            toEmail = foundM.email;
            managerName = foundM.name || managerName;
          }
        }
      } catch {}
    }

    const subject = `[Long Khải Portal] Yêu cầu sửa chữa thiết bị: Mã ${doc.id} - ${doc.location} (${doc.department})`;
    const baseUrl = emailConfig?.portalBaseUrl || 'https://longkhai-portal.vercel.app';
    const solutionText = doc.proposedSolution || doc.managerComment || 'Đồng ý phê duyệt sửa chữa';

    const html = `
<!DOCTYPE html>
<html lang="vi">
<head><meta charset="utf-8"><title>${subject}</title></head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #334155; line-height: 1.6;">
  <div style="max-width: 600px; margin: 30px auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08); border: 1px solid #e2e8f0;">
    <div style="background: linear-gradient(135deg, #d97706 0%, #b45309 100%); padding: 26px 20px; text-align: center; color: #ffffff;">
      <h1 style="margin: 0; font-size: 18px; font-weight: 800; text-transform: uppercase;">YÊU CẦU SỬA CHỮA THIẾT BỊ</h1>
      <p style="margin: 6px 0 0 0; font-size: 12px; opacity: 0.95;">Mã phiếu: <b>${doc.id}</b> &bull; Đã được Trưởng bộ phận phê duyệt</p>
    </div>
    <div style="padding: 24px;">
      <p style="font-size: 14px; margin-top: 0;">Kính gửi <b>${managerName}</b>,</p>
      <p style="font-size: 13px; color: #475569;">
        Đề xuất sửa chữa từ nhân viên <b>${doc.employeeName}</b> (${doc.employeeId}) thuộc <b>${doc.department}</b> đã được Trưởng bộ phận <b>${doc.managerName || 'phê duyệt'}</b>.
      </p>
      <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin: 18px 0; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
        <tbody>
          <tr style="background-color: #f8fafc;"><td style="padding: 10px 14px; font-weight: 600; width: 38%;">Mã phiếu</td><td style="padding: 10px 14px; font-weight: bold; color: #d97706;">${doc.id}</td></tr>
          <tr><td style="padding: 10px 14px; font-weight: 600;">Người đề xuất</td><td style="padding: 10px 14px; font-weight: bold; color: #0284c7;">${doc.employeeName} (${doc.employeeId})</td></tr>
          <tr style="background-color: #f8fafc;"><td style="padding: 10px 14px; font-weight: 600;">Tổ / Bộ phận</td><td style="padding: 10px 14px;">${doc.department}</td></tr>
          <tr><td style="padding: 10px 14px; font-weight: 600;">Khu vực thiết bị hỏng</td><td style="padding: 10px 14px; font-weight: bold; color: #e11d48;">${doc.location}</td></tr>
          <tr style="background-color: #f8fafc;"><td style="padding: 10px 14px; font-weight: 600;">Tình trạng sự việc</td><td style="padding: 10px 14px; white-space: pre-line;">${doc.issueDescription}</td></tr>
          <tr style="background-color: #fef3c7;"><td style="padding: 10px 14px; font-weight: 700; color: #92400e;">Đề xuất hướng khắc phục (Trưởng BP đã duyệt)</td><td style="padding: 10px 14px; font-weight: bold; color: #92400e; white-space: pre-line; background-color: #fffbeb;">${solutionText}</td></tr>
        </tbody>
      </table>
      <div style="text-align: center; margin: 24px 0 10px 0;">
        <a href="${baseUrl}" style="display: inline-block; background-color: #d97706; color: #ffffff; text-decoration: none; padding: 12px 28px; font-size: 13px; font-weight: 700; border-radius: 12px;">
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

    const plainText = `CN CÔNG TY CỔ PHẦN LONG KHẢI TẠI ĐÀ NẴNG
YÊU CẦU SỬA CHỮA THIẾT BỊ
Mã phiếu: ${doc.id}
Người đề xuất: ${doc.employeeName} (${doc.employeeId})
Tổ / Bộ phận: ${doc.department}
Khu vực: ${doc.location}
Tình trạng: ${doc.issueDescription}
Đề xuất hướng khắc phục (Trưởng BP duyệt): ${solutionText}
Vui lòng truy cập ${baseUrl} để tiếp nhận và cập nhật kết quả sửa chữa.`;

    // 1. Determine Google Apps Script Relay URL
    const googleScriptUrl =
      clientEmailConfig?.googleScriptUrl ||
      doc.emailRelayUrl ||
      doc.emailConfig?.googleScriptUrl ||
      emailConfig?.googleScriptUrl ||
      process.env.GOOGLE_SCRIPT_URL ||
      DEFAULT_GOOGLE_SCRIPT_URL;

    if (googleScriptUrl && googleScriptUrl.trim()) {
      try {
        console.log('[sendMaintenanceEmailServer] Sending via Google Script Relay to:', toEmail);
        const scriptRes = await fetch(googleScriptUrl.trim(), {
          method: 'POST',
          headers: {
            'Content-Type': 'text/plain;charset=utf-8',
          },
          body: JSON.stringify({
            toEmail,
            subject,
            html,
            text: plainText,
            senderName: emailConfig?.senderName || 'Cổng Thông Tin Long Khải',
          }),
          redirect: 'follow',
        });
        const respText = await scriptRes.text();
        console.log('[sendMaintenanceEmailServer] Google Script response:', respText);
        return { success: true, toEmail };
      } catch (err: any) {
        console.error('[sendMaintenanceEmailServer] Google Script error:', err.message);
      }
    }

    // 2. SMTP fallback
    if (emailConfig?.smtpUser && emailConfig?.smtpPassword && emailConfig.smtpPassword !== '********') {
      try {
        const nodemailer = (await import('nodemailer')).default;
        const transporter = nodemailer.createTransport({
          host: emailConfig.smtpHost || 'smtp.office365.com',
          port: Number(emailConfig.smtpPort || 587),
          secure: Number(emailConfig.smtpPort) === 465,
          auth: { user: emailConfig.smtpUser, pass: emailConfig.smtpPassword },
          tls: { rejectUnauthorized: false },
        });
        await transporter.sendMail({
          from: `"${emailConfig.senderName || 'Cổng Thông Tin Long Khải'}" <${emailConfig.senderEmail || emailConfig.smtpUser}>`,
          to: toEmail,
          subject,
          html,
          text: plainText,
        });
        console.log('[sendMaintenanceEmailServer] SMTP email sent successfully to:', toEmail);
        return { success: true, toEmail };
      } catch (smtpErr: any) {
        console.warn('[sendMaintenanceEmailServer] SMTP failed:', smtpErr.message);
      }
    }

    // 3. Direct MX fallback
    try {
      const nodemailer = (await import('nodemailer')).default;
      const directTransporter = nodemailer.createTransport({
        host: 'longkhai-com-vn.mail.protection.outlook.com',
        port: 25,
        secure: false,
        connectionTimeout: 4000,
        greetingTimeout: 4000,
        socketTimeout: 4000,
        tls: { rejectUnauthorized: false },
      });
      await directTransporter.sendMail({
        from: `"${emailConfig?.senderName || 'Cổng Thông Tin Long Khải'}" <no-reply@longkhai.com.vn>`,
        to: toEmail,
        subject,
        html,
        text: plainText,
      });
      console.log('[sendMaintenanceEmailServer] Direct MX email sent to:', toEmail);
      return { success: true, toEmail };
    } catch (mxErr: any) {
      console.warn('[sendMaintenanceEmailServer] Direct MX delivery failed:', mxErr.message);
    }
  } catch (err: any) {
    console.error('Lỗi sendMaintenanceEmailServer:', err);
  }
  return { success: false };
}
// GET: Fetch document details for online approval page
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type') as 'leave' | 'gate_pass' | 'attendance' | 'repair' | 'stationery' | 'general' | 'food_registration' | null;
    const id = searchParams.get('id');

    if (!type || !id) {
      return NextResponse.json({ success: false, message: 'Thiếu tham số' }, { status: 400 });
    }

    const docId = id.trim().toUpperCase();
    const found = findAndLoadDoc(type, docId);

    if (found?.doc) {
      return NextResponse.json({ success: true, doc: found.doc });
    }

    // Try GitHub API or raw github content
    const subDir =
      type === 'leave'
        ? 'leave-request'
        : type === 'gate_pass'
        ? 'gate-pass'
        : type === 'attendance'
        ? 'attendance'
        : 'repair-proposal';
    const currentYear = new Date().getFullYear();
    const candidateYears = [currentYear, currentYear - 1];

    const gitConfig = resolveServerGitHubConfig();
    if (gitConfig.token && gitConfig.owner && gitConfig.repo) {
      const ghService = new GitHubService(gitConfig);
      for (const y of candidateYears) {
        const possibleRelPath = `${subDir}/${y}/${docId}.json`;
        const ghFile = await ghService.getFile(`${gitConfig.basePath || 'company-data'}/${possibleRelPath}`);
        if (ghFile?.content) {
          try {
            return NextResponse.json({ success: true, doc: JSON.parse(ghFile.content) });
          } catch {}
        }
      }
    }

    // Direct public GitHub raw fetch fallback
    for (const y of candidateYears) {
      try {
        const rawUrl = `https://raw.githubusercontent.com/${gitConfig.owner || 'Longkhaidng'}/${gitConfig.repo || 'longkhai-portal'}/${gitConfig.branch || 'main'}/company-data/${subDir}/${y}/${docId}.json`;
        const rawRes = await fetch(rawUrl, { cache: 'no-store' });
        if (rawRes.ok) {
          const rawDoc = await rawRes.json();
          if (rawDoc && rawDoc.id) {
            return NextResponse.json({ success: true, doc: rawDoc });
          }
        }
      } catch {}
    }

    return NextResponse.json({ success: false, message: `Không tìm thấy hồ sơ ${docId}` }, { status: 404 });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { type, id, action, proposedSolution, comment, emailConfig, githubToken } = body as {
      type: 'leave' | 'gate_pass' | 'attendance' | 'repair' | 'stationery' | 'general' | 'food_registration';
      id: string;
      action: 'approve' | 'reject';
      proposedSolution?: string;
      comment?: string;
      emailConfig?: any;
      githubToken?: string;
    };

    if (!type || !id || !action) {
      return NextResponse.json({ success: false, message: 'Thiếu thông số xét duyệt' }, { status: 400 });
    }

    const docId = id.trim().toUpperCase();
    let found = findAndLoadDoc(type, docId);

    // If not found locally, try fetching from GitHub if configured
    const gitConfig = resolveServerGitHubConfig();
    let ghService: GitHubService | null = null;
    if (gitConfig.token && gitConfig.owner && gitConfig.repo) {
      ghService = new GitHubService(gitConfig);
    }

    let doc: any = found?.doc;
    let relPath: string = found?.relPath || '';

    if (!doc && ghService) {
      const subDir =
        type === 'leave'
          ? 'leave-request'
          : type === 'gate_pass'
          ? 'gate-pass'
          : type === 'attendance'
          ? 'attendance'
          : 'repair-proposal';
      const year = new Date().getFullYear();
      const possibleRelPath = `${subDir}/${year}/${docId}.json`;
      const ghFile = await ghService.getFile(`${gitConfig.basePath || 'company-data'}/${possibleRelPath}`);
      if (ghFile?.content) {
        try {
          doc = JSON.parse(ghFile.content);
          relPath = possibleRelPath;
        } catch {}
      }
    }

    if (!doc) {
      return NextResponse.json({
        success: false,
        message: `Không tìm thấy hồ sơ ${docId} trên hệ thống. Có thể đơn đã bị xóa hoặc chưa được đẩy lên máy chủ.`,
      }, { status: 404 });
    }

    const now = new Date().toISOString();
    const isApprove = action === 'approve';

    // Check if already finalized
    if (doc.status === 'approved' && isApprove) {
      return NextResponse.json({
        success: true,
        alreadyProcessed: true,
        message: `Đơn ${doc.id} đã được phê duyệt trước đó!`,
        record: doc,
      });
    }

    if (doc.status === 'rejected' && !isApprove) {
      return NextResponse.json({
        success: true,
        alreadyProcessed: true,
        message: `Đơn ${doc.id} đã được từ chối trước đó!`,
        record: doc,
      });
    }

    // Apply Approval / Rejection logic based on type
    if (type === 'leave') {
      const stepIndex = doc.currentStepIndex ?? 0;
      if (Array.isArray(doc.steps) && doc.steps[stepIndex]) {
        doc.steps[stepIndex].status = isApprove ? 'approved' : 'rejected';
        doc.steps[stepIndex].approverName = 'Trưởng bộ phận (Email)';
        doc.steps[stepIndex].comment = isApprove ? 'Đồng ý phê duyệt (qua Email)' : 'Từ chối (qua Email)';
        doc.steps[stepIndex].actionAt = now;
        doc.steps[stepIndex].signature = 'Trưởng bộ phận';
      }

      if (isApprove) {
        if (doc.currentStepIndex + 1 < doc.steps.length) {
          doc.currentStepIndex += 1;
        } else {
          doc.status = 'approved';
        }
      } else {
        doc.status = 'rejected';
      }
      doc.updatedAt = now;

    } else if (type === 'gate_pass') {
      const stepIndex = doc.currentStepIndex ?? 0;
      let shouldNotifyMaternityCB = false;
      const isMaternity = doc.specificReason === 'CN - Thai sản/Con nhỏ' || Boolean(doc.maternitySubType);
      if (Array.isArray(doc.steps) && doc.steps[stepIndex]) {
        const curStep = doc.steps[stepIndex];
        curStep.status = isApprove ? 'approved' : 'rejected';
        const roleLabel =
          curStep.roleRequired === 'team_leader'
            ? 'Tổ trưởng (Email)'
            : curStep.roleRequired === 'hr'
            ? 'Trưởng phòng HCNS (Email)'
            : 'Trưởng bộ phận (Email)';
        curStep.approverName = roleLabel;
        curStep.comment = isApprove ? 'Đồng ý phê duyệt (qua Email)' : 'Từ chối (qua Email)';
        curStep.actionAt = now;

        if (curStep.roleRequired === 'team_leader') {
          doc.teamLeaderApproverName = roleLabel;
          doc.teamLeaderApprovedAt = now;
        } else if (curStep.roleRequired === 'hr') {
          doc.hrApproverName = roleLabel;
          doc.hrApprovedAt = now;
        } else {
          doc.managerApproverName = roleLabel;
          doc.managerApprovedAt = now;
        }

        if (isApprove) {
          if (doc.currentStepIndex + 1 < doc.steps.length) {
            const nextRole = doc.steps[doc.currentStepIndex + 1].roleRequired;
            if (nextRole === 'security') {
              // Management approval completed, pass is approved for security to scan
              doc.currentStepIndex += 1;
              doc.status = 'approved';
              if (isMaternity) shouldNotifyMaternityCB = true;
            } else {
              // Advance to next management step (e.g. manager or hr)
              doc.currentStepIndex += 1;
              doc.status = 'pending';
            }
          } else {
            doc.status = 'approved';
            if (isMaternity) shouldNotifyMaternityCB = true;
          }
        } else {
          doc.status = 'rejected';
          doc.rejectionReason = 'Từ chối qua Email';
        }
      } else {
        doc.status = isApprove ? 'approved' : 'rejected';
        doc.managerApproverName = 'Trưởng bộ phận (Email)';
        doc.managerApprovedAt = now;
        if (!isApprove) {
          doc.rejectionReason = 'Từ chối qua Email';
        }
      }
      if (shouldNotifyMaternityCB) {
        const sentTo = await sendMaternityCBEmailServer(doc, emailConfig);
        doc.cbNotifiedAt = now;
        if (sentTo) doc.cbNotifiedEmail = sentTo;
      }
      doc.updatedAt = now;

    } else if (type === 'attendance') {
      const stepIndex = doc.currentStepIndex ?? 0;
      if (Array.isArray(doc.steps) && doc.steps[stepIndex]) {
        doc.steps[stepIndex].status = isApprove ? 'approved' : 'rejected';
        doc.steps[stepIndex].approverName = 'Trưởng bộ phận (Email)';
        doc.steps[stepIndex].comment = isApprove ? 'Đồng ý phê duyệt (qua Email)' : 'Từ chối (qua Email)';
        doc.steps[stepIndex].actionAt = now;
      }

      if (isApprove) {
        if (doc.currentStepIndex + 1 < doc.steps.length) {
          doc.currentStepIndex += 1;
        } else {
          doc.status = 'approved';
        }
      } else {
        doc.status = 'rejected';
      }
      doc.updatedAt = now;
    } else if (type === 'stationery') {
      const now = new Date().toISOString();
      if (doc.status === 'pending_hr') {
        const stepIndex = 1;
        if (doc.steps && doc.steps[stepIndex]) {
          doc.steps[stepIndex].status = isApprove ? 'approved' : 'rejected';
          doc.steps[stepIndex].updatedAt = now;
          doc.steps[stepIndex].comment = comment || (isApprove ? 'NV HCNS đã duyệt đề xuất' : 'Từ chối');
        }
        doc.receiverApprovedAt = now;
        doc.receiverComment = comment || (isApprove ? 'NV HCNS đã duyệt' : 'Từ chối');
        if (isApprove) {
          doc.status = 'pending_manager';
          doc.currentStepIndex = 2; // Chuyển Trưởng phòng HCNS
        } else {
          doc.status = 'rejected';
          doc.rejectionReason = comment || 'NV HCNS từ chối';
        }
      } else if (doc.status === 'pending_manager') {
        const stepIndex = 2;
        if (doc.steps && doc.steps[stepIndex]) {
          doc.steps[stepIndex].status = isApprove ? 'approved' : 'rejected';
          doc.steps[stepIndex].updatedAt = now;
          doc.steps[stepIndex].comment = comment || (isApprove ? 'Trưởng phòng HCNS đã duyệt cấp phát' : 'Từ chối');
        }
        doc.managerApprovedAt = now;
        doc.managerComment = comment || (isApprove ? 'Trưởng phòng HCNS phê duyệt' : 'Từ chối');
        if (isApprove) {
          doc.status = 'completed';
        } else {
          doc.status = 'rejected';
          doc.rejectionReason = comment || 'Trưởng phòng HCNS từ chối';
        }
      }
      doc.updatedAt = now;
    } else if (type === 'general') {
      const now = new Date().toISOString();
      if (doc.status === 'pending_receiver') {
        const stepIndex = 1;
        if (doc.steps && doc.steps[stepIndex]) {
          doc.steps[stepIndex].status = isApprove ? 'approved' : 'rejected';
          doc.steps[stepIndex].updatedAt = now;
          doc.steps[stepIndex].comment = comment || (isApprove ? 'Bộ phận tiếp nhận đã xử lý' : 'Từ chối');
        }
        doc.receiverProcessedAt = now;
        doc.receiverNotes = comment || (isApprove ? 'Đã tiếp nhận xử lý' : 'Từ chối');
        if (isApprove) {
          doc.status = 'pending_manager';
          doc.currentStepIndex = 2;
        } else {
          doc.status = 'rejected';
          doc.rejectionReason = comment || 'Từ chối tiếp nhận';
        }
      } else if (doc.status === 'pending_manager') {
        const stepIndex = 2;
        if (doc.steps && doc.steps[stepIndex]) {
          doc.steps[stepIndex].status = isApprove ? 'approved' : 'rejected';
          doc.steps[stepIndex].updatedAt = now;
          doc.steps[stepIndex].comment = comment || (isApprove ? 'Trưởng bộ phận phê duyệt' : 'Từ chối');
        }
        doc.managerApprovedAt = now;
        doc.managerComment = comment || (isApprove ? 'Trưởng bộ phận phê duyệt' : 'Từ chối');
        if (isApprove) {
          doc.status = 'completed';
        } else {
          doc.status = 'rejected';
          doc.rejectionReason = comment || 'Trưởng bộ phận từ chối';
        }
      }
      doc.updatedAt = now;
    } else if (type === 'repair') {
      const stepIndex = 1; // Step 2: Trưởng bộ phận duyệt (0-indexed: index 1)
      const finalProposal = (proposedSolution || comment || '').trim();
      if (Array.isArray(doc.steps) && doc.steps[stepIndex]) {
        doc.steps[stepIndex].status = isApprove ? 'approved' : 'rejected';
        doc.steps[stepIndex].approverName = 'Trưởng bộ phận';
        doc.steps[stepIndex].comment = isApprove
          ? finalProposal || 'Đồng ý phê duyệt đề xuất sửa chữa'
          : finalProposal || 'Từ chối (qua Email)';
        doc.steps[stepIndex].updatedAt = now;
      }
      doc.managerApprovedAt = now;
      doc.managerName = doc.managerName || 'Trưởng bộ phận';
      if (finalProposal) {
        doc.proposedSolution = finalProposal;
        doc.managerComment = finalProposal;
      }
      if (isApprove) {
        doc.status = 'maintenance_pending';
        doc.currentStepIndex = 2; // Step 3: Cơ điện sửa chữa
      } else {
        doc.status = 'rejected';
        doc.rejectionReason = finalProposal || 'Từ chối qua Email';
      }
      doc.updatedAt = now;
    } else if (type === 'food_registration') {
      if (isApprove) {
        if (doc.status === 'pending_dept') {
          doc.status = 'pending_hr';
          doc.currentStepIndex = 1;
          if (Array.isArray(doc.steps) && doc.steps[0]) {
            doc.steps[0].status = 'approved';
            doc.steps[0].actionAt = now;
            doc.steps[0].comment = comment || 'Trưởng bộ phận phê duyệt qua Email';
          }
        } else if (doc.status === 'pending_hr') {
          doc.status = 'approved';
          const hrStep = Array.isArray(doc.steps) ? (doc.steps.find((s: any) => s.stepName?.includes('Trưởng phòng HCNS')) || doc.steps[1] || doc.steps[0]) : null;
          if (hrStep) {
            hrStep.status = 'approved';
            hrStep.actionAt = now;
            hrStep.comment = comment || 'Trưởng phòng HCNS phê duyệt qua Email';
          }
          const baseUrl = emailConfig?.portalBaseUrl || 'https://longkhai-portal.vercel.app';
          doc.qrCodeUrl = `${baseUrl}/scan-confirm?id=${encodeURIComponent(doc.id)}&type=food`;
          try {
            const QRCode = require('qrcode');
            doc.qrDataUrl = await QRCode.toDataURL(doc.qrCodeUrl, { width: 300, margin: 2 });
          } catch (e) {
            console.warn('Cannot generate qrDataUrl in approve route', e);
          }
        }
      } else {
        doc.status = 'rejected_approver';
        doc.rejectionReason = comment || 'Từ chối qua Email';
        doc.rejectedAt = now;
      }
      doc.updatedAt = now;
    }

    // Determine target save path if relPath was not found
    if (!relPath) {
      const subDir =
        type === 'leave'
          ? 'leave-request'
          : type === 'gate_pass'
          ? 'gate-pass'
          : type === 'attendance'
          ? 'attendance'
          : type === 'stationery'
          ? 'stationery-proposal'
          : type === 'general'
          ? 'general-proposal'
          : type === 'food_registration'
          ? 'food-registration'
          : 'repair-proposal';
      const year = new Date().getFullYear();
      relPath = `${subDir}/${year}/${doc.id}.json`;
    }

    const jsonString = JSON.stringify(doc, null, 2);

    // 1. Save to /tmp
    try {
      const tmpFile = path.join(TMP_DIR, relPath);
      ensureDir(path.dirname(tmpFile));
      fs.writeFileSync(tmpFile, jsonString, 'utf-8');
    } catch (e: any) {
      console.warn('Không thể ghi /tmp:', e.message);
    }

    // 2. Save to local disk if writable
    try {
      const localFile = path.join(BASE_DIR, relPath);
      ensureDir(path.dirname(localFile));
      fs.writeFileSync(localFile, jsonString, 'utf-8');
    } catch {}

    // 3. Commit to GitHub in background
    if (ghService) {
      const ghPath = `${gitConfig.basePath || 'company-data'}/${relPath}`;
      const commitMsg = isApprove
        ? `Approve ${doc.id} via Email Relay`
        : `Reject ${doc.id} via Email Relay`;

      ghService.saveFile(ghPath, jsonString, commitMsg).catch((err) => {
        console.warn('[Approve API] GitHub commit error:', err.message);
      });
    }

    // 4. If repair proposal approved, dispatch email to Head of Maintenance AND Ban Giám Đốc
    if (type === 'repair' && isApprove) {
      await sendMaintenanceEmailServer(doc, emailConfig);
      await sendBODNotificationEmailServer(doc, emailConfig);
    }

    return NextResponse.json({
      success: true,
      action,
      message: isApprove
        ? `Phê duyệt ${doc.id} thành công!`
        : `Từ chối ${doc.id} thành công!`,
      record: doc,
    });
  } catch (err: any) {
    console.error('Lỗi API /api/approve:', err);
    return NextResponse.json({ success: false, message: err.message || 'Lỗi xử lý phê duyệt' }, { status: 500 });
  }
}
