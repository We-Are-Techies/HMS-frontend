import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  HeartPulse,
  Ruler,
  Search,
  ShieldCheck,
  User,
  UserCheck,
} from 'lucide-react';
import { formatPatientName, genders, patientTitles } from '../types/registration';
import type {
  BackendPatientRegistrationResponse,
  Gender,
  PatientMatch,
  PatientTitle,
  UserSummary,
} from '../types/registration';
import { patientRegistrationService } from '../api/patientRegistration.service';

interface RegistrationFormProps {
  mode: 'new' | 'existing';
  clinicName: string;
  onBack: () => void;
  onSubmitSuccess: (record: BackendPatientRegistrationResponse, isConsultation: boolean) => void;
}

const initialFields = {
  name: '',
  title: '' as PatientTitle | '',
  phone: '',
  age: '',
  ageMonths: '',
  gender: '',
  weight: '',
  height: '',
  systolic: '',
  diastolic: '',
};

const fieldClass =
  'w-full px-4 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white transition-all hover:border-slate-400 focus:outline-none focus:ring-2 focus:border-blue-600 focus:ring-blue-100';
const buttonClass =
  'rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-600/20 hover:bg-blue-800 disabled:opacity-50 cursor-pointer';
const headingClass =
  'flex items-center gap-2 border-b border-slate-200 pb-3 mb-2 font-bold uppercase tracking-wide text-slate-900 sm:col-span-2';
const optionalNumber = (value: string) => (value === '' ? undefined : Number(value));

export function RegistrationForm({ mode, clinicName, onBack, onSubmitSuccess }: RegistrationFormProps) {
  const [fields, setFields] = useState(initialFields);
  const [fieldErrors, setFieldErrors] = useState<{
    phone?: string;
    age?: string;
    ageMonths?: string;
    weight?: string;
    height?: string;
    systolic?: string;
    diastolic?: string;
  }>({});

  // Existing Patient mode state
  const [identifier, setIdentifier] = useState('');
  const [matches, setMatches] = useState<PatientMatch[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [searching, setSearching] = useState(false);

  // New Patient mode duplicate phone check state
  const [checkingPhone, setCheckingPhone] = useState(false);
  const [existingPhoneMatch, setExistingPhoneMatch] = useState<{
    user: UserSummary;
    latestRegistration?: BackendPatientRegistrationResponse | null;
  } | null>(null);
  const [linkedUser, setLinkedUser] = useState<UserSummary | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const searchController = useRef<AbortController | null>(null);
  const phoneCheckController = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      searchController.current?.abort();
      phoneCheckController.current?.abort();
    };
  }, []);

  const clearPatient = () => {
    searchController.current?.abort();
    setSearching(false);
    setMatches([]);
    setSelectedId('');
    setSelectedUserId('');
    setFields(initialFields);
    setFieldErrors({});
    setError('');
  };

  const selectPatient = (match: PatientMatch) => {
    const { userId, patientId, patientIdentity, bodyMeasurements, bloodPressureVitals } = match;
    setSelectedId(String(patientId));
    setSelectedUserId(userId ?? '');
    setFields({
      name: patientIdentity.name ?? '',
      title: patientIdentity.title ?? '',
      phone: patientIdentity.phone ?? '',
      age: patientIdentity.age != null ? String(patientIdentity.age) : '',
      ageMonths: patientIdentity.ageMonths != null ? String(patientIdentity.ageMonths) : '',
      gender: patientIdentity.gender ?? '',
      weight: bodyMeasurements?.weight != null ? String(bodyMeasurements.weight) : '',
      height: bodyMeasurements?.height != null ? String(bodyMeasurements.height) : '',
      systolic: bloodPressureVitals?.systolic != null ? String(bloodPressureVitals.systolic) : '',
      diastolic: bloodPressureVitals?.diastolic != null ? String(bloodPressureVitals.diastolic) : '',
    });
    setFieldErrors({});
    setError('');
  };

  const findPatient = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!identifier.trim()) return;
    clearPatient();
    const request = new AbortController();
    searchController.current = request;
    setSearching(true);
    try {
      const found = await patientRegistrationService.lookup(identifier.trim(), request.signal);
      if (request.signal.aborted) return;
      setMatches(found);
      if (found.length === 1) {
        selectPatient(found[0]);
      } else if (!found.length) {
        setError('No matching patient found for that Patient ID or mobile number.');
      }
    } catch (failure) {
      if (!request.signal.aborted) {
        setError(failure instanceof Error ? failure.message : 'Unable to find patient. Please try again.');
      }
    } finally {
      if (!request.signal.aborted) setSearching(false);
    }
  };

  const runPhoneExistsCheck = async (digits: string) => {
    if (mode !== 'new' || digits.length !== 10) return;
    if (linkedUser && linkedUser.phone === digits) return;

    phoneCheckController.current?.abort();
    const request = new AbortController();
    phoneCheckController.current = request;
    setCheckingPhone(true);
    try {
      const result = await patientRegistrationService.checkPhone(digits, request.signal);
      if (request.signal.aborted) return;
      if (result.exists && result.user) {
        setExistingPhoneMatch({
          user: result.user,
          latestRegistration: result.latestRegistration,
        });
      } else {
        setExistingPhoneMatch(null);
      }
    } catch {
      // Silently ignore aborted or transient check errors; backend submit also enforces uniqueness
    } finally {
      if (!request.signal.aborted) setCheckingPhone(false);
    }
  };

  const handleUseExistingProfile = () => {
    if (!existingPhoneMatch) return;
    const { user, latestRegistration } = existingPhoneMatch;
    setLinkedUser(user);
    setExistingPhoneMatch(null);
    setError('');

    setFields((previous) => ({
      ...previous,
      name: user.name,
      age: String(user.age),
      phone: user.phone,
      title: latestRegistration?.patientIdentity?.title ?? previous.title,
      ageMonths:
        latestRegistration?.patientIdentity?.ageMonths != null
          ? String(latestRegistration.patientIdentity.ageMonths)
          : previous.ageMonths,
      gender: latestRegistration?.patientIdentity?.gender ?? previous.gender,
    }));

    setFieldErrors((previous) => ({
      ...previous,
      phone: undefined,
      age: undefined,
    }));
  };

  const handleUnlinkExistingProfile = () => {
    setLinkedUser(null);
    setExistingPhoneMatch(null);
    setFields((previous) => ({ ...previous, phone: '' }));
  };

  // Phone input: strictly digits only, max 10 digits
  const handlePhoneChange = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 10);
    setFields((previous) => ({ ...previous, phone: digits }));

    if (linkedUser && linkedUser.phone !== digits) {
      setLinkedUser(null);
    }
    if (existingPhoneMatch && existingPhoneMatch.user.phone !== digits) {
      setExistingPhoneMatch(null);
    }

    if (digits.length > 0 && digits.length < 10) {
      setFieldErrors((previous) => ({
        ...previous,
        phone: `Telephone number must be exactly 10 digits (${digits.length}/10)`,
      }));
    } else {
      setFieldErrors((previous) => ({ ...previous, phone: undefined }));
    }

    if (mode === 'new' && digits.length === 10) {
      void runPhoneExistsCheck(digits);
    }
  };

  const handlePhoneBlur = () => {
    if (fields.phone && fields.phone.length !== 10) {
      setFieldErrors((previous) => ({ ...previous, phone: 'Telephone number must be exactly 10 digits' }));
    } else if (mode === 'new' && fields.phone.length === 10 && !linkedUser && !existingPhoneMatch) {
      void runPhoneExistsCheck(fields.phone);
    }
  };

  // Age input: 0 to 120, digits only, no negative
  const handleAgeChange = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 3);
    if (digits === '') {
      setFields((previous) => ({ ...previous, age: '' }));
      setFieldErrors((previous) => ({ ...previous, age: undefined }));
      return;
    }
    const num = parseInt(digits, 10);
    if (num > 120) {
      setFieldErrors((previous) => ({ ...previous, age: 'Age must be between 0 and 120 years' }));
      return;
    }
    setFieldErrors((previous) => ({ ...previous, age: undefined }));
    setFields((previous) => ({ ...previous, age: digits }));
  };

  // Age Months: if >= 12, auto-calculate extra years into age field and remaining months into month field
  const handleAgeMonthsChange = (val: string) => {
    const digits = val.replace(/\D/g, '');
    if (digits === '') {
      setFields((previous) => ({ ...previous, ageMonths: '' }));
      setFieldErrors((previous) => ({ ...previous, ageMonths: undefined }));
      return;
    }
    const months = parseInt(digits, 10);
    if (months >= 12) {
      const extraYears = Math.floor(months / 12);
      const remainingMonths = months % 12;
      const currentAge = parseInt(fields.age || '0', 10);
      const calculatedAge = currentAge + extraYears;
      if (calculatedAge > 120) {
        setFieldErrors((previous) => ({ ...previous, age: 'Total age cannot exceed 120 years', ageMonths: undefined }));
        setFields((previous) => ({ ...previous, age: '120', ageMonths: '0' }));
      } else {
        setFields((previous) => ({
          ...previous,
          age: String(calculatedAge),
          ageMonths: String(remainingMonths),
        }));
        setFieldErrors((previous) => ({ ...previous, age: undefined, ageMonths: undefined }));
      }
    } else {
      setFields((previous) => ({ ...previous, ageMonths: digits }));
      setFieldErrors((previous) => ({ ...previous, ageMonths: undefined }));
    }
  };

  const handleAgeMonthsBlur = () => {
    if (!fields.ageMonths) return;
    const months = parseInt(fields.ageMonths, 10);
    if (months >= 12) {
      const extraYears = Math.floor(months / 12);
      const remainingMonths = months % 12;
      const currentAge = parseInt(fields.age || '0', 10);
      const calculatedAge = currentAge + extraYears;
      if (calculatedAge > 120) {
        setFieldErrors((previous) => ({ ...previous, age: 'Total age cannot exceed 120 years', ageMonths: undefined }));
        setFields((previous) => ({ ...previous, age: '120', ageMonths: '0' }));
      } else {
        setFields((previous) => ({
          ...previous,
          age: String(calculatedAge),
          ageMonths: String(remainingMonths),
        }));
        setFieldErrors((previous) => ({ ...previous, age: undefined, ageMonths: undefined }));
      }
    }
  };

  // Weight: 1 to 200 kg, decimals allowed, max 3 digits for integer part
  const handleWeightChange = (val: string) => {
    if (val === '') {
      setFields((previous) => ({ ...previous, weight: '' }));
      setFieldErrors((previous) => ({ ...previous, weight: undefined }));
      return;
    }
    if (!/^\d*\.?\d*$/.test(val)) return;
    const parts = val.split('.');
    if (parts[0].length > 3) return;
    if (parts[1] !== undefined && parts[1].length > 1) return;

    const num = parseFloat(val);
    if (!isNaN(num) && num > 200) {
      setFieldErrors((previous) => ({ ...previous, weight: 'Weight must be between 1 and 200 kg' }));
      return;
    }
    if (!isNaN(num) && num < 1 && !val.endsWith('.') && val !== '0') {
      setFieldErrors((previous) => ({ ...previous, weight: 'Weight must be between 1 and 200 kg' }));
    } else {
      setFieldErrors((previous) => ({ ...previous, weight: undefined }));
    }
    setFields((previous) => ({ ...previous, weight: val }));
  };

  const handleWeightBlur = () => {
    if (!fields.weight) return;
    const num = parseFloat(fields.weight);
    if (isNaN(num) || num < 1 || num > 200) {
      setFieldErrors((previous) => ({ ...previous, weight: 'Weight must be between 1 and 200 kg' }));
    } else {
      setFieldErrors((previous) => ({ ...previous, weight: undefined }));
    }
  };

  // Height: 10 to 220 cm, NO decimals allowed (whole numbers only), max 3 digits
  const handleHeightChange = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 3);
    if (digits === '') {
      setFields((previous) => ({ ...previous, height: '' }));
      setFieldErrors((previous) => ({ ...previous, height: undefined }));
      return;
    }
    const num = parseInt(digits, 10);
    if (num > 220) {
      setFieldErrors((previous) => ({
        ...previous,
        height: 'Height must be between 10 and 220 cm (no decimals allowed)',
      }));
      return;
    }
    if (digits.length >= 2 && num < 10) {
      setFieldErrors((previous) => ({
        ...previous,
        height: 'Height must be between 10 and 220 cm (no decimals allowed)',
      }));
    } else {
      setFieldErrors((previous) => ({ ...previous, height: undefined }));
    }
    setFields((previous) => ({ ...previous, height: digits }));
  };

  const handleHeightBlur = () => {
    if (!fields.height) return;
    const num = parseInt(fields.height, 10);
    if (isNaN(num) || num < 10 || num > 220) {
      setFieldErrors((previous) => ({
        ...previous,
        height: 'Height must be between 10 and 220 cm (no decimals allowed)',
      }));
    } else {
      setFieldErrors((previous) => ({ ...previous, height: undefined }));
    }
  };

  // Systolic BP: whole numbers only, max 3 digits, 60 to 260 mmHg, optional
  const handleSystolicChange = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 3);
    if (digits === '') {
      setFields((previous) => ({ ...previous, systolic: '' }));
      setFieldErrors((previous) => ({ ...previous, systolic: undefined }));
      return;
    }
    const num = parseInt(digits, 10);
    if (num > 260) {
      setFieldErrors((previous) => ({ ...previous, systolic: 'Systolic BP must be between 60 and 260 mmHg' }));
      return;
    }
    if (digits.length >= 2 && num < 60) {
      setFieldErrors((previous) => ({ ...previous, systolic: 'Systolic BP must be between 60 and 260 mmHg' }));
    } else {
      setFieldErrors((previous) => ({ ...previous, systolic: undefined }));
    }
    setFields((previous) => ({ ...previous, systolic: digits }));
  };

  const handleSystolicBlur = () => {
    if (!fields.systolic) return;
    const num = parseInt(fields.systolic, 10);
    if (isNaN(num) || num < 60 || num > 260) {
      setFieldErrors((previous) => ({ ...previous, systolic: 'Systolic BP must be between 60 and 260 mmHg' }));
    } else {
      setFieldErrors((previous) => ({ ...previous, systolic: undefined }));
    }
  };

  // Diastolic BP: whole numbers only, max 3 digits, 40 to 160 mmHg, optional
  const handleDiastolicChange = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 3);
    if (digits === '') {
      setFields((previous) => ({ ...previous, diastolic: '' }));
      setFieldErrors((previous) => ({ ...previous, diastolic: undefined }));
      return;
    }
    const num = parseInt(digits, 10);
    if (num > 160) {
      setFieldErrors((previous) => ({ ...previous, diastolic: 'Diastolic BP must be between 40 and 160 mmHg' }));
      return;
    }
    if (digits.length >= 2 && num < 40) {
      setFieldErrors((previous) => ({ ...previous, diastolic: 'Diastolic BP must be between 40 and 160 mmHg' }));
    } else {
      setFieldErrors((previous) => ({ ...previous, diastolic: undefined }));
    }
    setFields((previous) => ({ ...previous, diastolic: digits }));
  };

  const handleDiastolicBlur = () => {
    if (!fields.diastolic) return;
    const num = parseInt(fields.diastolic, 10);
    if (isNaN(num) || num < 40 || num > 160) {
      setFieldErrors((previous) => ({ ...previous, diastolic: 'Diastolic BP must be between 40 and 160 mmHg' }));
    } else {
      setFieldErrors((previous) => ({ ...previous, diastolic: undefined }));
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    if (mode === 'existing' && !selectedId) {
      setError('Please search and select an existing patient first.');
      return;
    }
    setError('');

    if (mode === 'new' && existingPhoneMatch && !linkedUser) {
      setError('This mobile number is already registered. Please select "Use Existing Patient Profile" or enter another number.');
      return;
    }

    // Phone validation: exactly 10 digits
    if (!/^\d{10}$/.test(fields.phone)) {
      setError('Telephone number must be exactly 10 digits.');
      setFieldErrors((previous) => ({ ...previous, phone: 'Telephone number must be exactly 10 digits' }));
      return;
    }

    // Age validation: 0 to 120
    const ageNum = Number(fields.age);
    if (fields.age === '' || isNaN(ageNum) || ageNum < 0 || ageNum > 120) {
      setError('Age must be between 0 and 120 years.');
      setFieldErrors((previous) => ({ ...previous, age: 'Age must be between 0 and 120 years' }));
      return;
    }

    // Age months validation: 0 to 11
    if (fields.ageMonths !== '') {
      const m = Number(fields.ageMonths);
      if (isNaN(m) || m < 0 || m > 11) {
        setError('Age months must be between 0 and 11.');
        setFieldErrors((previous) => ({ ...previous, ageMonths: 'Age months must be between 0 and 11' }));
        return;
      }
    }

    // Weight validation (optional): 1 to 200 kg
    if (fields.weight !== '') {
      const w = Number(fields.weight);
      if (isNaN(w) || w < 1 || w > 200) {
        setError('Weight must be between 1 and 200 kg.');
        setFieldErrors((previous) => ({ ...previous, weight: 'Weight must be between 1 and 200 kg' }));
        return;
      }
    }

    // Height validation (optional): 10 to 220 cm, whole numbers only
    if (fields.height !== '') {
      const h = Number(fields.height);
      if (isNaN(h) || !Number.isInteger(h) || h < 10 || h > 220) {
        setError('Height must be between 10 and 220 cm (whole numbers only).');
        setFieldErrors((previous) => ({
          ...previous,
          height: 'Height must be between 10 and 220 cm (no decimals allowed)',
        }));
        return;
      }
    }

    // Systolic validation (optional): 60 to 260 mmHg, whole numbers only
    if (fields.systolic !== '') {
      const s = Number(fields.systolic);
      if (isNaN(s) || !Number.isInteger(s) || s < 60 || s > 260) {
        setError('Systolic BP must be between 60 and 260 mmHg (whole numbers only).');
        setFieldErrors((previous) => ({ ...previous, systolic: 'Systolic BP must be between 60 and 260 mmHg' }));
        return;
      }
    }

    // Diastolic validation (optional): 40 to 160 mmHg, whole numbers only
    if (fields.diastolic !== '') {
      const d = Number(fields.diastolic);
      if (isNaN(d) || !Number.isInteger(d) || d < 40 || d > 160) {
        setError('Diastolic BP must be between 40 and 160 mmHg (whole numbers only).');
        setFieldErrors((previous) => ({ ...previous, diastolic: 'Diastolic BP must be between 40 and 160 mmHg' }));
        return;
      }
    }

    // Clinic name & patient name
    if (clinicName.trim() === '' || fields.name.trim().length < 2) {
      setError('Please provide a valid clinic name and patient name (at least 2 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const targetPatientId = mode === 'existing' ? selectedId : undefined;
      const targetUserId = mode === 'existing' ? selectedUserId || undefined : linkedUser?._id;

      const record = await patientRegistrationService.createRegistration(
        {
          clinicName: clinicName.trim(),
          language: 'en',
          userId: targetUserId,
          useExistingUser: Boolean(linkedUser),
          patientIdentity: {
            name: fields.name.trim(),
            phone: fields.phone.trim(),
            age: Number(fields.age),
            title: fields.title || undefined,
            ageMonths: optionalNumber(fields.ageMonths),
            gender: fields.gender as Gender,
          },
          bodyMeasurements: {
            weight: optionalNumber(fields.weight),
            height: optionalNumber(fields.height),
          },
          bloodPressureVitals: {
            systolic: optionalNumber(fields.systolic),
            diastolic: optionalNumber(fields.diastolic),
          },
        },
        targetPatientId,
      );
      onSubmitSuccess(record, mode === 'existing' || Boolean(linkedUser));
    } catch (failure: any) {
      const conflictData = failure?.response?.status === 409 ? failure.response.data : null;
      if (conflictData?.code === 'MOBILE_ALREADY_REGISTERED' && conflictData?.existingUser) {
        setExistingPhoneMatch({
          user: conflictData.existingUser,
          latestRegistration: conflictData.latestRegistration,
        });
        setError('');
      } else {
        setError(failure instanceof Error ? failure.message : 'Unable to save registration. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const heightInMetres = Number(fields.height) / 100;
  const weightInKg = Number(fields.weight);
  const bmi =
    heightInMetres >= 0.1 && heightInMetres <= 2.2 && weightInKg >= 1 && weightInKg <= 200
      ? (weightInKg / (heightInMetres * heightInMetres)).toFixed(1)
      : undefined;

  return (
    <div lang="en" className="py-8 sm:py-12 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <button
          type="button"
          onClick={onBack}
          disabled={submitting}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 hover:text-blue-700 shadow-xs transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Welcome</span>
        </button>
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500 bg-sky-50/80 px-3 py-1.5 rounded-full border border-sky-100">
          <ShieldCheck className="h-4 w-4 text-blue-600" />
          <span>
            {mode === 'existing' ? 'Existing Patient Clinical Intake' : 'Official Registration Form'}
          </span>
        </div>
      </div>

      <section className="bg-white rounded-2xl border border-sky-100 shadow-xl shadow-slate-200/50 overflow-hidden">
        <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 text-white p-6 sm:p-8 border-b border-blue-900">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="text-xs uppercase tracking-wider font-semibold text-sky-400">
                {clinicName || 'Varma Nursing Home'} · Clinic OPD Intake
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
                CLINIC PATIENT REGISTRATION
              </h1>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-center px-3.5 py-1.5 rounded-lg bg-blue-900/60 border border-blue-700/50 text-xs text-sky-200">
              <Activity className="h-4 w-4 text-sky-400" />
              <span>{mode === 'existing' ? 'Existing Patient Intake' : 'New Patient Intake'}</span>
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-10 space-y-6">
          {/* Existing Patient Search Box at the top of the form */}
          {mode === 'existing' && (
            <div className="space-y-3 rounded-xl bg-sky-50/70 border border-sky-200 p-4 sm:p-5">
              <form onSubmit={findPatient} className="flex flex-wrap items-end gap-3">
                <label className="min-w-48 flex-1">
                  <span className="block text-sm font-semibold text-slate-800 mb-1.5">
                    Search Existing Patient (Patient ID or Mobile Number)
                  </span>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <Search className="h-4 w-4" />
                    </div>
                    <input
                      className={`${fieldClass} pl-10`}
                      value={identifier}
                      required
                      maxLength={40}
                      disabled={submitting}
                      placeholder="Enter Patient ID or 10-digit mobile number"
                      onChange={(event) => {
                        if (selectedId) clearPatient();
                        setError('');
                        setIdentifier(event.target.value);
                      }}
                    />
                  </div>
                </label>
                <button
                  type="submit"
                  className={buttonClass}
                  disabled={submitting || searching || !identifier.trim()}
                >
                  {searching ? 'Searching…' : 'Search Patient'}
                </button>
              </form>

              {matches.length > 1 && (
                <label className="block text-sm font-medium text-slate-700 pt-1">
                  <span className="block mb-1">Multiple patients matched. Select one:</span>
                  <select
                    className={fieldClass}
                    value={selectedId}
                    disabled={submitting}
                    onChange={(event) => {
                      const patient = matches.find((match) => String(match.patientId) === event.target.value);
                      if (patient) selectPatient(patient);
                      else {
                        setSelectedId('');
                        setSelectedUserId('');
                        setFields(initialFields);
                      }
                    }}
                  >
                    <option value="">Select a patient</option>
                    {matches.map((match) => (
                      <option key={match.patientId} value={match.patientId}>
                        {formatPatientName(match.patientIdentity)} · {match.patientIdentity.age} yr · {match.patientId}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {selectedId && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-900">
                  <div className="flex items-center gap-2 font-medium">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>
                      Loaded existing patient profile · Patient ID:{' '}
                      <strong className="font-mono">{selectedId}</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      clearPatient();
                      setIdentifier('');
                    }}
                    className="text-emerald-700 hover:text-emerald-900 font-semibold underline cursor-pointer"
                  >
                    Clear search
                  </button>
                </div>
              )}
            </div>
          )}

          {mode === 'new' && !linkedUser && (
            <p className="text-sm text-slate-600">A unique Patient ID is assigned automatically when you save.</p>
          )}

          {linkedUser && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-900">
              <div className="flex items-center gap-2 font-medium">
                <UserCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>
                  Linked to existing patient profile ({linkedUser.name}, Patient ID:{' '}
                  <strong className="font-mono">{linkedUser.patientId}</strong>) — no duplicate user will be created.
                </span>
              </div>
              <button
                type="button"
                onClick={handleUnlinkExistingProfile}
                className="text-emerald-700 hover:text-emerald-900 font-semibold underline cursor-pointer"
              >
                Use different number
              </button>
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-lg bg-red-50 border border-red-200 p-3 text-red-800 text-sm font-medium">
              {error}
            </p>
          )}

          <form onSubmit={submit} className="space-y-5">
            <fieldset
              disabled={submitting || (mode === 'existing' && !selectedId)}
              className="grid gap-4 sm:grid-cols-2"
            >
              <h2 className={headingClass}>
                <User className="h-8 w-8 rounded-md bg-blue-50 p-1.5 text-blue-700" />
                Patient Identity & Demographics
              </h2>

              <label className="sm:col-span-2">
                <span className="block text-sm font-medium text-slate-700 mb-1">Clinic name</span>
                <input
                  className={`${fieldClass} bg-slate-100 text-slate-600 cursor-not-allowed hover:border-slate-300`}
                  required
                  readOnly
                  aria-readonly="true"
                  tabIndex={-1}
                  maxLength={120}
                  value={clinicName}
                />
              </label>

              {/* Patient Name */}
              <div className="sm:col-span-2">
                <label htmlFor="patient-name" className="block text-sm font-medium text-slate-700 mb-1">
                  Patient name <span className="text-rose-500">*</span>
                </label>
                <div className="flex gap-2">
                  <div className="flex-none">
                    <select
                      className={fieldClass}
                      aria-label="Patient title"
                      value={fields.title}
                      onChange={(event) =>
                        setFields((previous) => ({ ...previous, title: event.target.value as PatientTitle | '' }))
                      }
                    >
                      <option value="">Title</option>
                      {patientTitles.map((title) => (
                        <option key={title} value={title}>
                          {title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    id="patient-name"
                    className={`${fieldClass} min-w-0`}
                    type="text"
                    autoComplete="name"
                    required
                    minLength={2}
                    maxLength={100}
                    placeholder="e.g. A. B. Kumar"
                    value={fields.name}
                    onChange={(event) => setFields((previous) => ({ ...previous, name: event.target.value }))}
                  />
                </div>
              </div>

              {/* Telephone Number: strictly 10 digits */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Telephone number <span className="text-rose-500">*</span>
                </label>
                <input
                  className={`${fieldClass} ${
                    fieldErrors.phone || existingPhoneMatch
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100'
                      : ''
                  }`}
                  type="tel"
                  required
                  maxLength={10}
                  autoComplete="tel"
                  placeholder="10-digit mobile number"
                  value={fields.phone}
                  onChange={(event) => handlePhoneChange(event.target.value)}
                  onBlur={handlePhoneBlur}
                />
                {fieldErrors.phone && (
                  <p className="text-xs text-rose-600 mt-1 font-medium">{fieldErrors.phone}</p>
                )}
                {checkingPhone && (
                  <p className="text-xs text-slate-500 mt-1">Checking mobile number…</p>
                )}
              </div>

              {/* Gender */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Gender <span className="text-rose-500">*</span>
                </label>
                <select
                  className={fieldClass}
                  required
                  value={fields.gender}
                  onChange={(event) => setFields((previous) => ({ ...previous, gender: event.target.value }))}
                >
                  <option value="">Select gender</option>
                  {genders.map((gender) => (
                    <option key={gender} value={gender}>
                      {gender}
                    </option>
                  ))}
                </select>
              </div>

              {/* Existing Mobile Number Alert Prompt in New Patient mode */}
              {mode === 'new' && existingPhoneMatch && !linkedUser && (
                <div
                  role="alert"
                  className="sm:col-span-2 rounded-xl border border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <AlertCircle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="text-sm">
                      <p className="font-bold text-amber-950">This mobile number is already registered.</p>
                      <p className="text-xs text-amber-800 mt-0.5">
                        Existing patient: <strong>{existingPhoneMatch.user.name}</strong> · Age:{' '}
                        <strong>{existingPhoneMatch.user.age}</strong> · Patient ID:{' '}
                        <span className="font-mono font-semibold">{existingPhoneMatch.user.patientId}</span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleUseExistingProfile}
                    className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 shadow-xs transition-colors cursor-pointer"
                  >
                    <UserCheck className="h-4 w-4" />
                    <span>Use Existing Patient Profile</span>
                  </button>
                </div>
              )}

              {/* Age (years): 0 to 120 */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Age (years) <span className="text-rose-500">*</span>
                </label>
                <input
                  className={`${fieldClass} ${
                    fieldErrors.age ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100' : ''
                  }`}
                  type="text"
                  inputMode="numeric"
                  required
                  placeholder="0 – 120"
                  value={fields.age}
                  onChange={(event) => handleAgeChange(event.target.value)}
                />
                {fieldErrors.age && (
                  <p className="text-xs text-rose-600 mt-1 font-medium">{fieldErrors.age}</p>
                )}
              </div>

              {/* Age (months): 0 to 11 (if >= 12, auto-calculated into age field + remaining months) */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Age (months)
                </label>
                <input
                  className={`${fieldClass} ${
                    fieldErrors.ageMonths ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100' : ''
                  }`}
                  type="text"
                  inputMode="numeric"
                  placeholder="0 – 11"
                  value={fields.ageMonths}
                  onChange={(event) => handleAgeMonthsChange(event.target.value)}
                  onBlur={handleAgeMonthsBlur}
                />
                {fieldErrors.ageMonths && (
                  <p className="text-xs text-rose-600 mt-1 font-medium">{fieldErrors.ageMonths}</p>
                )}
              </div>

              {/* Body Measurements Section */}
              <h2 className={headingClass}>
                <Ruler className="h-8 w-8 rounded-md bg-sky-50 p-1.5 text-sky-700" />
                Body Measurements (optional)
              </h2>

              {/* Weight: 1 to 200 kg, decimals allowed, max 3 digits */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Weight (kg)
                </label>
                <input
                  className={`${fieldClass} ${
                    fieldErrors.weight ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100' : ''
                  }`}
                  type="text"
                  inputMode="decimal"
                  placeholder="1 – 200 (e.g. 68.5)"
                  value={fields.weight}
                  onChange={(event) => handleWeightChange(event.target.value)}
                  onBlur={handleWeightBlur}
                />
                {fieldErrors.weight && (
                  <p className="text-xs text-rose-600 mt-1 font-medium">{fieldErrors.weight}</p>
                )}
              </div>

              {/* Height: 10 to 220 cm, NO decimals allowed, max 3 digits */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Height (cm)
                </label>
                <input
                  className={`${fieldClass} ${
                    fieldErrors.height ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100' : ''
                  }`}
                  type="text"
                  inputMode="numeric"
                  placeholder="10 – 220"
                  value={fields.height}
                  onChange={(event) => handleHeightChange(event.target.value)}
                  onBlur={handleHeightBlur}
                />
                {fieldErrors.height && (
                  <p className="text-xs text-rose-600 mt-1 font-medium">{fieldErrors.height}</p>
                )}
              </div>

              {bmi && (
                <p className="text-sm font-semibold text-sky-800 bg-sky-50 p-2.5 rounded-lg border border-sky-200 sm:col-span-2">
                  BMI (Body Mass Index): <span className="font-bold">{bmi}</span> kg/m²
                </p>
              )}

              {/* Blood Pressure Section */}
              <h2 className={headingClass}>
                <HeartPulse className="h-8 w-8 rounded-md bg-rose-50 p-1.5 text-rose-700" />
                Blood Pressure (optional)
              </h2>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Systolic blood pressure (mmHg)
                </label>
                <input
                  className={`${fieldClass} ${
                    fieldErrors.systolic ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100' : ''
                  }`}
                  type="text"
                  inputMode="numeric"
                  placeholder="60 – 260"
                  value={fields.systolic}
                  onChange={(event) => handleSystolicChange(event.target.value)}
                  onBlur={handleSystolicBlur}
                />
                {fieldErrors.systolic && (
                  <p className="text-xs text-rose-600 mt-1 font-medium">{fieldErrors.systolic}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Diastolic blood pressure (mmHg)
                </label>
                <input
                  className={`${fieldClass} ${
                    fieldErrors.diastolic ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-100' : ''
                  }`}
                  type="text"
                  inputMode="numeric"
                  placeholder="40 – 160"
                  value={fields.diastolic}
                  onChange={(event) => handleDiastolicChange(event.target.value)}
                  onBlur={handleDiastolicBlur}
                />
                {fieldErrors.diastolic && (
                  <p className="text-xs text-rose-600 mt-1 font-medium">{fieldErrors.diastolic}</p>
                )}
              </div>
            </fieldset>

            <button
              className={buttonClass}
              disabled={submitting || (mode === 'existing' && !selectedId)}
            >
              {submitting
                ? 'Saving…'
                : mode === 'existing' || linkedUser
                  ? 'Save consultation'
                  : 'Save registration'}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
