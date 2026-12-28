import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCheck } from 'lucide-react';
import type { NotificationDTO } from '../../shared/domain/index.ts';
import { apiClient } from '../api/index.ts';
import { useToast } from '../context/ToastContext.tsx';
import { AppShell } from '../components/AppShell.tsx';
import {
  EmptyState,
  PageHeader,
  SecondaryButton,
  TableSkeleton,
} from '../components/UiPrimitives.tsx';
import { formatDateTimeFr } from '../lib/format.ts';

export function NotificationsPage() {
  const { notify } = useToast();
  const [items, setItems] = useState<NotificationDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await apiClient.listNotifications());
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  const handleMarkRead = async (id: string) => {
    await apiClient.markNotificationRead(id);
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)));
  };

  const handleMarkAll = async () => {
    await apiClient.markAllNotificationsRead();
    notify('Toutes les notifications sont marquées comme lues.', 'success');
    await load();
  };

  const unreadCount = items.filter((n) => !n.readAt).length;

  return (
    <AppShell breadcrumb="Notifications">
      <PageHeader
        kicker="Centre d’activité"
        title="Notifications"
        description={`${unreadCount} non lue${unreadCount > 1 ? 's' : ''} · Actualisation automatique toutes les 20 secondes.`}
        action={
          unreadCount > 0 ? (
            <SecondaryButton onClick={handleMarkAll}>
              <CheckCheck className="w-4 h-4" />
              Tout marquer comme lu
            </SecondaryButton>
          ) : undefined
        }
      />

      {loading ? (
        <TableSkeleton rows={5} />
      ) : items.length === 0 ? (
        <EmptyState
          title="Aucune notification"
          description="Vous serez averti ici à chaque changement de statut, transfert ou message."
        />
      ) : (
        <div className="surface-card overflow-hidden divide-y divide-[#EEF2F6]">
          {items.map((n) => {
            const targetLink = n.conversationId
              ? `/messages?conversation=${n.conversationId}`
              : n.requestId
                ? `/requests/${n.requestId}`
                : null;
            return (
              <div
                key={n.id}
                className={`px-6 py-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between transition-colors hover:bg-[#F8FAFC] ${
                  n.readAt ? 'bg-white' : 'bg-[#F8FAFC]/70'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`font-semibold ${n.readAt ? 'text-[#475569]' : 'text-[#0F172A]'}`}>
                      {n.title}
                    </span>
                    {!n.readAt && (
                      <>
                        <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                        <span className="font-semibold text-[#1D4ED8]">Non lue</span>
                      </>
                    )}
                    <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                    <span className="font-mono text-[11px] tabular-nums text-[#64748B]">
                      {formatDateTimeFr(n.createdAt)}
                    </span>
                  </div>
                  <p className={`text-sm leading-relaxed ${n.readAt ? 'text-[#64748B]' : 'text-[#334155]'}`}>
                    {n.body}
                  </p>
                </div>
                <div className="flex items-center gap-4 shrink-0 sm:pl-4 pt-0.5">
                  {targetLink && (
                    <Link
                      to={targetLink}
                      onClick={() => {
                        if (!n.readAt) handleMarkRead(n.id);
                      }}
                      className="text-xs font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap"
                    >
                      Ouvrir
                    </Link>
                  )}
                  {!n.readAt && (
                    <button
                      type="button"
                      onClick={() => handleMarkRead(n.id)}
                      className="text-xs font-medium text-[#64748B] hover:text-[#0F172A] whitespace-nowrap cursor-pointer"
                    >
                      Marquer lue
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
