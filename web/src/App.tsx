import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import { RequireAuth } from './auth/RequireAuth';
import { Layout } from './components/Layout';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PaymentDetailPage } from './pages/PaymentDetailPage';
import { QueuePage } from './pages/QueuePage';
import { RetentionPage } from './pages/RetentionPage';
import { SmsLogPage } from './pages/SmsLogPage';
import { StatementPage } from './pages/StatementPage';

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/statement/:token" element={<StatementPage />} />
            <Route element={<RequireAuth />}>
              <Route path="/queue" element={<QueuePage />} />
              <Route path="/payments/:paymentId" element={<PaymentDetailPage />} />
              <Route path="/retention" element={<RetentionPage />} />
              <Route path="/sms-log" element={<SmsLogPage />} />
            </Route>
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}