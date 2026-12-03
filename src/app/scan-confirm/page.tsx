'use client';

import React, { Suspense, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { Html5Qrcode } from 'html5-qrcode';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  ShieldCheck,
  User,
  Building,
  Calendar,
  LogIn,
  LogOut,
  QrCode,
  FileText,
  CreditCard,
  Briefcase,
  AlertCircle,
  ArrowRight,
  Package,
  UtensilsCrossed,
  Camera,
  RefreshCw,
  Search,
  Lock,
  KeyRound,
  ScanLine,
  Check,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatDate, formatDateTime } from '@/lib/utils';
import { ISSUE_TYPE_LABELS } from '@/types/attendance';
import { checkFoodQrValidity } from '@/types/food-registration';
import { isMaternityGatePass, getMaternitySubTypeLabel, checkMaternityGatePassValidity } from '@/types/gatePass';
import { storage } from '@/lib/storage';
import { User as UserType } from '@/types/user';
import { isSecurityRole } from '@/lib/permissions';

// Parse QR Code content to extract document ID and type
function parseQrCodeContent(text: string): { id: string; type?: 'gate_pass' | 'attendance' | 'food' } {
  const trimmed = text.trim();
  try {
    if (trimmed.includes('http://') || trimmed.includes('https://') || trimmed.includes('/scan-confirm')) {
      const url = new URL(trimmed.startsWith('http') ? trimmed : `https://longkhai-portal.vercel.app${trimmed}`);
      const id = url.searchParams.get('id') || url.searchParams.get('code') || '';
      const type = (url.searchParams.get('type') as any) || undefined;
      if (id) return { id: id.trim().toUpperCase(), type };
    }
  } catch {}

  if (trimmed.startsWith('LONGKHAI_GATEPASS:')) {
    const parts = trimmed.split(':');
    return { id: (parts[1] || trimmed).trim().toUpperCase(), type: 'gate_pass' };
  }

  const upper = trimmed.toUpperCase();
  if (upper.startsWith('TP')) return { id: upper, type: 'food' };
  if (upper.startsWith('GP')) return { id: upper, type: 'gate_pass' };
  if (upper.startsWith('ATT')) return { id: upper, type: 'attendance' };

  return { id: upper };
}

const SESSION_KEY = 'lk_portal_active_session_empid';

function getSavedSessionUser(): UserType | null {
  try {
    if (typeof window === 'undefined') return null;
    const savedEmpId = localStorage.getItem(SESSION_KEY);
    if (!savedEmpId) return null;
    const cleanId = savedEmpId.toUpperCase() === 'ADMIN01' ? '2265' : savedEmpId;
    const users = storage.getUsers();
    return users.find((u) => u.id.toLowerCase() === cleanId.toLowerCase() && u.isActive) || null;
  } catch {
    return null;
  }
}

function saveSessionUser(user: UserType | null) {
  try {
    if (typeof window === 'undefined') return;
    if (user) {
      localStorage.setItem(SESSION_KEY, user.id);
    } else {
      localStorage.removeItem(SESSION_KEY);
    }
  } catch {}
}

// Format Realtime in Vietnam
function getVietnamTimeNow(): string {
  return new Date().toLocaleTimeString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function ScanConfirmContent() {
  const searchParams = useSearchParams();
  const rawIdFromUrl = searchParams.get('id') || searchParams.get('code') || '';
  const paramTypeFromUrl = searchParams.get('type') as 'gate_pass' | 'attendance' | 'food' | null;

  // Authentication State
  const [currentUser, setCurrentUser] = useState<UserType | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  // Login Form State
  const [loginId, setLoginId] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Document State
  const [currentDocId, setCurrentDocId] = useState<string>(rawIdFromUrl);
  const [currentDocType, setCurrentDocType] = useState<'gate_pass' | 'attendance' | 'food' | null>(paramTypeFromUrl);
  const [isLoadingDoc, setIsLoadingDoc] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [docData, setDocData] = useState<any>(null);
  const [docType, setDocType] = useState<'gate_pass' | 'attendance' | 'food'>('gate_pass');
  const [employeeInfo, setEmployeeInfo] = useState<any>(null);
  const [managerInfo, setManagerInfo] = useState<any>(null);

  // Security Action States
  const [guardNote, setGuardNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [rejectPromptOpen, setRejectPromptOpen] = useState(false);
  const [rejectReasonInput, setRejectReasonInput] = useState('');

  // Result Modal
  const [resultModal, setResultModal] = useState<{
    show: boolean;
    success: boolean;
    title: string;
    message: string;
  } | null>(null);

  // QR Scanner States for next scan
  const [scannerActive, setScannerActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCodeInput, setManualCodeInput] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  // Memoized date strings and confirmation logs (placed unconditionally before early returns to satisfy Rules of Hooks)
  const todayStrVN = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
    } catch {
      return new Date().toISOString().slice(0, 10);
    }
  }, []);

  const todayConfirmedLogs = useMemo(() => {
    if (!docData || !Array.isArray(docData.entryLogs)) return [];
    return docData.entryLogs.filter((l: any) => {
      if (!l.timestamp || l.action !== 'confirmed') return false;
      try {
        const logDateVN = new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Ho_Chi_Minh',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(new Date(l.timestamp));
        return logDateVN === todayStrVN;
      } catch {
        return false;
      }
    });
  }, [docData, todayStrVN]);

  // Fallback to Web Speech API if offline or API error
  const fallbackSpeechSynthesis = useCallback((textToSpeak: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setIsSpeaking(false);
      return;
    }
    try {
      window.speechSynthesis.cancel();
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
      const utterance = new SpeechSynthesisUtterance(textToSpeak);
      utterance.lang = 'vi-VN';
      utterance.rate = 0.95;
      utterance.pitch = 1.0;
      const voices = window.speechSynthesis.getVoices();
      const viVoice = voices.find((v) => v.lang.toLowerCase().includes('vi'));
      if (viVoice) utterance.voice = viVoice;

      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);

      window.speechSynthesis.speak(utterance);
    } catch {
      setIsSpeaking(false);
    }
  }, []);

  // Helper Vietnamese Text-to-Speech using high-quality /api/tts endpoint with SpeechSynthesis fallback
  const playFoodAudio = useCallback((empName: string, food: string) => {
    if (typeof window === 'undefined') return;

    // Clean text for natural Vietnamese speech
    const cleanFood = food
      .replace(/\+/g, ' và ')
      .replace(/\//g, ' hoặc ')
      .replace(/\(.*?\)/g, '')
      .replace(/SL:\s*\d+/gi, '')
      .trim();
    const textToSpeak = `${empName}. ${cleanFood}`;

    setIsSpeaking(true);
    setAutoplayBlocked(false);

    try {
      if (!audioPlayerRef.current) {
        audioPlayerRef.current = new Audio();
      }
      const audio = audioPlayerRef.current;
      audio.pause();
      audio.currentTime = 0;
      audio.src = `/api/tts?text=${encodeURIComponent(textToSpeak)}`;

      audio.onended = () => {
        setIsSpeaking(false);
        setAutoplayBlocked(false);
      };

      audio.onerror = () => {
        console.warn('TTS API error, falling back to Web Speech API');
        fallbackSpeechSynthesis(textToSpeak);
      };

      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            setAutoplayBlocked(false);
          })
          .catch((err) => {
            console.warn('Autoplay blocked by mobile browser policy:', err);
            setAutoplayBlocked(true);
            setIsSpeaking(false);
            // Attempt speech synthesis fallback
            fallbackSpeechSynthesis(textToSpeak);
          });
      }
    } catch (err) {
      console.warn('Audio play error:', err);
      fallbackSpeechSynthesis(textToSpeak);
    }
  }, [fallbackSpeechSynthesis]);

  // Unlock audio on the first user interaction (touch or click) on the page
  useEffect(() => {
    const unlockAudio = () => {
      try {
        if (!audioPlayerRef.current) {
          audioPlayerRef.current = new Audio();
        }
        if (window.speechSynthesis && window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
      } catch {}
    };

    window.addEventListener('touchstart', unlockAudio, { once: true, passive: true });
    window.addEventListener('click', unlockAudio, { once: true, passive: true });
    return () => {
      window.removeEventListener('touchstart', unlockAudio);
      window.removeEventListener('click', unlockAudio);
    };
  }, []);

  // Check login on mount
  useEffect(() => {
    try {
      const u = getSavedSessionUser();
      if (u) {
        setCurrentUser(u);
      }
    } catch (e) {
      console.warn('Error reading user session', e);
    } finally {
      setAuthChecked(true);
    }
  }, []);

  // Fetch document by ID
  const fetchDoc = useCallback((idToFetch: string, typeHint?: 'gate_pass' | 'attendance' | 'food' | null) => {
    if (!idToFetch) {
      setDocData(null);
      setIsLoadingDoc(false);
      return;
    }

    setIsLoadingDoc(true);
    setErrorMsg(null);

    const query = new URLSearchParams({ id: idToFetch });
    if (typeHint) query.set('type', typeHint);

    fetch(`/api/scan-confirm?${query.toString()}`)
      .then((res) => res.json())
      .then((data) => {
        if (!data.success) {
          setErrorMsg(data.message || 'Không tìm thấy phiếu trên hệ thống.');
          setDocData(null);
          return;
        }
        setDocData(data.record);
        setDocType(data.type);
        setEmployeeInfo(data.employee);
        setManagerInfo(data.manager);

        if (data.type === 'food' && data.record) {
          const rec = data.record;
          const foodName =
            rec.category === 'medicine_drink'
              ? 'Nước thuốc'
              : rec.category === 'pregnant'
              ? (rec.foodDetails || 'Bánh và Sữa hoặc Trái cây và Sữa')
              : (rec.foodDetails || 'Thực phẩm');
          playFoodAudio(rec.employeeName, foodName);
        }
      })
      .catch((err) => {
        setErrorMsg(err.message || 'Lỗi kết nối máy chủ.');
        setDocData(null);
      })
      .finally(() => {
        setIsLoadingDoc(false);
      });
  }, [playFoodAudio]);

  // Load document when currentDocId changes or on init
  useEffect(() => {
    if (currentDocId) {
      fetchDoc(currentDocId, currentDocType);
    } else {
      setDocData(null);
    }
  }, [currentDocId, currentDocType, fetchDoc]);

  // Handle Login
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setIsLoggingIn(true);

    try {
      const cleanId = loginId.trim();
      const cleanPass = loginPassword.trim();
      if (!cleanId || !cleanPass) {
        setLoginError('Vui lòng nhập Mã số nhân viên và Mật khẩu.');
        setIsLoggingIn(false);
        return;
      }

      await storage.syncFromServer();
      const users = storage.getUsers();
      const user = users.find((u) => u.id.toLowerCase() === cleanId.toLowerCase());

      if (!user) {
        setLoginError('Mã số nhân viên không tồn tại trong hệ thống.');
        setIsLoggingIn(false);
        return;
      }

      if (user.password !== cleanPass) {
        setLoginError('Mật khẩu không chính xác.');
        setIsLoggingIn(false);
        return;
      }

      // Check security role or authorized staff
      if (!isSecurityRole(user) && user.role !== 'admin' && user.role !== 'manager' && user.role !== 'hr' && user.role !== 'ehs') {
        setLoginError('Tài khoản của bạn không có quyền xác nhận tại cổng bảo vệ. Vui lòng đăng nhập tài khoản Bảo vệ hoặc Quản trị viên.');
        setIsLoggingIn(false);
        return;
      }

      saveSessionUser(user);
      setCurrentUser(user);

      // If docId is pending, trigger fetch
      if (currentDocId && !docData) {
        fetchDoc(currentDocId, currentDocType);
      }
    } catch (err: any) {
      setLoginError(err.message || 'Lỗi xử lý đăng nhập.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Handle Logout
  const handleLogout = () => {
    if (confirm('Bạn có chắc chắn muốn đăng xuất tài khoản bảo vệ?')) {
      saveSessionUser(null);
      setCurrentUser(null);
      setDocData(null);
    }
  };

  // Live Camera Scanner management
  const startCameraScanner = useCallback(async () => {
    setCameraError(null);
    try {
      if (!scannerRef.current) {
        scannerRef.current = new Html5Qrcode('guard-live-qr-reader');
      }

      if (scannerRef.current.isScanning) {
        return;
      }

      setScannerActive(true);
      await scannerRef.current.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        (decodedText) => {
          if (decodedText.includes('gas_inspection') || decodedText.includes('stationId=')) {
            window.location.href = decodedText.startsWith('http') ? decodedText : `/?tab=gas_inspection&scan=true`;
            return;
          }
          if (decodedText.includes('pccc') || decodedText.includes('PCCC') || /HT-(CO2|BOT|TB|TC|NUT|CHUONG)/i.test(decodedText)) {
            let cleanId = decodedText;
            if (decodedText.includes('pccc=')) {
              cleanId = decodedText.split('pccc=')[1].split('&')[0];
            } else {
              cleanId = decodedText.replace(/^PCCC:/i, '').trim();
            }
            window.location.href = `/?tab=pccc&pccc=${encodeURIComponent(cleanId)}`;
            return;
          }
          const parsed = parseQrCodeContent(decodedText);
          if (parsed.id) {
            // Stop camera and load document
            if (scannerRef.current && scannerRef.current.isScanning) {
              scannerRef.current.stop().then(() => {
                setScannerActive(false);
              }).catch(() => {});
            }
            setCurrentDocId(parsed.id);
            setCurrentDocType(parsed.type || null);
            fetchDoc(parsed.id, parsed.type || null);
          }
        },
        () => {}
      );
    } catch (err: any) {
      console.warn('Cannot start camera scanner:', err);
      setCameraError('Không thể mở camera trên trình duyệt. Bạn có thể nhập mã phiếu vào ô bên dưới.');
      setScannerActive(false);
    }
  }, [fetchDoc]);

  const stopCameraScanner = useCallback(async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
      } catch {}
      setScannerActive(false);
    }
  }, []);

  // When view changes to scanner (docData is null and user logged in), auto-start camera
  useEffect(() => {
    if (currentUser && !docData && !isLoadingDoc) {
      const timer = setTimeout(() => {
        startCameraScanner();
      }, 300);
      return () => {
        clearTimeout(timer);
        stopCameraScanner();
      };
    } else {
      stopCameraScanner();
    }
  }, [currentUser, docData, isLoadingDoc, startCameraScanner, stopCameraScanner]);

  // Handle manual code search
  const handleManualSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = manualCodeInput.trim().toUpperCase();
    if (!clean) return;
    if (clean.includes('GAS') || clean.includes('TRAM-GAS')) {
      window.location.href = `/?tab=gas_inspection&scan=true`;
      return;
    }
    if (clean.includes('PCCC') || /HT-(CO2|BOT|TB|TC|NUT|CHUONG)/i.test(clean)) {
      const cleanId = clean.replace(/^PCCC:/i, '').trim();
      window.location.href = `/?tab=pccc&pccc=${encodeURIComponent(cleanId)}`;
      return;
    }
    const parsed = parseQrCodeContent(clean);
    setCurrentDocId(parsed.id);
    setCurrentDocType(parsed.type || null);
    fetchDoc(parsed.id, parsed.type || null);
    setManualCodeInput('');
  };

  // Handle Food Action (Confirm or Reject)
  const handleFoodAction = (action: 'confirm' | 'reject', rejectReason?: string) => {
    if (!docData || !currentUser) return;
    setIsSubmitting(true);

    const actualTimeVN = getVietnamTimeNow();
    const payload = {
      type: 'food',
      id: docData.id,
      action,
      guardName: currentUser.name || 'Bảo vệ cổng',
      guardId: currentUser.id,
      actualTime: actualTimeVN,
      note: action === 'confirm'
        ? (guardNote.trim() || 'Đã kiểm tra thực phẩm đảm bảo ATVSTP, đóng gói kín')
        : (rejectReason || guardNote.trim() || 'Thực phẩm không đúng với đăng ký'),
    };

    fetch('/api/scan-confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setDocData(data.record);
          try {
            if (typeof window !== 'undefined') {
              const localFood = localStorage.getItem('lk_portal_food_registrations');
              const list = localFood ? JSON.parse(localFood) : [];
              const idx = list.findIndex((f: any) => f.id === data.record.id);
              if (idx >= 0) list[idx] = data.record;
              else list.unshift(data.record);
              localStorage.setItem('lk_portal_food_registrations', JSON.stringify(list));
              window.dispatchEvent(new Event('food_registrations_updated'));
            }
          } catch {}

          setResultModal({
            show: true,
            success: action === 'confirm',
            title: action === 'confirm' ? 'Xác Nhận Cho Mang Vào Thành Công' : 'Đã Từ Chối Cho Mang Vào',
            message: data.message || `Bảo vệ ${currentUser.name} đã ${action === 'confirm' ? 'xác nhận' : 'từ chối'} cho nhân viên ${docData.employeeName} mang thực phẩm lúc ${actualTimeVN}.`,
          });
          setRejectPromptOpen(false);
        } else {
          setResultModal({
            show: true,
            success: false,
            title: 'Lỗi xác nhận',
            message: data.message || 'Có lỗi xảy ra khi xác nhận.',
          });
        }
      })
      .catch((err) => {
        setResultModal({
          show: true,
          success: false,
          title: 'Lỗi kết nối',
          message: err.message || 'Không thể kết nối máy chủ.',
        });
      })
      .finally(() => {
        setIsSubmitting(false);
      });
  };

  // Handle Gate Pass Action
  const handleGatePassAction = (action: 'depart' | 'return') => {
    if (!docData || !currentUser) return;
    setIsSubmitting(true);

    const actualTimeVN = getVietnamTimeNow();
    const payload = {
      type: 'gate_pass',
      id: docData.id,
      action,
      actualTime: new Date().toISOString(),
      guardName: currentUser.name || 'Bảo vệ cổng',
      guardId: currentUser.id,
      note: guardNote.trim() || 'Đã xác nhận kiểm tra vào/ra thực tế qua quét mã QR',
    };

    fetch('/api/scan-confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setDocData(data.record);
          setResultModal({
            show: true,
            success: true,
            title: action === 'depart' ? 'Xác nhận Cho Ra Cổng Thành Công' : 'Xác nhận Đã Vào Cổng Thành Công',
            message: data.message || `Đã ghi nhận thời gian thực tế lúc ${actualTimeVN}.`,
          });
        } else {
          setResultModal({
            show: true,
            success: false,
            title: 'Không thể xác nhận',
            message: data.message || 'Có lỗi xảy ra.',
          });
        }
      })
      .catch((err) => {
        setResultModal({
          show: true,
          success: false,
          title: 'Lỗi kết nối',
          message: err.message || 'Không thể kết nối máy chủ.',
        });
      })
      .finally(() => {
        setIsSubmitting(false);
      });
  };

  // Handle Attendance Action
  const handleAttendanceAction = (actionType: 'check_in' | 'check_out') => {
    if (!docData || !currentUser) return;
    setIsSubmitting(true);

    const actualTimeVN = getVietnamTimeNow();
    const payload = {
      type: 'attendance',
      id: docData.id,
      action: actionType === 'check_in' ? 'confirm_check_in' : 'confirm_check_out',
      actionType,
      time: actualTimeVN,
      guardName: currentUser.name || 'Bảo vệ cổng',
      guardId: currentUser.id,
      note: guardNote.trim() || 'Đã xác nhận kiểm tra vào/ra thực tế qua quét mã QR',
    };

    fetch('/api/scan-confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setDocData(data.record);
          const actionLabel = actionType === 'check_in' ? 'Thời Gian Vào' : 'Thời Gian Ra';
          setResultModal({
            show: true,
            success: true,
            title: `Xác Nhận ${actionLabel} Thực Tế Thành Công`,
            message: data.message || `Đã ghi nhận ${actionLabel.toLowerCase()} thực tế lúc ${actualTimeVN} cho nhân viên ${docData.employeeName}.`,
          });
        } else {
          setResultModal({
            show: true,
            success: false,
            title: 'Không thể xác nhận',
            message: data.message || 'Có lỗi xảy ra.',
          });
        }
      })
      .catch((err) => {
        setResultModal({
          show: true,
          success: false,
          title: 'Lỗi kết nối',
          message: err.message || 'Không thể kết nối máy chủ.',
        });
      })
      .finally(() => {
        setIsSubmitting(false);
      });
  };

  // Handle Close Modal and Return to Scanner for NEXT PERSON
  const handleNextPerson = () => {
    setResultModal(null);
    setDocData(null);
    setCurrentDocId('');
    setErrorMsg(null);
    setGuardNote('');
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', '/scan-confirm');
    }
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-white">
        <div className="w-10 h-10 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin" />
      </div>
    );
  }

  // =========================================================================
  // CASE 1: GUARD IS NOT LOGGED IN -> DISPLAY SYSTEM LOGIN FORM
  // =========================================================================
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-slate-950 py-8 px-4 flex flex-col items-center justify-center font-sans text-slate-100">
        <div className="bg-slate-900 rounded-3xl max-w-md w-full shadow-2xl border border-slate-800 overflow-hidden text-left animate-in fade-in zoom-in-95 duration-200">
          {/* Header */}
          <div className="bg-gradient-to-r from-slate-950 via-blue-950 to-slate-900 p-6 border-b border-slate-800 text-center">
            <div className="flex justify-center mb-3">
              <div className="w-16 h-16 p-2 rounded-2xl bg-white/95 shadow-lg">
                <img
                  src="/logo.png"
                  alt="Long Khai Logo"
                  className="w-full h-full object-contain"
                />
              </div>
            </div>
            <div className="text-[11px] font-black uppercase tracking-wider text-slate-400 mb-1">
              CN CÔNG TY CỔ PHẦN LONG KHẢI TẠI ĐÀ NẴNG
            </div>
            <h1 className="text-lg font-black tracking-tight text-white flex items-center justify-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
              <span>ĐĂNG NHẬP BẢO VỆ CỔNG</span>
            </h1>
            <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
              Vui lòng đăng nhập bằng Mã số nhân viên và Mật khẩu được cấp để xác nhận mã QR tại cổng bảo vệ.
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleLogin} className="p-6 space-y-4">
            {loginError && (
              <div className="p-3.5 rounded-xl bg-rose-950/60 border border-rose-800 text-xs text-rose-300 flex items-start gap-2.5 animate-in fade-in">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{loginError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                Mã số nhân viên (MSNV) *
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder="Ví dụ: 104, 101, 102..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 font-mono font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <User className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5 pointer-events-none" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                Mật khẩu *
              </label>
              <div className="relative">
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Nhập mật khẩu"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <KeyRound className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5 pointer-events-none" />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoggingIn}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 active:scale-98 text-white font-bold text-xs uppercase tracking-wide flex items-center justify-center gap-2 shadow-lg shadow-emerald-950 transition-all cursor-pointer disabled:opacity-50 mt-2"
            >
              {isLoggingIn ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                  <span>Đang xác thực...</span>
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>Đăng Nhập Vào Hệ Thống</span>
                </>
              )}
            </button>

            <div className="pt-2 text-center text-[11px] text-slate-400">
              Chỉ dành cho Tổ Bảo Vệ & An Ninh nhà máy
            </div>
          </form>
        </div>
      </div>
    );
  }

  // =========================================================================
  // CASE 2: GUARD IS LOGGED IN
  // =========================================================================
  const foodValidity = docType === 'food' && docData ? checkFoodQrValidity(docData) : null;
  const normalizedFoodDetails = docData?.foodDetails
    ? docData.foodDetails.replace(/Bánh \+ Sữa,\s*Trái cây \+ Sữa/gi, 'Bánh + Sữa hoặc Trái cây + Sữa')
    : 'Không có mô tả chi tiết';

  const isMultiDay =
    docType === 'food' &&
    Boolean(docData) &&
    (docData.category === 'pregnant' ||
      docData.category === 'medicine_drink' ||
      Boolean(docData.toDate && docData.toDate !== docData.entryDate));

  const isConfirmedToday = todayConfirmedLogs.length > 0;

  return (
    <div className="min-h-screen bg-slate-950 py-6 px-4 flex flex-col items-center justify-start font-sans text-slate-100">
      <div className="bg-slate-900 rounded-3xl max-w-lg w-full shadow-2xl border border-slate-800 overflow-hidden text-left animate-in fade-in zoom-in-95 duration-200">
        
        {/* Authoritative Header */}
        <div className="bg-gradient-to-r from-slate-950 via-blue-950 to-slate-900 p-5 border-b border-slate-800 text-center relative">
          <div className="flex justify-center mb-2.5">
            <div className="w-13 h-13 p-1.5 rounded-2xl bg-white/95 shadow-lg">
              <img
                src="/logo.png"
                alt="Long Khai Corporation Logo"
                className="w-full h-full object-contain"
              />
            </div>
          </div>
          <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-0.5">
            CN CÔNG TY CỔ PHẦN LONG KHẢI TẠI ĐÀ NẴNG
          </div>
          <h1 className="text-base sm:text-lg font-black tracking-tight text-white flex items-center justify-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
            <span>XÁC NHẬN BẢO VỆ CỔNG (QUÉT MÃ QR)</span>
          </h1>

          {/* Active Guard Status Banner */}
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-500/10 border border-emerald-500/30 rounded-full text-[11px] sm:text-xs font-bold text-emerald-300">
              <User className="w-3.5 h-3.5 text-emerald-400" />
              <span>Bảo vệ: {currentUser.name} ({currentUser.id}) &bull; Đang trực ca</span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="text-[10px] sm:text-[11px] text-slate-400 hover:text-rose-300 underline cursor-pointer ml-1"
            >
              Đổi tài khoản
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-5 sm:p-6 space-y-5">
          {/* 1. Loading State */}
          {isLoadingDoc && (
            <div className="py-12 text-center space-y-4">
              <div className="w-12 h-12 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin mx-auto" />
              <p className="text-sm font-semibold text-slate-400">
                Đang nạp dữ liệu phiếu từ mã QR...
              </p>
            </div>
          )}

          {/* 2. Error State */}
          {!isLoadingDoc && errorMsg && (
            <div className="p-5 rounded-2xl bg-rose-950/40 border border-rose-800/80 text-center space-y-3">
              <XCircle className="w-10 h-10 text-rose-500 mx-auto" />
              <div className="font-bold text-base text-rose-200">Không thể tra cứu phiếu</div>
              <p className="text-sm text-rose-300/90">{errorMsg}</p>
              <button
                type="button"
                onClick={handleNextPerson}
                className="mt-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-sm font-bold cursor-pointer"
              >
                Quét mã khác
              </button>
            </div>
          )}

          {/* 3. DOCUMENT CONFIRMATION VIEW (When docData exists) */}
          {!isLoadingDoc && docData && (
            <>
              {/* Document Identity Banner: Corrected Title according to docType */}
              <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-800/80 border border-slate-700/80">
                <div>
                  <span className="text-[10px] sm:text-xs uppercase font-bold text-slate-400 block">
                    {docType === 'gate_pass'
                      ? 'Phiếu Ra - Vào Cổng'
                      : docType === 'food'
                      ? 'Phiếu Đăng Ký Mang Thực Phẩm'
                      : 'Phiếu Xác Nhận Công Vào - Ra'}
                  </span>
                  <span className="text-lg sm:text-xl font-black font-mono text-emerald-400">
                    {docData.id}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-400 block">Thời gian tạo:</span>
                  <span className="text-xs sm:text-sm font-bold text-slate-300">
                    {docData.createdAt ? new Date(docData.createdAt).toLocaleDateString('vi-VN') : ''}
                  </span>
                </div>
              </div>

              {/* Employee Information Card (Cho các loại phiếu khác, phiếu thực phẩm đã gộp chung bên dưới) */}
              {docType !== 'food' && (
                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800/90 space-y-2.5">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-300 border-b border-slate-800 pb-2">
                    <User className="w-4 h-4 text-blue-400" />
                    <span>THÔNG TIN NGƯỜI LAO ĐỘNG</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 text-sm">
                    <div>
                      <span className="text-slate-400 text-xs block">Họ và tên:</span>
                      <span className="font-bold text-white text-base">
                        {docData.employeeName}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-xs block">Mã số nhân viên:</span>
                      <span className="font-bold font-mono text-blue-400 text-base">
                        {docData.employeeId}
                      </span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-slate-400 text-xs block">Phòng ban / Xưởng:</span>
                      <span className="font-semibold text-slate-200 text-sm">
                        {docData.department}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* DETAILS: FOOD REGISTRATION (GỘP THÔNG TIN NGƯỜI ĐĂNG KÝ VÀ THỰC PHẨM MANG VÀO) */}
              {docType === 'food' && (
                <div className="space-y-3.5">
                  {/* Status Banner (nếu hết hạn, chưa cấp phép, hoặc đã xử lý) */}
                  {foodValidity?.isExpired ? (
                    <div className="p-3 rounded-2xl bg-rose-950/80 border-2 border-rose-500 text-center space-y-1 animate-in fade-in">
                      <AlertTriangle className="w-7 h-7 text-rose-400 mx-auto" />
                      <h4 className="text-xs sm:text-sm font-black text-rose-200 uppercase tracking-wide">
                        Thời hạn đem thực phẩm vào nhà máy đã hết hiệu lực
                      </h4>
                      <p className="text-[11px] sm:text-xs text-rose-300">
                        Mã QR này không còn giá trị sử dụng. Bảo vệ không được phép cho mang vào.
                      </p>
                    </div>
                  ) : !foodValidity?.isValid ? (
                    <div className="p-3 rounded-2xl bg-amber-950/80 border-2 border-amber-500/80 text-center space-y-1 animate-in fade-in">
                      <AlertTriangle className="w-7 h-7 text-amber-400 mx-auto" />
                      <h4 className="text-xs sm:text-sm font-bold text-amber-200 uppercase">
                        Chưa Được Cấp Phép Mang Vào
                      </h4>
                      <p className="text-[11px] sm:text-xs text-amber-300 font-medium">
                        {foodValidity?.message || 'Đơn đăng ký cần được phê duyệt trước khi được phép mang vào.'}
                      </p>
                    </div>
                  ) : !isMultiDay && docData.status === 'confirmed' ? (
                    <div className="p-3 rounded-2xl bg-teal-950/80 border-2 border-teal-500 text-center space-y-1 animate-in fade-in">
                      <CheckCircle2 className="w-7 h-7 text-teal-400 mx-auto" />
                      <h4 className="text-xs sm:text-sm font-black text-teal-200 uppercase tracking-wide">
                        ĐÃ XÁC NHẬN CHO MANG VÀO
                      </h4>
                      <p className="text-[11px] sm:text-xs text-teal-300">
                        Phiếu này đã được bảo vệ xác nhận cho nhân viên mang thực phẩm vào nhà máy.
                      </p>
                    </div>
                  ) : isMultiDay && isConfirmedToday ? (
                    <div className="p-3 rounded-2xl bg-teal-950/80 border-2 border-teal-500 text-center space-y-1 animate-in fade-in">
                      <CheckCircle2 className="w-7 h-7 text-teal-400 mx-auto" />
                      <h4 className="text-xs sm:text-sm font-black text-teal-200 uppercase tracking-wide">
                        HÔM NAY ĐÃ XÁC NHẬN CHO MANG VÀO ({todayConfirmedLogs.length} LẦN)
                      </h4>
                      <p className="text-[11px] sm:text-xs text-teal-300">
                        Lần gần nhất lúc {formatDateTime(todayConfirmedLogs[todayConfirmedLogs.length - 1].timestamp)} bởi bảo vệ {todayConfirmedLogs[todayConfirmedLogs.length - 1].guardName || 'cổng'}.
                      </p>
                      <div className="pt-1 text-[11px] text-teal-200/90 font-medium">
                        {foodValidity.remainingText}
                      </div>
                    </div>
                  ) : docData.status === 'guard_rejected' || docData.status === 'rejected' ? (
                    <div className="p-3 rounded-2xl bg-rose-950/80 border-2 border-rose-500 text-center space-y-1 animate-in fade-in">
                      <XCircle className="w-7 h-7 text-rose-400 mx-auto" />
                      <h4 className="text-xs sm:text-sm font-black text-rose-200 uppercase tracking-wide">
                        ĐÃ TỪ CHỐI TẠI CỔNG
                      </h4>
                      <p className="text-[11px] sm:text-xs text-rose-300">
                        Phiếu này đã bị bảo vệ ghi nhận từ chối cho mang vào nhà máy.
                      </p>
                    </div>
                  ) : (
                    <div className="p-2.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>MÃ QR HỢP LỆ</span>
                      </div>
                      <span className="text-[11px] sm:text-xs font-semibold text-emerald-200">{foodValidity.remainingText}</span>
                    </div>
                  )}

                  {/* Banner cảnh báo nếu trình duyệt di động chặn autoplay âm thanh */}
                  {autoplayBlocked && (
                    <button
                      type="button"
                      onClick={() => {
                        setAutoplayBlocked(false);
                        const foodName =
                          docData.category === 'medicine_drink'
                            ? 'Nước thuốc'
                            : docData.category === 'pregnant'
                            ? (docData.foodDetails || 'Bánh và Sữa hoặc Trái cây và Sữa')
                            : (docData.foodDetails || 'Thực phẩm');
                        playFoodAudio(docData.employeeName, foodName);
                      }}
                      className="w-full p-3.5 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-amber-500/30 animate-pulse transition-all cursor-pointer border border-amber-300"
                    >
                      <Volume2 className="w-5 h-5 shrink-0 animate-bounce" />
                      <span>BẢO VỆ CHẠM VÀO ĐÂY ĐỂ NGHE ĐỌC TÊN &amp; MÓN ĂN</span>
                    </button>
                  )}

                  {/* THẺ THÔNG TIN MANG THỰC PHẨM VÀO */}
                  <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-3 shadow-lg">
                    {/* Header: Tiêu đề + Nút đọc lại + Phân loại */}
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                      <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-200 uppercase tracking-wide">
                        <UtensilsCrossed className="w-4 h-4 text-emerald-400" />
                        <span>Chi tiết mang thực phẩm vào</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {/* Audio speaker button for Guard */}
                        <button
                          type="button"
                          onClick={() => {
                            const foodName =
                              docData.category === 'medicine_drink'
                                ? 'Nước thuốc'
                                : docData.category === 'pregnant'
                                ? (docData.foodDetails || 'Bánh và Sữa hoặc Trái cây và Sữa')
                                : (docData.foodDetails || 'Thực phẩm');
                            playFoodAudio(docData.employeeName, foodName);
                          }}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                            isSpeaking
                              ? 'bg-amber-400 text-slate-950 animate-pulse font-black shadow-md shadow-amber-400/40'
                              : 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 border border-emerald-500/40'
                          }`}
                          title="Đọc to tên người lao động và món ăn"
                        >
                          <Volume2 className={`w-3 h-3 ${isSpeaking ? 'animate-bounce' : ''}`} />
                          <span>{isSpeaking ? 'Đang đọc...' : '🔊 Đọc lại'}</span>
                        </button>
                        <span className="text-[11px] px-2.5 py-0.5 rounded-full font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                          {docData.category === 'pregnant'
                            ? 'Thức ăn mang thai'
                            : docData.category === 'vegetarian'
                            ? 'Món chay'
                            : docData.category === 'medicine_drink'
                            ? 'Nước thuốc'
                            : docData.customCategory ? `Khác (${docData.customCategory})` : 'Khác'}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2.5 text-xs">
                      {/* 1. TÊN NGƯỜI ĐĂNG KÝ & MÃ SỐ NHÂN VIÊN */}
                      <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-bold">Tên người đăng ký:</span>
                          <span className="font-black text-white text-sm sm:text-base block mt-0.5">
                            {docData.employeeName}
                          </span>
                          <span className="text-[11px] text-slate-300 block mt-0.5">
                            Phòng ban: <b className="text-white font-semibold">{docData.department}</b>
                          </span>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-bold">Mã số nhân viên:</span>
                          <span className="font-black font-mono text-blue-400 text-lg sm:text-xl block mt-0.5">
                            {docData.employeeId}
                          </span>
                        </div>
                      </div>

                      {/* 2. CHI TIẾT MÓN ĂN / THỰC PHẨM MANG VÀO */}
                      <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1">
                        <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-bold">
                          {docData.category === 'medicine_drink' ? 'Tên thực phẩm mang vào:' : 'Chi tiết món ăn:'}
                        </span>
                        <div className="text-sm sm:text-base font-black text-emerald-400 whitespace-pre-wrap leading-relaxed">
                          {docData.category === 'medicine_drink'
                            ? 'Nước thuốc'
                            : (normalizedFoodDetails || docData.foodDetails)}
                        </div>
                        {docData.category === 'medicine_drink' && (docData.medicineReason || docData.foodDetails) && (
                          <div className="text-[11px] text-slate-300 pt-1 border-t border-slate-800/60 mt-1">
                            <span className="text-slate-400 font-semibold">Lý do: </span>
                            <span>{docData.medicineReason || docData.foodDetails.replace(/^Nước thuốc\s*\(Lý do:\s*/i, '').replace(/\)$/, '')}</span>
                          </div>
                        )}
                        {docData.category === 'pregnant' && (
                          <div className="text-[11px] text-amber-300/90 italic font-medium pt-1 border-t border-slate-800/60 mt-0.5">
                            * Ghi chú: Mỗi người chỉ được phép mang vào 02 đơn vị cho mỗi loại thực phẩm.
                          </div>
                        )}
                        {docData.notes && (
                          <div className="text-[11px] text-slate-300 pt-1 border-t border-slate-800/60 mt-0.5">
                            <span className="text-slate-400 font-semibold">Ghi chú: </span>{docData.notes}
                          </div>
                        )}

                        {/* Lịch sử xác nhận cho mang vào nhiều ngày */}
                        {isMultiDay && Array.isArray(docData.entryLogs) && docData.entryLogs.length > 0 && (
                          <div className="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800/80 text-[11px] text-slate-300 space-y-1 mt-1">
                            <div className="font-bold text-slate-400 flex items-center justify-between text-[11px]">
                              <span>Lịch sử xác nhận cho mang vào ({docData.entryLogs.length} lần):</span>
                            </div>
                            <div className="max-h-24 overflow-y-auto space-y-1 pr-1 font-mono text-[10px]">
                              {docData.entryLogs.slice().reverse().map((l: any, idx: number) => (
                                <div key={l.id || idx} className="flex items-center justify-between text-slate-300 bg-slate-950/60 px-2 py-1 rounded border border-slate-800/50">
                                  <span className="text-emerald-400">✓ {formatDateTime(l.timestamp)}</span>
                                  <span className="text-slate-400 font-sans">{l.guardName || 'Bảo vệ'}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* 3. NÚT XÁC NHẬN VÀ NÚT TỪ CHỐI */}
                    {foodValidity?.isValid && !foodValidity?.isExpired && docData.status !== 'rejected' && (isMultiDay || (docData.status !== 'confirmed' && docData.status !== 'guard_rejected')) && (
                      <div className="pt-1.5 border-t border-slate-800 space-y-2.5">
                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => handleFoodAction('confirm')}
                            className="py-3 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-98 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/30 transition-all cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>
                              {isSubmitting
                                ? 'ĐANG LƯU...'
                                : isMultiDay
                                ? (isConfirmedToday ? 'Xác nhận cho mang vào thêm' : 'Xác nhận cho mang vào hôm nay')
                                : 'Xác nhận cho mang vào'}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => {
                              setRejectReasonInput('Thực phẩm không đúng với đăng ký');
                              setRejectPromptOpen(true);
                            }}
                            className="py-3 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 active:scale-98 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-rose-600/30 transition-all cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="w-4 h-4 shrink-0" />
                            <span>Từ chối</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* 4. NÚT QUAY LẠI MÀN HÌNH QUÉT MÃ QR */}
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={handleNextPerson}
                        className="w-full py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-98 text-slate-200 hover:text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 border border-slate-700 transition-colors cursor-pointer"
                      >
                        <QrCode className="w-4 h-4 text-emerald-400" />
                        <span>Quay lại màn hình quét mã QR</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* DETAILS: GATE PASS */}
              {docType === 'gate_pass' && (() => {
                const isMaternityGP = isMaternityGatePass(docData);
                const maternityValidity = isMaternityGP ? checkMaternityGatePassValidity(docData) : null;
                return (
                <div className="space-y-4">
                  {/* Maternity Validity Alert */}
                  {isMaternityGP && maternityValidity && !maternityValidity.isValid && (
                    <div className="p-3.5 rounded-2xl bg-rose-950/80 border-2 border-rose-500 text-center space-y-1">
                      <AlertTriangle className="w-7 h-7 text-rose-400 mx-auto" />
                      <div className="font-black text-rose-300 text-sm uppercase">
                        {maternityValidity.isExpired
                          ? 'Phiếu đã hết thời hạn'
                          : maternityValidity.isNotStarted
                          ? 'Chưa đến ngày áp dụng'
                          : 'Phiếu chưa hợp lệ'}
                      </div>
                      <p className="text-xs text-rose-200">{maternityValidity.message}</p>
                    </div>
                  )}

                  {isMaternityGP && maternityValidity?.isValid && (
                    <div className="p-3 rounded-2xl bg-emerald-950/70 border border-emerald-500/70 flex items-center gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                      <div className="text-xs text-emerald-200">
                        <div className="font-bold text-emerald-300">HỢP LỆ &bull; ĐÃ ĐƯỢC TRƯỞNG PHÒNG HCNS DUYỆT</div>
                        <div>
                          Áp dụng: <b>{formatDate(docData.fromDate)} → {formatDate(docData.toDate)}</b> ({getMaternitySubTypeLabel(docData.maternitySubType)})
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800/90 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-300 border-b border-slate-800 pb-2">
                      <Briefcase className="w-4 h-4 text-amber-400" />
                      <span>CHI TIẾT XIN PHÉP RA - VÀO CỔNG</span>
                    </div>

                    <div className="space-y-2 text-xs">
                      <div>
                        <span className="text-slate-400 text-[11px] block">Lý do ra cổng:</span>
                        <span className="font-bold text-amber-300 text-sm">
                          {docData.purpose}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-800/60">
                        <div>
                          <span className="text-slate-400 text-[11px] block">Loại thời gian / Hình thức:</span>
                          <span className="font-semibold text-slate-200">
                            {isMaternityGP
                              ? `Thai sản/Con nhỏ (${getMaternitySubTypeLabel(docData.maternitySubType)})`
                              : docData.timeType === 'nghi_dau_gio'
                              ? 'Nghỉ đầu giờ (Vào trễ)'
                              : docData.timeType === 'nghi_giua_gio'
                              ? 'Nghỉ trong giờ (Ra & Vào lại)'
                              : docData.timeType === 'nghi_cuoi_gio'
                              ? 'Nghỉ cuối giờ (Về sớm)'
                              : 'Trong ca làm việc'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[11px] block">Trạng thái:</span>
                          <span className="font-bold text-emerald-400 uppercase">
                            {docData.status === 'approved' ? 'Đã duyệt' : docData.status}
                          </span>
                        </div>
                        {docData.shift && (
                          <div>
                            <span className="text-slate-400 text-[11px] block">Ca làm việc:</span>
                            <span className="font-semibold text-slate-200">{docData.shift}</span>
                          </div>
                        )}
                        {isMaternityGP && docData.fromDate && docData.toDate && (
                          <div>
                            <span className="text-slate-400 text-[11px] block">Thời gian áp dụng:</span>
                            <span className="font-bold text-emerald-300">
                              {formatDate(docData.fromDate)} → {formatDate(docData.toDate)}
                            </span>
                          </div>
                        )}
                        {isMaternityGP && docData.hrApproverName && (
                          <div className="col-span-2">
                            <span className="text-slate-400 text-[11px] block">Trưởng phòng HCNS phê duyệt:</span>
                            <span className="font-semibold text-blue-300">{docData.hrApproverName}</span>
                          </div>
                        )}
                      </div>

                      {isMaternityGP && Array.isArray(docData.maternityScanLogs) && docData.maternityScanLogs.length > 0 && (
                        <div className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800 text-[11px] text-slate-300 space-y-1 mt-1">
                          <div className="font-bold text-slate-400">
                            Lịch sử bảo vệ xác nhận ({docData.maternityScanLogs.length} lần):
                          </div>
                          <div className="max-h-24 overflow-y-auto space-y-1 pr-1 font-mono text-[10px]">
                            {docData.maternityScanLogs.slice().reverse().map((l: any, idx: number) => (
                              <div key={l.id || idx} className="flex items-center justify-between text-slate-300 bg-slate-950/60 px-2 py-1 rounded border border-slate-800/50">
                                <span className="text-emerald-400">
                                  ✓ {l.action === 'return' ? 'Vào cổng' : 'Ra cổng'}: {formatDateTime(l.timestamp)}
                                </span>
                                <span className="text-slate-400 font-sans">{l.guardName || 'Bảo vệ'}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Gate Pass Action buttons */}
                  <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                    <div className="grid grid-cols-1 gap-2.5">
                      {docData.status === 'approved' &&
                        (!isMaternityGP || maternityValidity?.isValid) &&
                        (docData.timeType === 'nghi_dau_gio' || docData.maternitySubType === 'di_tre') && (
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => handleGatePassAction('return')}
                            className="w-full py-3.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-emerald-950"
                          >
                            <LogIn className="w-4 h-4" />
                            <span>
                              {isSubmitting
                                ? 'ĐANG LƯU...'
                                : isMaternityGP
                                ? 'Xác nhận CHO VÀO CỔNG (Đi trễ - Thai sản/Con nhỏ)'
                                : 'Xác nhận CHO VÀO CỔNG (Nghỉ đầu giờ)'}
                            </span>
                          </button>
                        )}

                      {docData.status === 'approved' &&
                        (!isMaternityGP || maternityValidity?.isValid) &&
                        docData.timeType !== 'nghi_dau_gio' &&
                        docData.maternitySubType !== 'di_tre' && (
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => handleGatePassAction('depart')}
                            className="w-full py-3.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-amber-950"
                          >
                            <LogOut className="w-4 h-4" />
                            <span>
                              {isSubmitting
                                ? 'ĐANG LƯU...'
                                : isMaternityGP
                                ? 'Xác nhận CHO RA CỔNG (Về sớm - Thai sản/Con nhỏ)'
                                : 'Xác nhận cho RA CỔNG'}
                            </span>
                          </button>
                        )}

                      {docData.status === 'departed' && (
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => handleGatePassAction('return')}
                          className="w-full py-3.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-emerald-950"
                        >
                          <LogIn className="w-4 h-4" />
                          <span>{isSubmitting ? 'ĐANG LƯU...' : 'Xác nhận ĐÃ VÀO CỔNG LẠI'}</span>
                        </button>
                      )}

                      {docData.status === 'completed' && (
                        <div className="p-3.5 rounded-xl bg-teal-950/80 border border-teal-500 text-center text-teal-300 font-bold text-xs flex items-center justify-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-teal-400" />
                          <span>Đã xác nhận hoàn tất ra / vào cổng!</span>
                        </div>
                      )}

                      {docData.status === 'rejected' && (
                        <div className="p-3.5 rounded-xl bg-rose-950/80 border border-rose-500 text-center text-rose-300 font-bold text-xs flex items-center justify-center gap-2">
                          <XCircle className="w-4 h-4 text-rose-400" />
                          <span>Phiếu đã bị từ chối</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                );
              })()}

              {/* DETAILS: ATTENDANCE */}
              {docType === 'attendance' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800/90 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-300 border-b border-slate-800 pb-2">
                      <Clock className="w-4 h-4 text-blue-400" />
                      <span>XÁC NHẬN CÔNG VÀO - RA</span>
                    </div>
                    <div className="space-y-2 text-xs">
                      <div>
                        <span className="text-slate-400 text-[11px] block">Lý do quên thẻ:</span>
                        <span className="font-bold text-white">
                          {(ISSUE_TYPE_LABELS as any)[docData.issueType]?.text || 'Quên quẹt thẻ'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-800/60">
                        <div>
                          <span className="text-slate-400 text-[11px] block">Ngày & Ca:</span>
                          <span className="font-semibold text-slate-200">
                            {formatDate(docData.date)} ({docData.shift})
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[11px] block">Giờ thực tế:</span>
                          <span className="font-bold text-blue-400">
                            {docData.actualCheckIn ? `Vào: ${docData.actualCheckIn}` : ''}
                            {docData.actualCheckOut ? ` • Ra: ${docData.actualCheckOut}` : ''}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleAttendanceAction('check_in')}
                      className="py-3 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-emerald-950"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>Xác nhận giờ Vào</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleAttendanceAction('check_out')}
                      className="py-3 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-blue-950"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Xác nhận giờ Ra</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Bottom return button to scanner (cho các loại phiếu khác) */}
              {docType !== 'food' && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={handleNextPerson}
                    className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white bg-slate-800/60 hover:bg-slate-800 rounded-xl transition-all cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Quay lại màn hình quét mã QR</span>
                  </button>
                </div>
              )}
            </>
          )}

          {/* 4. SCANNER VIEW (When NO docData is active -> Ready to scan NEXT PERSON) */}
          {!isLoadingDoc && !docData && !errorMsg && (
            <div className="space-y-5 animate-in fade-in">
              <div className="text-center space-y-1">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-xs font-bold text-emerald-400">
                  <ScanLine className="w-4 h-4" />
                  <span>SẴN SÀNG QUÉT MÃ QR CHO NGƯỜI KẾ TIẾP</span>
                </div>
                <p className="text-xs text-slate-400">
                  Hướng camera vào mã QR của người lao động hoặc nhập mã phiếu bên dưới
                </p>
              </div>

              {/* Camera Scanner Viewfinder */}
              <div className="relative rounded-2xl overflow-hidden bg-black border border-slate-800 shadow-inner">
                <div id="guard-live-qr-reader" className="w-full min-h-[260px] sm:min-h-[300px]" />
                
                {cameraError && (
                  <div className="p-4 bg-slate-900/90 text-center space-y-2 text-xs text-amber-300">
                    <AlertTriangle className="w-6 h-6 mx-auto text-amber-400" />
                    <p>{cameraError}</p>
                    <button
                      type="button"
                      onClick={startCameraScanner}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold text-xs cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Thử mở lại Camera</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Manual Input Form fallback */}
              <form onSubmit={handleManualSearch} className="space-y-2 pt-2">
                <label className="text-slate-400 text-xs font-semibold block">
                  Hoặc nhập trực tiếp mã số phiếu:
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      value={manualCodeInput}
                      onChange={(e) => setManualCodeInput(e.target.value)}
                      placeholder="Ví dụ: TP26-0005, GP26-0001, ATT26-0001..."
                      className="w-full pl-3.5 pr-8 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 font-mono font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <Search className="w-4 h-4 text-slate-400 absolute right-2.5 top-3 pointer-events-none" />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shrink-0 cursor-pointer shadow-md transition-all"
                  >
                    Kiểm tra
                  </button>
                </div>
              </form>

              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 text-[11px] text-slate-400 text-center">
                💡 <span className="font-semibold text-slate-300">Mẹo cho bảo vệ:</span> Sau khi xác nhận cho một người, hệ thống tự động giữ đăng nhập và mở lại camera để bạn kiểm tra liên tục cho người tiếp theo!
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-950/80 p-3.5 border-t border-slate-800/80 text-center text-[10px] text-slate-500 space-y-0.5">
          <div>Hệ thống Cổng Thông Tin Long Khải Portal &bull; Phiên bản bảo mật 2026</div>
        </div>
      </div>

      {/* POPUP REJECT REASON PROMPT */}
      {rejectPromptOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-sm w-full p-6 text-left space-y-4 shadow-2xl">
            <div className="flex items-center gap-2 text-rose-400 font-bold text-base">
              <XCircle className="w-5 h-5 shrink-0" />
              <span>Xác nhận từ chối cho mang vào</span>
            </div>

            <div>
              <label className="text-sm text-slate-200 block mb-1.5 font-bold">
                Lý do từ chối: *
              </label>
              <textarea
                rows={3}
                value={rejectReasonInput}
                onChange={(e) => setRejectReasonInput(e.target.value)}
                placeholder="Thực phẩm không đúng với đăng ký"
                className="w-full p-3 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-rose-500 font-medium"
              />
              <p className="text-[11px] text-slate-400 mt-1 italic">
                Mặc định lý do từ chối: &ldquo;Thực phẩm không đúng với đăng ký&rdquo;
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setRejectPromptOpen(false)}
                className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer transition-colors"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  const finalReason = rejectReasonInput.trim() || 'Thực phẩm không đúng với đăng ký';
                  handleFoodAction('reject', finalReason);
                }}
                className="py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black cursor-pointer transition-colors"
              >
                {isSubmitting ? 'Đang lưu...' : 'Xác nhận từ chối'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POPUP RESULT DIALOG - Match Image 2 exactly */}
      {resultModal && resultModal.show && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-sm w-full p-6 text-center space-y-4 shadow-2xl">
            <div className={`w-16 h-16 mx-auto rounded-full flex items-center justify-center ${
              resultModal.success ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
            }`}>
              {resultModal.success ? (
                <CheckCircle2 className="w-10 h-10" />
              ) : (
                <XCircle className="w-10 h-10" />
              )}
            </div>

            <div className="space-y-1">
              <h3 className="text-base font-black text-white">
                {resultModal.title}
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed font-medium">
                {resultModal.message}
              </p>
            </div>

            <button
              type="button"
              onClick={handleNextPerson}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 active:scale-98 text-white font-bold text-xs rounded-xl shadow-lg shadow-emerald-950 flex items-center justify-center gap-2 cursor-pointer transition-all"
            >
              <QrCode className="w-4 h-4" />
              <span>Hoàn tất & Đóng</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ScanConfirmPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 flex items-center justify-center text-white">
          <div className="w-10 h-10 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin" />
        </div>
      }
    >
      <ScanConfirmContent />
    </Suspense>
  );
}
