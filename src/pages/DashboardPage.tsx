import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, FilePlus2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  type RequestDTO,
  type StatsOverviewDTO,
} from '../../shared/domain/index.ts';
import { apiClient } from '../api/index.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { AppShell } from '../components/AppShell.tsx';
import {
  EmptyState,
  PageHeader,
  PrimaryButton,
  StatusText,
  TableSkeleton,
} from '../components/UiPrimitives.tsx';
import { formatDateFr } from '../lib/format.ts';

export function DashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState<StatsOverviewDTO | null>(null);
  const [recent, setRecent] = useState<RequestDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [s, list] = await Promise.all([
          apiClient.getStatsOverview(),
          apiClient.listRequests({ page: 1, pageSize: 6 }),
        ]);
        if (active) {
          setStats(s);
          setRecent(list.items);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [user?.id]);

  const isStudent = user?.kind === 'STUDENT';
  const isTeacher = user?.kind === 'TEACHER';

  const attentionItem = stats
    ? isStudent && stats.byStatus.WAITING_STUDENT > 0
      ? {
          label: `${stats.byStatus.WAITING_STUDENT} requête${stats.byStatus.WAITING_STUDENT > 1 ? 's' : ''} attend${stats.byStatus.WAITING_STUDENT > 1 ? 'ent' : ''} un complément de votre part.`,
          to: '/requests',
          cta: 'Répondre',
          tone: 'text-[#B45309]',
        }
      : !isStudent && stats.overdueVerifications > 0
        ? {
            label: `${stats.overdueVerifications} vérification${stats.overdueVerifications > 1 ? 's' : ''} enseignante${stats.overdueVerifications > 1 ? 's' : ''} a dépassé son échéance.`,
            to: '/verifications',
            cta: 'Traiter',
            tone: 'text-[#B91C1C]',
          }
        : !isStudent && stats.pendingTransfersIncoming > 0
          ? {
              label: `${stats.pendingTransfersIncoming} transfert${stats.pendingTransfersIncoming > 1 ? 's' : ''} entrant${stats.pendingTransfersIncoming > 1 ? 's' : ''} attend${stats.pendingTransfersIncoming > 1 ? 'ent' : ''} votre décision.`,
              to: '/transfers',
              cta: 'Examiner',
              tone: 'text-[#B45309]',
            }
          : null
    : null;

  return (
    <AppShell breadcrumb="Tableau de bord">
      <PageHeader
        kicker={user?.entityName ?? 'Portail étudiant'}
        title={`Bonjour, ${user?.displayName.split(' ')[0] ?? ''}`}
        description={
          isStudent
            ? 'Suivez l’avancement de vos requêtes académiques et répondez aux demandes de complément.'
            : isTeacher
              ? 'Consultez les vérifications de notes et les requêtes R3 qui vous sont confiées.'
              : 'Synthèse des dossiers actifs, échéances et volumes de traitement.'
        }
        action={
          isStudent ? (
            <Link to="/requests/new">
              <PrimaryButton>
                <FilePlus2 className="w-4 h-4" />
                Nouvelle requête
              </PrimaryButton>
            </Link>
          ) : (
            <Link to={isTeacher ? '/verifications' : '/requests'}>
              <PrimaryButton>
                {isTeacher ? 'Voir les vérifications' : 'Ouvrir la file'}
                <ArrowRight className="w-4 h-4" />
              </PrimaryButton>
            </Link>
          )
        }
      />

      {loading || !stats ? (
        <TableSkeleton rows={5} />
      ) : (
        <div className="space-y-6">
          {/* Quiet hairline attention strip (only shown when real action awaits) */}
          {attentionItem && (
            <div className="surface-card px-5 py-3.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-[#0F172A]">
                <span className={`font-semibold mr-2 ${attentionItem.tone}`}>Action requise</span>
                <span className="text-[#475569]">{attentionItem.label}</span>
              </p>
              <Link
                to={attentionItem.to}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0"
              >
                {attentionItem.cta}
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}

          {/* Executive single-elevation KPI grid */}
          <div className="surface-card grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#EEF2F6]">
            <div className="p-6">
              <p className="text-xs font-medium text-[#64748B]">Volume total</p>
              <p className="mt-2.5 font-mono text-[32px] leading-none font-semibold tabular-nums text-[#0F172A]">
                {stats.total}
              </p>
              <p className="mt-2 text-xs text-[#64748B]">
                {stats.byStatus.CLOSED} clôturée{stats.byStatus.CLOSED > 1 ? 's' : ''} ·{' '}
                {stats.byStatus.PROCESSED} traitée{stats.byStatus.PROCESSED > 1 ? 's' : ''}
              </p>
            </div>
            <div className="p-6">
              <p className="text-xs font-medium text-[#64748B]">
                {isStudent ? 'À traiter par vous' : 'En cours avec vous'}
              </p>
              <p className="mt-2.5 font-mono text-[32px] leading-none font-semibold tabular-nums text-[#1D4ED8]">
                {stats.waitingForMe}
              </p>
              <p className="mt-2 text-xs text-[#64748B]">
                {stats.byStatus.ROUTED} orientée{stats.byStatus.ROUTED > 1 ? 's' : ''} sans agent
              </p>
            </div>
            <div className="p-6">
              <p className="text-xs font-medium text-[#64748B]">
                {isStudent ? 'Compléments attendus' : 'Transferts entrants'}
              </p>
              <p className="mt-2.5 font-mono text-[32px] leading-none font-semibold tabular-nums text-[#B45309]">
                {isStudent ? stats.byStatus.WAITING_STUDENT : stats.pendingTransfersIncoming}
              </p>
              <p className="mt-2 text-xs text-[#64748B]">
                {stats.byStatus.IN_VALIDATION} en validation administrative
              </p>
            </div>
            <div className="p-6">
              <p className="text-xs font-medium text-[#64748B]">
                {isStudent ? 'Délai moyen' : 'Vérifications en retard'}
              </p>
              <p
                className={`mt-2.5 font-mono text-[32px] leading-none font-semibold tabular-nums ${
                  !isStudent && stats.overdueVerifications > 0 ? 'text-[#B91C1C]' : 'text-[#0F172A]'
                }`}
              >
                {isStudent
                  ? stats.avgProcessingHours !== null
                    ? `${stats.avgProcessingHours}h`
                    : '—'
                  : stats.overdueVerifications}
              </p>
              <p className="mt-2 text-xs text-[#64748B]">
                {stats.unreadNotifications} notification{stats.unreadNotifications > 1 ? 's' : ''} non lue
                {stats.unreadNotifications > 1 ? 's' : ''}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
            {/* Recent requests table */}
            <section className="lg:col-span-2 surface-card overflow-hidden flex flex-col">
              <div className="flex items-center justify-between px-6 py-4 border-b border-[#EEF2F6]">
                <div>
                  <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
                    {isStudent ? 'Mes dernières requêtes' : 'Activité récente'}
                  </h2>
                </div>
                <Link
                  to="/requests"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap"
                >
                  Tout consulter
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              {recent.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    title="Aucune requête pour le moment"
                    description={
                      isStudent
                        ? 'Déposez votre première demande administrative en moins d’une minute.'
                        : 'Aucune requête n’est actuellement affectée à ce périmètre.'
                    }
                  />
                </div>
              ) : (
                <div className="overflow-x-auto flex-1">
                  <table className="w-full text-sm">
                    <thead className="bg-[#F8FAFC] border-b border-[#EEF2F6] text-[11px] font-semibold text-[#64748B]">
                      <tr>
                        <th className="text-left px-6 py-2.5">Référence</th>
                        <th className="text-left px-4 py-2.5">Objet</th>
                        <th className="text-left px-4 py-2.5">Statut</th>
                        <th className="text-right px-6 py-2.5">Mise à jour</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF2F6]">
                      {recent.map((r) => (
                        <tr key={r.id} className="hover:bg-[#F8FAFC] transition-colors">
                          <td className="px-6 py-3 font-mono text-xs tabular-nums text-[#1D4ED8] whitespace-nowrap">
                            <Link to={`/requests/${r.id}`} className="hover:underline font-medium">
                              {r.reference}
                            </Link>
                          </td>
                          <td className="px-4 py-3 min-w-[200px]">
                            <Link
                              to={`/requests/${r.id}`}
                              className="font-medium text-[#0F172A] hover:text-[#1D4ED8] block truncate max-w-xs leading-snug"
                            >
                              {r.subject}
                            </Link>
                            <span className="text-xs text-[#64748B]">
                              {r.typeCode} · {isStudent ? r.currentEntityName : r.studentName}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <StatusText status={r.status} />
                          </td>
                          <td className="px-6 py-3 text-right font-mono text-xs tabular-nums text-[#64748B] whitespace-nowrap">
                            {formatDateFr(r.updatedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Distribution by type */}
            <section className="surface-card p-6 flex flex-col justify-between">
              <div>
                <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
                  Répartition par type
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Distribution cumulée sur R1–R6.
                </p>
              </div>
              <div className="h-56 w-full mt-5">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.byType} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="#EEF2F6" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="code"
                      tick={{ fontSize: 12, fill: '#475569', fontFamily: 'JetBrains Mono' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'JetBrains Mono' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: '#F4F6F9' }}
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E2E8F0',
                        borderRadius: '8px',
                        boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
                        fontSize: '12px',
                      }}
                      formatter={(val: unknown) => [`${val} requête(s)`, 'Total']}
                      labelFormatter={(code) => {
                        const t = stats.byType.find((x) => x.code === code);
                        return t ? `${t.code} · ${t.labelFr}` : String(code);
                      }}
                    />
                    <Bar dataKey="count" fill="#1D4ED8" radius={[4, 4, 0, 0]} maxBarSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-4 pt-4 border-t border-[#EEF2F6] flex items-center justify-between text-xs text-[#64748B]">
                <span>Délai moyen global</span>
                <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                  {stats.avgProcessingHours !== null ? `${stats.avgProcessingHours} h` : '—'}
                </span>
              </div>
            </section>
          </div>
        </div>
      )}
    </AppShell>
  );
}
