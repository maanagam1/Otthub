import { useEffect, useState } from 'react';
import { CheckCircle2, Save, Server, Wrench } from 'lucide-react';
import { logSuperAdminAction, saveExtendedPlatformSettings } from '../../services/admin';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { FIREBASE_PROJECT_ID, FIRESTORE_DATABASE_ID, formatFirestoreErrorMessage } from '../../lib/firebase';
import type { PlatformSettings } from '../../types';

interface AdminSettingsTabProps {
  settings?: PlatformSettings;
  onRefresh: () => void;
}

export function AdminSettingsTab({ settings, onRefresh }: AdminSettingsTabProps) {
  const { user, adminRole } = useAuth();
  const { showToast } = useToast();

  const [siteName, setSiteName] = useState('OTT HUB');
  const [tagline, setTagline] = useState('Your Entertainment. Your Universe.');
  const [description, setDescription] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [faviconUrl, setFaviconUrl] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [supportEmail, setSupportEmail] = useState('');
  const [copyrightEmail, setCopyrightEmail] = useState('');
  const [businessContactInfo, setBusinessContactInfo] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [defaultLanguage, setDefaultLanguage] = useState('English');
  const [supportedLanguagesText, setSupportedLanguagesText] = useState('English\nHindi\nTamil\nTelugu\nMalayalam');
  const [themeAccent, setThemeAccent] = useState('#E50914');
  const [maxDL, setMaxDL] = useState('2');
  const [registrationEnabled, setRegistrationEnabled] = useState(true);
  const [googleLoginEnabled, setGoogleLoginEnabled] = useState(true);
  const [emailLoginEnabled, setEmailLoginEnabled] = useState(true);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState('We are performing scheduled upgrades. Please check back shortly.');
  const [allowAdminDuringMaintenance, setAllowAdminDuringMaintenance] = useState(true);
  const [domainsText, setDomainsText] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setSiteName(settings.siteName || 'OTT HUB');
    setTagline(settings.tagline || '');
    setDescription(settings.description || '');
    setAnnouncement(settings.announcement || '');
    setLogoUrl(settings.logoUrl || '');
    setFaviconUrl(settings.faviconUrl || '');
    setContactEmail(settings.contactEmail || '');
    setSupportEmail(settings.supportEmail || '');
    setCopyrightEmail(settings.copyrightEmail || '');
    setBusinessContactInfo(settings.businessContactInfo || '');
    setWebsiteUrl(settings.websiteUrl || '');
    setDefaultLanguage(settings.defaultLanguage || 'English');
    setSupportedLanguagesText((settings.supportedLanguages || ['English', 'Hindi', 'Tamil', 'Telugu', 'Malayalam']).join('\n'));
    setThemeAccent(settings.themeAccent || '#E50914');
    setMaxDL(String(settings.maxSimultaneousDownloads || 2));
    setRegistrationEnabled(settings.registrationEnabled !== false);
    setGoogleLoginEnabled(settings.googleLoginEnabled !== false);
    setEmailLoginEnabled(settings.emailLoginEnabled !== false);
    setMaintenanceMode(Boolean(settings.maintenanceMode));
    setMaintenanceMessage(settings.maintenanceMessage || 'We are performing scheduled upgrades. Please check back shortly.');
    setAllowAdminDuringMaintenance(settings.allowAdminDuringMaintenance !== false);
    setDomainsText((settings.approvedEmbedDomains || []).join('\n'));
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      const approvedEmbedDomains = Array.from(
        new Set(domainsText.split('\n').map((d) => d.trim().toLowerCase()).filter(Boolean))
      );
      const supportedLanguages = supportedLanguagesText.split('\n').map((l) => l.trim()).filter(Boolean);

      await saveExtendedPlatformSettings(
        {
          siteName: siteName.trim() || 'OTT HUB',
          tagline: tagline.trim(),
          description: description.trim(),
          announcement: announcement.trim(),
          logoUrl: logoUrl.trim(),
          faviconUrl: faviconUrl.trim(),
          contactEmail: contactEmail.trim(),
          supportEmail: supportEmail.trim(),
          copyrightEmail: copyrightEmail.trim(),
          businessContactInfo: businessContactInfo.trim(),
          websiteUrl: websiteUrl.trim(),
          defaultLanguage: defaultLanguage.trim() || 'English',
          supportedLanguages: supportedLanguages.slice(0, 30),
          themeAccent: themeAccent.trim() || '#E50914',
          registrationEnabled,
          googleLoginEnabled,
          emailLoginEnabled,
          maintenanceMode,
          maintenanceMessage: maintenanceMessage.trim(),
          allowAdminDuringMaintenance,
          approvedEmbedDomains,
          maxSimultaneousDownloads: Math.min(10, Math.max(1, Number(maxDL) || 2)),
        },
        user.uid
      );
      await logSuperAdminAction({
        adminUid: user.uid,
        adminEmail: user.email || '',
        actorRole: adminRole || 'SUPER_ADMIN',
        action: maintenanceMode ? 'Enabled Maintenance Mode' : 'Updated System Settings',
        targetType: 'settings',
        targetId: 'main',
        details: `${approvedEmbedDomains.length} domains · Maintenance: ${maintenanceMode ? 'ON' : 'OFF'}`,
      });
      onRefresh();
      showToast('System settings saved', 'Platform configuration updated live.', 'success');
    } catch (err) {
      showToast('Save failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-6 max-w-4xl">
      {/* Live System Status */}
      <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-5">
        <div className="flex items-center gap-2 mb-3">
          <Server className="h-4 w-4 text-[#8B5CF6]" />
          <h3 className="font-display text-sm font-semibold text-white">System Connection Status</h3>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {[
            { label: 'Firebase Project', value: FIREBASE_PROJECT_ID },
            { label: 'Firestore DB', value: FIRESTORE_DATABASE_ID.slice(0, 18) + '…' },
            { label: 'Authentication', value: 'Connected' },
            { label: 'Cloud Storage', value: 'Configured' },
          ].map((s) => (
            <div key={s.label} className="rounded-xl bg-[#171724] px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] text-[#707089]">{s.label}</p>
                <p className="text-white font-medium truncate">{s.value}</p>
              </div>
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            </div>
          ))}
        </div>
      </div>

      {/* General Settings */}
      <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-6 space-y-4">
        <h3 className="font-display text-base font-semibold text-white">Branding & General Settings</h3>
        <div className="grid sm:grid-cols-2 gap-4 text-xs">
          <div><label className="block text-[#A1A1B5] mb-1">Website Name</label><input value={siteName} onChange={(e) => setSiteName(e.target.value)} className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white" /></div>
          <div><label className="block text-[#A1A1B5] mb-1">Tagline</label><input value={tagline} onChange={(e) => setTagline(e.target.value)} className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white" /></div>
          <div><label className="block text-[#A1A1B5] mb-1">Logo HTTPS URL</label><input value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="https://..." className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white" /></div>
          <div><label className="block text-[#A1A1B5] mb-1">Favicon HTTPS URL</label><input value={faviconUrl} onChange={(e) => setFaviconUrl(e.target.value)} placeholder="https://..." className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white" /></div>
          <div><label className="block text-[#A1A1B5] mb-1">Contact Email</label><input value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} type="email" placeholder="support@..." className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white" /></div>
          <div><label className="block text-[#A1A1B5] mb-1">Max Simultaneous Downloads</label><input type="number" min="1" max="10" value={maxDL} onChange={(e) => setMaxDL(e.target.value)} className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white" /></div>
          <div><label className="block text-[#A1A1B5] mb-1">Default Language</label><input value={defaultLanguage} onChange={(e) => setDefaultLanguage(e.target.value)} className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white" /></div>
          <div><label className="block text-[#A1A1B5] mb-1">Theme Accent Hex</label><input value={themeAccent} onChange={(e) => setThemeAccent(e.target.value)} className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 font-mono text-white" /></div>
        </div>
        <div className="text-xs">
          <label className="block text-[#A1A1B5] mb-1">Global Announcement Banner (optional)</label>
          <input value={announcement} onChange={(e) => setAnnouncement(e.target.value)} placeholder="Leave empty to hide banner" className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white" />
        </div>
        <div className="grid sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block text-[#A1A1B5] mb-1">Supported Languages (one per line)</label>
            <textarea rows={4} value={supportedLanguagesText} onChange={(e) => setSupportedLanguagesText(e.target.value)} className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white" />
          </div>
          <div>
            <label className="block text-[#A1A1B5] mb-1">Approved Embed Domains (one HTTPS host per line)</label>
            <textarea rows={4} value={domainsText} onChange={(e) => setDomainsText(e.target.value)} className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 font-mono text-white" />
          </div>
        </div>
      </div>

      {/* Legal & Copyright Contact Info */}
      <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-6 space-y-4">
        <div>
          <h3 className="font-display text-base font-semibold text-white">Legal & Copyright Contact Details</h3>
          <p className="text-xs text-[#8D8DA6] mt-0.5">
            Displayed live on Privacy Policy, Terms & Conditions, and Copyright Policy pages. Leave empty if not configured.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block text-[#A1A1B5] mb-1">Website URL (HTTPS)</label>
            <input type="url" value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} placeholder="https://otthub.ai.studio" className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white" />
          </div>
          <div>
            <label className="block text-[#A1A1B5] mb-1">Official Support Email</label>
            <input type="email" value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} placeholder="Enter real support email" className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[#A1A1B5] mb-1">Official Copyright Contact Email</label>
            <input type="email" value={copyrightEmail} onChange={(e) => setCopyrightEmail(e.target.value)} placeholder="Enter real copyright email" className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[#A1A1B5] mb-1">Business / Grievance Details</label>
            <textarea rows={2} maxLength={600} value={businessContactInfo} onChange={(e) => setBusinessContactInfo(e.target.value)} placeholder="Optional legal entity, grievance officer, or postal address" className="w-full rounded-lg bg-[#171724] border border-white/10 px-3 py-2 text-white" />
          </div>
        </div>
      </div>

      {/* Authentication & Maintenance */}
      <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Wrench className="h-4 w-4 text-[#E50914]" />
          <h3 className="font-display text-base font-semibold text-white">Authentication & Maintenance Mode</h3>
        </div>
        <div className="flex flex-wrap gap-6 text-xs text-[#D4D4E4]">
          <label className="inline-flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={registrationEnabled} onChange={(e) => setRegistrationEnabled(e.target.checked)} className="accent-[#8B5CF6]" /> Registration Enabled</label>
          <label className="inline-flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={googleLoginEnabled} onChange={(e) => setGoogleLoginEnabled(e.target.checked)} className="accent-[#8B5CF6]" /> Google Login Enabled</label>
          <label className="inline-flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={emailLoginEnabled} onChange={(e) => setEmailLoginEnabled(e.target.checked)} className="accent-[#8B5CF6]" /> Email Login Enabled</label>
        </div>

        <div className="rounded-xl bg-[#171724] border border-white/[0.06] p-4 space-y-3 text-xs">
          <div className="flex flex-wrap gap-6">
            <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-[#FCA5A5]">
              <input type="checkbox" checked={maintenanceMode} onChange={(e) => setMaintenanceMode(e.target.checked)} className="accent-[#E50914]" />
              Enable Maintenance Mode
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer text-[#D4D4E4]">
              <input type="checkbox" checked={allowAdminDuringMaintenance} onChange={(e) => setAllowAdminDuringMaintenance(e.target.checked)} className="accent-[#8B5CF6]" />
              Allow Admin Access During Maintenance
            </label>
          </div>
          <textarea rows={2} value={maintenanceMessage} onChange={(e) => setMaintenanceMessage(e.target.value)} className="w-full rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-white" />
        </div>
      </div>

      <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-[#E50914] hover:bg-[#F4111D] px-6 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
        <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save System Settings'}
      </button>
    </form>
  );
}
