import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Edit3,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { CarePlanDataset, CarePlanFundRow } from '../types/carePlan';
import {
  CARE_PLAN_STATUS_PRESETS,
  FOLLOW_UP_STATUS_OPTIONS,
  getFollowUpStatusMeta,
  getPriorityMeta,
  PRIORITY_OPTIONS,
  REGION9_PROVINCE_LIST,
  WATCHLIST_LIMITS,
  type WatchlistEntry,
  type WatchlistEntryInput,
  type WatchlistFollowUpStatus,
  type WatchlistPriority,
} from '../types/watchlist';
import {
  createWatchlistEntry,
  deleteWatchlistEntry,
  fetchWatchlistEntries,
  formatCarePlanStatusFromFund,
  normalizeFundCode,
  syncWatchlistFromDashboard,
  updateWatchlistFollowUpStatus,
  updateWatchlistTracking,
} from '../lib/watchlistService';

interface CarePlanWatchlistViewProps {
  initialFundCode?: string;
  isAdmin: boolean;
  onNavigate: (path: string) => void;
}

const EMPTY_FORM: WatchlistEntryInput = {
  fundCode: '',
  fundName: '',
  district: '',
  province: 'นครราชสีมา',
  carePlanStatus: 'ขาดดำเนินการต่อเนื่อง',
  priority: 'critical',
  followUpStatus: 'pending',
  ownerName: '',
  issue: '',
  resolutionNote: '',
  dueDate: '',
};

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isOverdue(entry: WatchlistEntry, todayIso: string): boolean {
  return Boolean(entry.dueDate && entry.followUpStatus !== 'resolved' && entry.dueDate < todayIso);
}

function formatThaiDate(dateStr: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '-';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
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

function escapeCsvCell(value: string): string {
  const s = String(value ?? '');
  if (s.includes('"') || s.includes(',') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadWatchlistCsv(rows: WatchlistEntry[]) {
  const headers = [
    'รหัสกองทุน',
    'ชื่อ อปท. / กองทุน',
    'อำเภอ',
    'จังหวัด',
    'สถานะ Care Plan',
    'ระดับความเร่งด่วน',
    'สถานะการเร่งรัด',
    'ผู้รับผิดชอบ',
    'ปัญหา / สาเหตุ',
    'แนวทางแก้ไข / ความคืบหน้า',
    'กำหนดวันแก้ไข',
    'อัปเดตล่าสุด',
  ];
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.fundCode,
        r.fundName,
        r.district,
        r.province,
        r.carePlanStatus,
        getPriorityMeta(r.priority).label,
        getFollowUpStatusMeta(r.followUpStatus).label,
        r.ownerName,
        r.issue,
        r.resolutionNote,
        r.dueDate,
        r.updatedAt ? r.updatedAt.slice(0, 19).replace('T', ' ') : '',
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
  a.download = `ltc-priority-watchlist-${getTodayIso()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function CarePlanWatchlistView({
  initialFundCode,
  isAdmin,
  onNavigate,
}: CarePlanWatchlistViewProps) {
  const [entries, setEntries] = useState<WatchlistEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [fundCatalog, setFundCatalog] = useState<CarePlanFundRow[]>([]);
  const [catalogLookup, setCatalogLookup] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [lockedByDashboard, setLockedByDashboard] = useState(false);
  const [form, setForm] = useState<WatchlistEntryInput>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [updatingCode, setUpdatingCode] = useState<string | null>(null);
  const [deletingCode, setDeletingCode] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [provinceFilter, setProvinceFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [onlyOverdue, setOnlyOverdue] = useState(false);

  const prefillHandledRef = useRef<string>('');
  const formRef = useRef<HTMLElement | null>(null);
  const todayIso = useMemo(() => getTodayIso(), []);

  const loadEntries = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const list = await fetchWatchlistEntries();
      setEntries(list);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? 'ไม่สามารถโหลดบัญชีเร่งรัดจากฐานข้อมูลได้ กรุณาลองใหม่อีกครั้ง'
          : 'เกิดข้อผิดพลาดในการโหลดข้อมูล',
      );
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'บัญชีเร่งรัด LTC รายกองทุน (Priority Watchlist) — NHSO9 Knowledge';
    loadEntries();
  }, [loadEntries]);

  useEffect(() => {
    let active = true;
    fetch('/api/care-plan')
      .then((res) => (res.ok ? (res.json() as Promise<CarePlanDataset>) : null))
      .then((json) => {
        if (active && json && Array.isArray(json.funds)) {
          setFundCatalog(json.funds);
        }
      })
      .catch(() => {
        // Optional autocomplete enhancement; manual entry still works cleanly.
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!initialFundCode || loading) return;
    const norm = normalizeFundCode(initialFundCode);
    if (!norm || prefillHandledRef.current === norm) return;

    const existing = entries.find((e) => e.fundCode.toUpperCase() === norm);
    if (existing) {
      prefillHandledRef.current = norm;
      setEditingCode(existing.fundCode);
      setLockedByDashboard(true);
      setForm({
        fundCode: existing.fundCode,
        fundName: existing.fundName,
        district: existing.district,
        province: existing.province,
        carePlanStatus: existing.carePlanStatus,
        priority: existing.priority,
        followUpStatus: existing.followUpStatus,
        ownerName: existing.ownerName,
        issue: existing.issue,
        resolutionNote: existing.resolutionNote,
        dueDate: existing.dueDate,
      });
      setFormOpen(true);
      setFormError(null);
      return;
    }

    const matched = fundCatalog.find((f) => f.fundCode.toUpperCase() === norm);
    if (matched) {
      prefillHandledRef.current = norm;
      setEditingCode(null);
      setLockedByDashboard(true);
      setForm({
        ...EMPTY_FORM,
        fundCode: normalizeFundCode(matched.fundCode),
        fundName: matched.fundName,
        district: matched.district,
        province: matched.province,
        carePlanStatus: formatCarePlanStatusFromFund(matched),
        priority:
          matched.statusCategory === 'inactive_continuous' ||
          matched.statusCategory === 'inactive_2568_2570'
            ? 'critical'
            : matched.statusCategory === 'ending_2569'
              ? 'high'
              : 'normal',
      });
      setFormOpen(true);
      setFormError(null);
    } else if (fundCatalog.length > 0) {
      prefillHandledRef.current = norm;
      setEditingCode(null);
      setLockedByDashboard(false);
      setForm({ ...EMPTY_FORM, fundCode: norm });
      setFormOpen(true);
      setFormError(null);
    }
  }, [initialFundCode, entries, fundCatalog, loading]);

  const suggestions = useMemo(() => {
    const q = catalogLookup.trim().toLowerCase();
    if (!q || fundCatalog.length === 0) return [];
    return fundCatalog
      .filter(
        (f) =>
          f.fundCode.toLowerCase().includes(q) ||
          f.fundName.toLowerCase().includes(q) ||
          f.district.toLowerCase().includes(q) ||
          f.subdistrict.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [catalogLookup, fundCatalog]);

  const applyFundSuggestion = (row: CarePlanFundRow) => {
    const norm = normalizeFundCode(row.fundCode);
    const existing = entries.find((e) => e.fundCode.toUpperCase() === norm);
    if (existing) {
      setEditingCode(existing.fundCode);
      setLockedByDashboard(true);
      setForm({
        fundCode: existing.fundCode,
        fundName: existing.fundName,
        district: existing.district,
        province: existing.province,
        carePlanStatus: existing.carePlanStatus,
        priority: existing.priority,
        followUpStatus: existing.followUpStatus,
        ownerName: existing.ownerName,
        issue: existing.issue,
        resolutionNote: existing.resolutionNote,
        dueDate: existing.dueDate,
      });
      setNotice(`พบกองทุน ${existing.fundCode} ในบัญชีเร่งรัดแล้ว — เปิดโหมดแก้ไขข้อมูลการติดตาม`);
    } else {
      setEditingCode(null);
      setLockedByDashboard(true);
      setForm((prev) => ({
        ...prev,
        fundCode: norm,
        fundName: row.fundName,
        district: row.district,
        province: row.province,
        carePlanStatus: formatCarePlanStatusFromFund(row),
        priority:
          row.statusCategory === 'inactive_continuous' ||
          row.statusCategory === 'inactive_2568_2570'
            ? 'critical'
            : row.statusCategory === 'ending_2569'
              ? 'high'
              : 'normal',
      }));
    }
    setCatalogLookup('');
    setShowSuggestions(false);
    setFormError(null);
  };

  const openNewForm = () => {
    setEditingCode(null);
    setLockedByDashboard(false);
    setForm(EMPTY_FORM);
    setCatalogLookup('');
    setFormError(null);
    setFormOpen(true);
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const openEditForm = (entry: WatchlistEntry) => {
    setEditingCode(entry.fundCode);
    setLockedByDashboard(true);
    setForm({
      fundCode: entry.fundCode,
      fundName: entry.fundName,
      district: entry.district,
      province: entry.province,
      carePlanStatus: entry.carePlanStatus,
      priority: entry.priority,
      followUpStatus: entry.followUpStatus,
      ownerName: entry.ownerName,
      issue: entry.issue,
      resolutionNote: entry.resolutionNote,
      dueDate: entry.dueDate,
    });
    setCatalogLookup('');
    setFormError(null);
    setFormOpen(true);
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const handleCloseForm = () => {
    setFormOpen(false);
    setEditingCode(null);
    setLockedByDashboard(false);
    setFormError(null);
    setShowSuggestions(false);
  };

  const handleSyncDashboard = async () => {
    if (entries.length === 0) return;
    setSyncing(true);
    setNotice(null);
    setLoadError(null);
    try {
      const res = await fetch('/api/care-plan?refresh=1');
      if (!res.ok) {
        throw new Error(`โหลดข้อมูลแดชบอร์ดไม่สำเร็จ (HTTP ${res.status})`);
      }
      const json = (await res.json()) as CarePlanDataset;
      if (!Array.isArray(json.funds) || json.funds.length === 0) {
        throw new Error('ไม่พบรายการกองทุนจากแดชบอร์ด Care Plan');
      }
      setFundCatalog(json.funds);
      const result = await syncWatchlistFromDashboard(entries, json.funds);
      setEntries(result.updatedEntries);
      if (result.updated === 0) {
        setNotice(
          `ตรวจสอบ ${result.checked} กองทุนเทียบกับแดชบอร์ดล่าสุดแล้ว (ข้อมูลตรงกันทั้งหมด${
            result.approvedCount > 0
              ? ` · มี ${result.approvedCount} กองทุนที่อนุมัติ Care Plan แล้ว`
              : ''
          })`,
        );
      } else {
        setNotice(
          `อัปเดตสถานะจากแดชบอร์ดเรียบร้อย ${result.updated} กองทุน (จาก ${result.checked} กองทุน${
            result.approvedCount > 0
              ? ` · พบอนุมัติ Care Plan แล้ว ${result.approvedCount} กองทุน`
              : ''
          }) โดยข้อมูลการติดตามที่เจ้าหน้าที่กรอกไว้ยังอยู่ครบ`,
        );
      }
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message.startsWith('{')
            ? 'อัปเดตข้อมูลจากแดชบอร์ดไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'
            : err.message
          : 'ไม่สามารถอัปเดตสถานะจากแดชบอร์ดได้',
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    setNotice(null);
    try {
      if (editingCode) {
        const updated = await updateWatchlistTracking(editingCode, {
          priority: form.priority,
          followUpStatus: form.followUpStatus,
          ownerName: form.ownerName,
          issue: form.issue,
          resolutionNote: form.resolutionNote,
          dueDate: form.dueDate,
        });
        setEntries((prev) => prev.map((item) => (item.fundCode === updated.fundCode ? updated : item)));
        setNotice(`บันทึกข้อมูลการติดตามกองทุน ${updated.fundCode} (${updated.fundName}) เรียบร้อยแล้ว`);
      } else {
        const created = await createWatchlistEntry(form);
        setEntries((prev) => {
          const filtered = prev.filter((item) => item.fundCode !== created.fundCode);
          return [created, ...filtered];
        });
        setNotice(`บันทึกกองทุน ${created.fundCode} (${created.fundName}) เข้าบัญชีเร่งรัดเรียบร้อยแล้ว`);
      }
      setFormOpen(false);
      setEditingCode(null);
      setLockedByDashboard(false);
      setForm(EMPTY_FORM);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message.startsWith('{')
            ? 'บันทึกไม่สำเร็จ กรุณาตรวจสอบข้อมูลและลองใหม่อีกครั้ง'
            : err.message
          : 'ไม่สามารถบันทึกข้อมูลได้',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatusChange = async (
    entry: WatchlistEntry,
    nextStatus: WatchlistFollowUpStatus,
  ) => {
    if (entry.followUpStatus === nextStatus) return;
    setUpdatingCode(entry.fundCode);
    setNotice(null);
    try {
      await updateWatchlistFollowUpStatus(entry.fundCode, nextStatus);
      const nowIso = new Date().toISOString();
      setEntries((prev) =>
        prev.map((item) =>
          item.fundCode === entry.fundCode
            ? { ...item, followUpStatus: nextStatus, updatedAt: nowIso }
            : item,
        ),
      );
      setNotice(
        `อัปเดตสถานะกองทุน ${entry.fundCode} เป็น "${getFollowUpStatusMeta(nextStatus).label}" แล้ว`,
      );
    } catch (err) {
      console.error(err);
      setLoadError('ไม่สามารถอัปเดตสถานะได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setUpdatingCode(null);
    }
  };

  const handleDelete = async (entry: WatchlistEntry) => {
    if (!isAdmin) return;
    setDeletingCode(entry.fundCode);
    setNotice(null);
    try {
      await deleteWatchlistEntry(entry.fundCode);
      setEntries((prev) => prev.filter((item) => item.fundCode !== entry.fundCode));
      setNotice(`ลบรายการกองทุน ${entry.fundCode} ออกจากบัญชีเร่งรัดแล้ว`);
    } catch (err) {
      console.error(err);
      setLoadError('ไม่สามารถลบรายการได้ (ต้องใช้สิทธิ์ผู้ดูแลระบบ)');
    } finally {
      setDeletingCode(null);
    }
  };

  const stats = useMemo(() => {
    const total = entries.length;
    let criticalOpen = 0;
    let active = 0;
    let pending = 0;
    let inProgress = 0;
    let resolved = 0;
    let overdue = 0;
    let pCritical = 0;
    let pHigh = 0;
    let pNormal = 0;
    let unassigned = 0;
    let approvedOnDash = 0;

    const byProvinceMap = new Map<
      string,
      {
        province: string;
        total: number;
        criticalOpen: number;
        highOpen: number;
        resolved: number;
        approvedOnDash: number;
      }
    >();
    for (const prov of REGION9_PROVINCE_LIST) {
      byProvinceMap.set(prov, {
        province: prov,
        total: 0,
        criticalOpen: 0,
        highOpen: 0,
        resolved: 0,
        approvedOnDash: 0,
      });
    }

    for (const e of entries) {
      const isResolved = e.followUpStatus === 'resolved';
      const isApprovedDash = e.carePlanStatus.startsWith('อนุมัติ');
      if (isApprovedDash) approvedOnDash += 1;
      if (!isResolved && !e.ownerName.trim()) unassigned += 1;

      if (isResolved) {
        resolved += 1;
      } else {
        active += 1;
        if (e.followUpStatus === 'in_progress') inProgress += 1;
        else pending += 1;
        if (e.priority === 'critical') criticalOpen += 1;
        if (isOverdue(e, todayIso)) overdue += 1;
      }

      if (e.priority === 'critical') pCritical += 1;
      else if (e.priority === 'high') pHigh += 1;
      else pNormal += 1;

      const bucket = byProvinceMap.get(e.province) ?? {
        province: e.province,
        total: 0,
        criticalOpen: 0,
        highOpen: 0,
        resolved: 0,
        approvedOnDash: 0,
      };
      bucket.total += 1;
      if (isResolved) bucket.resolved += 1;
      else if (e.priority === 'critical') bucket.criticalOpen += 1;
      else if (e.priority === 'high') bucket.highOpen += 1;
      if (isApprovedDash) bucket.approvedOnDash += 1;
      byProvinceMap.set(e.province, bucket);
    }

    return {
      total,
      criticalOpen,
      active,
      pending,
      inProgress,
      resolved,
      overdue,
      pCritical,
      pHigh,
      pNormal,
      unassigned,
      approvedOnDash,
      byProvince: Array.from(byProvinceMap.values()),
    };
  }, [entries, todayIso]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (provinceFilter && e.province !== provinceFilter) return false;
      if (statusFilter && e.followUpStatus !== statusFilter) return false;
      if (priorityFilter && e.priority !== priorityFilter) return false;
      if (onlyOverdue && !isOverdue(e, todayIso)) return false;
      if (!q) return true;
      return (
        e.fundCode.toLowerCase().includes(q) ||
        e.fundName.toLowerCase().includes(q) ||
        e.district.toLowerCase().includes(q) ||
        e.province.toLowerCase().includes(q) ||
        e.carePlanStatus.toLowerCase().includes(q) ||
        e.ownerName.toLowerCase().includes(q) ||
        e.issue.toLowerCase().includes(q) ||
        e.resolutionNote.toLowerCase().includes(q)
      );
    });
  }, [entries, search, provinceFilter, statusFilter, priorityFilter, onlyOverdue, todayIso]);

  const hasFilters = Boolean(
    search.trim() || provinceFilter || statusFilter || priorityFilter || onlyOverdue,
  );

  const resetFilters = () => {
    setSearch('');
    setProvinceFilter('');
    setStatusFilter('');
    setPriorityFilter('');
    setOnlyOverdue(false);
  };

  const existingMatchForCode = useMemo(() => {
    if (editingCode) return null;
    const norm = normalizeFundCode(form.fundCode);
    if (!norm) return null;
    return entries.find((e) => e.fundCode.toUpperCase() === norm) ?? null;
  }, [editingCode, form.fundCode, entries]);

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-stone-200 pb-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500">
            <a
              href="/care-plan"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/care-plan');
              }}
              className="inline-flex items-center gap-1 text-blue-700 hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Care Plan เขต 9
            </a>
            <span aria-hidden="true">·</span>
            <span>สปสช. เขต 9 นครราชสีมา</span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-800 font-medium">
              กรอกและบันทึกได้ทันทีโดยไม่ต้องเข้าสู่ระบบ
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-stone-900">
            บัญชีเร่งรัด LTC รายกองทุน (LTC Priority Watchlist)
          </h1>
          <p className="text-sm text-stone-600">
            บันทึกและติดตามกองทุนที่ต้องเร่งรัดระดับเขต ระบุผู้รับผิดชอบ ปัญหา และกำหนดวันแก้ไข พร้อมเชื่อมข้อมูลจากแดชบอร์ด Care Plan เขต 9
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleSyncDashboard}
            disabled={syncing || loading || entries.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'กำลังอัปเดต...' : 'อัปเดตสถานะจาก Dashboard'}
          </button>
          <button
            type="button"
            onClick={() => downloadWatchlistCsv(filteredEntries)}
            disabled={filteredEntries.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-stone-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-50 disabled:opacity-40 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            ส่งออก CSV
          </button>
          <button
            type="button"
            onClick={openNewForm}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-orange-600 border border-orange-600 rounded-lg hover:bg-orange-700 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            เพิ่มกองทุนเร่งรัด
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
          className="flex items-start justify-between gap-3 bg-rose-50 border border-rose-200 text-rose-900 rounded-xl px-4 py-3 text-sm"
        >
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-700" />
            {loadError}
          </span>
          <button
            type="button"
            aria-label="ปิดข้อความ"
            onClick={() => setLoadError(null)}
            className="text-rose-700 hover:text-rose-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <section aria-label="สรุปบัญชีเร่งรัด" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <p className="text-xs text-stone-500">กองทุนในบัญชีเร่งรัด</p>
          <p className="text-3xl font-bold text-stone-900 mt-1 tabular-nums font-mono">
            {stats.total.toLocaleString()}
          </p>
          <p className="text-xs text-stone-500 mt-2">
            กำลังติดตาม {stats.active.toLocaleString()} กองทุน
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <p className="text-xs text-rose-800 font-medium">เร่งด่วนมาก (ยังไม่ปิดงาน)</p>
          <p className="text-3xl font-bold text-stone-900 mt-1 tabular-nums font-mono">
            {stats.criticalOpen.toLocaleString()}
          </p>
          <p className="text-xs text-stone-500 mt-2">ต้องเร่งรัดติดตามเป็นลำดับแรก</p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <p className="text-xs text-amber-800 font-medium">เลยกำหนดวันแก้ไข</p>
          <p className="text-3xl font-bold text-stone-900 mt-1 tabular-nums font-mono">
            {stats.overdue.toLocaleString()}
          </p>
          <button
            type="button"
            onClick={() => setOnlyOverdue((v) => !v)}
            className="text-xs text-blue-700 hover:underline mt-2 cursor-pointer"
          >
            {onlyOverdue ? 'แสดงทุกรายการ' : 'กรองเฉพาะเลยกำหนด'}
          </button>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-5">
          <p className="text-xs text-emerald-800 font-medium">แก้ไขเสร็จสิ้น</p>
          <p className="text-3xl font-bold text-stone-900 mt-1 tabular-nums font-mono">
            {stats.resolved.toLocaleString()}
          </p>
          <p className="text-xs text-stone-500 mt-2">
            {stats.total > 0 ? `${Math.round((stats.resolved / stats.total) * 100)}%` : '0%'} ของรายการทั้งหมด
          </p>
        </div>
      </section>

      {/* Summary Strip */}
      <section
        aria-label="แถบสรุปข้อมูลแยกตามสถานะและจังหวัด"
        className="bg-white border border-stone-200 rounded-xl p-5 space-y-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-stone-900">
                ความคืบหน้าการติดตามผล
              </h2>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setStatusFilter((prev) => (prev === 'pending' ? '' : 'pending'))
                  }
                  className={`inline-flex items-center gap-1.5 cursor-pointer hover:underline ${
                    statusFilter === 'pending' ? 'font-bold text-orange-900 underline' : 'text-stone-700'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-sm bg-orange-500 shrink-0" />
                  รอติดตาม <span className="font-mono font-semibold tabular-nums">{stats.pending.toLocaleString()}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setStatusFilter((prev) => (prev === 'in_progress' ? '' : 'in_progress'))
                  }
                  className={`inline-flex items-center gap-1.5 cursor-pointer hover:underline ${
                    statusFilter === 'in_progress' ? 'font-bold text-sky-900 underline' : 'text-stone-700'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-sm bg-sky-500 shrink-0" />
                  กำลังดำเนินการ <span className="font-mono font-semibold tabular-nums">{stats.inProgress.toLocaleString()}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setStatusFilter((prev) => (prev === 'resolved' ? '' : 'resolved'))
                  }
                  className={`inline-flex items-center gap-1.5 cursor-pointer hover:underline ${
                    statusFilter === 'resolved' ? 'font-bold text-emerald-900 underline' : 'text-stone-700'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 shrink-0" />
                  แก้ไขเสร็จสิ้น <span className="font-mono font-semibold tabular-nums">{stats.resolved.toLocaleString()}</span>
                </button>
              </div>
            </div>

            <div className="h-3 w-full bg-stone-100 rounded-full overflow-hidden flex">
              {stats.total > 0 && (
                <>
                  {stats.resolved > 0 && (
                    <div
                      className="bg-emerald-600 h-full transition-all"
                      style={{ width: `${(stats.resolved / stats.total) * 100}%` }}
                      title={`แก้ไขเสร็จสิ้น ${stats.resolved} กองทุน`}
                    />
                  )}
                  {stats.inProgress > 0 && (
                    <div
                      className="bg-sky-500 h-full transition-all"
                      style={{ width: `${(stats.inProgress / stats.total) * 100}%` }}
                      title={`กำลังดำเนินการ ${stats.inProgress} กองทุน`}
                    />
                  )}
                  {stats.pending > 0 && (
                    <div
                      className="bg-orange-500 h-full transition-all"
                      style={{ width: `${(stats.pending / stats.total) * 100}%` }}
                      title={`รอติดตาม ${stats.pending} กองทุน`}
                    />
                  )}
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs border-t lg:border-t-0 lg:border-l border-stone-200 pt-3 lg:pt-0 lg:pl-5 shrink-0">
            <button
              type="button"
              onClick={() =>
                setPriorityFilter((prev) => (prev === 'critical' ? '' : 'critical'))
              }
              className={`cursor-pointer hover:underline ${
                priorityFilter === 'critical' ? 'font-bold text-rose-900 underline' : 'text-rose-800'
              }`}
            >
              เร่งด่วนมาก <span className="font-mono font-semibold tabular-nums">{stats.pCritical.toLocaleString()}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setPriorityFilter((prev) => (prev === 'high' ? '' : 'high'))
              }
              className={`cursor-pointer hover:underline ${
                priorityFilter === 'high' ? 'font-bold text-amber-900 underline' : 'text-amber-800'
              }`}
            >
              เร่งด่วนสูง <span className="font-mono font-semibold tabular-nums">{stats.pHigh.toLocaleString()}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setPriorityFilter((prev) => (prev === 'normal' ? '' : 'normal'))
              }
              className={`cursor-pointer hover:underline ${
                priorityFilter === 'normal' ? 'font-bold text-stone-900 underline' : 'text-stone-600'
              }`}
            >
              ติดตามปกติ <span className="font-mono font-semibold tabular-nums">{stats.pNormal.toLocaleString()}</span>
            </button>
            <span className="text-stone-300 hidden sm:inline" aria-hidden="true">|</span>
            <span className="text-stone-600">
              ยังไม่ระบุผู้รับผิดชอบ{' '}
              <span className="font-mono font-semibold text-stone-900 tabular-nums">
                {stats.unassigned.toLocaleString()}
              </span>
            </span>
            <span className="text-emerald-800">
              อนุมัติ CP บน Dashboard{' '}
              <span className="font-mono font-semibold tabular-nums">
                {stats.approvedOnDash.toLocaleString()}
              </span>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-stone-100">
          {stats.byProvince.map((p) => {
            const isSelected = provinceFilter === p.province;
            const resolvedPct = p.total > 0 ? Math.round((p.resolved / p.total) * 100) : 0;
            return (
              <button
                key={p.province}
                type="button"
                onClick={() =>
                  setProvinceFilter((prev) => (prev === p.province ? '' : p.province))
                }
                className={`text-left rounded-lg border px-3.5 py-2.5 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-blue-50 border-blue-400 ring-1 ring-blue-300'
                    : 'bg-stone-50/70 border-stone-200 hover:border-stone-300 hover:bg-stone-50'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold text-stone-900">
                    จ.{p.province}
                  </span>
                  <span className="text-lg font-bold font-mono tabular-nums text-stone-900">
                    {p.total.toLocaleString()}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-stone-600 tabular-nums">
                  <span className="text-rose-700 font-medium">
                    เร่งด่วนมาก {p.criticalOpen}
                  </span>
                  <span className="text-amber-700">สูง {p.highOpen}</span>
                  <span className="text-emerald-700">
                    ปิดงาน {p.resolved} ({resolvedPct}%)
                  </span>
                  {p.approvedOnDash > 0 && (
                    <span className="text-emerald-800 font-semibold">
                      อนุมัติแล้ว {p.approvedOnDash}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Entry / Edit Form */}
      {formOpen && (
        <section
          ref={formRef}
          aria-label={editingCode ? 'แก้ไขรายการบัญชีเร่งรัด' : 'เพิ่มรายการบัญชีเร่งรัด'}
          className="bg-white border border-blue-200 rounded-xl shadow-xs overflow-hidden"
        >
          <div className="px-5 py-4 bg-blue-50/70 border-b border-blue-100 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-stone-900">
                {editingCode
                  ? `แก้ไขรายการกองทุน ${editingCode}`
                  : 'เพิ่มกองทุนเข้าบัญชีเร่งรัด LTC'}
              </h2>
              <p className="text-xs text-stone-600 mt-0.5">
                กรุณาไม่กรอกข้อมูลส่วนบุคคลของผู้ป่วย (ชื่อผู้ป่วย เลขบัตรประชาชน หรือเบอร์โทรส่วนตัว)
              </p>
            </div>
            <button
              type="button"
              onClick={handleCloseForm}
              className="p-1.5 text-stone-500 hover:text-stone-900 hover:bg-white rounded-lg cursor-pointer"
              aria-label="ปิดแบบฟอร์ม"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5">
            {/* Autocomplete lookup from Care Plan dataset */}
            {!editingCode && fundCatalog.length > 0 && (
              <div className="relative bg-stone-50 border border-stone-200 rounded-lg p-3.5">
                <label
                  htmlFor="wl-catalog-lookup"
                  className="block text-xs font-medium text-stone-700 mb-1.5"
                >
                  ดึงข้อมูลอัตโนมัติจากแดชบอร์ด Care Plan (ค้นหารหัสกองทุน ชื่อ อปท. หรืออำเภอ)
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="wl-catalog-lookup"
                    type="text"
                    value={catalogLookup}
                    onFocus={() => setShowSuggestions(true)}
                    onChange={(e) => {
                      setCatalogLookup(e.target.value);
                      setShowSuggestions(true);
                    }}
                    placeholder="เช่น J0971, เทศบาล, ปากช่อง..."
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
                  />
                </div>
                {showSuggestions && suggestions.length > 0 && (
                  <ul className="absolute left-3.5 right-3.5 top-full -mt-1 z-20 bg-white border border-stone-200 rounded-lg shadow-lg max-h-64 overflow-y-auto divide-y divide-stone-100">
                    {suggestions.map((row) => (
                      <li key={`${row.fundCode}-${row.province}`}>
                        <button
                          type="button"
                          onClick={() => applyFundSuggestion(row)}
                          className="w-full text-left px-3 py-2.5 hover:bg-blue-50 transition-colors cursor-pointer"
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-sm font-medium text-stone-900">
                              <span className="font-mono text-blue-700 mr-2">{row.fundCode}</span>
                              {row.fundName}
                            </span>
                            <span className="text-xs text-stone-500 whitespace-nowrap">
                              {formatCarePlanStatusFromFund(row)}
                            </span>
                          </div>
                          <p className="text-xs text-stone-500 mt-0.5">
                            อ.{row.district} จ.{row.province} (ต.{row.subdistrict})
                          </p>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {existingMatchForCode && (
              <div className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3">
                <span>
                  รหัสกองทุน <strong>{existingMatchForCode.fundCode}</strong> มีอยู่ในบัญชีเร่งรัดแล้ว
                  ระบบจะอัปเดตเฉพาะข้อมูลการติดตามโดยไม่เปลี่ยนข้อมูลอ้างอิงจาก Dashboard
                </span>
                <button
                  type="button"
                  onClick={() => openEditForm(existingMatchForCode)}
                  className="text-blue-700 font-medium hover:underline whitespace-nowrap cursor-pointer"
                >
                  โหลดข้อมูลเดิมมาแก้ไข
                </button>
              </div>
            )}

            {formError && (
              <div
                role="alert"
                className="text-sm bg-rose-50 border border-rose-200 text-rose-800 rounded-lg px-4 py-2.5"
              >
                {formError}
              </div>
            )}

            {editingCode || lockedByDashboard ? (
              <div className="bg-stone-50 border border-stone-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-700">
                    <Lock className="w-3.5 h-3.5 text-stone-500" />
                    ข้อมูลอ้างอิงจากแดชบอร์ด Care Plan (แก้ไขไม่ได้)
                  </p>
                  {!editingCode && (
                    <button
                      type="button"
                      onClick={() => setLockedByDashboard(false)}
                      className="text-xs text-blue-700 hover:underline cursor-pointer"
                    >
                      เปลี่ยนกองทุน
                    </button>
                  )}
                </div>
                <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
                  <div>
                    <dt className="text-xs text-stone-500">รหัสกองทุน</dt>
                    <dd className="font-mono font-semibold text-stone-900 mt-0.5">{form.fundCode}</dd>
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <dt className="text-xs text-stone-500">ชื่อ อปท. / กองทุน</dt>
                    <dd className="font-medium text-stone-900 mt-0.5">{form.fundName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-stone-500">จังหวัด</dt>
                    <dd className="text-stone-800 mt-0.5">{form.province}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-stone-500">อำเภอ</dt>
                    <dd className="text-stone-800 mt-0.5">{form.district}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-stone-500">สถานะ Care Plan (อัปเดตผ่านปุ่ม Dashboard)</dt>
                    <dd className="font-medium text-stone-800 mt-0.5">{form.carePlanStatus}</dd>
                  </div>
                </dl>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pb-2 border-b border-stone-100">
                <div>
                  <label htmlFor="wl-fundCode" className="block text-xs font-medium text-stone-700 mb-1">
                    รหัสกองทุน <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="wl-fundCode"
                    type="text"
                    required
                    maxLength={WATCHLIST_LIMITS.fundCodeMax}
                    value={form.fundCode}
                    onChange={(e) => setForm((prev) => ({ ...prev, fundCode: normalizeFundCode(e.target.value) }))}
                    placeholder="เช่น J0971"
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-3">
                  <label htmlFor="wl-fundName" className="block text-xs font-medium text-stone-700 mb-1">
                    ชื่อ อปท. / กองทุน <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="wl-fundName"
                    type="text"
                    required
                    maxLength={WATCHLIST_LIMITS.fundNameMax}
                    value={form.fundName}
                    onChange={(e) => setForm((prev) => ({ ...prev, fundName: e.target.value }))}
                    placeholder="เช่น กองทุนหลักประกันสุขภาพ อบต. ..."
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
                  />
                </div>

                <div>
                  <label htmlFor="wl-province" className="block text-xs font-medium text-stone-700 mb-1">
                    จังหวัด <span className="text-rose-600">*</span>
                  </label>
                  <select
                    id="wl-province"
                    required
                    value={form.province}
                    onChange={(e) => setForm((prev) => ({ ...prev, province: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
                  >
                    {REGION9_PROVINCE_LIST.map((prov) => (
                      <option key={prov} value={prov}>
                        {prov}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="wl-district" className="block text-xs font-medium text-stone-700 mb-1">
                    อำเภอ <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="wl-district"
                    type="text"
                    required
                    maxLength={WATCHLIST_LIMITS.districtMax}
                    value={form.district}
                    onChange={(e) => setForm((prev) => ({ ...prev, district: e.target.value }))}
                    placeholder="เช่น เมืองนครราชสีมา"
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="wl-carePlanStatus"
                    className="block text-xs font-medium text-stone-700 mb-1"
                  >
                    สถานะ Care Plan <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="wl-carePlanStatus"
                    list="wl-cp-status-list"
                    type="text"
                    required
                    maxLength={WATCHLIST_LIMITS.carePlanStatusMax}
                    value={form.carePlanStatus}
                    onChange={(e) => setForm((prev) => ({ ...prev, carePlanStatus: e.target.value }))}
                    placeholder="เลือกหรือพิมพ์สถานะ Care Plan"
                    className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
                  />
                  <datalist id="wl-cp-status-list">
                    {CARE_PLAN_STATUS_PRESETS.map((st) => (
                      <option key={st} value={st} />
                    ))}
                  </datalist>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">

              <div>
                <label htmlFor="wl-priority" className="block text-xs font-medium text-stone-700 mb-1">
                  ระดับความเร่งด่วน
                </label>
                <select
                  id="wl-priority"
                  value={form.priority}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, priority: e.target.value as WatchlistPriority }))
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
                >
                  {PRIORITY_OPTIONS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="wl-followUpStatus"
                  className="block text-xs font-medium text-stone-700 mb-1"
                >
                  สถานะการเร่งรัด
                </label>
                <select
                  id="wl-followUpStatus"
                  value={form.followUpStatus}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      followUpStatus: e.target.value as WatchlistFollowUpStatus,
                    }))
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
                >
                  {FOLLOW_UP_STATUS_OPTIONS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="wl-ownerName" className="block text-xs font-medium text-stone-700 mb-1">
                  ผู้รับผิดชอบ
                </label>
                <input
                  id="wl-ownerName"
                  type="text"
                  maxLength={WATCHLIST_LIMITS.ownerNameMax}
                  value={form.ownerName}
                  onChange={(e) => setForm((prev) => ({ ...prev, ownerName: e.target.value }))}
                  placeholder="ชื่อทีม / เจ้าหน้าที่ผู้ประสาน"
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
                />
              </div>

              <div>
                <label htmlFor="wl-dueDate" className="block text-xs font-medium text-stone-700 mb-1">
                  กำหนดวันแก้ไข
                </label>
                <input
                  id="wl-dueDate"
                  type="date"
                  value={form.dueDate}
                  onChange={(e) => setForm((prev) => ({ ...prev, dueDate: e.target.value }))}
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="wl-issue" className="block text-xs font-medium text-stone-700 mb-1">
                  ปัญหา / สาเหตุที่ต้องเร่งรัด
                </label>
                <textarea
                  id="wl-issue"
                  rows={3}
                  maxLength={WATCHLIST_LIMITS.issueMax}
                  value={form.issue}
                  onChange={(e) => setForm((prev) => ({ ...prev, issue: e.target.value }))}
                  placeholder="เช่น ยังไม่ต่ออายุข้อตกลง, ไม่มี Care Manager ประจำพื้นที่, รอประชุมคณะกรรมการกองทุน..."
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="wl-resolutionNote"
                  className="block text-xs font-medium text-stone-700 mb-1"
                >
                  แนวทางแก้ไข / ความคืบหน้าล่าสุด
                </label>
                <textarea
                  id="wl-resolutionNote"
                  rows={3}
                  maxLength={WATCHLIST_LIMITS.resolutionNoteMax}
                  value={form.resolutionNote}
                  onChange={(e) => setForm((prev) => ({ ...prev, resolutionNote: e.target.value }))}
                  placeholder="เช่น ประสาน สสอ. นัดประชุมร่วม อปท. แล้ว กำลังจัดทำแผน Care Plan ปี 2569..."
                  className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-stone-100">
              <button
                type="button"
                onClick={handleCloseForm}
                className="px-4 py-2 text-sm font-medium text-stone-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-50 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {saving ? 'กำลังบันทึก...' : editingCode ? 'บันทึกการแก้ไข' : 'บันทึกเข้าบัญชีเร่งรัด'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Table Section */}
      <section className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        {/* Filters */}
        <div className="px-4 sm:px-6 py-4 bg-stone-50/70 border-b border-stone-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-4 relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหารหัสกองทุน, ชื่อ อปท., อำเภอ, ผู้รับผิดชอบ, ปัญหา..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
            />
          </div>

          <select
            aria-label="กรองตามจังหวัด"
            value={provinceFilter}
            onChange={(e) => setProvinceFilter(e.target.value)}
            className="lg:col-span-2 px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
          >
            <option value="">ทุกจังหวัด</option>
            {REGION9_PROVINCE_LIST.map((prov) => (
              <option key={prov} value={prov}>
                {prov}
              </option>
            ))}
          </select>

          <select
            aria-label="กรองตามสถานะการเร่งรัด"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="lg:col-span-2 px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
          >
            <option value="">ทุกสถานะติดตาม</option>
            {FOLLOW_UP_STATUS_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>

          <select
            aria-label="กรองตามความเร่งด่วน"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="lg:col-span-2 px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/25 focus:border-blue-600"
          >
            <option value="">ทุกระดับความเร่งด่วน</option>
            {PRIORITY_OPTIONS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>

          <div className="lg:col-span-2 flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-stone-700 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={onlyOverdue}
                onChange={(e) => setOnlyOverdue(e.target.checked)}
                className="rounded border-stone-300 text-blue-700 focus:ring-blue-600"
              />
              เลยกำหนด
            </label>
            <button
              type="button"
              onClick={resetFilters}
              disabled={!hasFilters}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs text-stone-600 hover:text-stone-900 disabled:opacity-40 whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              ล้าง
            </button>
          </div>
        </div>

        {/* Summary count */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-stone-100 flex items-center justify-between text-xs text-stone-500">
          <span>
            แสดง <strong className="text-stone-900 tabular-nums">{filteredEntries.length}</strong> จาก{' '}
            <strong className="text-stone-900 tabular-nums">{entries.length}</strong> รายการ
          </span>
          {!isAdmin && (
            <span>แก้ไขและอัปเดตสถานะได้ทันที · การลบรายการสงวนไว้สำหรับผู้ดูแลระบบ</span>
          )}
        </div>

        {/* Data table */}
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-10 space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-12 bg-stone-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="px-6 py-14 text-center space-y-3">
              <p className="text-sm font-medium text-stone-800">
                {entries.length === 0
                  ? 'ยังไม่มีกองทุนในบัญชีเร่งรัด LTC'
                  : 'ไม่พบรายการที่ตรงกับเงื่อนไขการค้นหา'}
              </p>
              <p className="text-xs text-stone-500 max-w-md mx-auto">
                {entries.length === 0
                  ? 'กดปุ่ม “เพิ่มกองทุนเร่งรัด” ด้านบน หรือกด “เร่งรัด” จากแถวกองทุนในหน้า Care Plan เขต 9 เพื่อดึงข้อมูลมาบันทึกได้ทันที'
                  : 'ลองปรับคำค้นหาหรือล้างตัวกรองเพื่อดูรายการทั้งหมด'}
              </p>
              {entries.length === 0 ? (
                <button
                  type="button"
                  onClick={openNewForm}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  เพิ่มกองทุนแรก
                </button>
              ) : (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-sm text-blue-700 hover:underline cursor-pointer"
                >
                  ล้างตัวกรองทั้งหมด
                </button>
              )}
            </div>
          ) : (
            <table className="w-full text-sm border-collapse min-w-[1180px]">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-xs text-stone-600">
                  <th scope="col" className="text-left font-semibold px-4 py-3 whitespace-nowrap">
                    รหัสกองทุน
                  </th>
                  <th scope="col" className="text-left font-semibold px-4 py-3">
                    ชื่อ อปท. / พื้นที่
                  </th>
                  <th scope="col" className="text-left font-semibold px-4 py-3">
                    สถานะ Care Plan
                  </th>
                  <th scope="col" className="text-left font-semibold px-4 py-3 whitespace-nowrap">
                    ความเร่งด่วน
                  </th>
                  <th scope="col" className="text-left font-semibold px-4 py-3 whitespace-nowrap">
                    สถานะติดตาม
                  </th>
                  <th scope="col" className="text-left font-semibold px-4 py-3">
                    ผู้รับผิดชอบ
                  </th>
                  <th scope="col" className="text-left font-semibold px-4 py-3 min-w-[240px]">
                    ปัญหา / แนวทางแก้ไข
                  </th>
                  <th scope="col" className="text-left font-semibold px-4 py-3 whitespace-nowrap">
                    กำหนดวันแก้ไข
                  </th>
                  <th scope="col" className="text-right font-semibold px-4 py-3 whitespace-nowrap">
                    จัดการ
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredEntries.map((entry) => {
                  const priorityMeta = getPriorityMeta(entry.priority);
                  const statusMeta = getFollowUpStatusMeta(entry.followUpStatus);
                  const overdue = isOverdue(entry, todayIso);
                  return (
                    <tr
                      key={entry.fundCode}
                      className={`hover:bg-stone-50/70 transition-colors ${
                        entry.followUpStatus === 'resolved' ? 'opacity-75' : ''
                      }`}
                    >
                      <td className="px-4 py-3 font-mono font-semibold text-stone-900 whitespace-nowrap align-top">
                        {entry.fundCode}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <p className="font-medium text-stone-900">{entry.fundName}</p>
                        <p className="text-xs text-stone-500 mt-0.5 whitespace-nowrap">
                          อ.{entry.district} · จ.{entry.province}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-700 align-top">
                        <p className={entry.carePlanStatus.startsWith('อนุมัติ') ? 'font-semibold text-emerald-800' : ''}>
                          {entry.carePlanStatus}
                        </p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap align-top">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium px-2 py-1 rounded border ${priorityMeta.className}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${priorityMeta.dotClass}`} />
                          {priorityMeta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap align-top">
                        <select
                          aria-label={`เปลี่ยนสถานะกองทุน ${entry.fundCode}`}
                          value={entry.followUpStatus}
                          disabled={updatingCode === entry.fundCode}
                          onChange={(e) =>
                            handleQuickStatusChange(entry, e.target.value as WatchlistFollowUpStatus)
                          }
                          className={`text-xs font-medium px-2 py-1 rounded border cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-600/25 ${statusMeta.className}`}
                        >
                          {FOLLOW_UP_STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-700 align-top">
                        {entry.ownerName || <span className="text-stone-400">ยังไม่ระบุ</span>}
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-700 align-top max-w-[320px]">
                        {entry.issue ? (
                          <p className="text-stone-800 whitespace-pre-wrap">{entry.issue}</p>
                        ) : (
                          <span className="text-stone-400">-</span>
                        )}
                        {entry.resolutionNote && (
                          <p className="mt-1.5 pt-1.5 border-t border-stone-100 text-stone-600 whitespace-pre-wrap">
                            <strong className="text-stone-700">คืบหน้า:</strong> {entry.resolutionNote}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap align-top">
                        <p
                          className={`text-xs font-medium tabular-nums ${
                            overdue ? 'text-rose-700' : 'text-stone-800'
                          }`}
                        >
                          {formatThaiDate(entry.dueDate)}
                        </p>
                        {overdue && (
                          <p className="text-[11px] text-rose-700 font-medium mt-0.5">เลยกำหนด</p>
                        )}
                        <p className="text-[11px] text-stone-400 mt-1">
                          อัปเดต {formatThaiDateTime(entry.updatedAt)}
                        </p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right align-top">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditForm(entry)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            แก้ไข
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              disabled={deletingCode === entry.fundCode}
                              onClick={() => handleDelete(entry)}
                              className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-md disabled:opacity-40 cursor-pointer"
                              aria-label={`ลบกองทุน ${entry.fundCode}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
