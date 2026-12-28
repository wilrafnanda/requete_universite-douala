import { useCallback, useEffect, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import {
  SAMPLE_REGISTRY_CSV,
  parseStudentRegistryCsv,
  type ParsedRegistryRow,
  type RegistryImportReport,
  type StudentRegistryDTO,
} from '../../shared/domain/index.ts';
import { apiClient } from '../api/index.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { AppShell } from '../components/AppShell.tsx';
import {
  EmptyState,
  FieldError,
  FormTextarea,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  TableSkeleton,
} from '../components/UiPrimitives.tsx';

export function RegistryImportPage() {
  const { canDo } = useAuth();
  const { notify } = useToast();
  const allowed = canDo('REGISTRY_IMPORT');

  const [registry, setRegistry] = useState<StudentRegistryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [csvText, setCsvText] = useState('');
  const [previewRows, setPreviewRows] = useState<ParsedRegistryRow[]>([]);
  const [headerError, setHeaderError] = useState<string | null>(null);
  const [report, setReport] = useState<RegistryImportReport | null>(null);
  const [importing, setImporting] = useState(false);

  const load = useCallback(async () => {
    if (!allowed) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setRegistry(await apiClient.listStudentRegistry());
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [allowed, notify]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAnalyze = (text: string) => {
    setCsvText(text);
    setReport(null);
    if (!text.trim()) {
      setPreviewRows([]);
      setHeaderError(null);
      return;
    }
    const parsed = parseStudentRegistryCsv(text);
    setHeaderError(parsed.headerError ?? null);
    setPreviewRows(parsed.rows);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    handleAnalyze(text);
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([SAMPLE_REGISTRY_CSV], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'modele-registre-etudiants.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleImport = async () => {
    if (!csvText.trim()) return;
    setImporting(true);
    try {
      const res = await apiClient.importStudentRegistryCsv(csvText);
      setReport(res);
      notify(`Import terminé : ${res.imported} ajouté(s), ${res.updated} mis à jour.`, 'success');
      await load();
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setImporting(false);
    }
  };

  if (!allowed) {
    return (
      <AppShell breadcrumb="Registre étudiants">
        <EmptyState
          title="Accès réservé"
          description="Seul l’administrateur de la Cellule informatique peut importer le registre étudiant."
        />
      </AppShell>
    );
  }

  return (
    <AppShell breadcrumb="Registre étudiants">
      <PageHeader
        kicker="Cellule informatique"
        title="Registre étudiant (import CSV)"
        description="Chargez la liste officielle des étudiants pour autoriser l’activation de leurs comptes par matricule."
        action={
          <SecondaryButton onClick={handleDownloadTemplate}>
            <Download className="w-4 h-4" />
            Télécharger le modèle CSV
          </SecondaryButton>
        }
      />

      <div className="space-y-6">
        <section className="surface-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
                Importer un fichier CSV
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Colonnes attendues :{' '}
                <span className="font-mono text-[#475569]">
                  matricule,last_name,first_name,birth_date,department_code,program_name,academic_year
                </span>
              </p>
            </div>
            <label className="inline-flex items-center gap-2 rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:bg-[#F8FAFC] hover:border-[#94A3B8] transition-colors cursor-pointer whitespace-nowrap shrink-0">
              <Upload className="w-4 h-4" />
              Choisir un fichier CSV
              <input type="file" accept=".csv,text/csv" onChange={handleFile} className="sr-only" />
            </label>
          </div>

          <FormTextarea
            rows={5}
            value={csvText}
            onChange={(e) => handleAnalyze(e.target.value)}
            placeholder={SAMPLE_REGISTRY_CSV}
            className="font-mono text-xs"
          />

          <div className="flex flex-wrap items-center gap-3">
            <PrimaryButton
              type="button"
              onClick={handleImport}
              disabled={importing || !csvText.trim() || Boolean(headerError)}
            >
              {importing ? 'Importation…' : 'Lancer l’import'}
            </PrimaryButton>
            <SecondaryButton type="button" onClick={() => handleAnalyze(SAMPLE_REGISTRY_CSV)}>
              Charger un exemple
            </SecondaryButton>
          </div>

          <FieldError message={headerError} />

          {previewRows.length > 0 && !report && (
            <div className="pt-4 border-t border-[#EEF2F6]">
              <p className="text-xs font-semibold text-[#475569] mb-2.5">
                Aperçu ({previewRows.length} ligne{previewRows.length > 1 ? 's' : ''},{' '}
                {previewRows.filter((r) => r.error).length} erreur(s) détectée(s))
              </p>
              <div className="overflow-x-auto border border-[#E2E8F0] rounded-md">
                <table className="w-full text-xs">
                  <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#64748B]">
                    <tr>
                      <th className="text-left px-3.5 py-2.5">Ligne</th>
                      <th className="text-left px-3.5 py-2.5">Matricule</th>
                      <th className="text-left px-3.5 py-2.5">Étudiant</th>
                      <th className="text-left px-3.5 py-2.5">Département</th>
                      <th className="text-left px-3.5 py-2.5">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F6]">
                    {previewRows.slice(0, 10).map((row) => (
                      <tr key={row.rowNumber}>
                        <td className="px-3.5 py-2.5 font-mono tabular-nums">{row.rowNumber}</td>
                        <td className="px-3.5 py-2.5 font-mono">{row.matricule}</td>
                        <td className="px-3.5 py-2.5 text-[#0F172A]">
                          {row.firstName} {row.lastName}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono">{row.departmentCode}</td>
                        <td className="px-3.5 py-2.5">
                          {row.error ? (
                            <span className="text-[#B91C1C] font-medium">{row.error}</span>
                          ) : (
                            <span className="text-[#15803D] font-medium">Valide</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {report && (
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-md p-4 text-xs space-y-2">
              <p className="font-semibold text-[#0F172A]">
                Rapport d’import : {report.imported} ajouté(s) · {report.updated} mis à jour ·{' '}
                {report.skipped} ignoré(s)
              </p>
              {report.errors.length > 0 && (
                <ul className="list-disc pl-5 text-[#B91C1C] space-y-0.5">
                  {report.errors.map((err, i) => (
                    <li key={i}>
                      Ligne {err.row} ({err.matricule || '—'}) : {err.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>

        <section className="surface-card overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E8F0] bg-[#F8FAFC]/50 flex items-center justify-between">
            <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
              Étudiants enregistrés
            </h2>
            <span className="font-mono text-xs tabular-nums text-[#64748B]">{registry.length} dossiers</span>
          </div>
          {loading ? (
            <div className="p-5">
              <TableSkeleton rows={5} />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-medium text-[#64748B]">
                  <tr>
                    <th className="text-left px-6 py-3">Matricule</th>
                    <th className="text-left px-4 py-3">Nom complet</th>
                    <th className="text-left px-4 py-3">Département / filière</th>
                    <th className="text-left px-4 py-3">Année</th>
                    <th className="text-right px-6 py-3">Compte</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F6]">
                  {registry.slice(0, 50).map((s) => (
                    <tr key={s.id} className="hover:bg-[#F8FAFC]/80 transition-colors">
                      <td className="px-6 py-3 font-mono text-xs font-medium text-[#0F172A]">{s.matricule}</td>
                      <td className="px-4 py-3 text-[#0F172A] font-medium">
                        {s.firstName} {s.lastName}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#475569]">
                        {s.departmentName} · {s.programName}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#64748B]">{s.academicYear}</td>
                      <td className="px-6 py-3 text-right text-xs font-semibold">
                        <span className={s.isActivated ? 'text-[#15803D]' : 'text-[#64748B]'}>
                          {s.isActivated ? 'Activé' : 'En attente'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
