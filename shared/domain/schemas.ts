import { z } from 'zod';
import type { RequestTypeCode } from './types.ts';

// Type-specific detail schemas (R1 to R6) with French error messages
export const r1DetailsSchema = z.object({
  academicYear: z.string().trim().min(4, "Indiquez l'année académique (ex. 2025-2026).").max(20),
  copies: z.coerce
    .number()
    .int('Le nombre de copies doit être un entier.')
    .min(1, 'Minimum 1 copie.')
    .max(5, 'Maximum 5 copies.'),
  purpose: z.string().trim().min(3, 'Précisez le motif de la demande.').max(200),
});

export const r2DetailsSchema = z.object({
  documentType: z.enum(
    ['Relevé de notes', 'Attestation de réussite', 'Diplôme', 'Carte étudiante', 'Autre document'],
    { message: 'Sélectionnez le type de document.' },
  ),
  academicYear: z.string().trim().min(4, "Indiquez l'année académique.").max(20),
});

const nullableMark = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(val);
    return Number.isNaN(n) ? NaN : n;
  })
  .refine((val) => val === null || (!Number.isNaN(val) && val >= 0 && val <= 20), {
    message: 'La note doit être comprise entre 0 et 20.',
  });

export const r3DetailsSchema = z.object({
  course: z.string().trim().min(2, 'Indiquez la matière ou UE concernée.').max(150),
  session: z.enum(['Normale', 'Rattrapage', 'Semestre 1', 'Semestre 2'], {
    message: 'Sélectionnez la session.',
  }),
  markShown: nullableMark,
  markClaimed: nullableMark,
});

export const r4DetailsSchema = z.object({
  currentName: z.string().trim().min(2, 'Indiquez le nom actuellement enregistré.').max(150),
  correctName: z.string().trim().min(2, 'Indiquez le nom correct souhaité.').max(150),
});

export const r5DetailsSchema = z.object({
  currentProgram: z.string().trim().min(2, 'Indiquez votre filière actuelle.').max(150),
  requestedProgram: z.string().trim().min(2, 'Indiquez la filière demandée.').max(150),
  reason: z.string().trim().min(10, 'Expliquez votre motivation (10 caractères minimum).').max(800),
});

export const r6DetailsSchema = z.object({
  customSubject: z.string().trim().min(3, "Indiquez l'objet précis.").max(150),
  customDescription: z
    .string()
    .trim()
    .min(10, 'Décrivez votre demande (10 caractères minimum).')
    .max(2000),
});

export const REQUEST_DETAILS_SCHEMAS: Record<RequestTypeCode, z.ZodType<Record<string, unknown>>> = {
  R1: r1DetailsSchema,
  R2: r2DetailsSchema,
  R3: r3DetailsSchema,
  R4: r4DetailsSchema,
  R5: r5DetailsSchema,
  R6: r6DetailsSchema,
};

export function validateRequestDetails(
  code: RequestTypeCode,
  details: unknown,
): { success: true; data: Record<string, unknown> } | { success: false; message: string; issues: z.ZodIssue[] } {
  const schema = REQUEST_DETAILS_SCHEMAS[code];
  const parsed = schema.safeParse(details);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? 'Champs spécifiques invalides.',
      issues: parsed.error.issues,
    };
  }
  return { success: true, data: parsed.data };
}

// Auth schemas
export const loginSchema = z.object({
  login: z.string().trim().min(2, 'Veuillez saisir votre identifiant ou matricule.').max(80),
  password: z.string().min(1, 'Veuillez saisir votre mot de passe.').max(128),
});

export const activateStudentSchema = z
  .object({
    matricule: z.string().trim().min(4, 'Matricule invalide.').max(40),
    password: z.string().min(8, 'Le mot de passe doit contenir au moins 8 caractères.').max(128),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Les mots de passe ne correspondent pas.',
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Saisissez votre mot de passe actuel.').max(128),
    newPassword: z.string().min(8, 'Minimum 8 caractères.').max(128),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Les mots de passe ne correspondent pas.',
  });

// Request actions
export const createRequestSchema = z.object({
  typeId: z.string().trim().min(1, 'Sélectionnez un type de requête.'),
  subject: z.string().trim().min(3, "L'objet doit contenir au moins 3 caractères.").max(180),
  description: z.string().trim().min(5, 'Ajoutez une description claire.').max(3000),
  details: z.record(z.string(), z.unknown()),
});

export const respondRequestSchema = z.object({
  responseText: z.string().trim().min(5, 'Saisissez la réponse destinée à l’étudiant.').max(4000),
  submitForValidation: z.boolean().optional(),
});

export const validateRequestSchema = z.object({
  approved: z.boolean().default(true),
  comment: z.string().trim().max(1000).optional(),
});

export const rejectRequestSchema = z.object({
  reason: z.string().trim().min(5, 'Indiquez un motif de rejet obligatoire.').max(1500),
});

export const closeRequestSchema = z.object({
  responseText: z.string().trim().max(4000).optional(),
});

// Transfers
export const createTransferSchema = z.object({
  toEntityId: z.string().trim().min(1, 'Choisissez un service destinataire.'),
  toUserId: z.string().trim().nullable().optional(),
  reason: z.string().trim().min(5, 'Un motif de transfert est obligatoire.').max(1000),
});

export const refuseTransferSchema = z.object({
  reason: z.string().trim().min(5, 'Un motif de refus est obligatoire.').max(1000),
});

// Threads & messaging
export const commentSchema = z.object({
  body: z.string().trim().min(1, 'Le message ne peut pas être vide.').max(3000),
});

export const studentMessageSchema = z.object({
  body: z.string().trim().min(1, 'Le message ne peut pas être vide.').max(3000),
  requestComplement: z.boolean().optional(),
});

export const createConversationSchema = z.object({
  subject: z.string().trim().min(2, 'Indiquez un objet.').max(180),
  participantIds: z.array(z.string().trim().min(1)).min(1, 'Sélectionnez au moins un destinataire.'),
  requestId: z.string().trim().nullable().optional(),
  body: z.string().trim().min(1, 'Écrivez un premier message.').max(3000),
});

export const sendMessageSchema = z.object({
  body: z.string().trim().min(1, 'Le message ne peut pas être vide.').max(3000),
});

// Verification requests
export const createVerificationSchema = z.object({
  teacherId: z.string().trim().min(1, 'Sélectionnez un enseignant.'),
  question: z.string().trim().min(5, 'Formulez la question de vérification.').max(2000),
  dueDate: z.string().trim().min(8, 'Indiquez une date limite.'),
});

export const answerVerificationSchema = z.object({
  outcome: z.enum(['CONFIRMED', 'TO_CORRECT'], { message: 'Sélectionnez un résultat.' }),
  proposedMark: nullableMark,
  justification: z.string().trim().min(5, 'Ajoutez une justification.').max(2000),
});

// Account management
export const createStaffAccountSchema = z.object({
  displayName: z.string().trim().min(2, 'Indiquez le nom complet.').max(120),
  login: z
    .string()
    .trim()
    .min(3, 'Identifiant : minimum 3 caractères.')
    .max(60)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Utilisez uniquement des lettres, chiffres, points, tirets.'),
  password: z.string().min(8, 'Mot de passe initial : minimum 8 caractères.').max(128),
  jobTitle: z.string().trim().max(100).optional(),
});

export const patchUserSchema = z.object({
  isActive: z.boolean().optional(),
  resetPassword: z.string().min(8, 'Minimum 8 caractères.').max(128).optional(),
  displayName: z.string().trim().min(2).max(120).optional(),
  jobTitle: z.string().trim().max(100).optional(),
});

// Admin config
export const patchRequestTypeSchema = z.object({
  labelFr: z.string().trim().min(2).max(150).optional(),
  targetKind: z.enum(['DEPARTMENT_OF_STUDENT', 'ENTITY']).optional(),
  targetEntityId: z.string().trim().nullable().optional(),
  requiresValidation: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export const patchSettingsSchema = z.object({
  ENABLE_REJECTION: z.boolean().optional(),
  ENABLE_STUDENT_COMPLEMENT: z.boolean().optional(),
});

// Student registry CSV import row
export const studentRegistryRowSchema = z.object({
  matricule: z.string().trim().min(4, 'Matricule requis (min 4 caractères).').max(40),
  last_name: z.string().trim().min(1, 'Nom requis.').max(100),
  first_name: z.string().trim().min(1, 'Prénom requis.').max(100),
  birth_date: z.string().trim().optional().default(''),
  department_code: z.string().trim().min(2, 'Code département requis.').max(30),
  program_name: z.string().trim().min(2, 'Filière requise.').max(120),
  academic_year: z.string().trim().min(4, 'Année académique requise.').max(20),
});

export const ALLOWED_UPLOAD_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
