import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Paperclip, X } from 'lucide-react';
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  MAX_UPLOAD_BYTES,
  validateRequestDetails,
  type RequestDTO,
  type RequestTypeDTO,
} from '../../shared/domain/index.ts';
import { apiClient } from '../api/index.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { AppShell } from '../components/AppShell.tsx';
import {
  FieldError,
  FormInput,
  FormSelect,
  FormTextarea,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
} from '../components/UiPrimitives.tsx';
import { formatFileSize } from '../lib/format.ts';

export function NewRequestPage() {
  const { user } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [types, setTypes] = useState<RequestTypeDTO[]>([]);
  const [selectedType, setSelectedType] = useState<RequestTypeDTO | null>(null);

  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [details, setDetails] = useState<Record<string, unknown>>({
    academicYear: '2025-2026',
    copies: 1,
    purpose: '',
    documentType: 'Relevé de notes',
    course: '',
    session: 'Semestre 1',
    markShown: '',
    markClaimed: '',
    currentName: user?.displayName ?? '',
    correctName: '',
    currentProgram: user?.programName ?? '',
    requestedProgram: '',
    reason: '',
    customSubject: '',
    customDescription: '',
  });
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<RequestDTO | null>(null);

  useEffect(() => {
    apiClient
      .listRequestTypes()
      .then((list) => setTypes(list.filter((t) => t.isActive)))
      .catch((err) => notify((err as Error).message, 'error'));
  }, [notify]);

  const resolvedRecipient = (t: RequestTypeDTO) =>
    t.targetKind === 'DEPARTMENT_OF_STUDENT'
      ? user?.entityName ?? 'Votre département'
      : t.targetEntityName ?? 'Service configuré';

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    const valid: File[] = [];
    for (const f of picked) {
      if (!(ALLOWED_UPLOAD_MIME_TYPES as readonly string[]).includes(f.type)) {
        notify(`Format non autorisé : ${f.name} (PDF, JPG ou PNG uniquement).`, 'error');
        continue;
      }
      if (f.size > MAX_UPLOAD_BYTES) {
        notify(`Fichier trop volumineux : ${f.name} (maximum 5 Mo).`, 'error');
        continue;
      }
      valid.push(f);
    }
    setFiles((prev) => [...prev, ...valid]);
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedType) return;
    setError(null);

    const check = validateRequestDetails(selectedType.code, details);
    if (!check.success) {
      setError(check.message);
      return;
    }

    setSubmitting(true);
    try {
      const req = await apiClient.createRequest({
        typeId: selectedType.id,
        subject: subject.trim() || selectedType.labelFr,
        description:
          description.trim() ||
          String(
            details.customDescription ||
              details.reason ||
              details.purpose ||
              selectedType.descriptionFr,
          ),
        details: check.data,
      });
      for (const file of files) {
        await apiClient.uploadAttachment(req.id, file, 'STUDENT');
      }
      setCreated(req);
      setStep(3);
      notify(`Requête ${req.reference} envoyée.`, 'success');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  if (user?.kind !== 'STUDENT') {
    return (
      <AppShell breadcrumb="Nouvelle requête">
        <div className="surface-card p-10 text-center">
          <p className="text-sm text-[#475569]">Seuls les étudiants peuvent soumettre une requête.</p>
          <div className="mt-4">
            <SecondaryButton onClick={() => navigate('/')}>Retour au tableau de bord</SecondaryButton>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell breadcrumb="Nouvelle requête">
      <PageHeader
        kicker="Dépôt étudiant"
        title="Nouvelle requête administrative"
        description="Votre dossier sera orienté automatiquement vers le service compétent selon sa nature."
      />

      {/* Editorial underline stepper */}
      <div className="grid grid-cols-3 gap-4 border-b border-[#E2E8F0] mb-7">
        {[
          { num: 1, label: '01. Type de requête' },
          { num: 2, label: '02. Formulaire et pièces' },
          { num: 3, label: '03. Confirmation' },
        ].map((s) => (
          <div
            key={s.num}
            className={`pb-3 text-xs sm:text-sm font-medium border-b-2 -mb-px transition-colors ${
              step === s.num
                ? 'border-[#1D4ED8] text-[#0F172A]'
                : step > s.num
                  ? 'border-[#15803D] text-[#15803D]'
                  : 'border-transparent text-[#94A3B8]'
            }`}
          >
            {s.label}
          </div>
        ))}
      </div>

      {step === 1 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {types.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setSelectedType(t);
                setSubject(t.labelFr);
                setError(null);
                setStep(2);
              }}
              className="group surface-card flex flex-col justify-between p-6 text-left hover:border-[#1D4ED8] transition-colors cursor-pointer"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-[#1D4ED8]">{t.code}</span>
                  <ArrowRight className="w-4 h-4 text-[#CBD5E1] group-hover:text-[#1D4ED8] group-hover:translate-x-0.5 transition-all" />
                </div>
                <h2 className="mt-2.5 font-display text-base font-semibold text-[#0F172A] leading-snug">
                  {t.labelFr}
                </h2>
                <p className="mt-2 text-sm text-[#475569] leading-relaxed">{t.descriptionFr}</p>
              </div>
              <div className="mt-5 pt-3.5 border-t border-[#EEF2F6] text-xs text-[#64748B]">
                Service cible :{' '}
                <span className="font-medium text-[#0F172A]">{resolvedRecipient(t)}</span>
                {t.requiresValidation && (
                  <span className="block mt-1 text-[#B45309] font-medium">
                    Validation administrative requise
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      )}

      {step === 2 && selectedType && (
        <form onSubmit={handleSubmit} className="max-w-2xl surface-card p-6 sm:p-8 space-y-6">
          <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#EEF2F6]">
            <div>
              <p className="text-xs font-medium text-[#64748B]">
                <span className="font-mono font-semibold text-[#1D4ED8]">{selectedType.code}</span> ·
                Orientée vers {resolvedRecipient(selectedType)}
              </p>
              <h2 className="mt-1 font-display text-xl font-semibold text-[#0F172A]">
                {selectedType.labelFr}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#475569] hover:text-[#0F172A] whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Changer
            </button>
          </div>

          <div>
            <label htmlFor="req-subject" className="block text-sm font-medium text-[#0F172A] mb-1.5">
              Objet de la requête
            </label>
            <FormInput
              id="req-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              required
            />
          </div>

          {selectedType.code === 'R1' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1.5">Année académique</label>
                <FormInput
                  value={String(details.academicYear ?? '')}
                  onChange={(e) => setDetails({ ...details, academicYear: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1.5">Nombre de copies</label>
                <FormInput
                  type="number"
                  min={1}
                  max={5}
                  value={String(details.copies ?? 1)}
                  onChange={(e) => setDetails({ ...details, copies: Number(e.target.value) })}
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-[#0F172A] mb-1.5">Motif</label>
                <FormInput
                  value={String(details.purpose ?? '')}
                  onChange={(e) => setDetails({ ...details, purpose: e.target.value })}
                  placeholder="ex. Dossier de bourse, ouverture de compte bancaire…"
                  required
                />
              </div>
            </div>
          )}

          {selectedType.code === 'R2' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1.5">Type de document</label>
                <FormSelect
                  value={String(details.documentType ?? 'Relevé de notes')}
                  onChange={(e) => setDetails({ ...details, documentType: e.target.value })}
                >
                  <option value="Relevé de notes">Relevé de notes</option>
                  <option value="Attestation de réussite">Attestation de réussite</option>
                  <option value="Diplôme">Diplôme</option>
                  <option value="Carte étudiante">Carte étudiante</option>
                  <option value="Autre document">Autre document</option>
                </FormSelect>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1.5">Année académique</label>
                <FormInput
                  value={String(details.academicYear ?? '')}
                  onChange={(e) => setDetails({ ...details, academicYear: e.target.value })}
                  required
                />
              </div>
            </div>
          )}

          {selectedType.code === 'R3' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1.5">Matière / UE</label>
                <FormInput
                  value={String(details.course ?? '')}
                  onChange={(e) => setDetails({ ...details, course: e.target.value })}
                  placeholder="ex. Algorithmique Avancée (INF-302)"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1.5">Session</label>
                <FormSelect
                  value={String(details.session ?? 'Semestre 1')}
                  onChange={(e) => setDetails({ ...details, session: e.target.value })}
                >
                  <option value="Semestre 1">Semestre 1</option>
                  <option value="Semestre 2">Semestre 2</option>
                  <option value="Normale">Session normale</option>
                  <option value="Rattrapage">Rattrapage</option>
                </FormSelect>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1.5">
                  Note affichée (optionnel)
                </label>
                <FormInput
                  type="number"
                  step="0.25"
                  min={0}
                  max={20}
                  value={String(details.markShown ?? '')}
                  onChange={(e) => setDetails({ ...details, markShown: e.target.value })}
                  placeholder="Laisser vide si absente"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1.5">
                  Note réclamée (optionnel)
                </label>
                <FormInput
                  type="number"
                  step="0.25"
                  min={0}
                  max={20}
                  value={String(details.markClaimed ?? '')}
                  onChange={(e) => setDetails({ ...details, markClaimed: e.target.value })}
                  placeholder="ex. 14.5"
                />
              </div>
            </div>
          )}

          {selectedType.code === 'R4' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1.5">Nom enregistré</label>
                <FormInput
                  value={String(details.currentName ?? '')}
                  onChange={(e) => setDetails({ ...details, currentName: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1.5">Nom correct souhaité</label>
                <FormInput
                  value={String(details.correctName ?? '')}
                  onChange={(e) => setDetails({ ...details, correctName: e.target.value })}
                  required
                />
              </div>
            </div>
          )}

          {selectedType.code === 'R5' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-[#0F172A] mb-1.5">Filière actuelle</label>
                  <FormInput
                    value={String(details.currentProgram ?? '')}
                    onChange={(e) => setDetails({ ...details, currentProgram: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#0F172A] mb-1.5">Filière demandée</label>
                  <FormInput
                    value={String(details.requestedProgram ?? '')}
                    onChange={(e) => setDetails({ ...details, requestedProgram: e.target.value })}
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1.5">Motivation</label>
                <FormTextarea
                  rows={3}
                  value={String(details.reason ?? '')}
                  onChange={(e) => setDetails({ ...details, reason: e.target.value })}
                  placeholder="Expliquez les raisons de votre demande de changement…"
                  required
                />
              </div>
            </div>
          )}

          {selectedType.code === 'R6' && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1.5">Objet précis</label>
                <FormInput
                  value={String(details.customSubject ?? '')}
                  onChange={(e) => setDetails({ ...details, customSubject: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1.5">Détail de la demande</label>
                <FormTextarea
                  rows={4}
                  value={String(details.customDescription ?? '')}
                  onChange={(e) => setDetails({ ...details, customDescription: e.target.value })}
                  required
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="req-desc" className="block text-sm font-medium text-[#0F172A] mb-1.5">
              Précisions complémentaires
            </label>
            <FormTextarea
              id="req-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ajoutez tout contexte utile pour accélérer le traitement…"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#0F172A] mb-1.5">
              Pièces jointes (PDF, JPG, PNG · max 5 Mo par fichier)
            </label>
            <label className="inline-flex items-center gap-2 rounded-md border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer">
              <Paperclip className="w-4 h-4 text-[#475569]" />
              Ajouter un justificatif
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                multiple
                onChange={handleFilePick}
                className="sr-only"
              />
            </label>
            {files.length > 0 && (
              <ul className="mt-3 divide-y divide-[#EEF2F6] border border-[#E2E8F0] rounded-md">
                {files.map((f, idx) => (
                  <li key={`${f.name}-${idx}`} className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                    <span className="truncate text-[#0F172A] font-medium">
                      {f.name}{' '}
                      <span className="font-mono font-normal text-[#64748B]">
                        · {formatFileSize(f.size)}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-[#64748B] hover:text-[#B91C1C] ml-2 cursor-pointer"
                      aria-label={`Retirer ${f.name}`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <FieldError message={error} />

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#EEF2F6]">
            <SecondaryButton type="button" onClick={() => setStep(1)}>
              Retour
            </SecondaryButton>
            <PrimaryButton type="submit" disabled={submitting}>
              {submitting ? 'Envoi en cours…' : 'Soumettre la requête'}
            </PrimaryButton>
          </div>
        </form>
      )}

      {step === 3 && created && (
        <div className="max-w-lg surface-card p-10 text-center">
          <div className="w-11 h-11 rounded-full bg-[#DCFCE7] text-[#15803D] flex items-center justify-center mx-auto">
            <Check className="w-5 h-5" />
          </div>
          <h2 className="mt-5 font-display text-xl font-semibold text-[#0F172A]">
            Requête transmise
          </h2>
          <p className="mt-2 text-sm text-[#475569]">
            Référence :{' '}
            <span className="font-mono font-semibold text-[#0F172A]">{created.reference}</span>
          </p>
          <p className="mt-1 text-sm text-[#64748B]">
            Orientée automatiquement vers{' '}
            <span className="font-medium text-[#0F172A]">{created.currentEntityName}</span>.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link to={`/requests/${created.id}`}>
              <PrimaryButton>Suivre cette requête</PrimaryButton>
            </Link>
            <Link to="/requests">
              <SecondaryButton>Voir toutes mes requêtes</SecondaryButton>
            </Link>
          </div>
        </div>
      )}
    </AppShell>
  );
}
