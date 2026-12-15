/**
 * File: App.tsx
 * Description: This file is part of the Skillora project frontend.
 * It contains the implementation for App.
 * Added as requested to provide basic documentation for every code file.
 */

import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useAuth, useUser, useClerk, AuthenticateWithRedirectCallback } from '@clerk/clerk-react';
import { HelmetProvider } from 'react-helmet-async';
import { Toaster } from 'react-hot-toast';
import { setAccountRole } from './utils/api';

// Eagerly load the Landing Page for instant rendering
import LandingPage from './component/LandingPage';

// Lazy load heavy dashboard and auth components to split code bundles
const EmployerDashboard = lazy(() => import('./component/EmployerDashboard'));
const CandidatePortal = lazy(() => import('./component/CandidatePortal'));
const ChallengeCreator = lazy(() => import('./component/ChallengeCreator'));
const UnifiedAuth = lazy(() => import('./component/UnifiedAuth'));
const RoleRouter = lazy(() => import('./component/RoleRouter'));
const SandboxEnvironment = lazy(() => import('./component/SandboxEnvironment'));
const PaymentReturn = lazy(() => import('./component/PaymentReturn'));

const FeatureHireCertainty = lazy(() => import('./component/FeatureHireCertainty'));
const FeatureProveIt = lazy(() => import('./component/FeatureProveIt'));
const FeatureCustomStudio = lazy(() => import('./component/FeatureCustomStudio'));

// Protected Route wrappers to strictly isolate portals
function useRoleRegistration(
  role: 'candidate' | 'employer',
  userId: string | undefined,
  enabled: boolean,
  getToken: () => Promise<string | null>,
) {
  const [result, setResult] = useState<{
    key: string;
    status: 'ready' | 'error';
  } | null>(null);

  useEffect(() => {
    if (!enabled || !userId) return;
    let active = true;
    setAccountRole(role, getToken)
      .then(() => {
        if (active) setResult({ key: `${role}:${userId}`, status: 'ready' });
      })
      .catch((error) => {
        console.error(`Failed to verify ${role} account role:`, error);
        if (active) setResult({ key: `${role}:${userId}`, status: 'error' });
      });
    return () => {
      active = false;
    };
  }, [role, userId, enabled, getToken]);

  return result?.key === `${role}:${userId}` ? result.status : 'pending';
}

function CandidateProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn, user } = useUser();
  const { getToken } = useAuth();
  const { signOut } = useClerk();
  const hasCandidateRole = user?.unsafeMetadata?.role === 'candidate';
  const roleRegistration = useRoleRegistration('candidate', user?.id, Boolean(isLoaded && isSignedIn && hasCandidateRole), getToken);
  if (!isLoaded) return <div className="min-h-screen flex items-center justify-center bg-white text-[#050505] font-black uppercase tracking-widest text-xs">Authenticating...</div>;
  if (!isSignedIn) return <Navigate to="/auth?mode=signin" replace />;
  
  if (!hasCandidateRole) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-white text-[#050505]">
        <h2 className="text-3xl font-black mb-2 uppercase tracking-tight">Access Denied</h2>
        <p className="mb-8 text-gray-500">You are currently logged in as a {String(user?.unsafeMetadata?.role || 'Guest')}.</p>
        <div className="flex gap-4">
            <button onClick={() => window.location.href = '/'} className="px-6 py-3 border border-black/10 dark:border-white/10 rounded-xl font-bold uppercase tracking-wider text-xs hover:bg-black/5 dark:hover:bg-white/5 transition-colors">Go Home</button>
            <button onClick={() => signOut({ redirectUrl: '/auth?mode=signin' })} className="px-6 py-3 bg-black text-[#FAF5EF] rounded-xl font-bold uppercase tracking-wider text-xs hover:bg-[#050505] transition-colors shadow-lg">Sign Out</button>
        </div>
      </div>
    );
  }

  if (roleRegistration === 'error') {
    return <div className="min-h-screen flex items-center justify-center text-sm font-bold">Could not verify account access. Please sign out and try again.</div>;
  }
  if (roleRegistration !== 'ready') {
    return <div className="min-h-screen flex items-center justify-center text-sm font-bold">Verifying account access...</div>;
  }
  
  return children;
}

function EmployerProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn, user } = useUser();
  const { getToken } = useAuth();
  const { signOut } = useClerk();
  const hasEmployerRole = user?.unsafeMetadata?.role === 'employer';
  const roleRegistration = useRoleRegistration('employer', user?.id, Boolean(isLoaded && isSignedIn && hasEmployerRole), getToken);
  if (!isLoaded) return <div className="min-h-screen flex items-center justify-center bg-white text-[#050505] font-black uppercase tracking-widest text-xs">Authenticating...</div>;
  if (!isSignedIn) return <Navigate to="/auth?mode=signin" replace />;
  
  if (!hasEmployerRole) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-white text-[#050505]">
        <h2 className="text-3xl font-black mb-2 uppercase tracking-tight">Access Denied</h2>
        <p className="mb-8 text-gray-500">You are currently logged in as a {String(user?.unsafeMetadata?.role || 'Guest')}.</p>
        <div className="flex gap-4">
            <button onClick={() => window.location.href = '/'} className="px-6 py-3 border border-black/10 dark:border-white/10 rounded-xl font-bold uppercase tracking-wider text-xs hover:bg-black/5 dark:hover:bg-white/5 transition-colors">Go Home</button>
            <button onClick={() => signOut({ redirectUrl: '/auth?mode=signin' })} className="px-6 py-3 bg-black text-[#FAF5EF] rounded-xl font-bold uppercase tracking-wider text-xs hover:bg-[#050505] transition-colors shadow-lg">Sign Out</button>
        </div>
      </div>
    );
  }

  if (roleRegistration === 'error') {
    return <div className="min-h-screen flex items-center justify-center text-sm font-bold">Could not verify account access. Please sign out and try again.</div>;
  }
  if (roleRegistration !== 'ready') {
    return <div className="min-h-screen flex items-center justify-center text-sm font-bold">Verifying account access...</div>;
  }
  
  return children;
}

export default function App() {

  return (
    <HelmetProvider>
      <Router>
        <Toaster position="bottom-right" toastOptions={{
          style: {
            background: '#132c28',
            color: '#ffffff',
            borderRadius: '5px',
            border: '1px solid #357b70',
            boxShadow: '0 10px 30px rgba(19,44,40,.15)',
            fontWeight: '700',
            fontFamily: 'Inter',
            textTransform: 'uppercase',
            fontSize: '12px',
          }
        }} />
        <div className="min-h-screen bg-transparent text-[#050505] flex flex-col antialiased selection:bg-[#050505] selection:text-[#FAF5EF] transition-colors duration-200">
          <Suspense fallback={
            <div className="min-h-screen flex items-center justify-center bg-white text-[#050505]">
              <div className="font-mono text-xs uppercase tracking-widest animate-pulse border-2 border-black p-4 bg-white shadow-[8px_8px_0_0_#050505]">
                 Loading System...
              </div>
            </div>
          }>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              
              <Route path="/features/hire-certainty" element={<FeatureHireCertainty />} />
              <Route path="/features/prove-it" element={<FeatureProveIt />} />
              <Route path="/features/custom-studio" element={<FeatureCustomStudio />} />
              
              <Route path="/auth/*" element={<UnifiedAuth />} />
              <Route path="/dashboard" element={<RoleRouter />} />
              <Route path="/payment/return" element={<PaymentReturn />} />

              <Route path="/sandbox/:id" element={
                <CandidateProtectedRoute>
                  <SandboxEnvironment />
                </CandidateProtectedRoute>
              } />

              <Route path="/sso-callback" element={<AuthenticateWithRedirectCallback />} />

              <Route path="/candidate/*" element={
                <CandidateProtectedRoute>
                  <CandidatePortal />
                </CandidateProtectedRoute>
              } />

              <Route path="/employer/*" element={
                <EmployerProtectedRoute>
                  <EmployerDashboard />
                </EmployerProtectedRoute>
              } />

              <Route path="/creator/*" element={
                <EmployerProtectedRoute>
                  <ChallengeCreator />
                </EmployerProtectedRoute>
              } />
              
              {/* Catch-all redirect to landing page */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </div>
      </Router>
    </HelmetProvider>
  );
}
