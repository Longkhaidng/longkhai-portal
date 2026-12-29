import { NextRequest, NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import fs from 'fs';
import path from 'path';
import { EmailConfig } from '@/types/email';

const CONFIG_PATH = path.join(process.cwd(), 'company-data', 'settings', 'email-config.json');
const TMP_CONFIG_PATH = path.join('/tmp', 'email-config.json');
const DEFAULT_GOOGLE_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbwae17eQ6M6fj6SG3o_n3z8AdDCIdt4Ki_pqkjt4XkccWpMtb6OHSmjvvtyzPbU3_bOLQ/exec';

function resolveServerEmailConfig(clientConfig?: EmailConfig): EmailConfig {
  const envConfig: EmailConfig = {
    provider: 'google_relay',
    smtpHost: process.env.SMTP_HOST || 'smtp.office365.com',
    smtpPort: process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : 587,
    smtpSecure: process.env.SMTP_PORT === '465',
    smtpUser: process.env.SMTP_USER || '',
    smtpPassword: process.env.SMTP_PASSWORD || '',
    senderName: process.env.SMTP_FROM_NAME || 'Cổng Thông Tin Long Khải',
    senderEmail: process.env.SMTP_FROM_EMAIL || 'no-reply@longkhai.com.vn',
    resendApiKey: process.env.RESEND_API_KEY || '',
    googleScriptUrl: process.env.GOOGLE_SCRIPT_URL || DEFAULT_GOOGLE_SCRIPT_URL,
    isEnabled: true,
  };

  let resolved: EmailConfig = { ...envConfig };

  // 1. Read from /tmp or company-data/settings/email-config.json on disk
  try {
    const targetFile = fs.existsSync(TMP_CONFIG_PATH) ? TMP_CONFIG_PATH : CONFIG_PATH;
    if (fs.existsSync(targetFile)) {
      const fileData = fs.readFileSync(targetFile, 'utf-8');
      const parsed = JSON.parse(fileData);
      resolved = {
        ...resolved,
        ...parsed,
      };
    }
  } catch (err: any) {
    console.warn('Lỗi đọc email-config.json trên máy chủ:', err.message);
  }

  // 2. Client override if provided
  if (clientConfig) {
    resolved = {
      ...resolved,
      ...clientConfig,
      googleScriptUrl: clientConfig.googleScriptUrl || resolved.googleScriptUrl || DEFAULT_GOOGLE_SCRIPT_URL,
      smtpPassword:
        clientConfig.smtpPassword && clientConfig.smtpPassword !== '********'
          ? clientConfig.smtpPassword
          : resolved.smtpPassword || '',
    };
  }

  // 3. Always guarantee googleScriptUrl fallback
  if (!resolved.googleScriptUrl) {
    resolved.googleScriptUrl = DEFAULT_GOOGLE_SCRIPT_URL;
  }

  return resolved;
}

function stripInlineDataImages(rawHtml: string): string {
  return (rawHtml || '').replace(
    /src="data:image\/[^"]+"/gi,
    'src="" alt="(Hình ảnh đính kèm - vui lòng xem trên Cổng Portal)"'
  );
}

async function sendViaGoogleScript(
  url: string,
  payload: { toEmail: string; subject: string; html: string; text: string; senderName: string }
): Promise<{ success: boolean; message: string }> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);
  try {
    const scriptRes = await fetch(url.trim(), {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
      redirect: 'follow',
      signal: controller.signal,
    });

    const scriptText = await scriptRes.text();
    let scriptData: any = null;
    try {
      scriptData = JSON.parse(scriptText);
    } catch {}

    if (scriptData) {
      if (scriptRes.ok && scriptData.success !== false) {
        return {
          success: true,
          message:
            scriptData.message ||
            `Đã chuyển tiếp và gửi email thành công tới ${payload.toEmail} qua Google Apps Script Relay!`,
        };
      }
      throw new Error(scriptData.message || `Google Apps Script trả về lỗi (HTTP ${scriptRes.status})`);
    }

    const looksLikeErrorPage =
      !scriptRes.ok ||
      /(<!doctype|<html|Exception:|Service invoked too many times|Authorization is required|TypeError:|SyntaxError:)/i.test(
        scriptText
      );
    if (looksLikeErrorPage) {
      const snippet = scriptText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180);
      throw new Error(
        `Google Apps Script trả về phản hồi lỗi (HTTP ${scriptRes.status})${snippet ? `: ${snippet}` : ''}`
      );
    }

    return {
      success: true,
      message: `Đã chuyển tiếp và gửi email thành công tới ${payload.toEmail} qua Google Apps Script Relay!`,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { toEmail, subject, html, text, emailConfig } = body as {
      toEmail: string;
      subject: string;
      html: string;
      text?: string;
      type?: string;
      docId?: string;
      employeeName?: string;
      emailConfig?: EmailConfig;
    };

    const cleanToEmail = (toEmail || '').trim().toLowerCase();
    if (!cleanToEmail || !cleanToEmail.includes('@')) {
      return NextResponse.json(
        { success: false, message: 'Thiếu hoặc sai địa chỉ email người nhận (Trưởng bộ phận)' },
        { status: 400 }
      );
    }

    const activeConfig = resolveServerEmailConfig(emailConfig);
    // Persist activeConfig to /tmp/email-config.json for serverless cross-endpoint availability
    if (activeConfig.googleScriptUrl) {
      try {
        fs.writeFileSync(TMP_CONFIG_PATH, JSON.stringify(activeConfig, null, 2), 'utf-8');
      } catch {}
    }
    const host = activeConfig.smtpHost || 'smtp.office365.com';
    const port = Number(activeConfig.smtpPort || 587);
    const user = activeConfig.smtpUser?.trim();
    const pass = activeConfig.smtpPassword?.trim();
    const senderName = activeConfig.senderName || 'Cổng Thông Tin Long Khải';
    const senderEmail = activeConfig.senderEmail || user || 'no-reply@longkhai.vn';

    // Google Apps Script Relay has strict payload/htmlBody limits.
    // Strip inline data:image URLs if HTML exceeds 150,000 chars.
    let safeHtml = html || '';
    if (safeHtml.length > 150000) {
      safeHtml = stripInlineDataImages(safeHtml);
    }

    // 1. If Google Apps Script Relay is provided (Phương án 1 - Khuyên dùng)
    const googleScriptUrl =
      activeConfig.googleScriptUrl || process.env.GOOGLE_SCRIPT_URL || DEFAULT_GOOGLE_SCRIPT_URL;
    if (googleScriptUrl && googleScriptUrl.trim()) {
      try {
        const result = await sendViaGoogleScript(googleScriptUrl, {
          toEmail: cleanToEmail,
          subject,
          html: safeHtml,
          text: text || '',
          senderName,
        });
        return NextResponse.json(result);
      } catch (firstErr: any) {
        // Automatic retry once without inline data:image base64 if the email contained embedded images
        if (/src="data:image\//i.test(safeHtml)) {
          console.warn('Gửi GAS kèm ảnh thất bại, đang thử gửi lại không kèm ảnh base64:', firstErr?.message);
          try {
            const strippedHtml = stripInlineDataImages(safeHtml);
            const retryResult = await sendViaGoogleScript(googleScriptUrl, {
              toEmail: cleanToEmail,
              subject,
              html: strippedHtml,
              text: text || '',
              senderName,
            });
            return NextResponse.json({
              ...retryResult,
              message: `Đã gửi email tới ${cleanToEmail} (không nhúng ảnh trực tiếp để đảm bảo gửi thành công — vui lòng mở ảnh trên Portal).`,
            });
          } catch (retryErr: any) {
            console.error('Lỗi gửi lại qua Google Script (đã bỏ ảnh):', retryErr);
            throw new Error(
              `Lỗi kết nối Google Apps Script Relay: ${retryErr?.message || firstErr?.message || 'Không thể gửi'}`
            );
          }
        }
        console.error('Lỗi gửi qua Google Script:', firstErr);
        throw new Error(`Lỗi kết nối Google Apps Script Relay: ${firstErr?.message || 'Không thể gửi'}`);
      }
    }

    // 2. If SMTP credentials (user and password) are provided
    if (user && pass && pass !== '********') {
      const isPort465 = port === 465;

      const transporter = nodemailer.createTransport({
        host,
        port,
        secure: isPort465, // true for 465, false for 587
        auth: {
          user,
          pass,
        },
        tls: {
          rejectUnauthorized: false,
        },
      });

      const info = await transporter.sendMail({
        from: `"${senderName}" <${senderEmail}>`,
        to: cleanToEmail,
        subject,
        text: text || '',
        html,
      });

      return NextResponse.json({
        success: true,
        message: `Đã gửi email thông báo phê duyệt thành công tới ${cleanToEmail} (MessageId: ${info.messageId})`,
      });
    }

    // 2. If Resend API Key is provided
    const resendKey = activeConfig.resendApiKey || process.env.RESEND_API_KEY;
    if (resendKey) {
      const fromAddress = activeConfig.senderEmail && activeConfig.senderEmail.includes('@')
        ? `"${senderName}" <${activeConfig.senderEmail}>`
        : `"${senderName}" <onboarding@resend.dev>`;

      const resendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [cleanToEmail],
          subject,
          text: text || '',
          html,
        }),
      });

      const resendData = await resendRes.json();
      if (!resendRes.ok) {
        throw new Error(resendData.message || 'Lỗi gửi email qua Resend API');
      }

      return NextResponse.json({
        success: true,
        message: `Đã gửi email thành công tới ${cleanToEmail} qua Resend API`,
      });
    }

    // 3. Direct Zero-Config Delivery via Recipient MX Server (e.g. Microsoft 365 Exchange for @longkhai.com.vn)
    try {
      const domain = cleanToEmail.split('@')[1]?.toLowerCase();
      let mxHost = '';
      if (domain === 'longkhai.com.vn') {
        mxHost = 'longkhai-com-vn.mail.protection.outlook.com';
      } else if (domain) {
        const { promises: dnsPromises } = await import('dns');
        const mxList = await dnsPromises.resolveMx(domain).catch(() => []);
        if (mxList && mxList.length > 0) {
          mxList.sort((a, b) => a.priority - b.priority);
          mxHost = mxList[0].exchange;
        }
      }

      if (mxHost) {
        const directTransporter = nodemailer.createTransport({
          host: mxHost,
          port: 25,
          secure: false,
          connectionTimeout: 4000,
          greetingTimeout: 4000,
          socketTimeout: 4000,
          tls: { rejectUnauthorized: false },
        });

        const info = await directTransporter.sendMail({
          from: `"${senderName}" <no-reply@longkhai.com.vn>`,
          to: cleanToEmail,
          subject,
          html,
        });

        console.log(`[DIRECT MX EMAIL SENT] To: ${cleanToEmail} via ${mxHost} (Id: ${info.messageId})`);
        return NextResponse.json({
          success: true,
          message: `Đã tự động gửi email thành công tới ${cleanToEmail}`,
        });
      }
    } catch (mxErr: any) {
      console.warn(`[DIRECT MX FAILED] To: ${cleanToEmail} - ${mxErr.message}`);
    }

    // 4. If neither SMTP, Resend, nor MX succeeded: notify client accurately
    return NextResponse.json({
      success: false,
      notConfigured: true,
      message: `Chưa cấu hình tài khoản gửi Email (SMTP/Resend) trong Cài đặt hệ thống, hoặc máy chủ không thể gửi trực tiếp qua cổng 25 (môi trường máy chủ Vercel chặn cổng 25). Vui lòng cấu hình tài khoản gửi email trong mục Cài Đặt.`,
    });
  } catch (error: any) {
    console.error('Lỗi API send-email:', error);
    return NextResponse.json(
      {
        success: false,
        message: `Lỗi kết nối máy chủ gửi mail: ${error.message || 'Không xác định'}`,
      },
      { status: 500 }
    );
  }
}
