import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Download, Paperclip, Send } from 'lucide-react';
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  MAX_UPLOAD_BYTES,
  VERIFICATION_OUTCOME_LABELS_FR,
  VERIFICATION_STATUS_LABELS_FR,
  type AttachmentDTO,
  type EntityDTO,
  type RequestCommentDTO,
  type RequestDTO,
  type RequestEventDTO,
  type RequestStatus,
  type StudentMessageDTO,
  type UserDTO,
  type VerificationOutcome,
  type VerificationRequestDTO,
} from '../../shared/domain/index.ts';
import { apiClient } from '../api/index.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { AppShell } from '../components/AppShell.tsx';
import {
  AvatarInitials,
  DangerButton,
  FieldError,
  FormInput,
  FormSelect,
  FormTextarea,
  Modal,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  StatusText,
  TableSkeleton,
} from '../components/UiPrimitives.tsx';
import {
  formatDateFr,
  formatDateTimeFr,
  formatFileSize,
  getOutcomeTextClass,
  getVerificationTextClass,
} from '../lib/format.ts';

const DETAIL_LABELS_FR: Record<string, string> = {
  academicYear: 'Année académique',
  copies: 'Nombre de copies',
  purpose: 'Motif',
  documentType: 'Type de document',
  course: 'Matière / UE',
  session: 'Session',
  markShown: 'Note affichée',
  markClaimed: 'Note réclamée',
  currentName: 'Nom enregistré',
  correctName: 'Nom correct',
  currentProgram: 'Filière actuelle',
  requestedProgram: 'Filière demandée',
  reason: 'Motivation',
  customSubject: 'Objet',
  customDescription: 'Détail',
};

const LIFECYCLE_STAGES = [
  { key: 'ROUTED', label: 'Orientée' },
  { key: 'IN_PROGRESS', label: 'En cours' },
  { key: 'PROCESSED', label: 'Traitée' },
  { key: 'CLOSED', label: 'Clôturée' },
] as const;

function getStageIndex(status: RequestStatus): number {
  switch (status) {
    case 'SUBMITTED':
    case 'ROUTED':
      return 0;
    case 'IN_PROGRESS':
    case 'PENDING_TRANSFER':
    case 'WAITING_STUDENT':
    case 'IN_VALIDATION':
      return 1;
    case 'PROCESSED':
      return 2;
    case 'CLOSED':
      return 3;
    default:
      return 0;
  }
}

export function RequestDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, settings, canDo } = useAuth();
  const { notify } = useToast();

  const [request, setRequest] = useState<RequestDTO | null>(null);
  const [events, setEvents] = useState<RequestEventDTO[]>([]);
  const [attachments, setAttachments] = useState<AttachmentDTO[]>([]);
  const [comments, setComments] = useState<RequestCommentDTO[]>([]);
  const [studentMsgs, setStudentMsgs] = useState<StudentMessageDTO[]>([]);
  const [verifications, setVerifications] = useState<VerificationRequestDTO[]>([]);
  const [entities, setEntities] = useState<EntityDTO[]>([]);
  const [directory, setDirectory] = useState<UserDTO[]>([]);
  const [teachers, setTeachers] = useState<UserDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [commentBody, setCommentBody] = useState('');
  const [studentMsgBody, setStudentMsgBody] = useState('');
  const [requestComplementFlag, setRequestComplementFlag] = useState(false);

  const [transferOpen, setTransferOpen] = useState(false);
  const [toEntityId, setToEntityId] = useState('');
  const [toUserId, setToUserId] = useState('');
  const [transferReason, setTransferReason] = useState('');

  const [respondOpen, setRespondOpen] = useState(false);
  const [responseText, setResponseText] = useState('');
  const [sendValidation, setSendValidation] = useState(false);

  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  const [verifOpen, setVerifOpen] = useState(false);
  const [verifTeacherId, setVerifTeacherId] = useState('');
  const [verifQuestion, setVerifQuestion] = useState('');
  const [verifDueDate, setVerifDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 4);
    return d.toISOString().slice(0, 10);
  });

  const [answerVerifTarget, setAnswerVerifTarget] = useState<VerificationRequestDTO | null>(null);
  const [ansOutcome, setAnsOutcome] = useState<VerificationOutcome>('CONFIRMED');
  const [ansMark, setAnsMark] = useState('');
  const [ansJustif, setAnsJustif] = useState('');

  const isStudent = user?.kind === 'STUDENT';
  const isTeacher = user?.kind === 'TEACHER';

  const loadAll = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setLoadError(null);
    try {
      const req = await apiClient.getRequest(id);
      setRequest(req);
      setResponseText(req.responseText ?? '');

      const [evts, atts, sMsgs] = await Promise.all([
        apiClient.getRequestEvents(id),
        apiClient.listAttachments(id),
        apiClient.listStudentMessages(id).catch(() => []),
      ]);
      setEvents(evts);
      setAttachments(atts);
      setStudentMsgs(sMsgs);

      if (!isStudent) {
        const [cmts, ents, dir] = await Promise.all([
          apiClient.listComments(id).catch(() => []),
          apiClient.listEntities(),
          apiClient.listDirectory(),
        ]);
        setComments(cmts);
        setEntities(ents);
        setDirectory(dir);
        if (isTeacher) {
          setToEntityId(user?.entityId ?? '');
        }
        if (user?.entityKind === 'DEPARTMENT' || isTeacher) {
          const vList = await apiClient.listVerifications().catch(() => []);
          setVerifications(vList.filter((v) => v.requestId === id));
          if (!isTeacher && user?.entityId) {
            const tList = await apiClient.listTeachers(user.entityId).catch(() => []);
            setTeachers(tList.filter((t) => t.isActive));
          }
        }
      }
    } catch (err) {
      setLoadError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [id, isStudent, isTeacher, user?.entityId, user?.entityKind]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>, visibility: 'STUDENT' | 'INTERNAL') => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !id) return;
    if (!(ALLOWED_UPLOAD_MIME_TYPES as readonly string[]).includes(file.type)) {
      notify('Formats autorisés : PDF, JPG, PNG.', 'error');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      notify('Taille maximale : 5 Mo.', 'error');
      return;
    }
    try {
      await apiClient.uploadAttachment(id, file, visibility);
      notify('Pièce jointe ajoutée.', 'success');
      await loadAll();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleTake = async () => {
    if (!id) return;
    try {
      await apiClient.takeRequest(id);
      notify('Requête prise en charge.', 'success');
      await loadAll();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleRespond = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    try {
      await apiClient.respondRequest(id, responseText, sendValidation);
      notify(sendValidation ? 'Transmise à l’Administration pour validation.' : 'Réponse enregistrée.', 'success');
      setRespondOpen(false);
      await loadAll();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleValidate = async (approved: boolean) => {
    if (!id) return;
    try {
      await apiClient.validateRequest(id, approved);
      notify(approved ? 'Requête validée.' : 'Requête renvoyée en traitement.', 'success');
      await loadAll();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleClose = async () => {
    if (!id) return;
    try {
      await apiClient.closeRequest(id);
      notify('Requête clôturée et étudiant notifié.', 'success');
      await loadAll();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    try {
      await apiClient.rejectRequest(id, rejectReason);
      notify('Requête rejetée.', 'success');
      setRejectOpen(false);
      setRejectReason('');
      await loadAll();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    try {
      await apiClient.createTransfer(id, toEntityId, transferReason, toUserId || null);
      notify('Demande de transfert envoyée.', 'success');
      setTransferOpen(false);
      setTransferReason('');
      setToUserId('');
      await loadAll();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !commentBody.trim()) return;
    try {
      await apiClient.addComment(id, commentBody.trim());
      setCommentBody('');
      await loadAll();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleSendStudentMsg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !studentMsgBody.trim()) return;
    try {
      await apiClient.addStudentMessage(id, studentMsgBody.trim(), !isStudent && requestComplementFlag);
      setStudentMsgBody('');
      setRequestComplementFlag(false);
      notify(isStudent ? 'Réponse envoyée.' : 'Message transmis à l’étudiant.', 'success');
      await loadAll();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleCreateVerif = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    try {
      await apiClient.createVerification(id, verifTeacherId, verifQuestion, verifDueDate);
      notify('Demande de vérification envoyée à l’enseignant.', 'success');
      setVerifOpen(false);
      setVerifQuestion('');
      await loadAll();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleAnswerVerif = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!answerVerifTarget) return;
    try {
      const parsedMark = ansMark.trim() === '' ? null : Number(ansMark);
      await apiClient.answerVerification(answerVerifTarget.id, ansOutcome, parsedMark, ansJustif);
      notify('Réponse de vérification transmise au département.', 'success');
      setAnswerVerifTarget(null);
      setAnsMark('');
      setAnsJustif('');
      await loadAll();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  if (loading) {
    return (
      <AppShell breadcrumb="Détail requête">
        <TableSkeleton rows={6} />
      </AppShell>
    );
  }

  if (loadError || !request) {
    return (
      <AppShell breadcrumb="Détail requête">
        <div className="surface-card p-10 text-center">
          <FieldError message={loadError || 'Requête introuvable.'} />
          <div className="mt-4">
            <Link to="/requests">
              <SecondaryButton>Retour à la liste</SecondaryButton>
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  const isClosed = request.status === 'CLOSED' || request.status === 'REJECTED';
  const hasTeacherVerif = verifications.some((v) => v.teacherId === user?.id);
  const policyRes = {
    studentId: request.studentId,
    currentEntityId: request.currentEntityId,
    assigneeId: request.assigneeId,
    typeCode: request.typeCode,
    hasTeacherVerification: hasTeacherVerif,
    isOpen: !isClosed,
  };

  const transferEntities = isTeacher
    ? entities.filter((e) => e.id === user?.entityId)
    : entities.filter((e) => e.isActive);
  const targetUsers = directory.filter((u) => u.entityId === toEntityId && u.id !== user?.id);
  const activeStage = getStageIndex(request.status);

  return (
    <AppShell breadcrumb={request.reference}>
      <div className="mb-4">
        <Link
          to="/requests"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#0F172A] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Retour aux requêtes
        </Link>
      </div>

      <PageHeader
        kicker={`${request.reference} · ${request.typeCode} (${request.typeLabelFr})`}
        title={request.subject}
        description={`Service en charge : ${request.currentEntityName} · Déposée le ${formatDateFr(request.createdAt)}`}
        action={<StatusText status={request.status} />}
      />

      {/* Lifecycle progress rail */}
      {request.status !== 'REJECTED' && (
        <div className="surface-card px-6 py-4 mb-6">
          <div className="grid grid-cols-4 gap-3">
            {LIFECYCLE_STAGES.map((st, idx) => {
              const done = idx < activeStage || request.status === 'CLOSED';
              const current = idx === activeStage && request.status !== 'CLOSED';
              return (
                <div key={st.key} className="space-y-2">
                  <div
                    className={`h-1 rounded-full ${
                      done ? 'bg-[#15803D]' : current ? 'bg-[#1D4ED8]' : 'bg-[#E2E8F0]'
                    }`}
                  />
                  <div className="flex items-center gap-1.5 text-xs">
                    {done && <Check className="w-3.5 h-3.5 text-[#15803D] shrink-0" />}
                    <span
                      className={
                        done
                          ? 'font-semibold text-[#15803D]'
                          : current
                            ? 'font-semibold text-[#0F172A]'
                            : 'text-[#94A3B8]'
                      }
                    >
                      {st.label}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
          {['PENDING_TRANSFER', 'IN_VALIDATION', 'WAITING_STUDENT'].includes(request.status) && (
            <p className="mt-3 pt-3 border-t border-[#EEF2F6] text-xs text-[#B45309] font-medium">
              {request.status === 'PENDING_TRANSFER'
                ? 'Étape intermédiaire : en attente de réponse au transfert.'
                : request.status === 'IN_VALIDATION'
                  ? 'Étape intermédiaire : en attente de validation par l’Administration.'
                  : 'Étape intermédiaire : en attente d’un complément de l’étudiant.'}
            </p>
          )}
        </div>
      )}

      {/* Action toolbar for internal actors */}
      {!isStudent && !isClosed && (
        <div className="flex flex-wrap items-center gap-2 mb-6">
          {canDo('REQUEST_TAKE', policyRes) && !request.assigneeId && request.status === 'ROUTED' && (
            <PrimaryButton onClick={handleTake}>Prendre en charge</PrimaryButton>
          )}
          {canDo('REQUEST_RESPOND', policyRes) &&
            ['IN_PROGRESS', 'WAITING_STUDENT'].includes(request.status) && (
              <PrimaryButton
                onClick={() => {
                  setSendValidation(request.validationRequired && !request.validatedAt);
                  setRespondOpen(true);
                }}
              >
                {request.validationRequired && !request.validatedAt
                  ? 'Soumettre en validation'
                  : 'Répondre / Traiter'}
              </PrimaryButton>
            )}
          {canDo('REQUEST_VALIDATE', policyRes) && request.status === 'IN_VALIDATION' && (
            <>
              <PrimaryButton onClick={() => handleValidate(true)}>Valider la requête</PrimaryButton>
              <SecondaryButton onClick={() => handleValidate(false)}>Retourner</SecondaryButton>
            </>
          )}
          {canDo('REQUEST_CLOSE', policyRes) && request.status === 'PROCESSED' && (
            <PrimaryButton onClick={handleClose}>Clôturer et notifier</PrimaryButton>
          )}
          {canDo('REQUEST_TRANSFER', policyRes) &&
            ['ROUTED', 'IN_PROGRESS', 'WAITING_STUDENT'].includes(request.status) && (
              <SecondaryButton onClick={() => setTransferOpen(true)}>Transférer</SecondaryButton>
            )}
          {canDo('VERIFICATION_CREATE', policyRes) && request.typeCode === 'R3' && (
            <SecondaryButton onClick={() => setVerifOpen(true)}>
              Demander une vérification
            </SecondaryButton>
          )}
          {settings.ENABLE_REJECTION &&
            canDo('REQUEST_REJECT', policyRes) &&
            ['ROUTED', 'IN_PROGRESS', 'IN_VALIDATION', 'WAITING_STUDENT'].includes(request.status) && (
              <DangerButton onClick={() => setRejectOpen(true)}>Rejeter</DangerButton>
            )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left main column */}
        <div className="lg:col-span-2 space-y-6">
          <section className="surface-card p-6 space-y-5">
            <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
              Détails de la demande
            </h2>
            <p className="text-sm text-[#334155] leading-relaxed whitespace-pre-wrap">
              {request.description}
            </p>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 pt-5 border-t border-[#EEF2F6] text-sm">
              {Object.entries(request.details).map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs font-medium text-[#64748B]">{DETAIL_LABELS_FR[k] ?? k}</dt>
                  <dd className="mt-1 font-medium text-[#0F172A] tabular-nums">
                    {v === null || v === undefined || v === '' ? 'Non renseigné' : String(v)}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {(request.responseText || request.rejectionReason) && (
            <section className="surface-card p-6">
              <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
                {request.rejectionReason ? 'Motif du rejet' : 'Réponse officielle'}
              </h2>
              <p className="mt-2.5 text-sm text-[#334155] leading-relaxed whitespace-pre-wrap">
                {request.rejectionReason ?? request.responseText}
              </p>
              {request.closedAt && (
                <p className="mt-3 text-xs font-mono text-[#64748B]">
                  Clôturée le {formatDateTimeFr(request.closedAt)}
                </p>
              )}
            </section>
          )}

          {settings.ENABLE_STUDENT_COMPLEMENT && (
            <section className="surface-card p-6 space-y-4">
              <div>
                <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
                  Échanges avec l’étudiant
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Visible par l’étudiant pour les demandes de complément et réponses associées.
                </p>
              </div>
              {studentMsgs.length === 0 ? (
                <p className="text-sm text-[#64748B]">Aucun échange de complément pour l’instant.</p>
              ) : (
                <div className="space-y-3">
                  {studentMsgs.map((m) => (
                    <div
                      key={m.id}
                      className={`p-4 rounded-lg border text-sm ${
                        m.direction === 'FROM_STUDENT'
                          ? 'bg-[#F8FAFC] border-[#E2E8F0]'
                          : 'bg-[#EFF6FF]/60 border-[#BFDBFE]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2 text-xs">
                          <AvatarInitials
                            name={m.authorName}
                            tone={m.direction === 'FROM_STUDENT' ? 'slate' : 'blue'}
                            size="xs"
                          />
                          <span className="font-semibold text-[#0F172A]">{m.authorName}</span>
                          <span className="text-[#64748B]">
                            · {m.direction === 'FROM_STUDENT' ? 'Étudiant' : 'Service'}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] tabular-nums text-[#64748B]">
                          {formatDateTimeFr(m.createdAt)}
                        </span>
                      </div>
                      <p className="text-[#334155] leading-relaxed whitespace-pre-wrap pl-8">
                        {m.body}
                      </p>
                    </div>
                  ))}
                </div>
              )}
              {canDo('REQUEST_STUDENT_MESSAGE_SEND', policyRes) && !isClosed && (
                <form onSubmit={handleSendStudentMsg} className="space-y-3 pt-3 border-t border-[#EEF2F6]">
                  <FormTextarea
                    rows={2}
                    value={studentMsgBody}
                    onChange={(e) => setStudentMsgBody(e.target.value)}
                    placeholder={
                      isStudent
                        ? 'Votre réponse au service…'
                        : 'Écrire un message visible par l’étudiant…'
                    }
                    required
                  />
                  <div className="flex items-center justify-between gap-3">
                    {!isStudent ? (
                      <label className="inline-flex items-center gap-2 text-xs text-[#475569] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={requestComplementFlag}
                          onChange={(e) => setRequestComplementFlag(e.target.checked)}
                          className="rounded border-[#CBD5E1] accent-[#1D4ED8]"
                        />
                        Passer au statut « Complément attendu »
                      </label>
                    ) : (
                      <span />
                    )}
                    <PrimaryButton type="submit" className="py-1.5 px-3.5 text-xs">
                      <Send className="w-3.5 h-3.5" />
                      Envoyer
                    </PrimaryButton>
                  </div>
                </form>
              )}
            </section>
          )}

          {!isStudent && verifications.length > 0 && (
            <section className="surface-card p-6 space-y-4">
              <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
                Vérifications enseignantes
              </h2>
              <div className="divide-y divide-[#EEF2F6]">
                {verifications.map((v) => (
                  <div key={v.id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <AvatarInitials name={v.teacherName} size="sm" />
                        <div>
                          <p className="text-sm font-medium text-[#0F172A]">{v.teacherName}</p>
                          <p className="text-xs text-[#64748B]">
                            Échéance : {formatDateFr(v.dueDate)}
                            {v.isOverdue && v.status === 'PENDING' ? ' · En retard' : ''}
                          </p>
                        </div>
                      </div>
                      <span className={`text-xs font-semibold ${getVerificationTextClass(v.status, v.isOverdue)}`}>
                        {v.isOverdue && v.status === 'PENDING'
                          ? 'En retard'
                          : VERIFICATION_STATUS_LABELS_FR[v.status]}
                      </span>
                    </div>
                    <p className="text-sm text-[#334155] leading-relaxed">{v.question}</p>
                    {v.status === 'ANSWERED' && v.outcome && (
                      <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-md p-3.5 text-xs space-y-1">
                        <p className={`font-semibold ${getOutcomeTextClass(v.outcome)}`}>
                          {VERIFICATION_OUTCOME_LABELS_FR[v.outcome]}
                          {v.proposedMark !== null ? ` · Note proposée : ${v.proposedMark}/20` : ''}
                        </p>
                        <p className="text-[#334155] leading-relaxed">{v.justification}</p>
                      </div>
                    )}
                    {v.status === 'PENDING' && v.teacherId === user?.id && (
                      <PrimaryButton
                        className="py-1.5 px-3.5 text-xs"
                        onClick={() => {
                          setAnswerVerifTarget(v);
                          setAnsOutcome('CONFIRMED');
                          setAnsMark(v.markClaimed !== null ? String(v.markClaimed) : '');
                        }}
                      >
                        Répondre à la vérification
                      </PrimaryButton>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {!isStudent && (
            <section className="surface-card p-6 space-y-4">
              <div>
                <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
                  Fil de discussion interne
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Réservé aux acteurs internes — jamais visible par l’étudiant.
                </p>
              </div>
              {comments.length === 0 ? (
                <p className="text-sm text-[#64748B]">Aucune note interne.</p>
              ) : (
                <div className="divide-y divide-[#EEF2F6]">
                  {comments.map((c) => (
                    <div key={c.id} className="py-3.5 first:pt-0 last:pb-0 text-sm">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2 text-xs">
                          <AvatarInitials name={c.authorName} size="xs" />
                          <span className="font-semibold text-[#0F172A]">{c.authorName}</span>
                          <span className="text-[#64748B]">· {c.authorRoleLabel}</span>
                        </div>
                        <span className="font-mono text-[11px] tabular-nums text-[#64748B]">
                          {formatDateTimeFr(c.createdAt)}
                        </span>
                      </div>
                      <p className="text-[#334155] leading-relaxed whitespace-pre-wrap pl-8">
                        {c.body}
                      </p>
                    </div>
                  ))}
                </div>
              )}
              {canDo('REQUEST_COMMENT_INTERNAL', policyRes) && (
                <form onSubmit={handleAddComment} className="flex gap-2 pt-3 border-t border-[#EEF2F6]">
                  <FormInput
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    placeholder="Ajouter une note interne…"
                    required
                  />
                  <SecondaryButton type="submit">Publier</SecondaryButton>
                </form>
              )}
            </section>
          )}
        </div>

        {/* Right inspector rail */}
        <div className="space-y-6">
          <section className="surface-card p-5 space-y-4">
            <h2 className="font-display text-sm font-semibold text-[#0F172A]">Fiche dossier</h2>
            <dl className="divide-y divide-[#EEF2F6] text-xs">
              <div className="py-2.5 first:pt-0">
                <dt className="text-[#64748B]">Étudiant</dt>
                <dd className="mt-1 flex items-center gap-2.5">
                  <AvatarInitials name={request.studentName} size="sm" />
                  <div>
                    <span className="font-medium text-[#0F172A] block">{request.studentName}</span>
                    <span className="font-mono text-[11px] text-[#64748B]">
                      {request.studentMatricule}
                    </span>
                  </div>
                </dd>
              </div>
              <div className="py-2.5">
                <dt className="text-[#64748B]">Département &amp; filière</dt>
                <dd className="mt-0.5 text-[#0F172A] font-medium">{request.departmentName}</dd>
                {request.programName && (
                  <dd className="text-[#64748B]">{request.programName}</dd>
                )}
              </div>
              <div className="py-2.5">
                <dt className="text-[#64748B]">Service actuel</dt>
                <dd className="mt-0.5 font-medium text-[#0F172A]">{request.currentEntityName}</dd>
              </div>
              <div className="py-2.5">
                <dt className="text-[#64748B]">Agent assigné</dt>
                <dd className="mt-0.5 text-[#0F172A]">{request.assigneeName ?? 'Non assigné'}</dd>
              </div>
              <div className="py-2.5 last:pb-0">
                <dt className="text-[#64748B]">Validation Administration</dt>
                <dd className="mt-0.5 text-[#0F172A]">
                  {request.validationRequired
                    ? request.validatedAt
                      ? `Validée le ${formatDateFr(request.validatedAt)}`
                      : 'Requise avant clôture'
                    : 'Non requise'}
                </dd>
              </div>
            </dl>
          </section>

          <section className="surface-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[#0F172A]">Pièces jointes</h2>
              {canDo('REQUEST_ATTACHMENT_ADD', policyRes) && !isClosed && (
                <label className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer">
                  <Paperclip className="w-3.5 h-3.5" />
                  Ajouter
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={(e) => handleUpload(e, 'STUDENT')}
                    className="sr-only"
                  />
                </label>
              )}
            </div>
            {attachments.length === 0 ? (
              <p className="text-xs text-[#64748B]">Aucune pièce jointe déposée.</p>
            ) : (
              <ul className="divide-y divide-[#EEF2F6]">
                {attachments.map((att) => (
                  <li key={att.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-[#0F172A] truncate">{att.originalName}</p>
                      <p className="text-[#64748B]">
                        {att.mimeType === 'application/pdf' ? 'PDF' : 'Image'} ·{' '}
                        <span className="font-mono">{formatFileSize(att.sizeBytes)}</span> ·{' '}
                        {att.visibility === 'INTERNAL' ? 'Interne' : 'Visible étudiant'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => apiClient.downloadAttachment(att).catch((e) => notify(e.message, 'error'))}
                      className="p-1.5 text-[#475569] hover:text-[#1D4ED8] hover:bg-[#F1F5F9] rounded-md shrink-0 cursor-pointer"
                      aria-label={`Télécharger ${att.originalName}`}
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="surface-card p-5 space-y-3">
            <h2 className="font-display text-sm font-semibold text-[#0F172A]">Historique d’audit</h2>
            <ol className="relative border-l border-[#E2E8F0] ml-1.5 space-y-4 pl-4">
              {events.map((ev) => (
                <li key={ev.id} className="relative text-xs space-y-0.5">
                  <span
                    className="absolute -left-[21px] top-1.5 w-2 h-2 rounded-full bg-white border-2 border-[#94A3B8]"
                    aria-hidden="true"
                  />
                  <p className="font-medium text-[#0F172A] leading-snug">
                    {ev.comment || ev.eventType}
                  </p>
                  <p className="text-[#64748B]">
                    {ev.actorName} ·{' '}
                    <span className="font-mono text-[11px] tabular-nums">
                      {formatDateTimeFr(ev.createdAt)}
                    </span>
                  </p>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>

      {/* Modals */}
      <Modal
        open={transferOpen}
        title="Transférer la requête"
        description="Le service destinataire devra accepter ou refuser le transfert avec motif."
        onClose={() => setTransferOpen(false)}
      >
        <form onSubmit={handleTransfer} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1.5">Service destinataire</label>
            <FormSelect
              value={toEntityId}
              onChange={(e) => {
                setToEntityId(e.target.value);
                setToUserId('');
              }}
              required
            >
              <option value="">Sélectionner un service…</option>
              {transferEntities.map((ent) => (
                <option key={ent.id} value={ent.id}>
                  {ent.name}
                </option>
              ))}
            </FormSelect>
          </div>
          {toEntityId && (
            <div>
              <label className="block text-sm font-medium text-[#0F172A] mb-1.5">
                Destinataire précis (optionnel)
              </label>
              <FormSelect value={toUserId} onChange={(e) => setToUserId(e.target.value)}>
                <option value="">File partagée du service</option>
                {targetUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.displayName} ({u.jobTitle || u.kind})
                  </option>
                ))}
              </FormSelect>
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1.5">Motif obligatoire</label>
            <FormTextarea
              rows={3}
              value={transferReason}
              onChange={(e) => setTransferReason(e.target.value)}
              required
              minLength={5}
            />
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton type="button" onClick={() => setTransferOpen(false)}>
              Annuler
            </SecondaryButton>
            <PrimaryButton type="submit">Envoyer le transfert</PrimaryButton>
          </div>
        </form>
      </Modal>

      <Modal
        open={respondOpen}
        title={sendValidation ? 'Soumettre à validation' : 'Enregistrer la réponse'}
        onClose={() => setRespondOpen(false)}
      >
        <form onSubmit={handleRespond} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1.5">
              Réponse destinée à l’étudiant
            </label>
            <FormTextarea
              rows={4}
              value={responseText}
              onChange={(e) => setResponseText(e.target.value)}
              required
              minLength={5}
            />
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton type="button" onClick={() => setRespondOpen(false)}>
              Annuler
            </SecondaryButton>
            <PrimaryButton type="submit">
              {sendValidation ? 'Transmettre à l’Administration' : 'Marquer traitée'}
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      <Modal open={rejectOpen} title="Rejeter la requête" onClose={() => setRejectOpen(false)}>
        <form onSubmit={handleReject} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1.5">Motif obligatoire</label>
            <FormTextarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              required
              minLength={5}
            />
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton type="button" onClick={() => setRejectOpen(false)}>
              Annuler
            </SecondaryButton>
            <DangerButton type="submit">Confirmer le rejet</DangerButton>
          </div>
        </form>
      </Modal>

      <Modal
        open={verifOpen}
        title="Demander une vérification enseignante"
        description="Envoyez une demande structurée de contrôle de note à un enseignant du département."
        onClose={() => setVerifOpen(false)}
      >
        <form onSubmit={handleCreateVerif} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1.5">Enseignant</label>
            <FormSelect
              value={verifTeacherId}
              onChange={(e) => setVerifTeacherId(e.target.value)}
              required
            >
              <option value="">Sélectionner…</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.displayName}
                </option>
              ))}
            </FormSelect>
          </div>
          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1.5">Date limite</label>
            <FormInput
              type="date"
              value={verifDueDate}
              onChange={(e) => setVerifDueDate(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1.5">Question</label>
            <FormTextarea
              rows={3}
              value={verifQuestion}
              onChange={(e) => setVerifQuestion(e.target.value)}
              placeholder="Précisez la copie ou le bordereau à vérifier…"
              required
              minLength={5}
            />
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton type="button" onClick={() => setVerifOpen(false)}>
              Annuler
            </SecondaryButton>
            <PrimaryButton type="submit">Envoyer la demande</PrimaryButton>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(answerVerifTarget)}
        title="Répondre à la vérification"
        onClose={() => setAnswerVerifTarget(null)}
      >
        <form onSubmit={handleAnswerVerif} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1.5">Résultat</label>
            <FormSelect
              value={ansOutcome}
              onChange={(e) => setAnsOutcome(e.target.value as VerificationOutcome)}
            >
              <option value="CONFIRMED">Note confirmée</option>
              <option value="TO_CORRECT">À corriger</option>
            </FormSelect>
          </div>
          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1.5">
              Note proposée (sur 20, optionnel)
            </label>
            <FormInput
              type="number"
              step="0.25"
              min={0}
              max={20}
              value={ansMark}
              onChange={(e) => setAnsMark(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1.5">Justification</label>
            <FormTextarea
              rows={3}
              value={ansJustif}
              onChange={(e) => setAnsJustif(e.target.value)}
              required
              minLength={5}
            />
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton type="button" onClick={() => setAnswerVerifTarget(null)}>
              Annuler
            </SecondaryButton>
            <PrimaryButton type="submit">Transmettre la réponse</PrimaryButton>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
