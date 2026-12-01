import { Activity, Shield } from 'lucide-react';

interface HeaderProps {
  clinicName?: string;
  onGoHome?: () => void;
  onGoToAdmin?: () => void;
}

export const Header = ({ clinicName = 'Varma Nursing Home', onGoHome, onGoToAdmin }: HeaderProps) => {
  return (
    <header className="bg-white border-b border-sky-100 sticky top-0 z-30 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-20">
          {/* Brand Logo & Name */}
          <div 
            onClick={onGoHome}
            className="flex items-center gap-3.5 cursor-pointer group select-none"
          >
            <div className="h-12 w-12 rounded-xl bg-gradient-to-tr from-blue-700 to-sky-500 flex items-center justify-center text-white shadow-md shadow-blue-500/20 group-hover:scale-105 transition-transform duration-200">
              <Activity className="h-7 w-7 text-white stroke-[2.5]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-slate-900 group-hover:text-blue-700 transition-colors">
                  {clinicName.toUpperCase()}
                </h1>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                  Clinic Care
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium">
                Patient Registration & Clinical Intake System
              </p>
            </div>
          </div>

          {/* Quick Info & Staff Admin Button */}
          <div className="flex items-center gap-5">
            {/* Admin Portal Toggle Button */}
            {onGoToAdmin && (
              <button
                type="button"
                onClick={onGoToAdmin}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-blue-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 transition-all cursor-pointer shadow-2xs hover:shadow-xs"
              >
                <Shield className="h-4 w-4 text-blue-600" />
                <span>Admin Portal</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
