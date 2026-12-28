import { useCallback, useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import type { UserDTO } from '../../shared/domain/index.ts';
import { apiClient } from '../api/index.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { AppShell } from '../components/AppShell.tsx';
import {
  AvatarInitials,
  EmptyState,
  FieldError,
  FormInput,
  Modal,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  TableSkeleton,
} from '../components/UiPrimitives.tsx';

export function StaffManagementPage({ mode }: { mode: 'subcontractors' | 'teachers' }) {
  const { user, canDo } = useAuth();
  const { notify } = useToast();
  const [accounts, setAccounts] = useState<UserDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [jobTitle, setJobTitle] = useState(mode === 'teachers' ? 'Enseignant' : '');
  const [formError, setFormError] = useState<string | null>(null);

  const [resetTarget, setResetTarget] = useState<UserDTO | null>(null);
  const [resetPw, setResetPw] = useState('');

  const allowed = mode === 'teachers' ? canDo('TEACHER_MANAGE') : canDo('SUBCONTRACTOR_MANAGE');

  const load = useCallback(async () => {
    if (!user?.entityId || !allowed) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const list =
        mode === 'teachers'
          ? await apiClient.listTeachers(user.entityId)
          : await apiClient.listSubcontractors(user.entityId);
      setAccounts(list);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [user?.entityId, mode, allowed, notify]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.entityId) return;
    setFormError(null);
    try {
      const payload = { displayName, login, password, jobTitle: mode === 'teachers' ? 'Enseignant' : jobTitle };
      if (mode === 'teachers') {
        await apiClient.createTeacher(user.entityId, payload);
      } else {
        await apiClient.createSubcontractor(user.entityId, payload);
      }
      notify('Compte créé avec succès.', 'success');
      setCreateOpen(false);
      setDisplayName('');
      setLogin('');
      setPassword('');
      await load();
    } catch (err) {
      setFormError((err as Error).message);
    }
  };

  const toggleActive = async (target: UserDTO) => {
    try {
      await apiClient.patchUser(target.id, { isActive: !target.isActive });
      notify(target.isActive ? 'Compte désactivé.' : 'Compte réactivé.', 'success');
      await load();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    try {
      await apiClient.patchUser(resetTarget.id, { resetPassword: resetPw });
      notify(`Mot de passe réinitialisé pour ${resetTarget.displayName}.`, 'success');
      setResetTarget(null);
      setResetPw('');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const title = mode === 'teachers' ? 'Gestion des enseignants' : 'Gestion des sous-traitants';
  const desc =
    mode === 'teachers'
      ? `Comptes enseignants rattachés à ${user?.entityName ?? 'votre département'}.`
      : `Agents habilités à traiter les requêtes de ${user?.entityName ?? 'votre service'} sans pouvoir créer de comptes.`;

  if (!allowed) {
    return (
      <AppShell breadcrumb={title}>
        <EmptyState
          title="Accès refusé"
          description="Seul l’administrateur habilité peut gérer ces comptes."
        />
      </AppShell>
    );
  }

  return (
    <AppShell breadcrumb={title}>
      <PageHeader
        kicker={user?.entityName ?? 'Administration'}
        title={title}
        description={desc}
        action={
          <PrimaryButton onClick={() => setCreateOpen(true)}>
            <UserPlus className="w-4 h-4" />
            {mode === 'teachers' ? 'Ajouter un enseignant' : 'Ajouter un agent'}
          </PrimaryButton>
        }
      />

      {loading ? (
        <TableSkeleton rows={4} />
      ) : accounts.length === 0 ? (
        <EmptyState
          title="Aucun compte"
          description="Créez votre premier compte pour déléguer le traitement ou les vérifications."
          action={<PrimaryButton onClick={() => setCreateOpen(true)}>Créer un compte</PrimaryButton>}
        />
      ) : (
        <div className="surface-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-medium text-[#64748B]">
                <tr>
                  <th className="text-left px-6 py-3">Nom</th>
                  <th className="text-left px-4 py-3">Identifiant</th>
                  <th className="text-left px-4 py-3">Fonction</th>
                  <th className="text-left px-4 py-3">Statut</th>
                  <th className="text-right px-6 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6]">
                {accounts.map((acc) => (
                  <tr key={acc.id} className="hover:bg-[#F8FAFC]/80 transition-colors">
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-3">
                        <AvatarInitials
                          name={acc.displayName}
                          tone={mode === 'teachers' ? 'blue' : 'slate'}
                          size="sm"
                        />
                        <span className="font-medium text-[#0F172A]">{acc.displayName}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-[#475569]">{acc.login}</td>
                    <td className="px-4 py-3.5 text-xs text-[#475569]">{acc.jobTitle ?? '—'}</td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`text-xs font-semibold ${
                          acc.isActive ? 'text-[#15803D]' : 'text-[#64748B]'
                        }`}
                      >
                        {acc.isActive ? 'Actif' : 'Désactivé'}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 text-right space-x-4 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setResetTarget(acc)}
                        className="text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer"
                      >
                        Réinitialiser mot de passe
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleActive(acc)}
                        className="text-xs font-medium text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                      >
                        {acc.isActive ? 'Désactiver' : 'Réactiver'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={createOpen}
        title={mode === 'teachers' ? 'Nouvel enseignant' : 'Nouvel agent sous-traitant'}
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1">Nom complet</label>
            <FormInput value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1">Identifiant de connexion</label>
            <FormInput
              value={login}
              onChange={(e) => setLogin(e.target.value)}
              placeholder="ex. prenom.nom"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1">Mot de passe initial</label>
            <FormInput
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              required
            />
          </div>
          {mode === 'subcontractors' && (
            <div>
              <label className="block text-sm font-medium text-[#0F172A] mb-1">Fonction</label>
              <FormInput
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="ex. Gestionnaire scolarité"
              />
            </div>
          )}
          <FieldError message={formError} />
          <div className="flex justify-end gap-2">
            <SecondaryButton type="button" onClick={() => setCreateOpen(false)}>
              Annuler
            </SecondaryButton>
            <PrimaryButton type="submit">Créer le compte</PrimaryButton>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(resetTarget)}
        title="Réinitialiser le mot de passe"
        description={resetTarget ? `Nouveau mot de passe pour ${resetTarget.displayName}.` : undefined}
        onClose={() => setResetTarget(null)}
      >
        <form onSubmit={handleResetPassword} className="space-y-4">
          <FormInput
            type="password"
            value={resetPw}
            onChange={(e) => setResetPw(e.target.value)}
            minLength={8}
            placeholder="Minimum 8 caractères"
            required
          />
          <div className="flex justify-end gap-2">
            <SecondaryButton type="button" onClick={() => setResetTarget(null)}>
              Annuler
            </SecondaryButton>
            <PrimaryButton type="submit">Confirmer</PrimaryButton>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
