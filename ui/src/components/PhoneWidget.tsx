import { useState } from 'react';
import { Phone, Mic, PhoneOff } from 'lucide-react';
import { cn } from '../lib/utils';

type WidgetState = 'idle' | 'calling' | 'connected' | 'done';

const DEMO_TRANSCRIPT = [
  { from: 'ai', text: 'Hello, this is BloodLine AI dispatch. We have an urgent request for O-negative whole blood at AKTH. Are you available to donate today?' },
  { from: 'user', text: 'Yes, I can come.' },
  { from: 'ai', text: 'Excellent! You are 4.2 km from the hospital. I am sending SMS directions now. Expected travel time is around 20 minutes. Can you confirm?' },
  { from: 'user', text: 'Confirmed, I\'ll leave now.' },
  { from: 'ai', text: 'Thank you. Your arrival has been registered. The nurse will meet you at the Blood Bank reception. Safe journey.' },
];

export function PhoneWidget() {
  const [widgetState, setWidgetState] = useState<WidgetState>('idle');
  const [visibleLines, setVisibleLines] = useState(0);
  const [phone, setPhone] = useState('');

  function handleCall() {
    if (!phone.trim()) return;
    setWidgetState('calling');
    setTimeout(() => {
      setWidgetState('connected');
      let idx = 0;
      const show = () => {
        setVisibleLines(v => v + 1);
        idx++;
        if (idx < DEMO_TRANSCRIPT.length) {
          setTimeout(show, 1800 + idx * 400);
        } else {
          setTimeout(() => setWidgetState('done'), 2000);
        }
      };
      setTimeout(show, 1200);
    }, 2500);
  }

  function handleReset() {
    setWidgetState('idle');
    setVisibleLines(0);
    setPhone('');
  }

  return (
    <div className="rounded-card border border-[#24314D] bg-[#111A2E] p-5">
      <h2 className="font-heading text-base font-700 text-[#E6EAF2]">Try the AI Dispatcher</h2>
      <p className="mt-1 text-xs text-[#94A3B8]">
        Enter a number and hear the same call a donor receives — simulated.
      </p>

      {widgetState === 'idle' && (
        <div className="mt-4 flex gap-2">
          <input
            type="tel"
            value={phone}
            onChange={e => setPhone(e.target.value)}
            placeholder="+234 800 000 0000"
            className="min-w-0 flex-1 rounded-lg border border-[#24314D] bg-[#17223A] px-3 py-2 text-sm text-[#E6EAF2] placeholder-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#3B82F6]"
          />
          <button
            onClick={handleCall}
            disabled={!phone.trim()}
            className="flex shrink-0 items-center gap-1.5 rounded-lg bg-[#E11D48] px-4 py-2 text-sm font-medium text-white hover:bg-[#be1038] focus:outline-none focus:ring-2 focus:ring-[#E11D48] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <Phone className="h-4 w-4" />
            Call
          </button>
        </div>
      )}

      {widgetState === 'calling' && (
        <div className="mt-5 flex flex-col items-center gap-3 py-4">
          <div className="relative flex items-center justify-center">
            <span className="absolute h-14 w-14 rounded-full bg-[#3B82F6]/20 animate-ring-pulse" />
            <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[#3B82F6]">
              <Phone className="h-5 w-5 text-white animate-calling-pulse" />
            </span>
          </div>
          <p className="text-sm text-[#94A3B8] animate-calling-pulse">Calling {phone}…</p>
        </div>
      )}

      {(widgetState === 'connected' || widgetState === 'done') && (
        <div className="mt-4 space-y-1">
          <div className="mb-2 flex items-center gap-2 text-xs text-[#94A3B8]">
            <Mic className="h-3.5 w-3.5" />
            <span className={widgetState === 'done' ? 'text-[#94A3B8]' : 'text-[#22C55E] animate-calling-pulse'}>
              {widgetState === 'done' ? 'Call ended' : 'Live'}
            </span>
          </div>

          <div className="max-h-64 overflow-y-auto space-y-2 rounded-lg bg-[#17223A] p-3">
            {DEMO_TRANSCRIPT.slice(0, visibleLines).map((line, i) => (
              <div
                key={i}
                className={cn(
                  'rounded px-2.5 py-1.5 text-xs leading-snug animate-slide-in',
                  line.from === 'ai'
                    ? 'bg-[#111A2E] text-[#E6EAF2]'
                    : 'ml-6 bg-[#E11D48]/10 text-[#E6EAF2] border-l-2 border-[#E11D48]',
                )}
              >
                <span className={cn('font-medium mr-1', line.from === 'ai' ? 'text-[#38BDF8]' : 'text-[#E11D48]')}>
                  {line.from === 'ai' ? 'AI' : 'You'}:
                </span>
                {line.text}
              </div>
            ))}
          </div>

          {widgetState === 'done' && (
            <button
              onClick={handleReset}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-[#24314D] py-2 text-sm text-[#94A3B8] hover:text-[#E6EAF2] hover:border-[#3B82F6] transition-colors"
            >
              <PhoneOff className="h-4 w-4" />
              Try again
            </button>
          )}
        </div>
      )}
    </div>
  );
}
