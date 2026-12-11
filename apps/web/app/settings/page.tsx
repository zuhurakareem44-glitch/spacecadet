'use client';

/**
 * Settings — categorized account settings wired end-to-end to the API,
 * rendered per account type (the server derives the type and the visible
 * categories; this page merely presents them):
 *
 *   Account        profile fields (name, locale, country, phone)
 *   Notifications  email/SMS/push toggles
 *   Privacy        badges, saved signals, org directory
 *   Listings       location precision + transaction defaults (seller-facing)
 *   Security       password change, session list + revoke, sign-out everywhere
 *   Organization   member organizations (owner/admin only — API-enforced)
 *   Platform       platform settings (staff with platform.admin only)
 *   Danger zone    delete account (password + email confirmation, blockers
 *                  explained by the API)
 *
 * Every control persists immediately (settings PATCH merges partials);
 * failures surface via toast + inline error and never fake success.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, type OrgParty } from '../../lib/api';
import { clearSession, getSessionUser, getToken, isOpsUser } from '../../lib/session';
import { Toaster, toast } from '../../components/Toast';
import { ErrorState, EmptyState } from '../../components/States';
import {
  IconAlert,
  IconBell,
  IconBuilding,
  IconCheck,
  IconGlobe,
  IconLock,
  IconMapPin,
  IconSettings,
  IconShield,
  IconUser,
} from '../../components/icons';

type SettingsData = Awaited<ReturnType<typeof api.mySettings>>;
type SessionRow = Awaited<ReturnType<typeof api.mySessions>>[number];

const ACCOUNT_TYPE_LABELS: Record<string, { en: string; sw: string }> = {
  individual: { en: 'Individual account', sw: 'Akaunti binafsi' },
  organization_member: { en: 'Organization member', sw: 'Mwanachama wa shirika' },
  organization_admin: { en: 'Organization admin', sw: 'Msimamizi wa shirika' },
  organization_owner: { en: 'Organization owner', sw: 'Mmilikaji wa shirika' },
  staff: { en: 'Platform staff', sw: 'Wafanyakazi wa jukwaa' },
};

function SectionCard({
  id,
  title,
  icon,
  children,
  danger = false,
}: {
  id: string;
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  danger?: boolean;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className={`sc-card scroll-mt-28 p-5 sm:p-6 ${danger ? '!border-sc-danger/40' : ''}`}
    >
      <h2 id={`${id}-heading`} className="flex items-center gap-2.5 font-display text-lg font-bold text-sc-neutral-900">
        <span
          className={`flex h-9 w-9 items-center justify-center border ${
            danger
              ? 'border-sc-danger/30 bg-sc-danger-soft text-sc-danger'
              : 'border-sc-neutral-200 bg-sc-brand-lime-50 text-sc-brand-forest'
          }`}
          aria-hidden="true"
        >
          {icon}
        </span>
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function ToggleRow({
  checked,
  onChange,
  label,
  hint,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  hint?: string;
  disabled?: boolean;
}) {
  return (
    <label className="flex min-h-12 cursor-pointer items-start gap-3 py-1">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-5 w-5 shrink-0 accent-sc-brand-emerald"
      />
      <span>
        <span className="block text-sm font-medium text-sc-neutral-900">{label}</span>
        {hint ? <span className="mt-0.5 block text-[13px] leading-relaxed text-sc-neutral-500">{hint}</span> : null}
      </span>
    </label>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const [token] = useState(() => getToken());
  const user = getSessionUser();
  const sw = false; // page copy is EN-first; locale toggle lives in the header

  // Hydration flag: false on the server snapshot, true after mount —
  // the canonical useSyncExternalStore pattern (no setState in effect).
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [data, setData] = useState<SettingsData | null>(null);
  const [parties, setParties] = useState<OrgParty[]>([]);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Profile form state
  const [displayName, setDisplayName] = useState('');
  const [preferredLocale, setPreferredLocale] = useState<'en' | 'sw'>('en');
  const [countryCode, setCountryCode] = useState('');
  const [phone, setPhone] = useState('');

  // Security state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // Organization settings state (per org id)
  const [orgSettings, setOrgSettings] = useState<Record<string, { enquiryAutoAssign: boolean; requirePublishApproval: boolean }>>({});

  // Platform settings state
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [featuredCategories, setFeaturedCategories] = useState('');

  // Danger zone state
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmEmail, setDeleteConfirmEmail] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!token) {
      router.replace('/login');
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const [settings, orgs, sess] = await Promise.all([
          api.mySettings(token),
          api.myOrganizations(token).catch(() => [] as OrgParty[]),
          api.mySessions(token).catch(() => [] as SessionRow[]),
        ]);
        if (cancelled) return;
        setData(settings);
        setParties(orgs);
        setSessions(sess);
        setDisplayName(settings.settings.displayName);
        setPreferredLocale(settings.settings.preferredLocale);
        setCountryCode(settings.settings.countryCode ?? '');
        setPhone(settings.settings.phoneE164 ?? '');
        if (settings.categories.includes('platform')) {
          const platform = await api.platformSettings(token).catch(() => null);
          if (!cancelled && platform) {
            setMaintenanceMode(platform.maintenanceMode);
            setAnnouncement(platform.announcement ?? '');
            setFeaturedCategories(platform.featuredCategories.join(', '));
          }
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load your settings');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, router]);

  const patch = useCallback(
    async (body: Parameters<typeof api.updateSettings>[1], successMessage: string) => {
      if (!token) return;
      setSaving(true);
      try {
        const updated = (await api.updateSettings(token, body)) as unknown as SettingsData['settings'];
        setData((prev) => (prev ? { ...prev, settings: updated } : prev));
        toast('success', successMessage);
      } catch (err) {
        toast('error', err instanceof Error ? err.message : 'Could not save settings');
      } finally {
        setSaving(false);
      }
    },
    [token],
  );

  async function signOutEverywhere() {
    if (!token) return;
    try {
      await api.revokeAllSessions(token);
    } catch {
      /* session is dead either way once we clear locally */
    }
    clearSession(); // broadcasts — header + bottom nav update instantly
    router.push('/');
    router.refresh();
  }

  async function changePassword(ev: React.FormEvent) {
    ev.preventDefault();
    if (!token) return;
    if (newPassword !== confirmNewPassword) {
      toast('error', 'New passwords do not match.');
      return;
    }
    if (newPassword.length < 8) {
      toast('error', 'New password must be at least 8 characters.');
      return;
    }
    try {
      await api.changePassword(token, currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      const sess = await api.mySessions(token).catch(() => [] as SessionRow[]);
      setSessions(sess);
      toast('success', 'Password changed. Your other sessions were signed out.');
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Could not change password');
    }
  }

  async function revokeOne(tokenId: string) {
    if (!token) return;
    try {
      await api.revokeSession(token, tokenId);
      setSessions((prev) => prev.filter((s) => s.tokenId !== tokenId));
      toast('success', 'Session signed out.');
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Could not revoke session');
    }
  }

  async function loadOrgSettings(orgId: string) {
    if (!token) return;
    try {
      const s = await api.organizationSettings(token, orgId);
      setOrgSettings((prev) => ({
        ...prev,
        [orgId]: { enquiryAutoAssign: s.enquiryAutoAssign, requirePublishApproval: s.requirePublishApproval },
      }));
    } catch {
      /* non-owner orgs simply have no editable settings */
    }
  }

  async function saveOrgSettings(orgId: string, patchBody: { enquiryAutoAssign?: boolean; requirePublishApproval?: boolean }) {
    if (!token) return;
    try {
      await api.updateOrganizationSettings(token, orgId, patchBody);
      setOrgSettings((prev) => ({ ...prev, [orgId]: { ...prev[orgId], ...patchBody } }));
      toast('success', 'Organization settings saved.');
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Could not save organization settings');
    }
  }

  async function savePlatform() {
    if (!token) return;
    try {
      await api.updatePlatformSettings(token, {
        maintenanceMode,
        announcement: announcement.trim() === '' ? null : announcement.trim(),
        featuredCategories: featuredCategories.split(',').map((c) => c.trim()).filter(Boolean),
      });
      toast('success', 'Platform settings saved.');
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Could not save platform settings');
    }
  }

  async function deleteAccount(ev: React.FormEvent) {
    ev.preventDefault();
    if (!token || !user) return;
    setDeleting(true);
    try {
      await api.deleteAccount(token, deletePassword, deleteConfirmEmail);
      clearSession(); // broadcasts — chrome goes signed-out immediately
      router.push('/');
      router.refresh();
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Could not delete account');
      setDeleting(false);
    }
  }

  // Before hydration the server HTML (empty state) must match the first
  // client render exactly — the signed-in chrome appears after mount.
  if (!hydrated) {
    return (
      <div className="mx-auto max-w-3xl space-y-8" aria-busy="true">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-sc-neutral-900">Settings</h1>
          <p className="mt-1.5 text-[15px] text-sc-neutral-600">Loading your account settings…</p>
        </div>
        <div className="sc-skeleton h-40 w-full" aria-hidden="true" />
        <div className="sc-skeleton h-40 w-full" aria-hidden="true" />
      </div>
    );
  }

  if (!token || !user) return null;

  const accountType = data?.accountType ?? 'individual';
  const categories = data?.categories ?? [];
  const settings = data?.settings;
  const typeLabel = ACCOUNT_TYPE_LABELS[accountType]?.en ?? accountType;
  const organizations = parties.filter((p) => p.kind === 'organization');
  const canManageOrgs = organizations.some((p) => p.role === 'owner' || p.role === 'admin');

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <Toaster />
      <div>
        <p className="flex items-center gap-2 text-sm font-semibold text-sc-brand-forest">
          <IconSettings size={16} aria-hidden="true" />
          {typeLabel}
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-sc-neutral-900">Settings</h1>
        <p className="mt-1.5 text-[15px] leading-relaxed text-sc-neutral-600">
          {user.displayName} · {user.email}
          {isOpsUser(user) ? ' · staff privileges applied where relevant' : ''}. Changes save immediately and
          apply to web and the Android app.
        </p>
      </div>

      {error ? <ErrorState title="Could not load settings" hint={error} /> : null}

      {loading ? (
        <div className="space-y-4" aria-busy="true" aria-label="Loading settings">
          <div className="sc-skeleton h-40 w-full" />
          <div className="sc-skeleton h-40 w-full" />
          <div className="sc-skeleton h-40 w-2/3" />
        </div>
      ) : !settings ? (
        <EmptyState title="No settings found" hint="Sign in again to load your account settings." actionLabel="Sign in" actionHref="/login" />
      ) : (
        <>
          {/* ── Account ─────────────────────────────────────────────────── */}
          <SectionCard id="account" title="Account" icon={<IconUser size={18} />}>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void patch(
                  {
                    displayName: displayName.trim() || undefined,
                    preferredLocale,
                    countryCode: countryCode.trim() || undefined,
                    phone: phone.trim(),
                  },
                  'Account details saved.',
                );
              }}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="displayName" className="sc-label">Display name</label>
                  <input id="displayName" className="sc-input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required maxLength={120} />
                </div>
                <div>
                  <label htmlFor="phone" className="sc-label">Phone (E.164 or local)</label>
                  <input id="phone" className="sc-input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+255 754 000 000" inputMode="tel" autoComplete="tel" />
                  <p className="sc-hint">Stored normalized (e.g. +255…). Leave blank to clear.</p>
                </div>
                <div>
                  <label htmlFor="locale" className="sc-label">Preferred language</label>
                  <select id="locale" className="sc-input" value={preferredLocale} onChange={(e) => setPreferredLocale(e.target.value as 'en' | 'sw')}>
                    <option value="en">English</option>
                    <option value="sw">Kiswahili</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="country" className="sc-label">Country (ISO code)</label>
                  <input id="country" className="sc-input" value={countryCode} onChange={(e) => setCountryCode(e.target.value.toUpperCase())} placeholder="TZ" maxLength={2} />
                </div>
              </div>
              <button type="submit" className="sc-btn-primary" disabled={saving}>
                {saving ? 'Saving…' : 'Save account details'}
              </button>
            </form>
          </SectionCard>

          {/* ── Notifications ───────────────────────────────────────────── */}
          <SectionCard id="notifications" title="Notifications" icon={<IconBell size={18} />}>
            <p className="text-sm leading-relaxed text-sc-neutral-600">
              Essential notices (booking confirmations, security alerts) are always sent. Everything else is your choice.
            </p>
            <div className="mt-3 divide-y divide-sc-neutral-100">
              <ToggleRow
                checked={settings.notifications.emailEnquiries}
                label="Email me about new enquiries"
                onChange={(v) => void patch({ notifications: { emailEnquiries: v } }, 'Notification preferences saved.')}
              />
              <ToggleRow
                checked={settings.notifications.emailBookingUpdates}
                label="Email booking updates"
                hint="Holds, confirmations and expiries for your bookings."
                onChange={(v) => void patch({ notifications: { emailBookingUpdates: v } }, 'Notification preferences saved.')}
              />
              <ToggleRow
                checked={settings.notifications.emailDealUpdates}
                label="Email deal updates"
                hint="Offers and negotiation steps on deals you take part in."
                onChange={(v) => void patch({ notifications: { emailDealUpdates: v } }, 'Notification preferences saved.')}
              />
              <ToggleRow
                checked={settings.notifications.emailMarketing}
                label="Product news and tips by email"
                onChange={(v) => void patch({ notifications: { emailMarketing: v } }, 'Notification preferences saved.')}
              />
              <ToggleRow
                checked={settings.notifications.smsAlerts}
                label="SMS alerts for urgent booking changes"
                hint="Requires a phone number in Account settings."
                onChange={(v) => void patch({ notifications: { smsAlerts: v } }, 'Notification preferences saved.')}
              />
              <ToggleRow
                checked={settings.notifications.pushEnabled}
                label="Push notifications in the Android app"
                onChange={(v) => void patch({ notifications: { pushEnabled: v } }, 'Notification preferences saved.')}
              />
            </div>
          </SectionCard>

          {/* ── Privacy ─────────────────────────────────────────────────── */}
          <SectionCard id="privacy" title="Privacy" icon={<IconShield size={18} />}>
            <div className="divide-y divide-sc-neutral-100">
              <ToggleRow
                checked={settings.privacy.showVerifiedBadges}
                label="Show my verification badges publicly"
                hint="Badges name exactly what was checked (identity, authority). Turning this off hides them on public surfaces."
                onChange={(v) => void patch({ privacy: { showVerifiedBadges: v } }, 'Privacy preferences saved.')}
              />
              <ToggleRow
                checked={settings.privacy.shareSavedSignals}
                label="Share anonymized “saved” signals"
                hint="Sellers only ever see counts, never who saved their listing."
                onChange={(v) => void patch({ privacy: { shareSavedSignals: v } }, 'Privacy preferences saved.')}
              />
              <ToggleRow
                checked={settings.privacy.publicOrgDirectory}
                label="List my organizations in the public directory"
                onChange={(v) => void patch({ privacy: { publicOrgDirectory: v } }, 'Privacy preferences saved.')}
              />
            </div>
          </SectionCard>

          {/* ── Listings defaults ───────────────────────────────────────── */}
          <SectionCard id="listings" title="Listing defaults" icon={<IconMapPin size={18} />}>
            <p className="text-sm leading-relaxed text-sc-neutral-600">
              Applied when you create a new listing. Existing listings keep their own settings.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="locPrecision" className="sc-label">Default location precision</label>
                <select
                  id="locPrecision"
                  className="sc-input"
                  value={settings.listings.defaultLocationPrecision}
                  onChange={(e) => void patch({ listings: { defaultLocationPrecision: e.target.value } }, 'Listing defaults saved.')}
                >
                  <option value="approximate">Approximate (recommended)</option>
                  <option value="exact">Exact pin</option>
                  <option value="hidden">Hidden — region only</option>
                </select>
                <p className="sc-hint">Approximate rounds coordinates to ~1km in public map views.</p>
              </div>
              <div>
                <label htmlFor="txMode" className="sc-label">Default transaction mode</label>
                <select
                  id="txMode"
                  className="sc-input"
                  value={settings.listings.defaultTransactionMode}
                  onChange={(e) => void patch({ listings: { defaultTransactionMode: e.target.value } }, 'Listing defaults saved.')}
                >
                  <option value="managed_booking">Book online (stays &amp; approved hires)</option>
                  <option value="enquiry_only">Enquiry only</option>
                  <option value="offer_and_deal">Make an offer</option>
                  <option value="external_transaction">Off-platform deal</option>
                </select>
              </div>
            </div>
            <div className="mt-3">
              <ToggleRow
                checked={settings.listings.autoPublishAfterReview}
                label="Publish automatically after review passes"
                hint="When off (default), approved listings wait for your tap in the seller dashboard."
                onChange={(v) => void patch({ listings: { autoPublishAfterReview: v } }, 'Listing defaults saved.')}
              />
            </div>
          </SectionCard>

          {/* ── Security ────────────────────────────────────────────────── */}
          <SectionCard id="security" title="Security" icon={<IconLock size={18} />}>
            <form onSubmit={(e) => void changePassword(e)} className="space-y-4">
              <h3 className="text-sm font-semibold text-sc-neutral-900">Change password</h3>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="curPw" className="sc-label">Current password</label>
                  <input id="curPw" type="password" required className="sc-input" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" />
                </div>
                <div>
                  <label htmlFor="newPw" className="sc-label">New password</label>
                  <input id="newPw" type="password" required minLength={8} className="sc-input" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" />
                </div>
                <div>
                  <label htmlFor="confirmPw" className="sc-label">Confirm new</label>
                  <input id="confirmPw" type="password" required className="sc-input" value={confirmNewPassword} onChange={(e) => setConfirmNewPassword(e.target.value)} autoComplete="new-password" />
                </div>
              </div>
              <p className="sc-hint">Changing your password signs out your other sessions.</p>
              <button type="submit" className="sc-btn-primary">Change password</button>
            </form>

            <div className="mt-8 border-t border-sc-neutral-200 pt-6">
              <h3 className="text-sm font-semibold text-sc-neutral-900">Active sessions</h3>
              {sessions.length === 0 ? (
                <p className="mt-2 text-sm text-sc-neutral-600">No sessions listed (the identity provider manages these in production).</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {sessions.map((s) => (
                    <li key={s.tokenId} className="flex flex-wrap items-center gap-3 border border-sc-neutral-200 px-4 py-3">
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-sc-neutral-900">
                          {s.current ? 'This device' : 'Another session'}
                          {s.current ? <span className="sc-badge sc-badge-success ml-2">current</span> : null}
                        </span>
                        <span className="mt-0.5 block text-xs text-sc-neutral-500">
                          Signed in {new Date(s.issuedAt).toLocaleString()} · expires {new Date(s.expiresAt).toLocaleDateString()}
                        </span>
                      </span>
                      {!s.current ? (
                        <button type="button" className="sc-btn-ghost !min-h-11 !px-4 text-sm" onClick={() => void revokeOne(s.tokenId)}>
                          Sign out
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
              <button type="button" className="sc-btn-danger mt-4" onClick={() => void signOutEverywhere()}>
                Sign out everywhere
              </button>
            </div>
          </SectionCard>

          {/* ── Organization (owner/admin only — API-enforced) ──────────── */}
          {categories.includes('organization') ? (
            <SectionCard id="organization" title="Organizations" icon={<IconBuilding size={18} />}>
              {organizations.length === 0 ? (
                <p className="text-sm leading-relaxed text-sc-neutral-600">
                  You are not a member of any organization yet. Create one from the{' '}
                  <Link href="/seller" className="font-semibold text-sc-brand-forest underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-sc-brand-emerald">
                    seller dashboard
                  </Link>{' '}
                  to manage business assets.
                </p>
              ) : (
                <div className="space-y-5">
                  {organizations.map((org) => {
                    const editable = org.role === 'owner' || org.role === 'admin';
                    const current = orgSettings[org.id];
                    return (
                      <div key={org.id} className="border border-sc-neutral-200 p-4">
                        <p className="flex flex-wrap items-center gap-2 font-semibold text-sc-neutral-900">
                          {org.displayName}
                          <span className="sc-badge sc-badge-status capitalize">{org.role}</span>
                          {!editable ? (
                            <span className="text-xs font-normal text-sc-neutral-500">settings are owner/admin only</span>
                          ) : null}
                        </p>
                        {editable ? (
                          current ? (
                            <div className="mt-3 divide-y divide-sc-neutral-100">
                              <ToggleRow
                                checked={current.requirePublishApproval}
                                label="Require approval before publishing"
                                hint="Listings in this organization need an approver's publish action."
                                onChange={(v) => void saveOrgSettings(org.id, { requirePublishApproval: v })}
                              />
                              <ToggleRow
                                checked={current.enquiryAutoAssign}
                                label="Auto-assign new enquiries to the team"
                                onChange={(v) => void saveOrgSettings(org.id, { enquiryAutoAssign: v })}
                              />
                            </div>
                          ) : (
                            <button type="button" className="sc-btn-ghost mt-3 !min-h-11 !px-4 text-sm" onClick={() => void loadOrgSettings(org.id)}>
                              Load organization settings
                            </button>
                          )
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
              {!canManageOrgs && organizations.length > 0 ? (
                <p className="sc-hint mt-3">You can view your memberships above; only owners and admins can change organization settings.</p>
              ) : null}
            </SectionCard>
          ) : null}

          {/* ── Platform (platform.admin only — API-enforced) ───────────── */}
          {categories.includes('platform') ? (
            <SectionCard id="platform" title="Platform" icon={<IconGlobe size={18} />}>
              <div className="space-y-4">
                <ToggleRow
                  checked={maintenanceMode}
                  label="Maintenance mode"
                  hint="When on, the marketplace shows a maintenance notice. Bookings already placed are unaffected."
                  onChange={(v) => {
                    setMaintenanceMode(v);
                    void (async () => {
                      try {
                        await api.updatePlatformSettings(token, { maintenanceMode: v });
                        toast('success', 'Platform settings saved.');
                      } catch (err) {
                        setMaintenanceMode(!v);
                        toast('error', err instanceof Error ? err.message : 'Could not save');
                      }
                    })();
                  }}
                />
                <div>
                  <label htmlFor="announcement" className="sc-label">Announcement banner text</label>
                  <input id="announcement" className="sc-input" value={announcement} onChange={(e) => setAnnouncement(e.target.value)} placeholder="e.g. Scheduled maintenance Sunday 02:00 EAT" maxLength={500} />
                </div>
                <div>
                  <label htmlFor="featured" className="sc-label">Featured categories (comma-separated slugs)</label>
                  <input id="featured" className="sc-input" value={featuredCategories} onChange={(e) => setFeaturedCategories(e.target.value)} placeholder="stays, land" />
                </div>
                <button type="button" className="sc-btn-primary" onClick={() => void savePlatform()}>
                  Save platform settings
                </button>
              </div>
            </SectionCard>
          ) : null}

          {/* ── Danger zone ─────────────────────────────────────────────── */}
          <SectionCard id="danger" title="Danger zone" icon={<IconAlert size={18} />} danger>
            <p className="text-sm leading-relaxed text-sc-neutral-700">
              Deleting your account removes your profile, ends every session, and anonymizes your
              memberships. Bookings, enquiries and deals connected to your parties must be resolved
              first — the server will tell you exactly what is blocking deletion. This cannot be undone,
              and the email cannot be re-registered afterwards.
            </p>
            <form
              onSubmit={(e) => void deleteAccount(e)}
              className="mt-4 grid gap-4 sm:grid-cols-2"
            >
              <div>
                <label htmlFor="delPw" className="sc-label">Your password</label>
                <input id="delPw" type="password" required className="sc-input" value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} autoComplete="current-password" />
              </div>
              <div>
                <label htmlFor="delEmail" className="sc-label">Type your email to confirm</label>
                <input id="delEmail" type="email" required className="sc-input" value={deleteConfirmEmail} onChange={(e) => setDeleteConfirmEmail(e.target.value)} placeholder={user.email} autoComplete="email" />
              </div>
              <div className="sm:col-span-2">
                <button type="submit" className="sc-btn-danger" disabled={deleting}>
                  {deleting ? 'Deleting…' : 'Delete my account permanently'}
                </button>
              </div>
            </form>
          </SectionCard>

          <p className="flex items-center gap-2 text-sm text-sc-neutral-500">
            <IconCheck size={15} className="text-sc-success" aria-hidden="true" />
            Signed in as {user.email}.{' '}
            <Link href="/space" className="font-semibold text-sc-brand-forest underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-sc-brand-emerald">
              Back to My SpaceCadet
            </Link>
          </p>
          {sw ? null : null}
        </>
      )}
    </div>
  );
}
