import { studentRegistryRowSchema } from './schemas.ts';
import type { RegistryImportReport } from './types.ts';

export interface ParsedRegistryRow {
  rowNumber: number;
  matricule: string;
  lastName: string;
  firstName: string;
  birthDate: string | null;
  departmentCode: string;
  programName: string;
  academicYear: string;
  error?: string;
}

export function parseCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseStudentRegistryCsv(rawCsv: string): {
  rows: ParsedRegistryRow[];
  delimiter: string;
  headerError?: string;
} {
  const lines = rawCsv
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return {
      rows: [],
      delimiter: ',',
      headerError: 'Le fichier CSV doit contenir une ligne d’en-tête et au moins un étudiant.',
    };
  }

  const headerLine = lines[0];
  const delimiter = headerLine.includes(';') && !headerLine.includes(',') ? ';' : ',';
  const headers = parseCsvLine(headerLine, delimiter).map((h) => h.toLowerCase().trim());

  const required = [
    'matricule',
    'last_name',
    'first_name',
    'department_code',
    'program_name',
    'academic_year',
  ];
  const missing = required.filter((col) => !headers.includes(col));
  if (missing.length > 0) {
    return {
      rows: [],
      delimiter,
      headerError: `Colonnes obligatoires manquantes : ${missing.join(', ')}.`,
    };
  }

  const rows: ParsedRegistryRow[] = [];
  const seenMatricules = new Set<string>();

  for (let i = 1; i < lines.length; i += 1) {
    const values = parseCsvLine(lines[i], delimiter);
    const raw: Record<string, string> = {};
    headers.forEach((h, idx) => {
      raw[h] = values[idx] ?? '';
    });

    const parsed = studentRegistryRowSchema.safeParse(raw);
    if (!parsed.success) {
      rows.push({
        rowNumber: i + 1,
        matricule: (raw.matricule ?? '').toUpperCase(),
        lastName: raw.last_name ?? '',
        firstName: raw.first_name ?? '',
        birthDate: raw.birth_date || null,
        departmentCode: (raw.department_code ?? '').toUpperCase(),
        programName: raw.program_name ?? '',
        academicYear: raw.academic_year ?? '',
        error: parsed.error.issues[0]?.message ?? 'Ligne invalide.',
      });
      continue;
    }

    const matricule = parsed.data.matricule.toUpperCase();
    if (seenMatricules.has(matricule)) {
      rows.push({
        rowNumber: i + 1,
        matricule,
        lastName: parsed.data.last_name,
        firstName: parsed.data.first_name,
        birthDate: parsed.data.birth_date || null,
        departmentCode: parsed.data.department_code.toUpperCase(),
        programName: parsed.data.program_name,
        academicYear: parsed.data.academic_year,
        error: `Matricule en doublon dans le fichier (${matricule}).`,
      });
      continue;
    }
    seenMatricules.add(matricule);

    rows.push({
      rowNumber: i + 1,
      matricule,
      lastName: parsed.data.last_name,
      firstName: parsed.data.first_name,
      birthDate: parsed.data.birth_date || null,
      departmentCode: parsed.data.department_code.toUpperCase(),
      programName: parsed.data.program_name,
      academicYear: parsed.data.academic_year,
    });
  }

  return { rows, delimiter };
}

export const SAMPLE_REGISTRY_CSV = [
  'matricule,last_name,first_name,birth_date,department_code,program_name,academic_year',
  '2026INFO101,Diallo,Aminata,2005-03-14,DEPT-INFO,Licence Informatique,2025-2026',
  '2026INFO102,Moreau,Julien,2004-11-02,DEPT-INFO,Master Génie Logiciel,2025-2026',
  '2026MATH101,Benali,Youssef,2005-07-21,DEPT-MATH,Licence Mathématiques,2025-2026',
  '2026PHYS101,Laurent,Claire,2004-01-09,DEPT-PHYS,Licence Physique,2025-2026',
].join('\n');

export function buildEmptyImportReport(totalRows = 0): RegistryImportReport {
  return { totalRows, imported: 0, updated: 0, skipped: 0, errors: [] };
}
