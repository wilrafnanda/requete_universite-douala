import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  Bell,
  ClipboardCheck,
  FilePlus2,
  FolderKanban,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  RotateCcw,
  Settings,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { getRoleDisplayLabel } from '../../shared/domain/index.ts';
import { apiClient } from '../api/index.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import {
  AvatarInitials,
  BrandMark,
  FieldError,
  FormInput,
  Modal,
  PrimaryButton,
  SecondaryButton,
} from './UiPrimitives.tsx';

interface NavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
  badge?: number;
}

export function AppShell({ children, breadcrumb }: { children: ReactNode; breadcrumb?: string }) {
  const { user, logout, canDo, dataMode } = useAuth();
  const { notify } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [pendingTransfers, setPendingTransfers] = useState(0);
  const [pwOpen, setPwOpen] = useState(false);
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confPw, setConfPw] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSaving, setPwSaving] = useState(false);

  const pollAlerts = useCallback(async () => {
    if (!user) return;
    try {
      const stats = await apiClient.getStatsOverview();
      setUnreadNotifs(stats.unreadNotifications);
      setPendingTransfers(stats.pendingTransfersIncoming);
    } catch {
      // Ignore transient poll errors
    }
  }, [user]);

  useEffect(() => {
    pollAlerts();
    // 20-second polling structured for easy swap to Server-Sent Events (SSE) later
    const id = window.setInterval(pollAlerts, 20000);
    return () => window.clearInterval(id);
  }, [pollAlerts, location.pathname]);

  if (!user) return <>{children}</>;

  const navItems: NavItem[] = [];
  navItems.push({ label: 'Tableau de bord', to: '/', icon: LayoutDashboard });

  if (user.kind === 'STUDENT') {
    navItems.push({ label: 'Nouvelle requête', to: '/requests/new', icon: FilePlus2 });
    navItems.push({ label: 'Mes requêtes', to: '/requests', icon: FolderKanban });
  } else if (user.kind === 'TEACHER') {
    navItems.push({ label: 'Vérifications', to: '/verifications', icon: ClipboardCheck });
    navItems.push({ label: 'Requêtes R3', to: '/requests', icon: FolderKanban });
    navItems.push({ label: 'Transferts', to: '/transfers', icon: ArrowLeftRight, badge: pendingTransfers });
    navItems.push({ label: 'Messagerie', to: '/messages', icon: MessageSquare });
  } else {
    navItems.push({ label: 'File du service', to: '/requests', icon: FolderKanban });
    navItems.push({ label: 'Transferts', to: '/transfers', icon: ArrowLeftRight, badge: pendingTransfers });
    if (user.entityKind === 'DEPARTMENT') {
      navItems.push({ label: 'Vérifications', to: '/verifications', icon: ClipboardCheck });
    }
    navItems.push({ label: 'Messagerie', to: '/messages', icon: MessageSquare });
  }

  navItems.push({ label: 'Notifications', to: '/notifications', icon: Bell, badge: unreadNotifs });

  const adminItems: NavItem[] = [];
  if (canDo('SUBCONTRACTOR_MANAGE')) {
    adminItems.push({ label: 'Sous-traitants', to: '/admin/subcontractors', icon: Users });
  }
  if (canDo('TEACHER_MANAGE')) {
    adminItems.push({ label: 'Enseignants', to: '/admin/teachers', icon: Users });
  }
  if (canDo('ROUTING_CONFIG_MANAGE')) {
    adminItems.push({ label: 'Routage & options', to: '/admin/routing', icon: Settings });
  }
  if (canDo('REGISTRY_IMPORT')) {
    adminItems.push({ label: 'Registre étudiants', to: '/admin/registry', icon: Upload });
  }

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwSaving(true);
    try {
      await apiClient.changePassword(curPw, newPw, confPw);
      notify('Mot de passe mis à jour.', 'success');
      setPwOpen(false);
      setCurPw('');
      setNewPw('');
      setConfPw('');
    } catch (err) {
      setPwError((err as Error).message);
    } finally {
      setPwSaving(false);
    }
  };

  const handleResetDemo = () => {
    apiClient.resetDemoData?.();
    notify('Données de démonstration réinitialisées.', 'info');
    window.location.hash = '#/';
    window.location.reload();
  };

  const isActive = (to: string) =>
    to === '/'
      ? location.pathname === '/'
      : to === '/requests'
        ? location.pathname === '/requests' ||
          (location.pathname.startsWith('/requests/') && location.pathname !== '/requests/new')
        : location.pathname.startsWith(to);

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0B1220] text-white border-r border-white/[0.06]">
      <div className="flex items-center justify-between h-[60px] px-5 border-b border-white/[0.08]">
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="inline-flex items-center gap-2.5 font-display text-[15px] font-semibold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          <BrandMark light size={24} />
          <span>UnivRequêtes</span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden text-slate-400 hover:text-white p-1"
          aria-label="Fermer le menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-5 px-3 space-y-6" aria-label="Navigation principale">
        <div className="space-y-0.5">
          <p className="px-3 pb-2 text-[11px] font-medium text-slate-400">Espace de travail</p>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-md text-[13.5px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white/[0.1] text-white'
                    : 'text-slate-300/90 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? 'text-[#60A5FA]' : 'text-slate-400'}`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="font-mono text-[11px] font-semibold tabular-nums text-[#93C5FD]">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </div>

        {adminItems.length > 0 && (
          <div className="pt-5 border-t border-white/[0.08] space-y-0.5">
            <p className="px-3 pb-2 text-[11px] font-medium text-slate-400">Administration</p>
            {adminItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-md text-[13.5px] font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white/[0.1] text-white'
                      : 'text-slate-300/90 hover:bg-white/[0.05] hover:text-white'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? 'text-[#60A5FA]' : 'text-slate-400'}`}
                  />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        )}
      </nav>

      <div className="p-4 border-t border-white/[0.08] bg-white/[0.02] space-y-3">
        <div className="flex items-center gap-3 min-w-0">
          <AvatarInitials name={user.displayName} tone="dark" size="md" />
          <div className="min-w-0">
            <p className="text-sm font-medium text-white truncate leading-tight">
              {user.displayName}
            </p>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">
              {getRoleDisplayLabel(user)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 pt-1 border-t border-white/[0.06]">
          <button
            type="button"
            onClick={() => setPwOpen(true)}
            className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300 hover:text-white whitespace-nowrap cursor-pointer pt-1"
          >
            <KeyRound className="w-3.5 h-3.5 text-slate-400" />
            Mot de passe
          </button>
          <span className="text-slate-600 pt-1" aria-hidden="true">·</span>
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300 hover:text-white whitespace-nowrap cursor-pointer pt-1"
          >
            <LogOut className="w-3.5 h-3.5 text-slate-400" />
            Déconnexion
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F6F9]">
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full shadow-2xl">{sidebarContent}</div>
          <div
            className="flex-1 bg-[#0B1220]/50 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-[60px] bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 text-[#475569] hover:text-[#0F172A]"
              aria-label="Ouvrir le menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-[13px] text-[#64748B] truncate flex items-center">
              <span className="font-medium text-[#0F172A]">
                {user.entityName ?? 'Portail étudiant'}
              </span>
              {breadcrumb && (
                <>
                  <span className="mx-2.5 text-[#CBD5E1]">/</span>
                  <span className="truncate">{breadcrumb}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            {dataMode === 'mock' && apiClient.resetDemoData && (
              <button
                type="button"
                onClick={handleResetDemo}
                className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#0F172A] transition-colors whitespace-nowrap cursor-pointer"
                title="Réinitialiser les données de démonstration"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Réinitialiser
              </button>
            )}
            <Link
              to="/notifications"
              className="inline-flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] transition-colors whitespace-nowrap shrink-0"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4 text-[#475569]" />
              {unreadNotifs > 0 && (
                <span className="font-mono text-xs font-semibold tabular-nums text-[#1D4ED8]">
                  {unreadNotifs}
                </span>
              )}
            </Link>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-7 lg:py-9">
          {children}
        </main>
      </div>

      <Modal
        open={pwOpen}
        title="Changer mon mot de passe"
        description="Choisissez un nouveau mot de passe d’au moins 8 caractères."
        onClose={() => setPwOpen(false)}
      >
        <form onSubmit={handlePasswordChange} className="space-y-4">
          <div>
            <label htmlFor="cur-pw" className="block text-sm font-medium text-[#0F172A] mb-1.5">
              Mot de passe actuel
            </label>
            <FormInput
              id="cur-pw"
              type="password"
              value={curPw}
              onChange={(e) => setCurPw(e.target.value)}
              required
            />
          </div>
          <div>
            <label htmlFor="new-pw" className="block text-sm font-medium text-[#0F172A] mb-1.5">
              Nouveau mot de passe
            </label>
            <FormInput
              id="new-pw"
              type="password"
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              minLength={8}
              required
            />
          </div>
          <div>
            <label htmlFor="conf-pw" className="block text-sm font-medium text-[#0F172A] mb-1.5">
              Confirmer le mot de passe
            </label>
            <FormInput
              id="conf-pw"
              type="password"
              value={confPw}
              onChange={(e) => setConfPw(e.target.value)}
              minLength={8}
              required
            />
          </div>
          <FieldError message={pwError} />
          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton type="button" onClick={() => setPwOpen(false)}>
              Annuler
            </SecondaryButton>
            <PrimaryButton type="submit" disabled={pwSaving}>
              {pwSaving ? 'Enregistrement…' : 'Mettre à jour'}
            </PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
