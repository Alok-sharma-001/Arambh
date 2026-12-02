import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GoogleLogin, useGoogleLogin, useGoogleOAuth } from '@react-oauth/google';
import api from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { syncApi } from '../../services/syncApi';
import { analyticsApi } from '../../services/analyticsApi';

interface GoogleAuthButtonProps {
  mode: 'login' | 'register';
  onError: (message: string) => void;
}

function migrateLocalProgressIfPresent() {
  const localProgression = localStorage.getItem('pyquest_progression');
  if (!localProgression) return Promise.resolve();

  const localKnowledge = localStorage.getItem('pyquest_knowledge_graph');
  const localTower = localStorage.getItem('pyquest_tower_progress');

  let kgPayload: any = undefined;
  if (localKnowledge) {
    try {
      const parsedKg = JSON.parse(localKnowledge);
      if (parsedKg?.state?.graph) kgPayload = parsedKg.state.graph;
    } catch {
      // ignore malformed local storage
    }
  }

  let towerPayload: any = undefined;
  if (localTower) {
    try {
      const parsedTp = JSON.parse(localTower);
      if (parsedTp?.state?.progress) towerPayload = parsedTp.state.progress;
    } catch {
      // ignore malformed local storage
    }
  }

  try {
    const parsed = JSON.parse(localProgression);
    return syncApi.migrateState({
      timestamp: new Date().toISOString(),
      stats: parsed.stats,
      inventory: parsed.inventory || [],
      lessons: [],
      regions: [],
      knowledge_graph: kgPayload,
      tower_progress: towerPayload,
    });
  } catch {
    return Promise.resolve();
  }
}

export const GoogleAuthButton: React.FC<GoogleAuthButtonProps> = ({ mode, onError }) => {
  const navigate = useNavigate();
  const setToken = useAuthStore((state) => state.setToken);
  const setUser = useAuthStore((state) => state.setUser);
  const { scriptLoadedSuccessfully } = useGoogleOAuth();
  const gsiWrapperRef = useRef<HTMLDivElement>(null);
  const [gsiButtonVisible, setGsiButtonVisible] = useState(true);
  const [isAuthenticating, setIsAuthenticating] = useState(false);

  // Detect if Google's GSI iframe rendered (or collapsed to 0x0 due to origin/script issues)
  useEffect(() => {
    const checkRendered = () => {
      const iframe = gsiWrapperRef.current?.querySelector('iframe');
      if (!iframe) return false;
      const rect = iframe.getBoundingClientRect();
      const visible = rect.height >= 16 && rect.width >= 40;
      setGsiButtonVisible(visible);
      return visible;
    };

    const timer = window.setTimeout(() => {
      checkRendered();
    }, 1500);

    const observer =
      typeof ResizeObserver !== 'undefined' && gsiWrapperRef.current
        ? new ResizeObserver(() => {
            const iframe = gsiWrapperRef.current?.querySelector('iframe');
            if (iframe) {
              const rect = iframe.getBoundingClientRect();
              if (rect.height >= 16 && rect.width >= 40) {
                setGsiButtonVisible(true);
              }
            }
          })
        : null;

    if (observer && gsiWrapperRef.current) {
      observer.observe(gsiWrapperRef.current);
    }

    return () => {
      window.clearTimeout(timer);
      observer?.disconnect();
    };
  }, [scriptLoadedSuccessfully]);

  const completeGoogleAuth = async (payload: { id_token?: string; access_token?: string }) => {
    onError('');
    setIsAuthenticating(true);
    try {
      const response = await api.post('/auth/google', payload, { withCredentials: true });
      const { access_token, user, is_new_user, has_selected_class } = response.data;

      if (access_token) {
        // Persist in localStorage first so sync calls can authenticate before PublicRoute redirects
        localStorage.setItem('token', access_token);
      }

      if (is_new_user) {
        try {
          await migrateLocalProgressIfPresent();
        } catch (err) {
          console.warn('Google signup migration failed', err);
        }
        analyticsApi.logEvent('signup_completed', {
          username: user?.username,
          provider: 'google',
        });
      } else {
        try {
          const cloudState = await syncApi.pullState();
          if (cloudState?.stats) {
            localStorage.setItem(
              'pyquest_progression',
              JSON.stringify({
                stats: cloudState.stats,
                inventory: cloudState.inventory || [],
              })
            );
          }
        } catch (err) {
          console.warn('Failed to pull state upon Google login', err);
        }
      }

      const targetRoute = is_new_user || !has_selected_class ? '/onboarding' : '/world-map';
      if (user) setUser(user);
      if (access_token) setToken(access_token);
      navigate(targetRoute, { replace: true });
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      onError(typeof detail === 'string' ? detail : 'Google authentication failed. Please try again.');
    } finally {
      setIsAuthenticating(false);
    }
  };

  const oauthPopupLogin = useGoogleLogin({
    flow: 'implicit',
    onSuccess: async (tokenResponse) => {
      if (!tokenResponse?.access_token) {
        onError('Google did not return an access token.');
        return;
      }
      await completeGoogleAuth({ access_token: tokenResponse.access_token });
    },
    onError: (err) => {
      onError(err?.error_description || err?.error || 'Google authentication failed.');
    },
    onNonOAuthError: (err) => {
      if (err?.type === 'popup_closed') {
        onError('Google sign-in popup was closed before completing.');
      } else if (err?.type === 'popup_failed_to_open') {
        onError('Google sign-in popup was blocked. Please allow popups for this site.');
      } else {
        onError(
          `Google Sign-In could not connect for origin ${window.location.origin}. Ensure this origin is added in Google Cloud Console.`
        );
      }
    },
  });

  const handleFallbackButtonClick = () => {
    onError('');
    if (!scriptLoadedSuccessfully) {
      onError('Google Sign-In script failed to load. Check your network connection or disable ad blockers.');
      return;
    }
    oauthPopupLogin();
  };

  return (
    <div className="mt-4 flex flex-col items-center gap-2 w-full">
      {isAuthenticating ? (
        <div className="w-full py-2.5 px-4 rounded-full bg-zinc-900 border border-warm-white/15 flex items-center justify-center gap-2 text-xs text-warm-white/80">
          <span className="w-3.5 h-3.5 rounded-full border-2 border-[#FFE8DB]/30 border-t-[#FFE8DB] animate-spin" />
          <span>Signing in with Google...</span>
        </div>
      ) : (
        <>
          <div
            ref={gsiWrapperRef}
            className={gsiButtonVisible ? 'flex justify-center' : 'hidden'}
          >
            <GoogleLogin
              onSuccess={async (credentialResponse) => {
                if (!credentialResponse?.credential) {
                  onError('Google did not return a valid credential.');
                  return;
                }
                await completeGoogleAuth({ id_token: credentialResponse.credential });
              }}
              onError={() => {
                onError(
                  `Google Sign-In failed for ${window.location.origin}. Please try again or ensure this origin is authorized in Google Cloud Console.`
                );
              }}
              theme="filled_black"
              shape="pill"
              text={mode === 'register' ? 'signup_with' : 'signin_with'}
            />
          </div>

          {!gsiButtonVisible && (
            <button
              type="button"
              onClick={handleFallbackButtonClick}
              className="w-full py-2.5 px-4 rounded-full bg-[#131314] hover:bg-[#1f1f22] border border-warm-white/15 text-warm-white text-xs font-medium flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              <span>{mode === 'register' ? 'Sign up with Google' : 'Sign in with Google'}</span>
            </button>
          )}
        </>
      )}
    </div>
  );
};
