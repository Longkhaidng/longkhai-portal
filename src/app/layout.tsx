import type { Metadata, Viewport } from "next";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8fafc" },
    { media: "(prefers-color-scheme: dark)", color: "#090d16" },
  ],
};

export const metadata: Metadata = {
  title: "LONG KHẢI PORTAL - Cổng Thông Tin & Điều Hành Nhà Máy",
  description:
    "Cổng thông tin quản lý biểu mẫu điện tử, kiểm tra PCCC định kỳ, đơn nghỉ phép, xác nhận công, ra vào cổng và kiến trúc lưu trữ dữ liệu GitHub JSON cho nhà máy sản xuất.",
  icons: {
    icon: "/logo.png",
    shortcut: "/logo.png",
    apple: "/logo.png",
  },
};

const BOOT_GUARD_SCRIPT = `(function () {
  try {
    if (typeof globalThis === 'undefined' && typeof window !== 'undefined') {
      window.globalThis = window;
    }
    if (!Array.prototype.at) {
      Object.defineProperty(Array.prototype, 'at', {
        value: function (n) {
          var len = this.length >>> 0;
          var k = Math.trunc ? Math.trunc(Number(n) || 0) : parseInt(n, 10) || 0;
          if (k < 0) k += len;
          if (k < 0 || k >= len) return undefined;
          return this[k];
        },
        writable: true,
        configurable: true,
        enumerable: false
      });
    }
    if (!String.prototype.at) {
      Object.defineProperty(String.prototype, 'at', {
        value: function (n) {
          var s = String(this);
          var len = s.length;
          var k = Math.trunc ? Math.trunc(Number(n) || 0) : parseInt(n, 10) || 0;
          if (k < 0) k += len;
          if (k < 0 || k >= len) return undefined;
          return s.charAt(k);
        },
        writable: true,
        configurable: true,
        enumerable: false
      });
    }
    if (!Object.hasOwn) {
      Object.hasOwn = function (obj, prop) {
        if (obj === null || obj === undefined) {
          throw new TypeError('Cannot convert undefined or null to object');
        }
        return Object.prototype.hasOwnProperty.call(Object(obj), prop);
      };
    }
    if (!String.prototype.replaceAll) {
      String.prototype.replaceAll = function (search, replacement) {
        var str = String(this);
        if (search instanceof RegExp) {
          if (!search.global) {
            throw new TypeError('String.prototype.replaceAll called with a non-global RegExp argument');
          }
          return str.replace(search, replacement);
        }
        return str.split(String(search)).join(typeof replacement === 'function' ? function () { return replacement.apply(null, arguments); } : String(replacement));
      };
    }

    var bootErrors = window.__LK_BOOT_ERRORS__ || (window.__LK_BOOT_ERRORS__ = []);
    function pushErr(msg) {
      try {
        if (!msg || bootErrors.length >= 3) return;
        var text = String(msg).slice(0, 220);
        for (var i = 0; i < bootErrors.length; i++) {
          if (bootErrors[i] === text) return;
        }
        bootErrors.push(text);
      } catch (e) {}
    }

    window.addEventListener('error', function (ev) {
      try {
        if (ev && ev.message) {
          pushErr(ev.message + (ev.filename ? ' (' + ev.filename.split('/').pop() + ':' + (ev.lineno || 0) + ')' : ''));
        } else if (ev && ev.target && ev.target.src) {
          pushErr('Script load failed: ' + String(ev.target.src).split('/').pop());
        }
      } catch (e) {}
    }, true);

    window.addEventListener('unhandledrejection', function (ev) {
      try {
        var reason = ev && ev.reason;
        if (reason) {
          pushErr('Promise: ' + (reason.message || String(reason)));
        }
      } catch (e) {}
    });

    setTimeout(function () {
      try {
        if (window.__LK_BOOTED__) return;
        var screen = document.getElementById('lk-boot-screen');
        if (!screen || document.getElementById('lk-boot-fallback')) return;

        var box = document.createElement('div');
        box.id = 'lk-boot-fallback';
        box.style.cssText = 'margin-top:24px;max-width:340px;width:100%;display:flex;flex-direction:column;align-items:center;gap:10px;font-family:-apple-system,BlinkMacSystemFont,sans-serif;';

        var msg = document.createElement('p');
        msg.style.cssText = 'font-size:12px;color:#cbd5e1;line-height:1.5;margin:0;';
        msg.textContent = 'Trang khởi động chậm hoặc trình duyệt đang tạm dừng tải dữ liệu.';
        box.appendChild(msg);

        var btnRow = document.createElement('div');
        btnRow.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:center;gap:8px;width:100%;margin-top:4px;';

        var reloadBtn = document.createElement('button');
        reloadBtn.type = 'button';
        reloadBtn.textContent = 'Tải lại trang';
        reloadBtn.style.cssText = 'padding:10px 16px;border-radius:12px;border:none;background:#2563eb;color:#ffffff;font-size:12px;font-weight:700;cursor:pointer;';
        reloadBtn.onclick = function () {
          try {
            var sep = window.location.search ? '&' : '?';
            window.location.replace(window.location.pathname + window.location.search + sep + '_r=' + new Date().getTime());
          } catch (e) {
            window.location.reload();
          }
        };
        btnRow.appendChild(reloadBtn);

        var clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.textContent = 'Xóa bộ nhớ đệm & Tải lại';
        clearBtn.style.cssText = 'padding:10px 14px;border-radius:12px;border:1px solid #334155;background:#1e293b;color:#e2e8f0;font-size:12px;font-weight:600;cursor:pointer;';
        clearBtn.onclick = function () {
          try {
            if (window.localStorage) {
              var toRemove = [];
              for (var i = 0; i < window.localStorage.length; i++) {
                var k = window.localStorage.key(i);
                if (k && k.indexOf('lk_portal_') === 0) toRemove.push(k);
              }
              for (var j = 0; j < toRemove.length; j++) {
                window.localStorage.removeItem(toRemove[j]);
              }
            }
          } catch (e) {}
          try {
            window.location.replace(window.location.pathname + '?_r=' + new Date().getTime());
          } catch (e2) {
            window.location.reload();
          }
        };
        btnRow.appendChild(clearBtn);
        box.appendChild(btnRow);

        var tip = document.createElement('p');
        tip.style.cssText = 'font-size:11px;color:#94a3b8;line-height:1.45;margin:6px 0 0 0;background:rgba(30,41,59,0.7);border:1px solid #334155;border-radius:10px;padding:8px 10px;';
        tip.textContent = 'Nếu đang mở trong Zalo trên iPhone: bấm dấu ••• ở góc trên phải → chọn Mở bằng Safari.';
        box.appendChild(tip);

        if (bootErrors.length > 0) {
          var errBox = document.createElement('pre');
          errBox.style.cssText = 'margin:4px 0 0 0;padding:8px 10px;width:100%;max-height:120px;overflow:auto;text-align:left;font-size:10px;line-height:1.35;color:#fda4af;background:#020617;border:1px solid #4c0519;border-radius:8px;white-space:pre-wrap;word-break:break-word;';
          errBox.textContent = bootErrors.join('\\n') + '\\nUA: ' + (navigator.userAgent || '').slice(0, 90);
          box.appendChild(errBox);
        }

        screen.appendChild(box);
      } catch (e) {}
    }, 7000);
  } catch (e) {}
})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" suppressHydrationWarning className="h-full">
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT_GUARD_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col font-sans antialiased bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-x-clip">
        {children}
      </body>
    </html>
  );
}
