import { AlertCircle, Check, X } from 'lucide-react';

interface ExistingPatientModalProps {
  isOpen: boolean;
  phoneNumber: string;
  onYes: () => void;
  onNo: () => void;
  onClose: () => void;
}

export function ExistingPatientModal({
  isOpen,
  phoneNumber,
  onYes,
  onNo,
  onClose,
}: ExistingPatientModalProps) {
  if (!isOpen || !phoneNumber) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="existing-patient-modal-title"
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs"
    >
      <div className="flex min-h-full items-center justify-center p-3 sm:p-6">
        <div className="w-full max-w-sm rounded-2xl sm:rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
          {/* Header */}
          <div className="bg-gradient-to-r from-amber-500 via-amber-600 to-orange-500 p-4 sm:p-5 text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-9 w-9 shrink-0 rounded-xl bg-white/20 backdrop-blur-xs flex items-center justify-center border border-white/25">
                <AlertCircle className="h-5 w-5 text-white" />
              </div>
              <div className="min-w-0">
                <h3 id="existing-patient-modal-title" className="font-bold text-base leading-snug">
                  Existing Mobile Number
                </h3>
                <p className="text-xs text-amber-50 font-mono">{phoneNumber}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close popup"
              className="shrink-0 p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Body */}
          <div className="p-5 sm:p-6">
            <p className="text-sm text-slate-700 leading-relaxed">
              This mobile number (<span className="font-mono font-semibold text-slate-900">{phoneNumber}</span>) is already registered. Do you want to continue using this existing mobile number?
            </p>
          </div>

          {/* Yes / No Actions */}
          <div className="bg-slate-50 px-5 sm:px-6 py-3.5 sm:py-4 border-t border-slate-200 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onNo}
              className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 transition-colors cursor-pointer"
            >
              No
            </button>
            <button
              type="button"
              onClick={onYes}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-6 py-2.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-blue-700 to-sky-600 hover:from-blue-800 hover:to-sky-700 shadow-md shadow-blue-600/20 transition-all cursor-pointer"
            >
              <Check className="h-4 w-4 shrink-0" />
              <span>Yes</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
