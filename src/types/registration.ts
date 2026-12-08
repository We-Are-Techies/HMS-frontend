export const genders = ['Male', 'Female', 'Transgender', 'Prefer not to disclose'] as const;
export type Gender = (typeof genders)[number];
export type Language = 'en' | 'ta';
export const patientTitles = ['Mr', 'Ms', 'Mrs', 'Baby'] as const;
export type PatientTitle = (typeof patientTitles)[number];

export interface PatientIdentity {
  name: string;
  title?: PatientTitle;
  age: number;
  ageMonths?: number;
  gender: Gender;
  phone?: string;
}

export function formatPatientName({ title, name }: Pick<PatientIdentity, 'title' | 'name'>): string {
  return title ? `${title} ${name}` : name;
}

export function formatRegistrationDateTime(
  createdAt?: string,
  fallback?: { date?: string; time?: string },
): { date: string; time: string } {
  if (createdAt) {
    const parsed = new Date(createdAt);
    if (!Number.isNaN(parsed.getTime())) {
      return {
        date: parsed.toLocaleDateString('en-CA'),
        time: parsed.toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      };
    }
  }
  return {
    date: fallback?.date ?? '—',
    time: fallback?.time ?? '—',
  };
}

export interface UserSummary {
  _id: string;
  name: string;
  age: number;
  phone: string;
  patientId: string;
}

export interface PatientMatch {
  userId?: string;
  patientId: string;
  patientIdentity: Omit<PatientIdentity, 'gender'> & { gender?: Gender };
  bodyMeasurements?: { height?: number; weight?: number };
  bloodPressureVitals?: { systolic?: number; diastolic?: number };
  clinicName?: string;
}

export interface CreatePatientRegistrationPayload {
  clinicName: string;
  language: Language;
  userId?: string;
  useExistingUser?: boolean;
  allowDuplicatePhone?: boolean;
  patientIdentity: PatientIdentity;
  bodyMeasurements: { height?: number; weight?: number };
  bloodPressureVitals: { systolic?: number; diastolic?: number };
}

export interface BackendPatientRegistrationResponse extends Omit<CreatePatientRegistrationPayload, 'clinicName' | 'language'> {
  _id: string;
  userId?: string;
  patientId?: string;
  clinicName?: string;
  language?: Language;
  registrationTimestamp: { date: string; time: string };
  createdAt: string;
  updatedAt: string;
}

export interface ExistingPhoneMatchItem {
  user: UserSummary;
  latestRegistration?: BackendPatientRegistrationResponse | null;
}

export interface CheckPhoneResponse {
  exists: boolean;
  user?: UserSummary;
  latestRegistration?: BackendPatientRegistrationResponse | null;
  matches?: ExistingPhoneMatchItem[];
}
