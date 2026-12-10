import { useEffect, useRef } from 'react';
import { Outlet, useNavigate } from 'react-router';
import { LoadingState } from '@/components/common/StateView';
import { useAuth } from '@/context/AuthContext';
import { AccessDenied } from '@/pages/AccessDenied';
import { LoginPage } from '@/pages/LoginPage';

/**
 * Guards a branch of routes. While /me loads it shows "Loading…"; with nobody logged in it shows the login page in place
 * (no redirect, so the URL does not change); with `groups` given, a user in none of them sees "You don't have access to this page" (BPA-126; it was a blank page).
 *
 * It only hides screens. The backend's group check (403) is the real control (ADR 0004, 09 S6; ADR 0017).
 */
export function ProtectedRoute({ groups }: { groups?: string[] }) {
  const { me, loading } = useAuth();
  const navigate = useNavigate();
  const sawLogin = useRef(false); // the login page was shown since the page loaded
  const loggedIn = !!me;
  useEffect(() => {
    if (loading) {
      return;
    }
    if (!loggedIn) {
      sawLogin.current = true;
    } else if (sawLogin.current) {
      // A login after the login page was shown (also after a logout) lands on the Dashboard, not on the page the last user left.
      sawLogin.current = false;
      navigate('/', { replace: true });
    }
  }, [loading, loggedIn, navigate]);
  if (loading) {
    return <LoadingState />;
  }
  if (!me) {
    return <LoginPage />;
  }
  if (groups && !groups.some((g) => me.groups.includes(g))) {
    return <AccessDenied />;
  }
  return <Outlet />;
}
