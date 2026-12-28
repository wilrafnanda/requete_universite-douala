import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { getRoleDisplayLabel, type UserDTO } from '../../shared/domain/index.ts';
import { apiClient } from '../api/index.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import {
  AvatarInitials,
  BrandMark,
  FieldError,
  FormInput,
  PrimaryButton,
} from '../components/UiPrimitives.tsx';

export function LoginPage() {
  const { login, demoLogin, activateStudent, dataMode } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'login' | 'activate'>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  const [matricule, setMatricule] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<UserDTO[]>([]);
  const [demoOpen, setDemoOpen] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    if (dataMode === 'mock' && apiClient.listDemoAccounts) {
      apiClient.listDemoAccounts().then(setDemoAccounts).catch(() => {});
    }
  }, [dataMode]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(identifier, password);
      notify('Connexion réussie.', 'success');
      navigate('/');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await activateStudent(matricule, newPassword, confirmPassword);
      notify('Compte étudiant activé avec succès.', 'success');
      navigate('/');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoPick = async (userId: string) => {
    setError(null);
    try {
      await demoLogin(userId);
      navigate('/');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col lg:flex-row">
      {/* Left architectural institutional panel */}
      <div className="relative lg:w-[46%] min-h-[320px] lg:min-h-screen overflow-hidden bg-[#0B1220] text-white flex flex-col justify-between">
        {!imgFailed && (
          <img
            src="/src/assets/images/university_atrium_architecture_1798477125100.jpg"
            alt="Atrium contemporain d’une bibliothèque universitaire française"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#0B1220]/95 via-[#0B1220]/70 to-[#0B1220]/50"
          aria-hidden="true"
        />

        <div className="relative z-10 p-8 lg:p-14 flex items-center gap-2.5">
          <BrandMark light size={26} />
          <span className="font-display text-lg font-semibold tracking-tight text-white">
            UnivRequêtes
          </span>
        </div>

        <div className="relative z-10 px-8 pb-10 lg:px-14 lg:pb-14">
          <h1 className="font-display text-3xl lg:text-[40px] font-semibold tracking-[-0.025em] leading-[1.12] text-balance max-w-lg text-white">
            Guichet unique des requêtes académiques.
          </h1>
          <p className="mt-4 text-sm lg:text-[15px] text-slate-200/90 leading-relaxed max-w-md">
            Soumission guidée pour les étudiants, routage automatique vers le service compétent,
            vérification enseignante et traçabilité complète de chaque décision.
          </p>

          <div className="mt-10 pt-7 border-t border-white/15 grid grid-cols-3 gap-6 max-w-md">
            <div>
              <p className="font-mono text-2xl font-semibold tabular-nums text-white">R1–R6</p>
              <p className="mt-1 text-xs text-slate-300">Types de requêtes</p>
            </div>
            <div className="border-l border-white/15 pl-6">
              <p className="font-mono text-2xl font-semibold tabular-nums text-white">6</p>
              <p className="mt-1 text-xs text-slate-300">Services reliés</p>
            </div>
            <div className="border-l border-white/15 pl-6">
              <p className="font-mono text-2xl font-semibold tabular-nums text-white">100%</p>
              <p className="mt-1 text-xs text-slate-300">Audit interne</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right authentication & demo access column */}
      <div className="flex-1 px-6 py-10 lg:px-16 lg:py-14 flex items-center justify-center">
        <div className="w-full max-w-[440px] space-y-8">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#0F172A] tracking-[-0.02em]">
              {tab === 'login' ? 'Accéder à votre espace' : 'Activer un compte étudiant'}
            </h2>
            <p className="mt-1 text-sm text-[#64748B]">
              {tab === 'login'
                ? 'Connectez-vous avec votre matricule ou identifiant de service.'
                : 'Vérifiez votre matricule dans le registre et définissez votre mot de passe.'}
            </p>
          </div>

          <div className="surface-card overflow-hidden">
            {/* Editorial underline tabs */}
            <div className="flex border-b border-[#E2E8F0] px-6" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'login'}
                onClick={() => {
                  setTab('login');
                  setError(null);
                }}
                className={`py-3.5 pr-6 text-sm font-medium border-b-2 -mb-px transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'login'
                    ? 'border-[#1D4ED8] text-[#0F172A]'
                    : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                Connexion
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'activate'}
                onClick={() => {
                  setTab('activate');
                  setError(null);
                }}
                className={`py-3.5 px-4 text-sm font-medium border-b-2 -mb-px transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'activate'
                    ? 'border-[#1D4ED8] text-[#0F172A]'
                    : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                Première activation
              </button>
            </div>

            <div className="p-6 sm:p-7">
              {tab === 'login' ? (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <label htmlFor="login-id" className="block text-sm font-medium text-[#0F172A] mb-1.5">
                      Identifiant ou matricule
                    </label>
                    <FormInput
                      id="login-id"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="ex. 2025info001 ou admin.info"
                      autoComplete="username"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="login-pw" className="block text-sm font-medium text-[#0F172A] mb-1.5">
                      Mot de passe
                    </label>
                    <FormInput
                      id="login-pw"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      required
                    />
                  </div>
                  <FieldError message={error} />
                  <PrimaryButton type="submit" disabled={submitting} className="w-full py-2.5 mt-1">
                    {submitting ? 'Connexion…' : 'Se connecter'}
                  </PrimaryButton>
                </form>
              ) : (
                <form onSubmit={handleActivate} className="space-y-4">
                  {dataMode === 'mock' && (
                    <p className="text-xs text-[#475569] leading-relaxed bg-[#F8FAFC] border border-[#E2E8F0] rounded-md px-3.5 py-2.5">
                      Matricules disponibles pour l’essai :{' '}
                      <span className="font-mono font-medium text-[#0F172A]">2025INFO005</span>,{' '}
                      <span className="font-mono font-medium text-[#0F172A]">2025MATH004</span>,{' '}
                      <span className="font-mono font-medium text-[#0F172A]">2025PHYS004</span>.
                    </p>
                  )}
                  <div>
                    <label htmlFor="act-mat" className="block text-sm font-medium text-[#0F172A] mb-1.5">
                      Matricule étudiant
                    </label>
                    <FormInput
                      id="act-mat"
                      value={matricule}
                      onChange={(e) => setMatricule(e.target.value)}
                      placeholder="ex. 2025INFO005"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="act-pw" className="block text-sm font-medium text-[#0F172A] mb-1.5">
                      Nouveau mot de passe
                    </label>
                    <FormInput
                      id="act-pw"
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      minLength={8}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="act-conf" className="block text-sm font-medium text-[#0F172A] mb-1.5">
                      Confirmer le mot de passe
                    </label>
                    <FormInput
                      id="act-conf"
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      minLength={8}
                      required
                    />
                  </div>
                  <FieldError message={error} />
                  <PrimaryButton type="submit" disabled={submitting} className="w-full py-2.5 mt-1">
                    {submitting ? 'Activation…' : 'Activer et accéder'}
                  </PrimaryButton>
                </form>
              )}
            </div>
          </div>

          {dataMode === 'mock' && demoAccounts.length > 0 && (
            <div className="surface-card overflow-hidden">
              <button
                type="button"
                aria-expanded={demoOpen}
                aria-controls="demo-accounts-panel"
                onClick={() => setDemoOpen((prev) => !prev)}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-[13px] font-medium text-[#0F172A]">
                    Comptes de démonstration
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-[#64748B]">
                    {demoAccounts.length}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-[#64748B]">
                    {demoOpen ? 'Masquer' : 'Afficher'}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#64748B] transition-transform duration-150 ${
                      demoOpen ? 'rotate-180 text-[#1D4ED8]' : ''
                    }`}
                  />
                </div>
              </button>

              {demoOpen && (
                <div
                  id="demo-accounts-panel"
                  className="border-t border-[#E2E8F0] divide-y divide-[#EEF2F6]"
                >
                  {demoAccounts.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => handleDemoPick(acc.id)}
                      className="group w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <AvatarInitials name={acc.displayName} size="sm" />
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium text-[#0F172A] truncate leading-tight">
                            {acc.displayName}
                          </p>
                          <p className="text-[11px] text-[#64748B] truncate mt-0.5">
                            {getRoleDisplayLabel(acc)}
                            {acc.entityName ? ` · ${acc.entityName}` : ''}
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-[#CBD5E1] group-hover:text-[#1D4ED8] group-hover:translate-x-0.5 transition-all shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
