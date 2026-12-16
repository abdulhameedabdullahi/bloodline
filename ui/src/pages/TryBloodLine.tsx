import { PhoneWidget } from '../components/PhoneWidget';
import { Zap, Shield, Clock } from 'lucide-react';

const FEATURES = [
  {
    icon: Zap,
    title: 'Instant AI dispatch',
    text: 'Claude listens to nurses, finds donors automatically, and dials them in seconds — no manual search.',
  },
  {
    icon: Clock,
    title: 'Real-time journey tracking',
    text: 'Donors confirm ETAs, nurses see arrivals on the dashboard, coordination happens without calls back.',
  },
  {
    icon: Shield,
    title: 'Privacy first',
    text: 'Full phone numbers are never displayed. The AI handles sensitive conversations with appropriate care.',
  },
];

export function TryBloodLine() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <div className="mb-10 max-w-xl">
        <h1 className="font-heading text-3xl font-700 text-[#E6EAF2] leading-tight">
          Hear the AI dispatcher in action
        </h1>
        <p className="mt-3 text-[#94A3B8]">
          BloodLine calls blood donors with a voice AI that speaks Hausa, Yoruba, Igbo, and English.
          Try the simulated call below — no real phone needed.
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        {/* Feature list */}
        <div className="space-y-6">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex gap-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#24314D] bg-[#111A2E]">
                <Icon className="h-5 w-5 text-[#3B82F6]" />
              </div>
              <div>
                <div className="text-sm font-medium text-[#E6EAF2]">{title}</div>
                <div className="mt-0.5 text-sm text-[#94A3B8]">{text}</div>
              </div>
            </div>
          ))}

          <div className="rounded-card border border-[#24314D] bg-[#111A2E] p-4 text-sm text-[#94A3B8]">
            <div className="mb-2 font-medium text-[#E6EAF2]">What happens on a real call?</div>
            <ol className="list-decimal list-inside space-y-1">
              <li>Nurse logs blood request on dashboard (1 min)</li>
              <li>AI dispatcher calls nearby O− donors in parallel</li>
              <li>Donors confirm, decline, or leave voicemail</li>
              <li>Nurse sees live status and ETA without lifting a phone</li>
              <li>Coordinator escalates automatically if needed</li>
            </ol>
          </div>
        </div>

        {/* Phone widget */}
        <PhoneWidget />
      </div>
    </main>
  );
}
