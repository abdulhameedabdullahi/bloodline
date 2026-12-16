import { useParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { Navigation, Clock, CheckCircle2, XCircle } from 'lucide-react';

type PageState = 'loading' | 'confirmed' | 'declined' | 'error';

export function SMSLink() {
  const { token } = useParams<{ token: string }>();
  const [state, setState] = useState<PageState>('loading');
  const [msg, setMsg] = useState('');

  const isDemo = import.meta.env.VITE_DEMO_SIMULATION !== 'false';

  useEffect(() => {
    if (isDemo) {
      // Demo: simulate a donor following their SMS link
      setTimeout(() => setState('confirmed'), 800);
      return;
    }
    if (!token) { setState('error'); setMsg('Invalid link.'); return; }
    fetch(`/api/donor-link/${token}`)
      .then(r => r.ok ? r.json() : Promise.reject(r.statusText))
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then((d: any) => { setState(d.status ?? 'confirmed'); })
      .catch(e => { setState('error'); setMsg(String(e)); });
  }, [token, isDemo]);

  if (state === 'loading') {
    return <Wrapper><Loading /></Wrapper>;
  }

  if (state === 'confirmed') {
    return (
      <Wrapper>
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#22C55E]/15 mx-auto">
          <CheckCircle2 className="h-8 w-8 text-[#22C55E]" />
        </div>
        <h1 className="mt-4 font-heading text-2xl font-700 text-[#E6EAF2]">You're confirmed!</h1>
        <p className="mt-2 text-sm text-[#94A3B8] text-center">
          Thank you for responding. The hospital has been notified. Please head to the Blood Bank reception when you arrive.
        </p>
        <div className="mt-6 flex flex-col gap-3 w-full max-w-xs">
          <a
            href="https://maps.google.com"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 justify-center rounded-lg bg-[#3B82F6] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#2563eb] transition-colors"
          >
            <Navigation className="h-4 w-4" /> Get directions
          </a>
        </div>
        <EtaDisplay />
      </Wrapper>
    );
  }

  if (state === 'declined') {
    return (
      <Wrapper>
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#64748B]/15 mx-auto">
          <XCircle className="h-8 w-8 text-[#64748B]" />
        </div>
        <h1 className="mt-4 font-heading text-2xl font-700 text-[#E6EAF2]">Noted</h1>
        <p className="mt-2 text-sm text-[#94A3B8] text-center">
          We've recorded your decline. No further action needed. Thank you for being part of the network.
        </p>
      </Wrapper>
    );
  }

  return (
    <Wrapper>
      <p className="text-sm text-[#94A3B8]">
        {msg || 'This link has expired or is not valid.'}
      </p>
    </Wrapper>
  );
}

function Wrapper({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-[calc(100vh-56px)] flex-col items-center justify-center px-6 py-12 gap-4">
      {children}
    </main>
  );
}

function Loading() {
  return (
    <div className="text-center">
      <div className="mx-auto h-10 w-10 rounded-full border-2 border-[#E11D48] border-t-transparent animate-spin" />
      <p className="mt-3 text-sm text-[#94A3B8]">Looking up your request…</p>
    </div>
  );
}

function EtaDisplay() {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setElapsed(e => e + 1), 60_000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="mt-4 flex items-center gap-2 text-xs text-[#94A3B8]">
      <Clock className="h-3.5 w-3.5" />
      {elapsed === 0 ? 'Just confirmed' : `${elapsed} min since confirmation`}
    </div>
  );
}
