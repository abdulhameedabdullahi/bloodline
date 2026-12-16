import { useState } from 'react';
import { CheckCircle2, Droplets } from 'lucide-react';
import type { BloodGroup } from '../types';

const BLOOD_GROUPS: BloodGroup[] = ['O-','O+','A-','A+','B-','B+','AB-','AB+'];

type Step = 'form' | 'success';

interface FormData {
  firstName: string;
  phone: string;
  bloodGroup: BloodGroup | '';
  lga: string;
  consent: boolean;
}

export function DonorSignup() {
  const [step, setStep] = useState<Step>('form');
  const [form, setForm] = useState<FormData>({
    firstName: '', phone: '', bloodGroup: '', lga: '', consent: false,
  });
  const [error, setError] = useState('');

  const isDemo = import.meta.env.VITE_DEMO_SIMULATION !== 'false';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.firstName || !form.phone || !form.bloodGroup || !form.consent) {
      setError('Please fill all required fields and accept the terms.');
      return;
    }
    setError('');

    if (isDemo) {
      await new Promise(r => setTimeout(r, 600));
      setStep('success');
      return;
    }

    try {
      const res = await fetch('/api/donors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          first_name: form.firstName,
          phone: form.phone,
          blood_group: form.bloodGroup,
          lga: form.lga,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      setStep('success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed. Try again.');
    }
  }

  if (step === 'success') {
    return (
      <main className="mx-auto max-w-md px-6 py-16 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[#22C55E]/15">
          <CheckCircle2 className="h-8 w-8 text-[#22C55E]" />
        </div>
        <h1 className="font-heading text-2xl font-700 text-[#E6EAF2]">You're registered!</h1>
        <p className="mt-2 text-[#94A3B8]">
          Welcome, {form.firstName}. BloodLine's AI will contact you when a matching request comes in nearby.
          You'll receive a call and can confirm or decline — no app needed.
        </p>
        <button
          onClick={() => { setStep('form'); setForm({ firstName:'',phone:'',bloodGroup:'',lga:'',consent:false }); }}
          className="mt-8 rounded-lg border border-[#24314D] px-5 py-2 text-sm text-[#94A3B8] hover:text-[#E6EAF2] transition-colors"
        >
          Register another donor
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-md px-6 py-10">
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E11D48]">
          <Droplets className="h-5 w-5 text-white" />
        </div>
        <div>
          <h1 className="font-heading text-xl font-700 text-[#E6EAF2]">Join the donor network</h1>
          <p className="text-xs text-[#94A3B8]">Takes 60 seconds. No app required.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Field label="First name *">
          <input
            type="text"
            value={form.firstName}
            onChange={e => setForm(f => ({ ...f, firstName: e.target.value }))}
            placeholder="Aisha"
            className="input-base"
            autoComplete="given-name"
          />
        </Field>

        <Field label="Phone number *">
          <input
            type="tel"
            value={form.phone}
            onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
            placeholder="+234 800 000 0000"
            className="input-base"
            autoComplete="tel"
          />
        </Field>

        <Field label="Blood group *">
          <div className="grid grid-cols-4 gap-2">
            {BLOOD_GROUPS.map(bg => (
              <button
                key={bg}
                type="button"
                onClick={() => setForm(f => ({ ...f, bloodGroup: bg }))}
                className={`rounded-lg border py-2 text-sm font-medium transition-colors
                  ${form.bloodGroup === bg
                    ? 'border-[#E11D48] bg-[#E11D48]/15 text-[#E6EAF2]'
                    : 'border-[#24314D] bg-[#17223A] text-[#94A3B8] hover:border-[#E11D48]/50 hover:text-[#E6EAF2]'
                  }`}
              >
                {bg}
              </button>
            ))}
          </div>
        </Field>

        <Field label="LGA (optional)">
          <input
            type="text"
            value={form.lga}
            onChange={e => setForm(f => ({ ...f, lga: e.target.value }))}
            placeholder="Nassarawa, Kano"
            className="input-base"
          />
        </Field>

        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={form.consent}
            onChange={e => setForm(f => ({ ...f, consent: e.target.checked }))}
            className="mt-0.5 h-4 w-4 rounded border-[#24314D] bg-[#17223A] accent-[#E11D48]"
          />
          <span className="text-xs text-[#94A3B8] leading-snug">
            I consent to receiving automated voice calls from BloodLine when a matching blood request is made nearby.
            I can opt out by saying "stop" on any call.
          </span>
        </label>

        {error && <p className="text-xs text-[#E11D48]">{error}</p>}

        <button
          type="submit"
          className="w-full rounded-lg bg-[#E11D48] py-3 text-sm font-medium text-white hover:bg-[#be1038] focus:outline-none focus:ring-2 focus:ring-[#E11D48] transition-colors"
        >
          Register as donor
        </button>
      </form>

      <style>{`
        .input-base {
          width: 100%;
          border-radius: 0.5rem;
          border: 1px solid #24314D;
          background: #17223A;
          padding: 0.5rem 0.75rem;
          font-size: 0.875rem;
          color: #E6EAF2;
          outline: none;
        }
        .input-base::placeholder { color: #94A3B8; }
        .input-base:focus { ring: 2px; border-color: #3B82F6; box-shadow: 0 0 0 2px rgba(59,130,246,0.3); }
      `}</style>
    </main>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">{label}</label>
      {children}
    </div>
  );
}
