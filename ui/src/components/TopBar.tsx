import { NavLink } from 'react-router-dom';
import { Droplets } from 'lucide-react';
import { cn } from '../lib/utils';

export function TopBar() {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-6 border-b border-[#24314D] bg-[#0B1220]/95 px-6 backdrop-blur-sm">
      <NavLink to="/" className="flex items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#E11D48]">
          <Droplets className="h-4 w-4 text-white" />
        </span>
        <span className="font-heading text-base font-700 tracking-tight text-[#E6EAF2]">
          BloodLine
        </span>
      </NavLink>

      <nav className="flex items-center gap-1">
        <NavItem to="/">Dashboard</NavItem>
        <NavItem to="/try">Try It</NavItem>
        <NavItem to="/donate">Give Blood</NavItem>
        <NavItem to="/status">Status</NavItem>
      </nav>

      <div className="ml-auto flex items-center gap-3 text-xs text-[#94A3B8]">
        <span
          className="h-2 w-2 rounded-full bg-[#22C55E] animate-calling-pulse"
          aria-hidden
        />
        <span>Live</span>
      </div>
    </header>
  );
}

function NavItem({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <NavLink
      to={to}
      end
      className={({ isActive }) =>
        cn(
          'rounded-md px-3 py-1.5 text-sm transition-colors',
          isActive
            ? 'bg-[#111A2E] text-[#E6EAF2]'
            : 'text-[#94A3B8] hover:text-[#E6EAF2]',
        )
      }
    >
      {children}
    </NavLink>
  );
}
