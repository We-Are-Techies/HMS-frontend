import { useState, useEffect, useCallback, useRef } from 'react';
import { Header } from './components/Header';
import { WelcomeScreen } from './components/WelcomeScreen';
import { RegistrationForm } from './components/RegistrationForm';
import { SuccessModal } from './components/SuccessModal';
import { AdminLogin } from './components/admin/AdminLogin';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { ToastContainer, type ToastNotification } from './components/ToastContainer';
import { formatPatientName, type BackendPatientRegistrationResponse } from './types/registration';
import type { AdminUser } from './types/admin';
import { adminService } from './api/admin.service';

const CURRENT_YEAR = new Date().getFullYear();
const TOAST_DURATION_MS = 6000;

export function App() {
  const [currentPage, setCurrentPage] = useState<'welcome' | 'form' | 'success' | 'admin-login' | 'admin-dashboard'>(() => {
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    if (path.startsWith('/admin') || hash.includes('admin')) {
      return 'admin-login';
    }
    return 'welcome';
  });
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [clinicName, setClinicName] = useState<string>('Varma Nursing Home');
  const [confirmation, setConfirmation] = useState<{
    record: BackendPatientRegistrationResponse;
    isConsultation: boolean;
  } | null>(null);
  const [registrationMode, setRegistrationMode] = useState<'new' | 'existing'>('new');
  const [formResetKey, setFormResetKey] = useState(0);
  const [toasts, setToasts] = useState<ToastNotification[]>([]);
  const toastTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const addToast = useCallback(
    (toast: Omit<ToastNotification, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const durationMs = toast.durationMs ?? TOAST_DURATION_MS;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      const timer = setTimeout(() => {
        toastTimersRef.current.delete(id);
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, durationMs);
      toastTimersRef.current.set(id, timer);
    },
    [],
  );

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  useEffect(() => {
    localStorage.removeItem('vnh_registered_patients');
  }, []);

  // Load global clinic name setting on mount
  useEffect(() => {
    adminService
      .getClinicSettings()
      .then((res) => {
        if (res && res.clinicName) {
          setClinicName(res.clinicName);
        }
      })
      .catch(() => {
        // Keep default clinic name if backend is unreachable
      });
  }, []);

  // Keep browser tab title synced with configured clinic name
  useEffect(() => {
    document.title = `${clinicName} — Patient Registration System`;
  }, [clinicName]);

  // Check existing admin cookie session on mount
  useEffect(() => {
    adminService
      .getProfile()
      .then((res) => {
        if (res && res.admin) {
          setAdminUser(res.admin);
          if (res.admin.clinicName) {
            setClinicName(res.admin.clinicName);
          }
          const path = window.location.pathname.toLowerCase();
          const hash = window.location.hash.toLowerCase();
          if (path.startsWith('/admin') || hash.includes('admin')) {
            setCurrentPage('admin-dashboard');
          }
        }
      })
      .catch(() => {
        // Not logged in as admin; stay in public mode
        setAdminUser(null);
      });
  }, []);

  // Listen to browser popstate (back/forward)
  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname.toLowerCase();
      const hash = window.location.hash.toLowerCase();
      if (path.startsWith('/admin') || hash.includes('admin')) {
        setCurrentPage(adminUser ? 'admin-dashboard' : 'admin-login');
      } else {
        setCurrentPage('welcome');
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [adminUser]);

  const handleStartRegistration = (mode: 'new' | 'existing') => {
    setRegistrationMode(mode);
    setFormResetKey((prev) => prev + 1);
    setCurrentPage('form');
    window.history.pushState(null, '', '/');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackToWelcome = () => {
    setCurrentPage('welcome');
    window.history.pushState(null, '', '/');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmitSuccess = (record: BackendPatientRegistrationResponse, isConsultation: boolean) => {
    const patientName = formatPatientName(record.patientIdentity);
    const patientId = record.patientId ?? record._id;

    addToast({
      title: isConsultation ? 'Consultation Saved' : 'New Patient Registered',
      message: `${patientName} (ID: ${patientId})`,
      timestamp: `${record.registrationTimestamp.date} · ${record.registrationTimestamp.time}`,
      variant: 'success',
    });

    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel('vnh_registration_events');
      channel.postMessage({
        id: record._id,
        patientId,
        name: record.patientIdentity.name,
        title: record.patientIdentity.title,
        phone: record.patientIdentity.phone,
        date: record.registrationTimestamp.date,
        time: record.registrationTimestamp.time,
        isConsultation,
      });
      channel.close();
    }

    setConfirmation({ record, isConsultation });
    setCurrentPage('success');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRegisterAnother = () => {
    setFormResetKey((prev) => prev + 1);
    setCurrentPage('form');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGoToAdmin = () => {
    if (adminUser) {
      setCurrentPage('admin-dashboard');
      window.history.pushState(null, '', '/admin');
    } else {
      setCurrentPage('admin-login');
      window.history.pushState(null, '', '/admin');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLoginSuccess = (admin: AdminUser) => {
    setAdminUser(admin);
    if (admin.clinicName) {
      setClinicName(admin.clinicName);
    }
    setCurrentPage('admin-dashboard');
    window.history.pushState(null, '', '/admin');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAdminUpdated = (updatedAdmin: AdminUser) => {
    setAdminUser(updatedAdmin);
    if (updatedAdmin.clinicName) {
      setClinicName(updatedAdmin.clinicName);
    }
  };

  const handleLogout = () => {
    setAdminUser(null);
    setCurrentPage('admin-login');
    window.history.pushState(null, '', '/admin');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {currentPage === 'admin-dashboard' && adminUser ? (
        <AdminDashboard
          admin={adminUser}
          clinicName={clinicName}
          onAdminUpdated={handleAdminUpdated}
          onNotify={addToast}
          onLogout={handleLogout}
          onGoToPublicPortal={handleBackToWelcome}
        />
      ) : (
        <div className="min-h-screen overflow-x-clip bg-gradient-to-b from-sky-50/40 via-white to-slate-50 text-slate-800 flex flex-col font-sans antialiased selection:bg-blue-600 selection:text-white">
          {/* Clinic Header */}
          <Header clinicName={clinicName} onGoHome={handleBackToWelcome} onGoToAdmin={handleGoToAdmin} />

          {/* Main Content Pages */}
          <main className="flex-1">
            {currentPage === 'welcome' && (
              <WelcomeScreen
                clinicName={clinicName}
                onNewPatient={() => handleStartRegistration('new')}
                onExistingPatient={() => handleStartRegistration('existing')}
              />
            )}

            {currentPage === 'form' && (
              <RegistrationForm
                key={`${registrationMode}-${formResetKey}`}
                mode={registrationMode}
                clinicName={clinicName}
                onBack={handleBackToWelcome}
                onSubmitSuccess={handleSubmitSuccess}
              />
            )}

            {currentPage === 'success' && confirmation && (
              <SuccessModal
                {...confirmation}
                onRegisterAnother={handleRegisterAnother}
                onGoHome={handleBackToWelcome}
              />
            )}

            {currentPage === 'admin-login' && (
              <AdminLogin
                clinicName={clinicName}
                onLoginSuccess={handleLoginSuccess}
                onBackToPortal={handleBackToWelcome}
              />
            )}
          </main>

          {/* Footer */}
          <footer className="mt-auto bg-white border-t border-slate-200 py-5 sm:py-6 text-xs text-slate-500">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4 text-center sm:text-left">
              <p>© {CURRENT_YEAR} {clinicName}. All rights reserved.</p>
              <button
                type="button"
                onClick={handleGoToAdmin}
                className="text-blue-600 hover:text-blue-800 font-semibold cursor-pointer underline underline-offset-2"
              >
                Admin Staff Login
              </button>
            </div>
          </footer>
        </div>
      )}
    </>
  );
}

export default App;
