import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Briefcase,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  LayoutGrid,
  List,
  LogIn,
  Mail,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  getStaffTierMeta,
  STAFF_DIRECTORY,
  STAFF_DIRECTORY_SOURCE,
  STAFF_DIRECTORY_UPDATED,
  STAFF_TIER_LIST,
  type StaffMember,
  type StaffTier,
} from '../data/staffDirectory';
import {
  isValidStaffPhotoUrl,
  STAFF_DUTY_LIMITS,
  WORK_GROUP_OPTIONS,
  type StaffDuty,
} from '../types/staff';
import {
  compressImageToAvatarDataUrl,
  deleteStaffDuty,
  fetchStaffDuties,
  saveStaffDuty,
} from '../lib/staffService';

interface StaffDirectoryViewProps {
  user: User | null;
  isAdmin: boolean;
  onSignIn: () => Promise<void>;
}

type ViewMode = 'cards' | 'table';

function getInitials(member: StaffMember): string {
  const stripped = member.fullNameTh
    .replace(/^(นางสาว|นาง|นาย|ว่าที่\s*ร\.ต\.|ดร\.|นพ\.|พญ\.|ภก\.|ภญ\.)\s*/, '')
    .trim();
  const first = stripped.charAt(0) || 'ส';
  if (member.nickname) return member.nickname.slice(0, 2);
  return first;
}

function StaffAvatar({
  member,
  photoUrl,
  sizeClass = 'w-12 h-12',
  textClass = 'text-sm',
  roundedClass = 'rounded-xl',
}: {
  member: StaffMember;
  photoUrl?: string;
  sizeClass?: string;
  textClass?: string;
  roundedClass?: string;
}) {
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const tierMeta = getStaffTierMeta(member.tier);
  const validPhoto = Boolean(photoUrl && isValidStaffPhotoUrl(photoUrl) && brokenUrl !== photoUrl);

  if (validPhoto) {
    return (
      <img
        src={photoUrl}
        alt={`รูปภาพ ${member.fullNameTh}`}
        onError={() => setBrokenUrl(photoUrl || null)}
        className={`${sizeClass} ${roundedClass} object-cover object-top border border-stone-200 bg-stone-100 shrink-0`}
      />
    );
  }
  return (
    <div
      className={`${sizeClass} ${roundedClass} flex items-center justify-center font-semibold shrink-0 ${textClass} ${tierMeta.avatarBg}`}
      aria-hidden="true"
    >
      {getInitials(member)}
    </div>
  );
}

function escapeCsvCell(value: string): string {
  const s = String(value ?? '');
  if (s.includes('"') || s.includes(',') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadStaffCsv(rows: StaffMember[], duties: Record<string, StaffDuty>) {
  const headers = [
    'ลำดับ',
    'ชื่อ-นามสกุล',
    'ชื่อเล่น',
    'ชื่อภาษาอังกฤษ',
    'ตำแหน่ง',
    'กลุ่มงาน',
    'งานที่ได้รับมอบหมาย / รับผิดชอบ',
    'เบอร์โทรศัพท์',
    'อีเมล',
    'หน่วยงาน',
  ];
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const m of rows) {
    const d = duties[m.id];
    lines.push(
      [
        String(m.order),
        m.fullNameTh,
        m.nickname,
        m.fullNameEn,
        m.position,
        d?.workGroup ?? '',
        d?.responsibilities ?? '',
        `="${m.phoneRaw}"`,
        m.email,
        m.unit,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `nhso9-staff-directory-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function formatThaiDateTime(iso: string): string {
  if (!iso) return '-';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '-';
  return dt.toLocaleString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function StaffDirectoryView({ user, isAdmin, onSignIn }: StaffDirectoryViewProps) {
  const [duties, setDuties] = useState<Record<string, StaffDuty>>({});
  const [loadingDuties, setLoadingDuties] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<StaffTier | ''>('');
  const [workGroupFilter, setWorkGroupFilter] = useState('');
  const [dutyFilter, setDutyFilter] = useState<'all' | 'filled' | 'empty'>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('cards');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [editingMember, setEditingMember] = useState<StaffMember | null>(null);
  const [workGroup, setWorkGroup] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [responsibilities, setResponsibilities] = useState('');
  const [saving, setSaving] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadDuties = useCallback(async () => {
    setLoadingDuties(true);
    setLoadError(null);
    try {
      const map = await fetchStaffDuties();
      setDuties(map);
    } catch (err) {
      console.error(err);
      setLoadError('ไม่สามารถโหลดข้อมูลงานที่รับผิดชอบได้ในขณะนี้ (ยังดูรายชื่อบุคลากรได้ตามปกติ)');
    } finally {
      setLoadingDuties(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'บุคลากร สปสช. เขต 9 นครราชสีมา — NHSO9 Knowledge';
    if (user?.emailVerified) {
      loadDuties();
    } else {
      setDuties({});
      setLoadingDuties(false);
    }
  }, [loadDuties, user?.emailVerified]);

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1600);
    } catch {
      // Clipboard blocked in restricted context; ignore silently.
    }
  };

  const openEditor = (member: StaffMember) => {
    const existing = duties[member.id];
    setEditingMember(member);
    setWorkGroup(existing?.workGroup ?? '');
    setPhotoUrl(existing?.photoUrl ?? '');
    setShowUrlInput(Boolean(existing?.photoUrl && existing.photoUrl.startsWith('https://')));
    setResponsibilities(existing?.responsibilities ?? '');
    setModalError(null);
  };

  const closeEditor = () => {
    if (saving || processingPhoto) return;
    setEditingMember(null);
    setModalError(null);
  };

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProcessingPhoto(true);
    setModalError(null);
    try {
      const dataUrl = await compressImageToAvatarDataUrl(file);
      setPhotoUrl(dataUrl);
      setShowUrlInput(false);
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : 'ไม่สามารถประมวลผลไฟล์รูปภาพได้',
      );
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handleModalSignIn = async () => {
    setSigningIn(true);
    setModalError(null);
    try {
      await onSignIn();
    } catch (err) {
      console.error(err);
      setModalError('เข้าสู่ระบบด้วย Google ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    if (!user) {
      setModalError('กรุณาเข้าสู่ระบบด้วย Google ก่อนบันทึกข้อมูล');
      return;
    }
    if (!workGroup.trim() && !responsibilities.trim() && !photoUrl.trim()) {
      setModalError('กรุณาเพิ่มรูปภาพ เลือกกลุ่มงาน หรือกรอกงานที่ได้รับมอบหมาย อย่างน้อย 1 อย่าง');
      return;
    }
    if (photoUrl.trim() && !isValidStaffPhotoUrl(photoUrl)) {
      setModalError('ลิงก์รูปภาพต้องขึ้นต้นด้วย https:// หรือใช้ปุ่มอัปโหลดรูปภาพ');
      return;
    }
    setSaving(true);
    setModalError(null);
    try {
      const saved = await saveStaffDuty(
        editingMember.id,
        { workGroup, photoUrl, responsibilities },
        user,
      );
      setDuties((prev) => ({ ...prev, [saved.staffId]: saved }));
      setNotice(`บันทึกข้อมูลของ ${editingMember.fullNameTh} เรียบร้อยแล้ว`);
      setEditingMember(null);
    } catch (err) {
      setModalError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถบันทึกข้อมูลได้ กรุณาลองใหม่อีกครั้ง',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDuty = async () => {
    if (!editingMember || !isAdmin || !duties[editingMember.id]) return;
    setSaving(true);
    setModalError(null);
    try {
      await deleteStaffDuty(editingMember.id);
      setDuties((prev) => {
        const next = { ...prev };
        delete next[editingMember.id];
        return next;
      });
      setNotice(`ลบข้อมูลเพิ่มเติมของ ${editingMember.fullNameTh} แล้ว`);
      setEditingMember(null);
    } catch {
      setModalError('ไม่สามารถลบข้อมูลได้ (ต้องใช้สิทธิ์ผู้ดูแลระบบ)');
    } finally {
      setSaving(false);
    }
  };

  const stats = useMemo(() => {
    const byTier: Record<StaffTier, number> = {
      T1: 0,
      'T2-mgr': 0,
      'T2-admin': 0,
      'T2-tech': 0,
      'T3-support': 0,
    };
    let filled = 0;
    let withPhoto = 0;
    for (const m of STAFF_DIRECTORY) {
      byTier[m.tier] += 1;
      const d = duties[m.id];
      if (d && (d.responsibilities.trim() || d.workGroup.trim())) filled += 1;
      if (d && d.photoUrl.trim()) withPhoto += 1;
    }
    return {
      total: STAFF_DIRECTORY.length,
      filled,
      empty: STAFF_DIRECTORY.length - filled,
      withPhoto,
      byTier,
    };
  }, [duties]);

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    return STAFF_DIRECTORY.filter((m) => {
      if (tierFilter && m.tier !== tierFilter) return false;
      const d = duties[m.id];
      const hasDuty = Boolean(d && (d.responsibilities.trim() || d.workGroup.trim()));
      if (workGroupFilter === '__none__' && (d?.workGroup ?? '').trim() !== '') return false;
      if (
        workGroupFilter &&
        workGroupFilter !== '__none__' &&
        (d?.workGroup ?? '').trim() !== workGroupFilter
      ) {
        return false;
      }
      if (dutyFilter === 'filled' && !hasDuty) return false;
      if (dutyFilter === 'empty' && hasDuty) return false;
      if (!q) return true;
      return (
        m.fullNameTh.toLowerCase().includes(q) ||
        m.nickname.toLowerCase().includes(q) ||
        m.fullNameEn.toLowerCase().includes(q) ||
        m.position.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q) ||
        m.phoneRaw.includes(q) ||
        (d?.workGroup ?? '').toLowerCase().includes(q) ||
        (d?.responsibilities ?? '').toLowerCase().includes(q)
      );
    });
  }, [search, tierFilter, workGroupFilter, dutyFilter, duties]);

  const hasFilters = Boolean(
    search.trim() || tierFilter || workGroupFilter || dutyFilter !== 'all',
  );

  const resetFilters = () => {
    setSearch('');
    setTierFilter('');
    setWorkGroupFilter('');
    setDutyFilter('all');
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-stone-200 pb-6">
        <div className="space-y-2">
          <p className="text-xs text-stone-500">
            สำนักงานหลักประกันสุขภาพแห่งชาติเขต 9 นครราชสีมา · ข้อมูลรายชื่อ ณ {STAFF_DIRECTORY_UPDATED} ·{' '}
            <a
              href={STAFF_DIRECTORY_SOURCE}
              target="_blank"
              rel="noreferrer"
              className="text-blue-700 hover:underline"
            >
              office.nhso.go.th
            </a>
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-stone-900">
            บุคลากร สปสช. เขต 9 นครราชสีมา
          </h1>
          <p className="text-sm text-stone-600">
            ทำเนียบบุคลากร รูปภาพ กลุ่มงาน ช่องทางติดต่อ และงานที่ได้รับมอบหมาย/รับผิดชอบ (คลิกที่รูปหรือปุ่มเพิ่มงานเพื่ออัปเดตข้อมูล)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg border border-stone-300 bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium cursor-pointer transition-colors ${
                viewMode === 'cards'
                  ? 'bg-stone-900 text-white'
                  : 'text-stone-700 hover:bg-stone-50'
              }`}
              aria-pressed={viewMode === 'cards'}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              การ์ด
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium cursor-pointer border-l border-stone-300 transition-colors ${
                viewMode === 'table'
                  ? 'bg-stone-900 text-white'
                  : 'text-stone-700 hover:bg-stone-50'
              }`}
              aria-pressed={viewMode === 'table'}
            >
              <List className="w-3.5 h-3.5" />
              ตาราง
            </button>
          </div>
          <button
            type="button"
            onClick={() => downloadStaffCsv(filteredStaff, duties)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            ส่งออก CSV
          </button>
        </div>
      </header>

      {/* Notice / Error */}
      {notice && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-sm"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
            {notice}
          </span>
          <button
            type="button"
            aria-label="ปิดข้อความ"
            onClick={() => setNotice(null)}
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-3 text-sm"
        >
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700" />
            {loadError}
          </span>
          <button
            type="button"
            aria-label="ปิดข้อความ"
            onClick={() => setLoadError(null)}
            className="text-amber-700 hover:text-amber-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary Strip */}
      <section
        aria-label="สรุปจำนวนบุคลากรแยกตามกลุ่มตำแหน่ง"
        className="bg-white border border-stone-200 rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <span className="text-sm font-semibold text-stone-900">
              บุคลากรทั้งหมด{' '}
              <span className="font-mono text-xl font-bold tabular-nums">
                {stats.total}
              </span>{' '}
              คน
            </span>
            <span className="text-xs text-stone-500">
              บันทึกงาน/กลุ่มงานแล้ว{' '}
              <strong className="font-mono text-emerald-700 tabular-nums">
                {stats.filled}
              </strong>{' '}
              คน · มีรูปภาพ{' '}
              <strong className="font-mono text-blue-700 tabular-nums">
                {stats.withPhoto}
              </strong>{' '}
              คน · ยังไม่ระบุงาน{' '}
              <strong className="font-mono text-stone-700 tabular-nums">
                {stats.empty}
              </strong>{' '}
              คน
            </span>
          </div>
          {!user && (
            <button
              type="button"
              onClick={handleModalSignIn}
              disabled={signingIn}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              เข้าสู่ระบบด้วย Google เพื่อเพิ่มรูป/งานที่รับผิดชอบ
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {STAFF_TIER_LIST.map((t) => {
            const active = tierFilter === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTierFilter((prev) => (prev === t.id ? '' : t.id))}
                className={`text-left rounded-lg border px-3 py-2.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-50 border-blue-400 ring-1 ring-blue-300'
                    : 'bg-stone-50/70 border-stone-200 hover:border-stone-300 hover:bg-stone-50'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-stone-700">
                    {t.shortLabel}
                  </span>
                  <span className="text-lg font-bold font-mono tabular-nums text-stone-900">
                    {stats.byTier[t.id]}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Filters */}
      <section className="bg-white border border-stone-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[2fr_1.2fr_1fr_1fr_auto] gap-3 items-center">
        <div className="relative min-w-0">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาชื่อ, ชื่อเล่น, ตำแหน่ง, กลุ่มงาน, งานที่รับผิดชอบ, อีเมล หรือเบอร์โทร..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-stone-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
          />
        </div>
        <select
          value={workGroupFilter}
          onChange={(e) => setWorkGroupFilter(e.target.value)}
          aria-label="กรองตามกลุ่มงาน"
          className="px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white"
        >
          <option value="">ทุกกลุ่มงาน</option>
          {WORK_GROUP_OPTIONS.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
          <option value="__none__">ยังไม่ระบุกลุ่มงาน</option>
        </select>
        <select
          value={tierFilter}
          onChange={(e) => setTierFilter(e.target.value as StaffTier | '')}
          aria-label="กรองตามกลุ่มตำแหน่ง"
          className="px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white"
        >
          <option value="">ทุกกลุ่มตำแหน่ง</option>
          {STAFF_TIER_LIST.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
        <select
          value={dutyFilter}
          onChange={(e) => setDutyFilter(e.target.value as 'all' | 'filled' | 'empty')}
          aria-label="กรองตามสถานะการกรอกงานที่รับผิดชอบ"
          className="px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white"
        >
          <option value="all">ทุกสถานะงาน</option>
          <option value="filled">ระบุงาน/กลุ่มงานแล้ว</option>
          <option value="empty">ยังไม่ระบุงาน</option>
        </select>
        {hasFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center justify-center gap-1 px-3 py-2 text-sm text-stone-700 border border-stone-300 rounded-lg hover:bg-stone-50 cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            ล้าง
          </button>
        )}
      </section>

      <div className="flex items-center justify-between text-xs text-stone-500">
        <span>
          แสดง {filteredStaff.length} จาก {stats.total} คน
          {loadingDuties ? ' · กำลังโหลดข้อมูลกลุ่มงานและรูปภาพ...' : ''}
        </span>
      </div>

      {/* Content */}
      {filteredStaff.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-xl p-12 text-center text-sm text-stone-500">
          ไม่พบบุคลากรที่ตรงกับเงื่อนไขการค้นหา
        </div>
      ) : viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredStaff.map((member) => {
            const tierMeta = getStaffTierMeta(member.tier);
            const duty = duties[member.id];
            const hasDuty = Boolean(
              duty && (duty.responsibilities.trim() || duty.workGroup.trim()),
            );
            const phoneKey = `phone-${member.id}`;
            const emailKey = `email-${member.id}`;

            return (
              <article
                key={member.id}
                className="bg-white border border-stone-200 rounded-xl p-5 flex flex-col gap-4 hover:border-stone-300 transition-colors"
              >
                <div className="flex flex-col items-center text-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => openEditor(member)}
                    title="คลิกเพื่อเพิ่มหรือเปลี่ยนรูปภาพและงานที่รับผิดชอบ"
                    className="relative group w-full max-w-[186px] shrink-0 cursor-pointer rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                  >
                    <StaffAvatar
                      member={member}
                      photoUrl={duty?.photoUrl}
                      sizeClass="w-full aspect-[3/4]"
                      roundedClass="rounded-2xl"
                      textClass="text-4xl"
                    />
                    <span className="absolute inset-0 rounded-2xl bg-black/45 text-white flex flex-col items-center justify-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity text-xs font-medium">
                      <Camera className="w-6 h-6" />
                      <span>เปลี่ยนรูปภาพ</span>
                    </span>
                  </button>
                  <div className="min-w-0 w-full">
                    <div className="flex flex-wrap items-baseline justify-center gap-x-1.5">
                      <h2 className="text-base font-semibold text-stone-900 leading-snug">
                        {member.fullNameTh}
                      </h2>
                      {member.nickname && (
                        <span className="text-xs font-medium text-stone-500">
                          ({member.nickname})
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-stone-500 truncate mt-0.5">
                      {member.fullNameEn}
                    </p>
                    <span
                      className={`inline-block mt-2 px-2 py-0.5 text-xs font-medium rounded-md border ${tierMeta.badgeClass}`}
                    >
                      {member.position}
                    </span>
                  </div>
                </div>

                {/* Contact Info */}
                <div className="space-y-1.5 text-xs text-stone-700 border-t border-stone-100 pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <a
                      href={`tel:${member.phoneRaw}`}
                      className="inline-flex items-center gap-2 hover:text-blue-700 font-mono tabular-nums"
                    >
                      <Phone className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                      {member.phone}
                    </a>
                    <button
                      type="button"
                      onClick={() => handleCopy(member.phoneRaw, phoneKey)}
                      aria-label={`คัดลอกเบอร์โทร ${member.fullNameTh}`}
                      className="inline-flex items-center gap-1 text-[11px] text-stone-500 hover:text-stone-900 cursor-pointer"
                    >
                      {copiedKey === phoneKey ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          คัดลอกแล้ว
                        </>
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <a
                      href={`mailto:${member.email}`}
                      className="inline-flex items-center gap-2 hover:text-blue-700 truncate font-mono"
                    >
                      <Mail className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                      <span className="truncate">{member.email}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => handleCopy(member.email, emailKey)}
                      aria-label={`คัดลอกอีเมล ${member.fullNameTh}`}
                      className="inline-flex items-center gap-1 text-[11px] text-stone-500 hover:text-stone-900 cursor-pointer shrink-0"
                    >
                      {copiedKey === emailKey ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          คัดลอกแล้ว
                        </>
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Assigned Duties */}
                <div className="mt-auto bg-stone-50/80 border border-stone-200/80 rounded-lg p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600">
                      <Briefcase className="w-3.5 h-3.5 text-stone-400" />
                      กลุ่มงาน / งานที่รับผิดชอบ
                    </span>
                    <button
                      type="button"
                      onClick={() => openEditor(member)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        hasDuty || duty?.photoUrl
                          ? 'text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100'
                          : 'text-white bg-orange-600 border border-orange-600 hover:bg-orange-700'
                      }`}
                    >
                      {hasDuty || duty?.photoUrl ? (
                        <>
                          <Edit3 className="w-3 h-3" />
                          แก้ไข
                        </>
                      ) : (
                        <>
                          <Plus className="w-3 h-3" />
                          เพิ่มข้อมูล
                        </>
                      )}
                    </button>
                  </div>

                  {hasDuty ? (
                    <div className="space-y-1.5">
                      {duty?.workGroup && (
                        <span className="inline-block px-2 py-0.5 text-xs font-semibold text-blue-800 bg-blue-50 border border-blue-200 rounded-md">
                          {duty.workGroup}
                        </span>
                      )}
                      {duty?.responsibilities && (
                        <p className="text-sm text-stone-800 whitespace-pre-line leading-relaxed">
                          {duty.responsibilities}
                        </p>
                      )}
                      {duty?.updatedAt && (
                        <p className="text-xs text-stone-400 pt-0.5">
                          อัปเดตล่าสุด {formatThaiDateTime(duty.updatedAt)}
                          {duty.updatedByName ? ` · โดย ${duty.updatedByName}` : ''}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-stone-400 italic">
                      ยังไม่ได้ระบุกลุ่มงานและงานที่รับผิดชอบ
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <section className="bg-white border border-stone-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[1040px]" aria-label="ตารางรายชื่อบุคลากร สปสช. เขต 9">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-left text-xs font-semibold text-stone-600">
                  <th className="py-3 px-3 w-12 text-center">#</th>
                  <th className="py-3 px-3">บุคลากร</th>
                  <th className="py-3 px-3">ตำแหน่ง</th>
                  <th className="py-3 px-3">ติดต่อ</th>
                  <th className="py-3 px-3 min-w-[260px]">กลุ่มงาน / งานที่รับผิดชอบ</th>
                  <th className="py-3 px-3 text-right w-32">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {filteredStaff.map((member) => {
                  const tierMeta = getStaffTierMeta(member.tier);
                  const duty = duties[member.id];
                  const hasDuty = Boolean(
                    duty && (duty.responsibilities.trim() || duty.workGroup.trim()),
                  );
                  return (
                    <tr key={member.id} className="hover:bg-stone-50/70 align-top">
                      <td className="py-3 px-3 text-center text-xs font-mono text-stone-500">
                        {member.order}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-start gap-2.5">
                          <StaffAvatar
                            member={member}
                            photoUrl={duty?.photoUrl}
                            sizeClass="w-14 aspect-[3/4]"
                            textClass="text-xs"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-stone-900">
                              {member.fullNameTh}{' '}
                              {member.nickname && (
                                <span className="font-normal text-xs text-stone-500">
                                  ({member.nickname})
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-stone-500">{member.fullNameEn}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-block px-2 py-0.5 text-[11px] font-medium rounded-md border ${tierMeta.badgeClass}`}
                        >
                          {member.position}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-xs font-mono space-y-0.5">
                        <div>
                          <a href={`tel:${member.phoneRaw}`} className="hover:text-blue-700">
                            {member.phone}
                          </a>
                        </div>
                        <div>
                          <a href={`mailto:${member.email}`} className="text-stone-600 hover:text-blue-700">
                            {member.email}
                          </a>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs">
                        {hasDuty ? (
                          <div className="space-y-1">
                            {duty?.workGroup && (
                              <span className="inline-block px-2 py-0.5 text-[11px] font-semibold text-blue-800 bg-blue-50 border border-blue-200 rounded-md">
                                {duty.workGroup}
                              </span>
                            )}
                            {duty?.responsibilities && (
                              <div className="text-stone-800 whitespace-pre-line leading-relaxed">
                                {duty.responsibilities}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-stone-400 italic">ยังไม่ได้ระบุ</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => openEditor(member)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                            hasDuty || duty?.photoUrl
                              ? 'text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100'
                              : 'text-white bg-orange-600 border border-orange-600 hover:bg-orange-700'
                          }`}
                        >
                          {hasDuty || duty?.photoUrl ? (
                            <>
                              <Edit3 className="w-3 h-3" />
                              แก้ไข
                            </>
                          ) : (
                            <>
                              <Plus className="w-3 h-3" />
                              เพิ่มข้อมูล
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Duty & Photo Editor Modal */}
      {editingMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dutyModalTitle"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeEditor();
          }}
        >
          <div className="bg-white rounded-2xl border border-stone-200 shadow-xl w-full max-w-xl max-h-[92vh] overflow-y-auto">
            <div className="px-5 py-4 bg-stone-50 border-b border-stone-200 flex items-start justify-between gap-4 sticky top-0 z-10">
              <div>
                <h2 id="dutyModalTitle" className="text-base font-bold text-stone-900">
                  รูปภาพ กลุ่มงาน และงานที่รับผิดชอบ
                </h2>
                <p className="text-xs text-stone-600 mt-0.5">
                  {editingMember.fullNameTh}
                  {editingMember.nickname ? ` (${editingMember.nickname})` : ''} ·{' '}
                  {editingMember.position}
                </p>
              </div>
              <button
                type="button"
                aria-label="ปิดหน้าต่าง"
                onClick={closeEditor}
                className="p-1 text-stone-500 hover:text-stone-900 rounded-md hover:bg-stone-200/70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-4">
              {!user && (
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs text-blue-900">
                    กรุณาเข้าสู่ระบบด้วย Google ก่อนบันทึกข้อมูลเพื่อป้องกันการแก้ไขโดยไม่ตั้งใจ
                  </p>
                  <button
                    type="button"
                    onClick={handleModalSignIn}
                    disabled={signingIn}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap cursor-pointer shrink-0"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    {signingIn ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ Google'}
                  </button>
                </div>
              )}

              {modalError && (
                <div
                  role="alert"
                  className="bg-rose-50 border border-rose-200 text-rose-900 rounded-lg px-3.5 py-2.5 text-xs flex items-center gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-700" />
                  {modalError}
                </div>
              )}

              {/* Photo Upload Section */}
              <div className="bg-stone-50 border border-stone-200 rounded-xl p-3.5 space-y-3">
                <div className="flex items-center gap-4">
                  <StaffAvatar
                    member={editingMember}
                    photoUrl={photoUrl}
                    sizeClass="w-24 aspect-[3/4]"
                    textClass="text-2xl"
                  />
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <p className="text-xs font-semibold text-stone-800">รูปภาพบุคลากร</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handlePhotoFileChange}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={processingPhoto}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-800 bg-white border border-stone-300 rounded-lg hover:bg-stone-100 disabled:opacity-50 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {processingPhoto ? 'กำลังย่อรูป...' : 'อัปโหลดรูปภาพ'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowUrlInput((v) => !v)}
                        className="text-xs text-blue-700 hover:underline cursor-pointer"
                      >
                        {showUrlInput ? 'ซ่อนช่องวางลิงก์' : 'ใช้ลิงก์รูป https://'}
                      </button>
                      {photoUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoUrl('');
                            setShowUrlInput(false);
                          }}
                          className="text-xs text-rose-700 hover:underline cursor-pointer"
                        >
                          ลบรูป
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-stone-500">
                      ระบบจะครอปสัดส่วน 3:4 และย่อขนาดให้อัตโนมัติ (JPG, PNG, WebP)
                    </p>
                  </div>
                </div>

                {showUrlInput && (
                  <input
                    type="url"
                    value={photoUrl.startsWith('data:') ? '' : photoUrl}
                    onChange={(e) => setPhotoUrl(e.target.value)}
                    placeholder="https://example.com/photo.jpg"
                    className="w-full px-3 py-1.5 text-xs border border-stone-300 rounded-lg bg-white font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                  />
                )}
              </div>

              {/* Work Group Dropdown */}
              <div>
                <label
                  htmlFor="dutyWorkGroup"
                  className="block text-xs font-semibold text-stone-700 mb-1"
                >
                  กลุ่มงาน
                </label>
                <select
                  id="dutyWorkGroup"
                  value={workGroup}
                  onChange={(e) => setWorkGroup(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                >
                  <option value="">-- เลือกกลุ่มงาน --</option>
                  {WORK_GROUP_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              {/* Responsibilities */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="dutyResponsibilities"
                    className="block text-xs font-semibold text-stone-700"
                  >
                    งานที่ได้รับมอบหมาย / รับผิดชอบ
                  </label>
                  <span className="text-[11px] font-mono text-stone-400">
                    {responsibilities.length}/{STAFF_DUTY_LIMITS.responsibilitiesMax}
                  </span>
                </div>
                <textarea
                  id="dutyResponsibilities"
                  rows={5}
                  value={responsibilities}
                  onChange={(e) => setResponsibilities(e.target.value)}
                  maxLength={STAFF_DUTY_LIMITS.responsibilitiesMax}
                  placeholder={'เช่น\n- ดูแลงานกองทุน LTC จังหวัดนครราชสีมา\n- ประสานงาน อปท. และหน่วยจัดบริการ\n- ติดตามรายงานประจำเดือน'}
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600 resize-y"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-stone-100">
                <div>
                  {isAdmin && duties[editingMember.id] && (
                    <button
                      type="button"
                      onClick={handleDeleteDuty}
                      disabled={saving}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      ลบข้อมูลเพิ่มเติมนี้
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={closeEditor}
                    disabled={saving || processingPhoto}
                    className="px-4 py-2 text-sm font-medium text-stone-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-50 cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={saving || processingPhoto || !user}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-45 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    {saving ? 'กำลังบันทึก...' : 'บันทึกข้อมูล'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
