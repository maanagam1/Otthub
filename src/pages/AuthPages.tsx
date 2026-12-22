import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { formatFirestoreErrorMessage } from '../lib/firebase';
import { GENERATED_ASSETS } from '../services/firestore';

function GoogleButton({ onClick, loading }: { onClick: () => void; loading: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className="w-full flex items-center justify-center gap-3 rounded-xl bg-white hover:bg-[#F3F3F7] text-[#11111A] font-semibold text-sm py-3.5 px-5 transition-colors shadow-lg disabled:opacity-60 cursor-pointer"
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin text-[#11111A]" />
      ) : (
        <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
          <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
          <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
        </svg>
      )}
      <span>Continue with Google</span>
    </button>
  );
}

export function LoginPage() {
  const { user, authReady, loginWithGoogle } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = (location.state as { from?: string } | null)?.from || '/';

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (authReady && user) {
    return <Navigate to={redirectTo} replace />;
  }

  const handleGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      await loginWithGoogle();
      showToast('Signed in', 'Welcome to OTT HUB.', 'success');
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(formatFirestoreErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#09090F] grid lg:grid-cols-2">
      <div className="relative hidden lg:flex items-end p-12 overflow-hidden">
        <img
          src={GENERATED_ASSETS.heroEclipse}
          alt="OTT HUB backdrop"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#09090F] via-[#09090F]/55 to-[#09090F]/30" />
        <div className="relative z-10 max-w-md">
          <Link to="/" className="font-display text-2xl font-bold text-white flex items-center gap-2 mb-6">
            <span className="h-3 w-3 rounded-[3px] bg-gradient-to-br from-[#8B5CF6] to-[#E50914]" />
            OTT HUB
          </Link>
          <h1 className="font-display text-4xl font-bold text-white leading-tight text-balance">
            Your Entertainment. Your Universe.
          </h1>
          <p className="mt-3 text-sm text-[#C2C2D4] leading-relaxed">
            Sync your watchlist, continue playback seamlessly, and access authorized streaming &amp; downloads across devices.
          </p>
        </div>
      </div>

      <div className="flex items-center justify-center px-4 sm:px-8 pt-20 pb-24 lg:py-12">
        <div className="w-full max-w-md">
          <Link to="/" className="lg:hidden font-display text-2xl font-bold text-white inline-flex items-center gap-2 mb-8">
            <span className="h-3 w-3 rounded-[3px] bg-gradient-to-br from-[#8B5CF6] to-[#E50914]" />
            OTT HUB
          </Link>

          <h2 className="font-display text-3xl font-bold text-white">Welcome to OTT HUB</h2>
          <p className="mt-2 text-sm text-[#A1A1B5] leading-relaxed">
            Sign in quickly and securely with your Google account to unlock streaming, My List, and watch history.
          </p>

          {error && (
            <div className="mt-5 rounded-lg bg-[#E50914]/15 border border-[#E50914]/30 px-4 py-3 text-xs text-[#FCA5A5] leading-relaxed">
              {error}
            </div>
          )}

          <div className="mt-8">
            <GoogleButton onClick={() => void handleGoogle()} loading={loading} />
          </div>

          <p className="mt-6 text-center text-xs text-[#707089]">
            <Link to="/" className="hover:text-white transition-colors">
              Return to browsing
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export function RegisterPage() {
  return <Navigate to="/login" replace />;
}
