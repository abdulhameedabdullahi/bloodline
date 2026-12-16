import { HashRouter, Routes, Route } from 'react-router-dom';
import { TopBar } from './components/TopBar';
import { Dashboard } from './pages/Dashboard';
import { RequestDetail } from './pages/RequestDetail';
import { TryBloodLine } from './pages/TryBloodLine';
import { DonorSignup } from './pages/DonorSignup';
import { SMSLink } from './pages/SMSLink';
import { StatusCheck } from './pages/StatusCheck';

export default function App() {
  return (
    <HashRouter>
      <div className="min-h-screen bg-[#0B1220]">
        <TopBar />
        <Routes>
          <Route path="/"           element={<Dashboard />} />
          <Route path="/requests/:id" element={<RequestDetail />} />
          <Route path="/try"        element={<TryBloodLine />} />
          <Route path="/donate"     element={<DonorSignup />} />
          <Route path="/d/:token"   element={<SMSLink />} />
          <Route path="/status"     element={<StatusCheck />} />
        </Routes>
      </div>
    </HashRouter>
  );
}
