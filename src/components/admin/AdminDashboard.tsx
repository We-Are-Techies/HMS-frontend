import React, { useState, useEffect, useRef } from 'react';
import { 
  Users, 
  UserCheck, 
  AlertTriangle,
  Search, 
  Calendar, 
  RotateCw, 
  LogOut, 
  Eye, 
  ChevronLeft, 
  ChevronRight, 
  Activity, 
  ShieldCheck, 
  ArrowLeft,
  X,
  FileSpreadsheet,
  User
} from 'lucide-react';
import { adminService } from '../../api/admin.service';
import { PatientDetailModal } from './PatientDetailModal';
import { AdminSettingsModal } from './AdminSettingsModal';
import type { ToastNotification } from '../ToastContainer';
import { playNotificationSound, unlockNotificationAudio } from '../../utils/notificationSound';
import type { AdminUser, DashboardStats } from '../../types/admin';
import type { BackendPatientRegistrationResponse } from '../../types/registration';
import { formatPatientName, formatRegistrationDateTime } from '../../types/registration';

interface LiveRegistrationEvent {
  id: string;
  patientId: string;
  name: string;
  title?: string;
  phone?: string;
  date: string;
  time: string;
  isConsultation?: boolean;
}

function escapeXml(unsafe: string | number | null | undefined): string {
  if (unsafe == null) return '';
  return String(unsafe)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

interface AdminDashboardProps {
  admin: AdminUser;
  clinicName: string;
  onAdminUpdated: (updatedAdmin: AdminUser) => void;
  onNotify?: (toast: Omit<ToastNotification, 'id'>) => void;
  onLogout: () => void;
  onGoToPublicPortal: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  admin,
  clinicName,
  onAdminUpdated,
  onNotify,
  onLogout,
  onGoToPublicPortal,
}) => {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  // Stats state
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);

  // Patients Table state
  const [patients, setPatients] = useState<BackendPatientRegistrationResponse[]>([]);
  const [tableLoading, setTableLoading] = useState(true);
  const [tableError, setTableError] = useState<string | null>(null);

  // Filter & Pagination state
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [limitPerPage, setLimitPerPage] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  // Modal state
  const [selectedPatient, setSelectedPatient] = useState<BackendPatientRegistrationResponse | null>(null);

  const onNotifyRef = useRef(onNotify);
  useEffect(() => {
    onNotifyRef.current = onNotify;
  }, [onNotify]);

  const latestFiltersRef = useRef({
    page: currentPage,
    limit: limitPerPage,
    search: searchQuery,
    date: dateFilter,
  });
  useEffect(() => {
    latestFiltersRef.current = {
      page: currentPage,
      limit: limitPerPage,
      search: searchQuery,
      date: dateFilter,
    };
  }, [currentPage, limitPerPage, searchQuery, dateFilter]);

  const seenEventIdsRef = useRef<Set<string>>(new Set());

  // Real-time listener (SSE + BroadcastChannel) while admin is on the dashboard
  useEffect(() => {
    let isMounted = true;

    const handleUnlockAudio = () => {
      unlockNotificationAudio();
    };
    window.addEventListener('pointerdown', handleUnlockAudio, { once: true, passive: true });
    window.addEventListener('keydown', handleUnlockAudio, { once: true, passive: true });

    const handleLiveRegistration = (payload: LiveRegistrationEvent) => {
      if (!isMounted || !payload || !payload.id) return;
      if (seenEventIdsRef.current.has(payload.id)) return;
      seenEventIdsRef.current.add(payload.id);

      const fullName = [payload.title, payload.name].filter(Boolean).join(' ');
      playNotificationSound();
      onNotifyRef.current?.({
        title: payload.isConsultation ? 'New Consultation Recorded' : 'New Patient Registered',
        message: `${fullName} (ID: ${payload.patientId})`,
        timestamp: `${payload.date} · ${payload.time}`,
        variant: 'info',
        durationMs: 10_000,
      });

      // Silently refresh KPIs and table
      adminService
        .getDashboardStats()
        .then((res) => {
          if (isMounted && res && res.data) setStats(res.data);
        })
        .catch(() => {});

      const filters = latestFiltersRef.current;
      adminService
        .getPatients({
          page: filters.page,
          limit: filters.limit,
          search: filters.search.trim() || undefined,
          date: filters.date.trim() || undefined,
        })
        .then((res) => {
          if (isMounted && res && res.data) {
            setPatients(res.data);
            if (res.meta) {
              setTotalPages(res.meta.totalPages);
              setTotalRecords(res.meta.total);
            }
          }
        })
        .catch(() => {});
    };

    const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
    const eventSource = new EventSource(`${apiBase}/v1/admin/events`, {
      withCredentials: true,
    });

    eventSource.addEventListener('registration', (event: MessageEvent) => {
      try {
        const parsed = JSON.parse(event.data) as LiveRegistrationEvent;
        handleLiveRegistration(parsed);
      } catch {
        // Ignore invalid event payload
      }
    });

    const channel =
      typeof BroadcastChannel !== 'undefined'
        ? new BroadcastChannel('vnh_registration_events')
        : null;

    if (channel) {
      channel.onmessage = (event: MessageEvent) => {
        if (event.data) {
          handleLiveRegistration(event.data as LiveRegistrationEvent);
        }
      };
    }

    return () => {
      isMounted = false;
      window.removeEventListener('pointerdown', handleUnlockAudio);
      window.removeEventListener('keydown', handleUnlockAudio);
      eventSource.close();
      channel?.close();
    };
  }, []);

  // Initial load & refresh triggers
  useEffect(() => {
    let isMounted = true;
    adminService
      .getDashboardStats()
      .then((res) => {
        if (isMounted && res && res.data) {
          setStats(res.data);
        }
      })
      .catch((err: any) => {
        console.error('Failed to load dashboard statistics:', err);
      })
      .finally(() => {
        if (isMounted) setStatsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    adminService
      .getPatients({
        page: currentPage,
        limit: limitPerPage,
        search: searchQuery.trim() || undefined,
        date: dateFilter.trim() || undefined,
      })
      .then((res) => {
        if (isMounted && res && res.data) {
          setPatients(res.data);
          if (res.meta) {
            setTotalPages(res.meta.totalPages);
            setTotalRecords(res.meta.total);
          }
        }
      })
      .catch((err: any) => {
        if (isMounted) setTableError(err.message || 'Failed to load patient records.');
      })
      .finally(() => {
        if (isMounted) setTableLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [currentPage, limitPerPage, searchQuery, dateFilter]);

  const handleRefresh = () => {
    setStatsLoading(true);
    setTableLoading(true);
    setTableError(null);
    adminService
      .getDashboardStats()
      .then((res) => {
        if (res && res.data) setStats(res.data);
      })
      .catch((err: any) => console.error('Failed to refresh stats:', err))
      .finally(() => setStatsLoading(false));

    adminService
      .getPatients({
        page: currentPage,
        limit: limitPerPage,
        search: searchQuery.trim() || undefined,
        date: dateFilter.trim() || undefined,
      })
      .then((res) => {
        if (res && res.data) {
          setPatients(res.data);
          if (res.meta) {
            setTotalPages(res.meta.totalPages);
            setTotalRecords(res.meta.total);
          }
        }
      })
      .catch((err: any) => setTableError(err.message || 'Failed to refresh patient records.'))
      .finally(() => setTableLoading(false));
  };

  const handleClearFilters = () => {
    setSearchQuery('');
    setDateFilter('');
    setCurrentPage(1);
  };

  const [exporting, setExporting] = useState(false);

  const handleExportToExcel = async () => {
    setExporting(true);
    try {
      // 1. Fetch all records matching current filters (search and/or date)
      let allRecords: BackendPatientRegistrationResponse[] = [];
      let page = 1;
      const limit = 100;

      while (true) {
        const res = await adminService.getPatients({
          page,
          limit,
          search: searchQuery.trim() || undefined,
          date: dateFilter.trim() || undefined,
        });

        if (res && res.data && res.data.length > 0) {
          allRecords = allRecords.concat(res.data);
          const totalP = res.meta?.totalPages ?? 1;
          if (page >= totalP) break;
          page++;
        } else {
          break;
        }
      }

      if (allRecords.length === 0) {
        alert(
          dateFilter
            ? `No patient records found for date "${dateFilter}" to export.`
            : 'No patient records found to export.'
        );
        return;
      }

      // 2. Build rows for XML spreadsheet (.xls) which opens natively in Microsoft Excel
      const xmlRows = allRecords
        .map((p, index) => {
          const sys = p.bloodPressureVitals?.systolic;
          const dia = p.bloodPressureVitals?.diastolic;

          const heightCm = p.bodyMeasurements?.height;
          const weightKg = p.bodyMeasurements?.weight;
          let bmi = '—';
          if (heightCm && weightKg) {
            const hm = heightCm / 100;
            if (hm > 0) bmi = (weightKg / (hm * hm)).toFixed(1);
          }

          const patName = [p.patientIdentity?.title, p.patientIdentity?.name].filter(Boolean).join(' ');
          const phone = p.patientIdentity?.phone ?? '—';
          const ageYears = p.patientIdentity?.age ?? 0;
          const ageMonths = p.patientIdentity?.ageMonths != null ? p.patientIdentity.ageMonths : '—';
          const gender = p.patientIdentity?.gender ?? '—';
          const { date: regDate, time: regTime } = formatRegistrationDateTime(
            p.createdAt,
            p.registrationTimestamp,
          );
          const clinic = p.clinicName ?? clinicName;
          const patId = p.patientId ?? p._id;

          return `
    <Row ss:Height="20">
      <Cell><Data ss:Type="Number">${index + 1}</Data></Cell>
      <Cell ss:StyleID="sText"><Data ss:Type="String">${escapeXml(patId)}</Data></Cell>
      <Cell><Data ss:Type="String">${escapeXml(regDate)}</Data></Cell>
      <Cell><Data ss:Type="String">${escapeXml(regTime)}</Data></Cell>
      <Cell><Data ss:Type="String">${escapeXml(clinic)}</Data></Cell>
      <Cell><Data ss:Type="String">${escapeXml(patName)}</Data></Cell>
      <Cell><Data ss:Type="String">${escapeXml(gender)}</Data></Cell>
      <Cell><Data ss:Type="Number">${ageYears}</Data></Cell>
      <Cell><Data ss:Type="String">${escapeXml(String(ageMonths))}</Data></Cell>
      <Cell ss:StyleID="sText"><Data ss:Type="String">${escapeXml(phone)}</Data></Cell>
      <Cell><Data ss:Type="String">${heightCm != null ? heightCm : '—'}</Data></Cell>
      <Cell><Data ss:Type="String">${weightKg != null ? weightKg : '—'}</Data></Cell>
      <Cell><Data ss:Type="String">${bmi}</Data></Cell>
      <Cell><Data ss:Type="String">${sys != null ? sys : '—'}</Data></Cell>
      <Cell><Data ss:Type="String">${dia != null ? dia : '—'}</Data></Cell>
    </Row>`;
        })
        .join('');

      const excelXml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal">
   <Alignment ss:Vertical="Center"/>
   <Borders/>
   <Font ss:FontName="Segoe UI" ss:Size="10" ss:Color="#1e293b"/>
  </Style>
  <Style ss:ID="sHeader">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#0369a1"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#0369a1"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#0369a1"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#0369a1"/>
   </Borders>
   <Font ss:FontName="Segoe UI" ss:Size="11" ss:Color="#FFFFFF" ss:Bold="1"/>
   <Interior ss:Color="#0284c7" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="sText">
   <NumberFormat ss:Format="@"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="Patient Records">
  <Table ss:DefaultRowHeight="20">
   <Column ss:Width="45"/>
   <Column ss:Width="130"/>
   <Column ss:Width="95"/>
   <Column ss:Width="85"/>
   <Column ss:Width="160"/>
   <Column ss:Width="160"/>
   <Column ss:Width="70"/>
   <Column ss:Width="75"/>
   <Column ss:Width="80"/>
   <Column ss:Width="110"/>
   <Column ss:Width="75"/>
   <Column ss:Width="75"/>
   <Column ss:Width="65"/>
   <Column ss:Width="85"/>
   <Column ss:Width="85"/>
   <Row ss:Height="26">
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">S.No</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">Patient ID</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">Reg Date</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">Reg Time</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">Clinic Name</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">Patient Name</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">Gender</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">Age (Years)</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">Age (Months)</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">Phone Number</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">Height (cm)</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">Weight (kg)</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">BMI</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">Systolic (mmHg)</Data></Cell>
    <Cell ss:StyleID="sHeader"><Data ss:Type="String">Diastolic (mmHg)</Data></Cell>
   </Row>
   ${xmlRows}
  </Table>
 </Worksheet>
</Workbook>`;

      const blob = new Blob([excelXml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const filenameDate = dateFilter || new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `Patient_Details_${filenameDate}.xls`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      console.error('Export error:', err);
      alert('Failed to export patient records: ' + (err.message || 'Unknown error'));
    } finally {
      setExporting(false);
    }
  };

  const handleLogoutClick = async () => {
    try {
      await adminService.logout();
    } catch (err) {
      console.warn('Logout error:', err);
    } finally {
      onLogout();
    }
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-slate-50 text-slate-800 pb-12 sm:pb-16">
      {/* Top Admin Header Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-2.5 sm:gap-4 min-h-16 sm:min-h-20 py-2.5 sm:py-3">
            {/* Branding */}
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
              <div className="h-10 w-10 sm:h-11 sm:w-11 shrink-0 rounded-xl bg-gradient-to-tr from-blue-700 to-sky-500 flex items-center justify-center text-white shadow-md shadow-blue-500/20">
                <Activity className="h-5 w-5 sm:h-6 sm:w-6 stroke-[2.5]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <h1 className="text-sm sm:text-lg font-bold tracking-tight text-slate-900 leading-snug break-words">
                    Patient Registration Dashboard
                  </h1>
                  <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-100 text-blue-800 border border-blue-200 whitespace-nowrap">
                    Admin Portal
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-slate-500 font-medium leading-snug truncate">
                  Patient Intake & Clinical Vitals Dashboard
                </p>
              </div>
            </div>

            {/* Admin Profile & Actions */}
            <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
              {/* Back to Public Portal Button */}
              <button
                type="button"
                onClick={onGoToPublicPortal}
                title="Go to Patient Registration Form"
                aria-label="Go to Patient Registration Form"
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:text-blue-700 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden lg:inline whitespace-nowrap">Patient Registration Form</span>
              </button>

              {/* Clickable Admin User Icon & Settings Trigger */}
              <button
                type="button"
                onClick={() => setIsSettingsOpen(true)}
                title="Admin Account & Clinic Settings"
                aria-label="Open Admin Account and Clinic Settings"
                className="flex items-center gap-2 sm:gap-2.5 px-2 sm:px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-sky-50 border border-slate-200 hover:border-blue-300 transition-colors cursor-pointer group"
              >
                <div className="h-7 w-7 shrink-0 rounded-lg bg-blue-700 group-hover:bg-blue-800 text-white flex items-center justify-center transition-colors">
                  <User className="h-4 w-4" />
                </div>
                <div className="hidden sm:block text-left text-xs">
                  <p className="font-bold text-slate-900 leading-tight">{admin.name}</p>
                  <p className="text-[10px] text-slate-500 leading-tight">{admin.email}</p>
                </div>
                <ShieldCheck className="hidden md:block h-4 w-4 text-emerald-600 ml-1 shrink-0" />
              </button>

              {/* Logout Button */}
              <button
                type="button"
                onClick={handleLogoutClick}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
                title="Logout Admin Session"
                aria-label="Logout Admin Session"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-5 sm:pt-8 space-y-6 sm:space-y-8">
        {/* KPI Stats Overview Cards */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">Clinical Overview</h2>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={statsLoading || tableLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:text-blue-700 hover:border-blue-300 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <RotateCw className={`h-3.5 w-3.5 text-blue-600 ${statsLoading || tableLoading ? 'animate-spin' : ''}`} />
              <span>Refresh Data</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* 1. Total Patients */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex items-center gap-4">
              <div className="h-12 w-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <Users className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Registered</p>
                <div className="text-2xl font-black text-slate-900 font-mono mt-0.5">
                  {statsLoading ? '...' : (stats?.totalPatients ?? 0)}
                </div>
                <p className="text-[11px] text-slate-400">All registered patients</p>
              </div>
            </div>

            {/* 2. Today's Registrations */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex items-center gap-4">
              <div className="h-12 w-12 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                <UserCheck className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">New Registration</p>
                <div className="text-2xl font-black text-slate-900 font-mono mt-0.5">
                  {statsLoading ? '...' : (stats?.todayRegistrations ?? 0)}
                </div>
                <p className="text-[11px] text-slate-400">Registered today</p>
              </div>
            </div>
          </div>
        </div>

        {/* Patient Registrations Management Section */}
        <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
          {/* Section Header & Filters */}
          <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col gap-3 sm:gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-blue-600 shrink-0" />
                <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                  Patient Registrations Management
                </h3>
              </div>
            </div>

            {/* Controls Bar: Search (Left), Date Picker (Center), Export & Clear (Right) */}
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 sm:gap-4 pt-1 sm:pt-2">
              {/* Left: Search Bar */}
              <div className="relative w-full lg:flex-1 lg:max-w-md">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Search className="h-4 w-4" />
                </div>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Search by patient name, ID, phone..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-600 focus:border-blue-600 bg-slate-50/50"
                />
              </div>

              {/* Center: Date Picker */}
              <div className="flex items-center gap-2 w-full lg:w-auto">
                <div className="relative flex-1 lg:flex-initial">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Calendar className="h-4 w-4" />
                  </div>
                  <input
                    type="date"
                    value={dateFilter}
                    onChange={(e) => {
                      setDateFilter(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="w-full lg:w-auto pl-10 pr-3 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-600 focus:border-blue-600 bg-slate-50/50 cursor-pointer"
                    title="Select date to filter and export"
                  />
                </div>
                {dateFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setDateFilter('');
                      setCurrentPage(1);
                    }}
                    className="shrink-0 p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                    title="Clear date filter"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {/* Right: Export Button & Clear */}
              <div className="flex flex-wrap items-center justify-stretch sm:justify-end gap-2.5">
                {(searchQuery || dateFilter) && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Clear All</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleExportToExcel}
                  disabled={exporting}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 shadow-md shadow-emerald-600/20 hover:shadow-lg hover:shadow-emerald-600/30 transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  title="Export patient details to Excel"
                >
                  <FileSpreadsheet className={`h-4 w-4 shrink-0 ${exporting ? 'animate-spin' : ''}`} />
                  <span>{exporting ? 'Exporting…' : dateFilter ? `Export Excel (${dateFilter})` : 'Export to Excel'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Mobile & Tablet Card List View */}
          <div className="block lg:hidden divide-y divide-slate-100">
            {tableLoading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={`mobile-skeleton-${i}`} className="p-4 space-y-3 animate-pulse">
                  <div className="flex items-center justify-between gap-2">
                    <div className="h-4 bg-slate-200 rounded-md w-36" />
                    <div className="h-5 bg-slate-200 rounded-md w-16" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="h-3.5 bg-slate-200 rounded-md w-24" />
                    <div className="h-3.5 bg-slate-200 rounded-md w-20" />
                  </div>
                </div>
              ))
            ) : tableError ? (
              <div className="py-10 px-4 text-center text-rose-600">
                <AlertTriangle className="h-8 w-8 mx-auto mb-2 text-rose-500" />
                <p className="font-bold text-sm">{tableError}</p>
                <button
                  type="button"
                  onClick={handleRefresh}
                  className="mt-3 px-4 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
                >
                  Retry Loading Records
                </button>
              </div>
            ) : patients.length === 0 ? (
              <div className="py-12 px-4 text-center text-slate-500">
                <Users className="h-10 w-10 mx-auto mb-3 text-slate-300" />
                <p className="font-bold text-slate-800 text-sm">No Patient Registrations Found</p>
                <p className="text-xs text-slate-400 mt-1">
                  {searchQuery || dateFilter
                    ? 'No patients matched your current filter criteria.'
                    : 'No patient registrations have been submitted yet.'}
                </p>
                {(searchQuery || dateFilter) && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="mt-3 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors cursor-pointer border border-blue-200"
                  >
                    Clear Filters
                  </button>
                )}
              </div>
            ) : (
              patients.map((p) => {
                const sys = p.bloodPressureVitals?.systolic;
                const dia = p.bloodPressureVitals?.diastolic;
                const { date: regDate, time: regTime } = formatRegistrationDateTime(
                  p.createdAt,
                  p.registrationTimestamp,
                );

                return (
                  <div
                    key={`mobile-${p._id}`}
                    onClick={() => setSelectedPatient(p)}
                    className="p-4 hover:bg-sky-50/40 active:bg-sky-50/70 transition-colors cursor-pointer space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-slate-900 break-words">
                          {formatPatientName(p.patientIdentity)}
                        </p>
                        <p className="text-[11px] font-mono font-bold text-blue-700 mt-0.5 break-all">
                          {p.patientId ?? p._id.slice(-8)}
                          {p.patientIdentity?.phone ? ` · ${p.patientIdentity.phone}` : ''}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                          p.patientIdentity.gender === 'Female'
                            ? 'bg-pink-50 text-pink-700 border-pink-200'
                            : 'bg-blue-50 text-blue-700 border-blue-200'
                        }`}
                      >
                        {p.patientIdentity.gender}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-xl bg-slate-50 border border-slate-100 p-2.5 text-xs">
                      <div>
                        <span className="block text-[10px] uppercase font-bold text-slate-400">Age</span>
                        <span className="font-semibold text-slate-800">
                          {p.patientIdentity.age}y {p.patientIdentity.ageMonths != null && `${p.patientIdentity.ageMonths}m`}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase font-bold text-slate-400">BP</span>
                        <span className="font-mono font-bold text-slate-900">
                          {sys ?? '—'}/{dia ?? '—'}
                        </span>{' '}
                        <span className="text-[10px] text-slate-400">mmHg</span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase font-bold text-slate-400">Height</span>
                        <span className="font-mono text-slate-800">{p.bodyMeasurements?.height ?? '—'}</span>{' '}
                        <span className="text-[10px] text-slate-400">cm</span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase font-bold text-slate-400">Weight</span>
                        <span className="font-mono text-slate-800">{p.bodyMeasurements?.weight ?? '—'}</span>{' '}
                        <span className="text-[10px] text-slate-400">kg</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <div className="text-[11px] text-slate-500 font-mono">
                        <span className="font-sans font-medium text-slate-700">{regDate}</span> ·{' '}
                        {regTime}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedPatient(p);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:text-blue-700 hover:border-blue-300 hover:bg-sky-50 transition-colors shadow-2xs cursor-pointer shrink-0"
                      >
                        <Eye className="h-3.5 w-3.5 text-blue-600" />
                        <span>View</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop & Laptop Table Container */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/75 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-4 whitespace-nowrap">Registration ID</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Telephone Number</th>
                  <th className="py-3.5 px-4">Patient Name</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Age</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Gender</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Height</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Weight</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Blood Pressure</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Registered Date & Time</th>
                  <th className="py-3.5 px-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {tableLoading ? (
                  // Loading skeleton
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={`skeleton-${i}`} className="animate-pulse">
                      <td className="py-4 px-4"><div className="h-4 bg-slate-200 rounded-md w-24" /></td>
                      <td className="py-4 px-4"><div className="h-4 bg-slate-200 rounded-md w-28" /></td>
                      <td className="py-4 px-4"><div className="h-4 bg-slate-200 rounded-md w-36" /></td>
                      <td className="py-4 px-3"><div className="h-4 bg-slate-200 rounded-md w-8" /></td>
                      <td className="py-4 px-3"><div className="h-4 bg-slate-200 rounded-md w-14" /></td>
                      <td className="py-4 px-3"><div className="h-4 bg-slate-200 rounded-md w-12" /></td>
                      <td className="py-4 px-3"><div className="h-4 bg-slate-200 rounded-md w-12" /></td>
                      <td className="py-4 px-4"><div className="h-4 bg-slate-200 rounded-md w-20" /></td>
                      <td className="py-4 px-4"><div className="h-4 bg-slate-200 rounded-md w-28" /></td>
                      <td className="py-4 px-4 text-right"><div className="h-7 bg-slate-200 rounded-lg w-16 ml-auto" /></td>
                    </tr>
                  ))
                ) : tableError ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-rose-600">
                      <AlertTriangle className="h-8 w-8 mx-auto mb-2 text-rose-500" />
                      <p className="font-bold">{tableError}</p>
                      <button
                        type="button"
                        onClick={handleRefresh}
                        className="mt-3 px-4 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
                      >
                        Retry Loading Records
                      </button>
                    </td>
                  </tr>
                ) : patients.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-16 text-center text-slate-500">
                      <Users className="h-10 w-10 mx-auto mb-3 text-slate-300" />
                      <p className="font-bold text-slate-800 text-sm">No Patient Registrations Found</p>
                      <p className="text-xs text-slate-400 mt-1">
                        {searchQuery || dateFilter
                          ? 'No patients matched your current filter criteria.'
                          : 'No patient registrations have been submitted yet.'}
                      </p>
                      {(searchQuery || dateFilter) && (
                        <button
                          type="button"
                          onClick={handleClearFilters}
                          className="mt-3 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors cursor-pointer border border-blue-200"
                        >
                          Clear Filters
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  patients.map((p) => {
                    const sys = p.bloodPressureVitals?.systolic;
                    const dia = p.bloodPressureVitals?.diastolic;
                    const { date: regDate, time: regTime } = formatRegistrationDateTime(
                      p.createdAt,
                      p.registrationTimestamp,
                    );

                    return (
                      <tr 
                        key={p._id} 
                        className="hover:bg-sky-50/40 transition-colors cursor-pointer group"
                        onClick={() => setSelectedPatient(p)}
                      >
                        {/* 1. Registration ID */}
                        <td className="py-3.5 px-4 font-mono font-bold text-blue-700">
                          {p.patientId ?? p._id.slice(-8)}
                          <span className="text-[10px] text-slate-400 font-normal block font-sans">
                            #{p.patientId ?? p._id}
                          </span>
                        </td>

                        {/* 2. Telephone Number */}
                        <td className="py-3.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                          {p.patientIdentity?.phone ?? '—'}
                        </td>

                        {/* 3. Patient Name */}
                        <td className="py-3.5 px-4 font-bold text-slate-900 group-hover:text-blue-700 transition-colors">
                          {formatPatientName(p.patientIdentity)}
                        </td>

                        {/* 3. Age */}
                        <td className="py-3.5 px-3 text-slate-700 font-medium whitespace-nowrap">
                          {p.patientIdentity.age}y {p.patientIdentity.ageMonths != null && `${p.patientIdentity.ageMonths}m`}
                        </td>

                        {/* 4. Gender */}
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                            p.patientIdentity.gender === 'Female' 
                              ? 'bg-pink-50 text-pink-700 border-pink-200' 
                              : 'bg-blue-50 text-blue-700 border-blue-200'
                          }`}>
                            {p.patientIdentity.gender}
                          </span>
                        </td>

                        {/* 5. Height (cm) */}
                        <td className="py-3.5 px-3 font-mono text-slate-800 whitespace-nowrap">
                          {p.bodyMeasurements?.height ?? '—'} <span className="text-[10px] text-slate-400">cm</span>
                        </td>

                        {/* 6. Weight (kg) */}
                        <td className="py-3.5 px-3 font-mono text-slate-800 whitespace-nowrap">
                          {p.bodyMeasurements?.weight ?? '—'} <span className="text-[10px] text-slate-400">kg</span>
                        </td>

                        {/* 7 & 8. Systolic & Diastolic BP */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-1.5 font-mono">
                            <span className="font-bold text-slate-900">
                              {sys ?? '—'}/{dia ?? '—'}
                            </span>
                            <span className="text-[10px] text-slate-400">mmHg</span>
                          </div>
                        </td>

                        {/* 9. Registration Date & Time */}
                        <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                          <div className="font-medium text-slate-800">{regDate}</div>
                          <div className="text-[11px] text-slate-400 font-mono">{regTime}</div>
                        </td>

                        {/* Action: View Details */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => setSelectedPatient(p)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:text-blue-700 hover:border-blue-300 hover:bg-sky-50 transition-colors shadow-2xs cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5 text-blue-600" />
                            <span>View</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Bar */}
          <div className="px-4 sm:px-6 py-4 border-t border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <span>
                Showing <strong>{patients.length > 0 ? (currentPage - 1) * limitPerPage + 1 : 0}</strong> to{' '}
                <strong>{Math.min(currentPage * limitPerPage, totalRecords)}</strong> of <strong>{totalRecords}</strong> patients
              </span>
              <span className="hidden sm:inline text-slate-300">|</span>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500">Per page:</span>
                <select
                  value={limitPerPage}
                  onChange={(e) => {
                    setLimitPerPage(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="border border-slate-200 rounded-lg px-2 py-1 bg-white text-xs font-semibold focus:outline-hidden focus:ring-1 focus:ring-blue-600"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
              <button
                type="button"
                disabled={currentPage <= 1 || tableLoading}
                onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Previous</span>
              </button>

              <span className="px-2 font-mono font-bold text-slate-700 whitespace-nowrap">
                Page {currentPage} of {totalPages}
              </span>

              <button
                type="button"
                disabled={currentPage >= totalPages || tableLoading}
                onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Patient Detail Modal */}
      <PatientDetailModal
        patient={selectedPatient}
        clinicName={clinicName}
        onClose={() => setSelectedPatient(null)}
      />

      {/* Admin Profile & Clinic Settings Modal */}
      {isSettingsOpen && (
        <AdminSettingsModal
          admin={admin}
          clinicName={clinicName}
          onClose={() => setIsSettingsOpen(false)}
          onSaved={onAdminUpdated}
        />
      )}
    </div>
  );
};
