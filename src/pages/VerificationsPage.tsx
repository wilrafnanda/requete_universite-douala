import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  VERIFICATION_OUTCOME_LABELS_FR,
  VERIFICATION_STATUS_LABELS_FR,
  type VerificationOutcome,
  type VerificationRequestDTO,
} from '../../shared/domain/index.ts';
import { apiClient } from '../api/index.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { AppShell } from '../components/AppShell.tsx';
import {
  AvatarInitials,
  EmptyState,
  FormInput,
  FormSelect,
  FormTextarea,
  Modal,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  TableSkeleton,
} from '../components/UiPrimitives.tsx';
import { formatDateFr, getOutcomeTextClass, getVerificationTextClass } from '../lib/format.ts';

export function VerificationsPage() {
  const { user } = useAuth();
  const { notify } = useToast();
  const [items, setItems] = useState<VerificationRequestDTO[]>([]);
  const [filter, setFilter] = useState<'ALL' | 'PENDING' | 'ANSWERED'>('ALL');
  const [loading, setLoading] = useState(true);

  const [target, setTarget] = useState<VerificationRequestDTO | null>(null);
  const [outcome, setOutcome] = useState<VerificationOutcome>('CONFIRMED');
  const [proposedMark, setProposedMark] = useState('');
  const [justification, setJustification] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await apiClient.listVerifications());
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    try {
      const mark = proposedMark.trim() === '' ? null : Number(proposedMark);
      await apiClient.answerVerification(target.id, outcome, mark, justification);
      notify('Réponse de vérification envoyée.', 'success');
      setTarget(null);
      setProposedMark('');
      setJustification('');
      await load();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const filtered = items.filter((v) => filter === 'ALL' || v.status === filter);
  const pendingCount = items.filter((v) => v.status === 'PENDING').length;
  const answeredCount = items.filter((v) => v.status === 'ANSWERED').length;
  const overdueCount = items.filter((v) => v.isOverdue && v.status === 'PENDING').length;

  return (
    <AppShell breadcrumb="Vérifications">
      <PageHeader
        kicker="Contrôle pédagogique · R3"
        title="Vérifications de notes"
        description={
          user?.kind === 'TEACHER'
            ? `Répondez aux contrôles de notes R3 qui vous sont adressés (${overdueCount} en retard).`
            : `Suivi des vérifications envoyées aux enseignants (${overdueCount} en retard).`
        }
      />

      <div className="surface-card overflow-hidden">
        <div className="flex items-center gap-1 px-5 border-b border-[#E2E8F0] overflow-x-auto">
          {(
            [
              ['ALL', 'Toutes', items.length],
              ['PENDING', 'En attente', pendingCount],
              ['ANSWERED', 'Répondues', answeredCount],
            ] as const
          ).map(([val, label, count]) => (
            <button
              key={val}
              type="button"
              onClick={() => setFilter(val)}
              className={`px-3 py-3 text-[13px] font-medium border-b-2 -mb-px transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 ${
                filter === val
                  ? 'border-[#1D4ED8] text-[#0F172A]'
                  : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <span>{label}</span>
              <span className="font-mono text-[11px] tabular-nums text-[#64748B]">{count}</span>
            </button>
          ))}
        </div>

        {loading ? (
          <div className="p-5">
            <TableSkeleton rows={4} />
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="Aucune vérification"
              description="Les demandes de vérification liées aux requêtes R3 apparaîtront ici."
            />
          </div>
        ) : (
          <div className="divide-y divide-[#EEF2F6]">
            {filtered.map((v) => (
              <div
                key={v.id}
                className="px-6 py-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between hover:bg-[#F8FAFC]/60 transition-colors"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <AvatarInitials name={v.teacherName} tone="blue" size="md" />
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                      <Link
                        to={`/requests/${v.requestId}`}
                        className="font-mono font-semibold text-[#1D4ED8] hover:underline"
                      >
                        {v.requestReference}
                      </Link>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${getVerificationTextClass(v.status, v.isOverdue)}`}>
                        {v.isOverdue && v.status === 'PENDING'
                          ? 'En retard'
                          : VERIFICATION_STATUS_LABELS_FR[v.status]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">Échéance : {formatDateFr(v.dueDate)}</span>
                    </div>
                    <p className="text-[14px] font-semibold text-[#0F172A] leading-snug">
                      {v.courseName || v.requestSubject}
                    </p>
                    <p className="text-xs text-[#475569]">
                      Étudiant : <span className="font-medium text-[#0F172A]">{v.studentName}</span>{' '}
                      <span className="font-mono text-[#64748B]">({v.studentMatricule})</span>
                      <span aria-hidden="true"> · </span>
                      Note affichée :{' '}
                      <span className="font-mono font-medium text-[#0F172A]">{v.markShown ?? 'Absente'}</span>
                      <span aria-hidden="true"> · </span>
                      Note réclamée :{' '}
                      <span className="font-mono font-medium text-[#0F172A]">{v.markClaimed ?? '—'}</span>
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Demandé par {v.requestedByName} · Enseignant : {v.teacherName}
                    </p>
                    <p className="text-sm text-[#334155] pt-0.5 leading-relaxed">{v.question}</p>
                    {v.status === 'ANSWERED' && v.outcome && (
                      <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-md px-3.5 py-2.5 text-xs mt-2 space-y-1">
                        <p className={`font-semibold ${getOutcomeTextClass(v.outcome)}`}>
                          {VERIFICATION_OUTCOME_LABELS_FR[v.outcome]}
                          {v.proposedMark !== null ? (
                            <span className="font-mono tabular-nums">
                              {` · Note proposée : ${v.proposedMark}/20`}
                            </span>
                          ) : (
                            ''
                          )}
                        </p>
                        <p className="text-[#334155] leading-relaxed">{v.justification}</p>
                      </div>
                    )}
                  </div>
                </div>
                <div className="shrink-0 flex items-center gap-2 sm:pl-4">
                  {v.status === 'PENDING' && v.teacherId === user?.id ? (
                    <PrimaryButton
                      onClick={() => {
                        setTarget(v);
                        setOutcome('CONFIRMED');
                        setProposedMark(v.markClaimed !== null ? String(v.markClaimed) : '');
                      }}
                      className="py-1.5 px-3 text-xs"
                    >
                      Répondre
                    </PrimaryButton>
                  ) : (
                    <Link to={`/requests/${v.requestId}`}>
                      <SecondaryButton className="py-1.5 px-3 text-xs">Voir dossier</SecondaryButton>
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(target)}
        title="Réponse de vérification"
        description={target ? `${target.requestReference} — ${target.courseName}` : undefined}
        onClose={() => setTarget(null)}
      >
        <form onSubmit={handleAnswer} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1">Conclusion</label>
            <FormSelect
              value={outcome}
              onChange={(e) => setOutcome(e.target.value as VerificationOutcome)}
            >
              <option value="CONFIRMED">Note confirmée</option>
              <option value="TO_CORRECT">À corriger</option>
            </FormSelect>
          </div>
          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1">
              Note proposée /20 (optionnel)
            </label>
            <FormInput
              type="number"
              step="0.25"
              min={0}
              max={20}
              value={proposedMark}
              onChange={(e) => setProposedMark(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1">Justification</label>
            <FormTextarea
              rows={3}
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              required
              minLength={5}
            />
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton type="button" onClick={() => setTarget(null)}>
              Annuler
            </SecondaryButton>
            <PrimaryButton type="submit">Envoyer la réponse</PrimaryButton>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
