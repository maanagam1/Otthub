import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { usePlatformSettings } from '../../hooks/useCatalog';
import { CopyrightNotice } from '../common/CopyrightNotice';

export function Footer() {
  const { isAdmin } = useAuth();
  const { data: settings } = usePlatformSettings();

  return (
    <footer className="mt-16 border-t border-white/[0.06] bg-[#07070C] pb-[calc(5rem+env(safe-area-inset-bottom,0px))] lg:pb-0">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-6 space-y-4">
        <CopyrightNotice variant="compact" />
        <div className="flex flex-col md:flex-row items-center justify-between gap-3 text-xs text-[#707089]">
          <p>© {new Date().getFullYear()} {settings?.siteName || 'OTT HUB'}. All rights reserved.</p>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <Link to="/privacy-policy" className="text-[#A1A1B5] hover:text-white transition-colors">
              Privacy Policy
            </Link>
            <Link to="/terms" className="text-[#A1A1B5] hover:text-white transition-colors">
              Terms & Conditions
            </Link>
            <Link to="/copyright" className="text-[#A1A1B5] hover:text-white transition-colors">
              Copyright Policy
            </Link>
            <Link
              to="/copyright#complaint-form"
              className="text-violet-300 hover:text-white transition-colors font-medium"
            >
              Report Copyright
            </Link>
            {isAdmin && (
              <Link to="/admin" className="text-[#A1A1B5] hover:text-white transition-colors">
                Admin Studio
              </Link>
            )}
            <p className="text-[#A1A1B5]">made by ❤️ Maan Agam</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
