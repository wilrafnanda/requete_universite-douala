import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FilePlus2, Search } from 'lucide-react';
import {
  REQUEST_STATUS_LABELS_FR,
  type RequestDTO,
  type RequestStatus,
  type RequestTypeCode,
} from '../../shared/domain/index.ts';
import { apiClient } from '../api/index.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { AppShell } from '../components/AppShell.tsx';
import {
  EmptyState,
  FormInput,
  FormSelect,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  StatusText,
  TableSkeleton,
} from '../components/UiPrimitives.tsx';
import { formatDateFr } from '../lib/format.ts';

const STATUS_FILTERS: Array<{ value: RequestStatus | ''; label: string }> = [
  { value: '', label: 'Toutes' },
  { value: 'ROUTED', label: 'Orientées' },
  { value: 'IN_PROGRESS', label: 'En cours' },
  { value: 'WAITING_STUDENT', label: 'Complément' },
  { value: 'PENDING_TRANSFER', label: 'Transferts' },
  { value: 'IN_VALIDATION', label: 'Validation' },
  { value: 'PROCESSED', label: 'Traitées' },
  { value: 'CLOSED', label: 'Clôturées' },
];

export function RequestsListPage() {
  const { user, canDo } = useAuth();
  const { notify } = useToast();
  const [items, setItems] = useState<RequestDTO[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [status, setStatus] = useState<RequestStatus | ''>('');
  const [typeCode, setTypeCode] = useState<RequestTypeCode | ''>('');
  const [assignee, setAssignee] = useState<'me' | 'unassigned' | ''>('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [takingId, setTakingId] = useState<string | null>(null);

  const isStudent = user?.kind === 'STUDENT';
  const isStaff = user?.kind === 'ENTITY_ADMIN' || user?.kind === 'SUBCONTRACTOR';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.listRequests({
        page,
        pageSize: 12,
        status,
        typeCode,
        assignee,
        search,
      });
      setItems(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [page, status, typeCode, assignee, search, notify]);

  useEffect(() => {
    load();
  }, [load]);

  const handleTake = async (req: RequestDTO) => {
    setTakingId(req.id);
    try {
      await apiClient.takeRequest(req.id);
      notify(`Requête ${req.reference} prise en charge.`, 'success');
      await load();
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setTakingId(null);
    }
  };

  return (
    <AppShell breadcrumb={isStudent ? 'Mes requêtes' : 'File du service'}>
      <PageHeader
        kicker={user?.entityName ?? 'Portail étudiant'}
        title={
          isStudent
            ? 'Mes requêtes'
            : user?.kind === 'TEACHER'
              ? 'Requêtes R3 assignées'
              : 'File du service'
        }
        description={`${total} dossier${total > 1 ? 's' : ''} dans la vue sélectionnée.`}
        action={
          isStudent ? (
            <Link to="/requests/new">
              <PrimaryButton>
                <FilePlus2 className="w-4 h-4" />
                Nouvelle requête
              </PrimaryButton>
            </Link>
          ) : undefined
        }
      />

      {/* Unified hairline surface containing tabs + controls + table */}
      <div className="surface-card overflow-hidden">
        {/* Underline status navigation */}
        <div className="flex items-center gap-1 px-5 border-b border-[#E2E8F0] overflow-x-auto">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.label}
              type="button"
              onClick={() => {
                setStatus(f.value);
                setPage(1);
              }}
              className={`px-3 py-3 text-[13px] font-medium border-b-2 -mb-px transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                status === f.value
                  ? 'border-[#1D4ED8] text-[#0F172A]'
                  : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Filter bar */}
        <div className="p-4 bg-[#F8FAFC] border-b border-[#EEF2F6] grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <FormInput
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Rechercher référence, objet, étudiant…"
              className="pl-9"
              aria-label="Rechercher"
            />
          </div>
          <FormSelect
            value={typeCode}
            onChange={(e) => {
              setTypeCode(e.target.value as RequestTypeCode | '');
              setPage(1);
            }}
            aria-label="Filtrer par type"
          >
            <option value="">Tous les types (R1–R6)</option>
            <option value="R1">R1 · Certificat de scolarité</option>
            <option value="R2">R2 · Effets académiques</option>
            <option value="R3">R3 · Note de CC</option>
            <option value="R4">R4 · Erreur de noms</option>
            <option value="R5">R5 · Changement de filière</option>
            <option value="R6">R6 · Autre</option>
          </FormSelect>
          {isStaff && (
            <FormSelect
              value={assignee}
              onChange={(e) => {
                setAssignee(e.target.value as 'me' | 'unassigned' | '');
                setPage(1);
              }}
              aria-label="Filtrer par assignation"
            >
              <option value="">Toutes les assignations</option>
              <option value="unassigned">Non assignées</option>
              <option value="me">Assignées à moi</option>
            </FormSelect>
          )}
        </div>

        {loading ? (
          <div className="p-4">
            <TableSkeleton rows={6} />
          </div>
        ) : items.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title="Aucun résultat"
              description="Modifiez vos filtres ou réinitialisez la recherche."
              action={
                status || typeCode || search || assignee ? (
                  <SecondaryButton
                    onClick={() => {
                      setStatus('');
                      setTypeCode('');
                      setAssignee('');
                      setSearch('');
                    }}
                  >
                    Effacer les filtres
                  </SecondaryButton>
                ) : undefined
              }
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-white border-b border-[#E2E8F0] text-[11px] font-semibold text-[#64748B]">
                  <tr>
                    <th className="text-left px-5 py-3">Référence</th>
                    <th className="text-left px-4 py-3">Type &amp; objet</th>
                    {!isStudent && <th className="text-left px-4 py-3">Étudiant</th>}
                    <th className="text-left px-4 py-3">Service</th>
                    <th className="text-left px-4 py-3">Statut</th>
                    <th className="text-right px-4 py-3">Date</th>
                    {isStaff && <th className="text-right px-5 py-3">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F6]">
                  {items.map((r) => (
                    <tr key={r.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="px-5 py-3.5 font-mono text-xs tabular-nums text-[#1D4ED8] whitespace-nowrap">
                        <Link to={`/requests/${r.id}`} className="hover:underline font-medium">
                          {r.reference}
                        </Link>
                      </td>
                      <td className="px-4 py-3.5 min-w-[230px]">
                        <Link
                          to={`/requests/${r.id}`}
                          className="font-medium text-[#0F172A] hover:text-[#1D4ED8] block truncate max-w-xs leading-snug"
                        >
                          {r.subject}
                        </Link>
                        <span className="text-xs text-[#64748B]">
                          {r.typeCode}
                          {r.validationRequired && !r.validatedAt ? ' · Validation requise' : ''}
                          {r.hasOverdueVerification ? (
                            <span className="text-[#B91C1C] font-medium"> · Vérification en retard</span>
                          ) : null}
                        </span>
                      </td>
                      {!isStudent && (
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="text-[13px] font-medium text-[#0F172A] block leading-snug">
                            {r.studentName}
                          </span>
                          <span className="font-mono text-[11px] text-[#64748B]">
                            {r.studentMatricule}
                          </span>
                        </td>
                      )}
                      <td className="px-4 py-3.5 text-xs text-[#334155] whitespace-nowrap">
                        {r.currentEntityName}
                        {r.assigneeName && (
                          <span className="block text-[#64748B] mt-0.5">{r.assigneeName}</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusText status={r.status} />
                        <span className="sr-only">{REQUEST_STATUS_LABELS_FR[r.status]}</span>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-[#64748B] whitespace-nowrap">
                        {formatDateFr(r.createdAt)}
                      </td>
                      {isStaff && (
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          {canDo('REQUEST_TAKE', { currentEntityId: r.currentEntityId }) &&
                          !r.assigneeId &&
                          r.status === 'ROUTED' ? (
                            <button
                              type="button"
                              disabled={takingId === r.id}
                              onClick={() => handleTake(r)}
                              className="text-xs font-semibold text-[#1D4ED8] hover:underline disabled:opacity-50 cursor-pointer"
                            >
                              {takingId === r.id ? 'En cours…' : 'Prendre en charge'}
                            </button>
                          ) : (
                            <Link
                              to={`/requests/${r.id}`}
                              className="text-xs font-medium text-[#475569] hover:text-[#0F172A]"
                            >
                              Ouvrir
                            </Link>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between px-5 py-3.5 border-t border-[#EEF2F6] bg-[#F8FAFC] text-xs text-[#475569]">
                <span className="tabular-nums font-medium">
                  Page {page} sur {totalPages}
                </span>
                <div className="flex gap-2">
                  <SecondaryButton
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="py-1 px-3 text-xs"
                  >
                    Précédent
                  </SecondaryButton>
                  <SecondaryButton
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="py-1 px-3 text-xs"
                  >
                    Suivant
                  </SecondaryButton>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
