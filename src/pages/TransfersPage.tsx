import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { TRANSFER_STATUS_LABELS_FR, type TransferDTO } from '../../shared/domain/index.ts';
import { apiClient } from '../api/index.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { AppShell } from '../components/AppShell.tsx';
import {
  AvatarInitials,
  DangerButton,
  EmptyState,
  FormTextarea,
  Modal,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  TableSkeleton,
} from '../components/UiPrimitives.tsx';
import { formatDateTimeFr, getTransferTextClass } from '../lib/format.ts';

export function TransfersPage() {
  const { user } = useAuth();
  const { notify } = useToast();
  const [transfers, setTransfers] = useState<TransferDTO[]>([]);
  const [tab, setTab] = useState<'incoming' | 'outgoing' | 'history'>('incoming');
  const [loading, setLoading] = useState(true);
  const [refuseTarget, setRefuseTarget] = useState<TransferDTO | null>(null);
  const [refuseReason, setRefuseReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setTransfers(await apiClient.listTransfers());
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const isIncoming = (t: TransferDTO) =>
    t.status === 'PENDING' &&
    ((t.toUserId && t.toUserId === user?.id) ||
      (!t.toUserId && user?.kind !== 'TEACHER' && t.toEntityId === user?.entityId));

  const isOutgoing = (t: TransferDTO) => t.status === 'PENDING' && t.fromUserId === user?.id;

  const incomingCount = transfers.filter(isIncoming).length;
  const outgoingCount = transfers.filter(isOutgoing).length;

  const filtered = transfers.filter((t) => {
    if (tab === 'incoming') return isIncoming(t);
    if (tab === 'outgoing') return isOutgoing(t);
    return t.status !== 'PENDING';
  });

  const handleAccept = async (t: TransferDTO) => {
    try {
      await apiClient.acceptTransfer(t.id);
      notify(`Transfert de ${t.requestReference} accepté.`, 'success');
      await load();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleRefuse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refuseTarget) return;
    try {
      await apiClient.refuseTransfer(refuseTarget.id, refuseReason);
      notify(`Transfert de ${refuseTarget.requestReference} refusé.`, 'success');
      setRefuseTarget(null);
      setRefuseReason('');
      await load();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleCancel = async (t: TransferDTO) => {
    try {
      await apiClient.cancelTransfer(t.id);
      notify(`Transfert annulé pour ${t.requestReference}.`, 'info');
      await load();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  return (
    <AppShell breadcrumb="Transferts">
      <PageHeader
        kicker={user?.entityName ?? 'Coordination'}
        title="Boîte de transferts"
        description="Acceptez ou refusez les requêtes transférées vers votre service avec traçabilité complète."
      />

      <div className="surface-card overflow-hidden">
        <div className="flex items-center gap-1 px-5 border-b border-[#E2E8F0] overflow-x-auto">
          {(
            [
              ['incoming', 'Entrants', incomingCount],
              ['outgoing', 'Envoyés', outgoingCount],
              ['history', 'Historique', null],
            ] as const
          ).map(([val, label, count]) => (
            <button
              key={val}
              type="button"
              onClick={() => setTab(val)}
              className={`px-3 py-3 text-[13px] font-medium border-b-2 -mb-px transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 ${
                tab === val
                  ? 'border-[#1D4ED8] text-[#0F172A]'
                  : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <span>{label}</span>
              {count !== null && (
                <span className="font-mono text-[11px] tabular-nums text-[#64748B]">{count}</span>
              )}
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
              title="Aucun transfert"
              description={
                tab === 'incoming'
                  ? 'Aucun transfert en attente de votre validation.'
                  : tab === 'outgoing'
                    ? 'Vous n’avez aucun transfert sortant en attente.'
                    : 'L’historique des transferts traités apparaîtra ici.'
              }
            />
          </div>
        ) : (
          <div className="divide-y divide-[#EEF2F6]">
            {filtered.map((t) => (
              <div
                key={t.id}
                className="px-6 py-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between hover:bg-[#F8FAFC]/60 transition-colors"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <AvatarInitials name={t.fromUserName} size="md" />
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                      <Link
                        to={`/requests/${t.requestId}`}
                        className="font-mono font-semibold text-[#1D4ED8] hover:underline"
                      >
                        {t.requestReference}
                      </Link>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{t.requestTypeCode}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${getTransferTextClass(t.status)}`}>
                        {TRANSFER_STATUS_LABELS_FR[t.status]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatDateTimeFr(t.createdAt)}</span>
                    </div>
                    <p className="text-[14px] font-semibold text-[#0F172A] leading-snug">
                      {t.requestSubject}
                    </p>
                    <p className="text-xs text-[#475569]">
                      De <span className="font-medium text-[#0F172A]">{t.fromEntityName}</span> ({t.fromUserName}) vers{' '}
                      <span className="font-medium text-[#0F172A]">{t.toEntityName}</span>
                      {t.toUserName ? ` · ${t.toUserName}` : ''}
                    </p>
                    <p className="text-sm text-[#334155] leading-relaxed">
                      <span className="text-[#64748B] font-medium">Motif :</span> {t.reason}
                    </p>
                    {t.resolutionReason && (
                      <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-md px-3 py-2 inline-block mt-1">
                        Motif de refus : {t.resolutionReason}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 sm:pl-4">
                  {tab === 'incoming' && (
                    <>
                      <PrimaryButton onClick={() => handleAccept(t)} className="py-1.5 px-3 text-xs">
                        Accepter
                      </PrimaryButton>
                      <DangerButton onClick={() => setRefuseTarget(t)} className="py-1.5 px-3 text-xs">
                        Refuser
                      </DangerButton>
                    </>
                  )}
                  {tab === 'outgoing' && (
                    <SecondaryButton onClick={() => handleCancel(t)} className="py-1.5 px-3 text-xs">
                      Annuler le transfert
                    </SecondaryButton>
                  )}
                  {tab === 'history' && (
                    <Link to={`/requests/${t.requestId}`}>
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
        open={Boolean(refuseTarget)}
        title="Refuser le transfert"
        description="Indiquez un motif obligatoire : la requête retournera au service expéditeur."
        onClose={() => setRefuseTarget(null)}
      >
        <form onSubmit={handleRefuse} className="space-y-4">
          <FormTextarea
            rows={3}
            value={refuseReason}
            onChange={(e) => setRefuseReason(e.target.value)}
            placeholder="Motif du refus…"
            required
            minLength={5}
          />
          <div className="flex justify-end gap-2">
            <SecondaryButton type="button" onClick={() => setRefuseTarget(null)}>
              Annuler
            </SecondaryButton>
            <DangerButton type="submit">Confirmer le refus</DangerButton>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
