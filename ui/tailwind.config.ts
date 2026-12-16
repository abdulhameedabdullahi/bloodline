import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg:      '#0B1220',
        surface: '#111A2E',
        'surface-raised': '#17223A',
        border:  '#24314D',
        brand:   '#E11D48',
        primary: '#3B82F6',
        text: {
          DEFAULT: '#E6EAF2',
          muted:   '#94A3B8',
        },
        // Status palette
        status: {
          queued:               '#94A3B8',
          calling:              '#38BDF8',
          talking:              '#3B82F6',
          confirmed:            '#22C55E',
          confirmed_conditional:'#A78BFA',
          declined:             '#64748B',
          no_answer:            '#A1A1AA',
          voicemail:            '#A1A1AA',
          en_route:             '#2DD4BF',
          arrived:              '#10B981',
          donated:              '#22C55E',
          deferred:             '#F97316',
          escalated:            '#F59E0B',
        },
      },
      fontFamily: {
        heading: ['"Space Grotesk"', 'sans-serif'],
        body:    ['Inter', 'sans-serif'],
      },
      borderRadius: {
        card:  '12px',
        badge: '999px',
      },
      fontWeight: {
        '600': '600',
        '700': '700',
      },
      fontSize: {
        'page-title':    ['28px', { lineHeight: '1.2', fontWeight: '700' }],
        'req-headline':  ['34px', { lineHeight: '1.1', fontWeight: '700' }],
        'section-title': ['18px', { lineHeight: '1.3', fontWeight: '600' }],
        'body':          ['14px', { lineHeight: '1.5' }],
        'body-sm':       ['13px', { lineHeight: '1.5' }],
        'status-label':  ['13px', { lineHeight: '1', fontWeight: '600' }],
      },
    },
  },
  plugins: [],
} satisfies Config;
