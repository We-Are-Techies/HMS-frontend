import { memo, useEffect, useMemo, useState } from 'react';
import { ArrowRight, UserPlus, UserSearch, Stethoscope } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

interface WelcomeScreenProps {
  clinicName?: string;
  onNewPatient: () => void;
  onExistingPatient: () => void;
}

const ROTATION_INTERVAL_MS = 60_000; // 1 minute per side
const FADE_TRANSITION_MS = 500;

interface QrCodeCardProps {
  url: string;
  clinicName: string;
  direction?: 'left' | 'right';
  visible?: boolean;
}

const QrCodeGraphic = memo(({ url, clinicName }: { url: string; clinicName: string }) => (
  <div className="inline-flex items-center justify-center p-2.5 rounded-xl bg-white border border-slate-100 shadow-2xs">
    <QRCodeSVG
      value={url}
      size={132}
      level="M"
      bgColor="#ffffff"
      fgColor="#0f172a"
      marginSize={1}
      title={`Scan to access ${clinicName} Patient Registration`}
    />
  </div>
));

QrCodeGraphic.displayName = 'QrCodeGraphic';

const QrCodeCard = memo(({ url, clinicName, direction, visible = true }: QrCodeCardProps) => {
  const entranceClass =
    direction === 'right'
      ? 'animate-qr-slide-right'
      : direction === 'left'
        ? 'animate-qr-slide-left'
        : '';

  const exitClass = !visible
    ? direction === 'right'
      ? 'opacity-0 translate-x-4 pointer-events-none'
      : direction === 'left'
        ? 'opacity-0 -translate-x-4 pointer-events-none'
        : 'opacity-0 pointer-events-none'
    : 'opacity-100 translate-x-0';

  return (
    <aside
      aria-label="Patient registration QR code"
      className={`w-full max-w-[216px] bg-white/90 backdrop-blur-md rounded-2xl border border-sky-100 shadow-lg shadow-slate-200/70 p-4 text-center transition-all duration-500 ease-in-out ${entranceClass} ${exitClass}`}
    >
      <QrCodeGraphic url={url} clinicName={clinicName} />
      <h2 className="mt-3 text-sm font-bold text-slate-900 tracking-tight">
        Scan to Register
      </h2>
      <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
        Scan this QR code to access patient registration.
      </p>
    </aside>
  );
});

QrCodeCard.displayName = 'QrCodeCard';

export const WelcomeScreen = ({
  clinicName = 'Varma Nursing Home',
  onNewPatient,
  onExistingPatient,
}: WelcomeScreenProps) => {
  const [qrSide, setQrSide] = useState<'right' | 'left'>('right');
  const [qrVisible, setQrVisible] = useState(true);

  const registrationUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/';
    return new URL(import.meta.env.BASE_URL || '/', window.location.origin).toString();
  }, []);

  useEffect(() => {
    let fadeTimeout: ReturnType<typeof setTimeout> | undefined;

    const rotationInterval = setInterval(() => {
      setQrVisible(false);
      fadeTimeout = setTimeout(() => {
        setQrSide((prev) => (prev === 'right' ? 'left' : 'right'));
        setQrVisible(true);
      }, FADE_TRANSITION_MS);
    }, ROTATION_INTERVAL_MS);

    return () => {
      clearInterval(rotationInterval);
      if (fadeTimeout !== undefined) {
        clearTimeout(fadeTimeout);
      }
    };
  }, []);

  return (
    <div className="relative overflow-hidden py-6 sm:py-12 lg:py-16">
      {/* Background Subtle Gradient & Accents */}
      <div className="absolute inset-0 pointer-events-none -z-10">
        <div className="absolute -top-32 -left-32 w-96 h-96 bg-blue-100/50 rounded-full blur-3xl" />
        <div className="absolute top-1/2 -right-32 w-96 h-96 bg-sky-100/60 rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-1/3 w-80 h-80 bg-teal-50/50 rounded-full blur-2xl" />
      </div>

      <div className="max-w-[90rem] mx-auto px-3 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-[13.5rem_minmax(0,1fr)_13.5rem] xl:grid-cols-[15rem_minmax(0,52rem)_15rem] items-center justify-center gap-6 sm:gap-8 xl:gap-12">
          {/* Desktop Left QR Slot */}
          <div className="hidden lg:flex items-center justify-end min-h-[240px]">
            {qrSide === 'left' && (
              <QrCodeCard url={registrationUrl} clinicName={clinicName} direction="left" visible={qrVisible} />
            )}
          </div>

          {/* Center Main Welcome Card */}
          <div className="w-full min-w-0 max-w-4xl mx-auto">
            <div className="bg-white/90 backdrop-blur-md rounded-2xl sm:rounded-3xl border border-sky-100 shadow-xl shadow-slate-200/60 overflow-hidden">
              {/* Top Decorative Hospital Ribbon */}
              <div className="h-2 sm:h-2.5 bg-gradient-to-r from-blue-700 via-sky-500 to-teal-400" />

              <div className="p-5 sm:p-10 lg:p-14 text-center max-w-3xl mx-auto">
                {/* Hospital Emblem & Badge */}
                <div className="inline-flex items-center justify-center gap-2 px-3 py-1.5 sm:px-4 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-[11px] sm:text-xs font-semibold mb-4 sm:mb-6 shadow-xs max-w-full">
                  <Stethoscope className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-blue-600 shrink-0" />
                  <span className="leading-snug">{clinicName} • Digital Clinic Portal</span>
                </div>

                {/* Main Headings */}
                <h1 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-900 leading-tight break-words">
                  Welcome to <span className="bg-gradient-to-r from-blue-700 to-sky-600 bg-clip-text text-transparent">{clinicName}</span>
                </h1>

                <p className="mt-3 sm:mt-4 text-base sm:text-xl font-medium text-slate-600">
                  Patient Registration System
                </p>

                <p className="mt-2.5 sm:mt-3 text-xs sm:text-sm text-slate-500 max-w-xl mx-auto leading-relaxed">
                  Please initiate new patient clinical registration. Complete patient identity,
                  demographics, and vital signs including blood pressure, height, and weight for OPD consultation.
                </p>

                {/* Two Registration Options: New Patient & Existing Patient */}
                <div className="mt-7 sm:mt-10 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 sm:gap-4">
                  <button
                    type="button"
                    onClick={onNewPatient}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 sm:gap-3 px-5 py-3.5 sm:px-8 sm:py-4 rounded-xl bg-gradient-to-r from-blue-700 to-sky-600 hover:from-blue-800 hover:to-sky-700 text-white font-semibold text-sm sm:text-base shadow-lg shadow-blue-600/25 hover:shadow-xl hover:shadow-blue-600/35 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 cursor-pointer"
                  >
                    <UserPlus className="h-5 w-5 shrink-0" />
                    <span>New Patient</span>
                    <ArrowRight className="h-5 w-5 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={onExistingPatient}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 sm:gap-3 px-5 py-3.5 sm:px-8 sm:py-4 rounded-xl bg-white hover:bg-sky-50 text-blue-700 border-2 border-blue-200 hover:border-blue-400 font-semibold text-sm sm:text-base shadow-md shadow-slate-200/60 hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 cursor-pointer"
                  >
                    <UserSearch className="h-5 w-5 text-blue-600 shrink-0" />
                    <span>Existing Patient</span>
                    <ArrowRight className="h-5 w-5 text-blue-600 shrink-0" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Desktop Right QR Slot */}
          <div className="hidden lg:flex items-center justify-start min-h-[240px]">
            {qrSide === 'right' && (
              <QrCodeCard url={registrationUrl} clinicName={clinicName} direction="right" visible={qrVisible} />
            )}
          </div>

          {/* Tablet / Mobile QR Section (below welcome card) */}
          <div className="flex lg:hidden justify-center">
            <QrCodeCard url={registrationUrl} clinicName={clinicName} />
          </div>
        </div>
      </div>
    </div>
  );
};
