import { useCallback, useEffect, useState } from 'react';
import type { EntityDTO, RequestTypeDTO } from '../../shared/domain/index.ts';
import { apiClient } from '../api/index.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { AppShell } from '../components/AppShell.tsx';
import {
  EmptyState,
  FormSelect,
  PageHeader,
  TableSkeleton,
} from '../components/UiPrimitives.tsx';

export function RoutingConfigPage() {
  const { settings, canDo, refreshSettings } = useAuth();
  const { notify } = useToast();
  const [types, setTypes] = useState<RequestTypeDTO[]>([]);
  const [entities, setEntities] = useState<EntityDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const allowed = canDo('ROUTING_CONFIG_MANAGE');

  const load = useCallback(async () => {
    if (!allowed) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [tList, eList] = await Promise.all([
        apiClient.listRequestTypes(),
        apiClient.listEntities(),
      ]);
      setTypes(tList);
      setEntities(eList);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [allowed, notify]);

  useEffect(() => {
    load();
  }, [load]);

  const updateType = async (
    id: string,
    patch: Partial<Pick<RequestTypeDTO, 'targetKind' | 'targetEntityId' | 'requiresValidation' | 'isActive'>>,
  ) => {
    try {
      await apiClient.updateRequestType(id, patch);
      notify('Configuration mise à jour (effet immédiat sur les nouvelles requêtes).', 'success');
      await load();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const toggleFlag = async (key: 'ENABLE_STUDENT_COMPLEMENT' | 'ENABLE_REJECTION', value: boolean) => {
    try {
      await apiClient.updateSettings({ [key]: value });
      await refreshSettings();
      notify('Option de workflow mise à jour.', 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  if (!allowed) {
    return (
      <AppShell breadcrumb="Routage & options">
        <EmptyState
          title="Accès réservé"
          description="Seul l’administrateur de l’Administration peut modifier le routage et les options."
        />
      </AppShell>
    );
  }

  return (
    <AppShell breadcrumb="Routage & options">
      <PageHeader
        kicker="Administration"
        title="Routage & options de workflow"
        description="Modifiez à chaud les services destinataires, la validation obligatoire et les fonctionnalités optionnelles."
      />

      {loading ? (
        <TableSkeleton rows={6} />
      ) : (
        <div className="space-y-6">
          {/* Feature Flags */}
          <section className="surface-card divide-y divide-[#EEF2F6]">
            <div className="px-6 py-4 bg-[#F8FAFC]/50 border-b border-[#E2E8F0]">
              <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
                Options de cycle de vie
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Paramètres globaux appliqués immédiatement à l’ensemble des services.
              </p>
            </div>
            <label className="px-6 py-4 flex items-center justify-between gap-4 cursor-pointer hover:bg-[#F8FAFC]/60 transition-colors">
              <div>
                <p className="text-sm font-medium text-[#0F172A]">
                  Demandes de complément et réponses étudiantes
                </p>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Active le statut « Complément attendu » et le fil dédié visible par l’étudiant.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.ENABLE_STUDENT_COMPLEMENT}
                onChange={(e) => toggleFlag('ENABLE_STUDENT_COMPLEMENT', e.target.checked)}
                className="w-4 h-4 accent-[#1D4ED8] cursor-pointer shrink-0"
              />
            </label>
            <label className="px-6 py-4 flex items-center justify-between gap-4 cursor-pointer hover:bg-[#F8FAFC]/60 transition-colors">
              <div>
                <p className="text-sm font-medium text-[#0F172A]">Autoriser le rejet de requête</p>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Active le statut « Rejetée » avec motif obligatoire pour les agents internes.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.ENABLE_REJECTION}
                onChange={(e) => toggleFlag('ENABLE_REJECTION', e.target.checked)}
                className="w-4 h-4 accent-[#1D4ED8] cursor-pointer shrink-0"
              />
            </label>
          </section>

          {/* Data-driven routing matrix */}
          <section className="surface-card overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC]/50">
              <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
                Règles de routage par type (R1–R6)
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Définissez l’entité destinataire initiale et l’étape de validation administrative.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-medium text-[#64748B]">
                  <tr>
                    <th className="text-left px-6 py-3">Type</th>
                    <th className="text-left px-4 py-3">Service destinataire initial</th>
                    <th className="text-center px-4 py-3">Validation Administration</th>
                    <th className="text-center px-6 py-3">Actif</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F6]">
                  {types.map((t) => {
                    const selectVal =
                      t.targetKind === 'DEPARTMENT_OF_STUDENT'
                        ? 'DEPARTMENT_OF_STUDENT'
                        : t.targetEntityId ?? '';
                    return (
                      <tr key={t.id} className="hover:bg-[#F8FAFC]/60 transition-colors">
                        <td className="px-6 py-3.5">
                          <span className="font-mono text-xs font-semibold text-[#1D4ED8]">{t.code}</span>
                          <p className="font-medium text-[#0F172A] mt-0.5">{t.labelFr}</p>
                        </td>
                        <td className="px-4 py-3.5 min-w-[230px]">
                          <FormSelect
                            value={selectVal}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === 'DEPARTMENT_OF_STUDENT') {
                                updateType(t.id, { targetKind: 'DEPARTMENT_OF_STUDENT', targetEntityId: null });
                              } else {
                                updateType(t.id, { targetKind: 'ENTITY', targetEntityId: val });
                              }
                            }}
                          >
                            <option value="DEPARTMENT_OF_STUDENT">Département de l’étudiant</option>
                            {entities
                              .filter((e) => e.kind !== 'DEPARTMENT')
                              .map((e) => (
                                <option key={e.id} value={e.id}>
                                  {e.name}
                                </option>
                              ))}
                          </FormSelect>
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          <input
                            type="checkbox"
                            aria-label={`Validation requise pour ${t.code}`}
                            checked={t.requiresValidation}
                            onChange={(e) => updateType(t.id, { requiresValidation: e.target.checked })}
                            className="w-4 h-4 accent-[#1D4ED8] cursor-pointer"
                          />
                        </td>
                        <td className="px-6 py-3.5 text-center">
                          <input
                            type="checkbox"
                            aria-label={`Activer ${t.code}`}
                            checked={t.isActive}
                            onChange={(e) => updateType(t.id, { isActive: e.target.checked })}
                            className="w-4 h-4 accent-[#1D4ED8] cursor-pointer"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </AppShell>
  );
}
