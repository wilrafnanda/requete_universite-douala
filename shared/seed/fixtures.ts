import type {
  AppSettingsDTO,
  AttachmentDTO,
  ConversationDTO,
  EntityDTO,
  MessageDTO,
  NotificationDTO,
  ProgramDTO,
  RequestCommentDTO,
  RequestDTO,
  RequestEventDTO,
  RequestTypeDTO,
  StudentMessageDTO,
  StudentRegistryDTO,
  TransferDTO,
  UserDTO,
  VerificationRequestDTO,
} from '../domain/types.ts';

function daysAgo(days: number, hour = 9): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, 15, 0, 0);
  return d.toISOString();
}

function daysFromNow(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(17, 0, 0, 0);
  return d.toISOString();
}

export interface SeedBundle {
  entities: EntityDTO[];
  programs: ProgramDTO[];
  studentRegistry: StudentRegistryDTO[];
  users: Array<UserDTO & { demoPasswordHint?: string }>;
  requestTypes: RequestTypeDTO[];
  settings: AppSettingsDTO;
  requests: RequestDTO[];
  attachments: AttachmentDTO[];
  events: RequestEventDTO[];
  transfers: TransferDTO[];
  comments: RequestCommentDTO[];
  studentMessages: StudentMessageDTO[];
  verifications: VerificationRequestDTO[];
  conversations: ConversationDTO[];
  conversationParticipants: Array<{ conversationId: string; userId: string; lastReadAt: string | null }>;
  messages: MessageDTO[];
  notifications: NotificationDTO[];
}

export function createSeedBundle(): SeedBundle {
  const tBase = daysAgo(30);

  // Entities (3 departments + Scolarité + IT Unit + Administration)
  const entities: EntityDTO[] = [
    {
      id: 'ent-dept-info',
      kind: 'DEPARTMENT',
      name: 'Département Informatique',
      code: 'DEPT-INFO',
      isActive: true,
      createdAt: tBase,
      updatedAt: tBase,
    },
    {
      id: 'ent-dept-math',
      kind: 'DEPARTMENT',
      name: 'Département Mathématiques',
      code: 'DEPT-MATH',
      isActive: true,
      createdAt: tBase,
      updatedAt: tBase,
    },
    {
      id: 'ent-dept-phys',
      kind: 'DEPARTMENT',
      name: 'Département Physique',
      code: 'DEPT-PHYS',
      isActive: true,
      createdAt: tBase,
      updatedAt: tBase,
    },
    {
      id: 'ent-scolarite',
      kind: 'SCOLARITE',
      name: 'Scolarité',
      code: 'SCOL',
      isActive: true,
      createdAt: tBase,
      updatedAt: tBase,
    },
    {
      id: 'ent-it',
      kind: 'IT_UNIT',
      name: 'Cellule informatique',
      code: 'IT',
      isActive: true,
      createdAt: tBase,
      updatedAt: tBase,
    },
    {
      id: 'ent-admin',
      kind: 'ADMINISTRATION',
      name: 'Administration',
      code: 'ADMIN',
      isActive: true,
      createdAt: tBase,
      updatedAt: tBase,
    },
  ];

  // 2 programs per department
  const programs: ProgramDTO[] = [
    { id: 'prog-info-l', name: 'Licence Informatique', departmentId: 'ent-dept-info', createdAt: tBase, updatedAt: tBase },
    { id: 'prog-info-m', name: 'Master Génie Logiciel', departmentId: 'ent-dept-info', createdAt: tBase, updatedAt: tBase },
    { id: 'prog-math-l', name: 'Licence Mathématiques', departmentId: 'ent-dept-math', createdAt: tBase, updatedAt: tBase },
    { id: 'prog-math-m', name: 'Master Statistiques Appliquées', departmentId: 'ent-dept-math', createdAt: tBase, updatedAt: tBase },
    { id: 'prog-phys-l', name: 'Licence Physique', departmentId: 'ent-dept-phys', createdAt: tBase, updatedAt: tBase },
    { id: 'prog-phys-m', name: 'Master Énergétique', departmentId: 'ent-dept-phys', createdAt: tBase, updatedAt: tBase },
  ];

  const entityById = new Map(entities.map((e) => [e.id, e]));
  const programById = new Map(programs.map((p) => [p.id, p]));

  // 30 student registry records (10 already activated)
  const rawStudents: Array<[string, string, string, string, string, string, boolean]> = [
    // Informatique (10)
    ['2025INFO001', 'Bensaid', 'Amine', '2004-05-12', 'ent-dept-info', 'prog-info-l', true],
    ['2025INFO002', 'Lefèvre', 'Camille', '2004-08-23', 'ent-dept-info', 'prog-info-l', true],
    ['2025INFO003', 'Ndiaye', 'Moussa', '2003-11-04', 'ent-dept-info', 'prog-info-m', true],
    ['2025INFO004', 'Dupont', 'Léa', '2004-02-19', 'ent-dept-info', 'prog-info-m', true],
    ['2025INFO005', 'Kone', 'Awa', '2005-01-30', 'ent-dept-info', 'prog-info-l', false],
    ['2025INFO006', 'Bernard', 'Lucas', '2004-09-14', 'ent-dept-info', 'prog-info-l', false],
    ['2025INFO007', 'Haddad', 'Sami', '2003-07-08', 'ent-dept-info', 'prog-info-m', false],
    ['2025INFO008', 'Petit', 'Inès', '2005-03-22', 'ent-dept-info', 'prog-info-l', false],
    ['2025INFO009', 'Tchoua', 'Kevin', '2004-06-11', 'ent-dept-info', 'prog-info-m', false],
    ['2025INFO010', 'Martin', 'Sarah', '2005-04-05', 'ent-dept-info', 'prog-info-l', false],
    // Mathématiques (10)
    ['2025MATH001', 'Chérif', 'Salma', '2004-12-03', 'ent-dept-math', 'prog-math-l', true],
    ['2025MATH002', 'Roux', 'Thomas', '2003-10-17', 'ent-dept-math', 'prog-math-m', true],
    ['2025MATH003', 'Traoré', 'Ibrahim', '2004-04-27', 'ent-dept-math', 'prog-math-l', true],
    ['2025MATH004', 'Girard', 'Manon', '2005-02-09', 'ent-dept-math', 'prog-math-l', false],
    ['2025MATH005', 'Mansouri', 'Nadia', '2003-08-18', 'ent-dept-math', 'prog-math-m', false],
    ['2025MATH006', 'Robert', 'Hugo', '2004-07-29', 'ent-dept-math', 'prog-math-l', false],
    ['2025MATH007', 'Sow', 'Fatou', '2005-05-16', 'ent-dept-math', 'prog-math-l', false],
    ['2025MATH008', 'Blanc', 'Antoine', '2003-09-25', 'ent-dept-math', 'prog-math-m', false],
    ['2025MATH009', 'Khelifi', 'Rania', '2004-11-30', 'ent-dept-math', 'prog-math-l', false],
    ['2025MATH010', 'Fournier', 'Emma', '2005-06-14', 'ent-dept-math', 'prog-math-m', false],
    // Physique (10)
    ['2025PHYS001', 'Belaid', 'Yanis', '2004-03-07', 'ent-dept-phys', 'prog-phys-l', true],
    ['2025PHYS002', 'Mercier', 'Chloé', '2003-12-19', 'ent-dept-phys', 'prog-phys-m', true],
    ['2025PHYS003', 'Ouedraogo', 'Paul', '2004-08-01', 'ent-dept-phys', 'prog-phys-l', true],
    ['2025PHYS004', 'Lambert', 'Zoé', '2005-01-11', 'ent-dept-phys', 'prog-phys-l', false],
    ['2025PHYS005', 'Amrani', 'Karim', '2003-06-28', 'ent-dept-phys', 'prog-phys-m', false],
    ['2025PHYS006', 'Faure', 'Mathilde', '2004-10-06', 'ent-dept-phys', 'prog-phys-l', false],
    ['2025PHYS007', 'Mbappe', 'Daniel', '2005-02-24', 'ent-dept-phys', 'prog-phys-l', false],
    ['2025PHYS008', 'Andre', 'Louise', '2003-04-15', 'ent-dept-phys', 'prog-phys-m', false],
    ['2025PHYS009', 'Ziani', 'Mehdi', '2004-07-02', 'ent-dept-phys', 'prog-phys-l', false],
    ['2025PHYS010', 'Garnier', 'Alice', '2005-09-10', 'ent-dept-phys', 'prog-phys-m', false],
  ];

  const studentRegistry: StudentRegistryDTO[] = rawStudents.map((s, idx) => ({
    id: `reg-${String(idx + 1).padStart(3, '0')}`,
    matricule: s[0],
    lastName: s[1],
    firstName: s[2],
    birthDate: s[3],
    departmentId: s[4],
    departmentName: entityById.get(s[4])?.name,
    programId: s[5],
    programName: programById.get(s[5])?.name,
    academicYear: '2025-2026',
    isActivated: s[6],
    createdAt: tBase,
    updatedAt: tBase,
  }));

  const makeStaff = (
    id: string,
    kind: UserDTO['kind'],
    login: string,
    displayName: string,
    entityId: string,
    jobTitle: string,
    parentAdminId: string | null = null,
  ): UserDTO => {
    const entity = entityById.get(entityId)!;
    return {
      id,
      kind,
      login,
      displayName,
      entityId,
      entityKind: entity.kind,
      entityName: entity.name,
      studentRegistryId: null,
      matricule: null,
      programId: null,
      programName: null,
      parentAdminId,
      jobTitle,
      isActive: true,
      lastLoginAt: daysAgo(1, 10),
      createdAt: tBase,
      updatedAt: tBase,
    };
  };

  const staffUsers: UserDTO[] = [
    // Dept Informatique
    makeStaff('usr-info-admin', 'ENTITY_ADMIN', 'admin.info', 'Dr. Nadia Benamar', 'ent-dept-info', 'Chef de département'),
    makeStaff('usr-info-sub', 'SUBCONTRACTOR', 'agent.info', 'Marc Lefort', 'ent-dept-info', 'Secrétaire pédagogique', 'usr-info-admin'),
    makeStaff('usr-info-prof1', 'TEACHER', 'prof.diop', 'Pr. Cheikh Diop', 'ent-dept-info', 'Enseignant', 'usr-info-admin'),
    makeStaff('usr-info-prof2', 'TEACHER', 'prof.morel', 'Dr. Sophie Morel', 'ent-dept-info', 'Enseignant', 'usr-info-admin'),
    // Dept Mathématiques
    makeStaff('usr-math-admin', 'ENTITY_ADMIN', 'admin.math', 'Pr. Henri Laurent', 'ent-dept-math', 'Chef de département'),
    makeStaff('usr-math-sub', 'SUBCONTRACTOR', 'agent.math', 'Julie Simon', 'ent-dept-math', 'Assistante département', 'usr-math-admin'),
    makeStaff('usr-math-prof1', 'TEACHER', 'prof.kassi', 'Dr. Olivier Kassi', 'ent-dept-math', 'Enseignant', 'usr-math-admin'),
    makeStaff('usr-math-prof2', 'TEACHER', 'prof.duval', 'Pr. Claire Duval', 'ent-dept-math', 'Enseignant', 'usr-math-admin'),
    // Dept Physique
    makeStaff('usr-phys-admin', 'ENTITY_ADMIN', 'admin.phys', 'Pr. Rachid Idrissi', 'ent-dept-phys', 'Chef de département'),
    makeStaff('usr-phys-sub', 'SUBCONTRACTOR', 'agent.phys', 'Hélène Marchand', 'ent-dept-phys', 'Secrétaire département', 'usr-phys-admin'),
    makeStaff('usr-phys-prof1', 'TEACHER', 'prof.fontaine', 'Dr. Luc Fontaine', 'ent-dept-phys', 'Enseignant', 'usr-phys-admin'),
    makeStaff('usr-phys-prof2', 'TEACHER', 'prof.caron', 'Dr. Anne Caron', 'ent-dept-phys', 'Enseignant', 'usr-phys-admin'),
    // Scolarité
    makeStaff('usr-scol-admin', 'ENTITY_ADMIN', 'admin.scol', 'Sylvie Bertrand', 'ent-scolarite', 'Responsable Scolarité'),
    makeStaff('usr-scol-sub', 'SUBCONTRACTOR', 'agent.scol', 'David Perrin', 'ent-scolarite', 'Gestionnaire scolarité', 'usr-scol-admin'),
    // Cellule informatique
    makeStaff('usr-it-admin', 'ENTITY_ADMIN', 'admin.it', 'Farid Meziane', 'ent-it', 'Responsable Cellule IT'),
    makeStaff('usr-it-sub', 'SUBCONTRACTOR', 'agent.it', 'Céline Robin', 'ent-it', 'Technicienne SI', 'usr-it-admin'),
    // Administration
    makeStaff('usr-adm-admin', 'ENTITY_ADMIN', 'admin.univ', 'Isabelle Gauthier', 'ent-admin', 'Directrice administrative'),
    makeStaff('usr-adm-sub', 'SUBCONTRACTOR', 'agent.univ', 'Nicolas Leroy', 'ent-admin', 'Chargé de validation', 'usr-adm-admin'),
  ];

  // Activated student users (10)
  const studentUsers: UserDTO[] = studentRegistry
    .filter((r) => r.isActivated)
    .map((r) => {
      const entity = entityById.get(r.departmentId)!;
      return {
        id: `usr-${r.matricule.toLowerCase()}`,
        kind: 'STUDENT' as const,
        login: r.matricule.toLowerCase(),
        displayName: `${r.firstName} ${r.lastName}`,
        entityId: r.departmentId,
        entityKind: entity.kind,
        entityName: entity.name,
        studentRegistryId: r.id,
        matricule: r.matricule,
        programId: r.programId,
        programName: r.programName ?? null,
        parentAdminId: null,
        jobTitle: 'Étudiant',
        isActive: true,
        lastLoginAt: daysAgo(0, 8),
        createdAt: tBase,
        updatedAt: tBase,
      };
    });

  const users = [...staffUsers, ...studentUsers];
  const userById = new Map(users.map((u) => [u.id, u]));

  // Request types (R1..R6, data-driven routing)
  const requestTypes: RequestTypeDTO[] = [
    {
      id: 'type-r1',
      code: 'R1',
      labelFr: 'Obtenir un certificat de scolarité',
      descriptionFr: 'Délivrance d’un certificat de scolarité officiel pour l’année en cours.',
      targetKind: 'ENTITY',
      targetEntityId: 'ent-scolarite',
      targetEntityName: 'Scolarité',
      requiresValidation: false,
      isActive: true,
      createdAt: tBase,
      updatedAt: tBase,
    },
    {
      id: 'type-r2',
      code: 'R2',
      labelFr: 'Réception des effets académiques',
      descriptionFr: 'Retrait de relevé de notes, attestation de réussite ou diplôme auprès de votre département.',
      targetKind: 'DEPARTMENT_OF_STUDENT',
      targetEntityId: null,
      targetEntityName: 'Département de l’étudiant',
      requiresValidation: false,
      isActive: true,
      createdAt: tBase,
      updatedAt: tBase,
    },
    {
      id: 'type-r3',
      code: 'R3',
      labelFr: 'Manque ou erreur de note de CC',
      descriptionFr: 'Signalement d’une note de contrôle continu absente ou erronée avec vérification enseignante.',
      targetKind: 'DEPARTMENT_OF_STUDENT',
      targetEntityId: null,
      targetEntityName: 'Département de l’étudiant',
      requiresValidation: false,
      isActive: true,
      createdAt: tBase,
      updatedAt: tBase,
    },
    {
      id: 'type-r4',
      code: 'R4',
      labelFr: 'Erreur de noms',
      descriptionFr: 'Correction d’orthographe du nom ou prénom dans le système d’information.',
      targetKind: 'ENTITY',
      targetEntityId: 'ent-it',
      targetEntityName: 'Cellule informatique',
      requiresValidation: false,
      isActive: true,
      createdAt: tBase,
      updatedAt: tBase,
    },
    {
      id: 'type-r5',
      code: 'R5',
      labelFr: 'Changement de filière',
      descriptionFr: 'Demande de réorientation ou changement de filière (soumise à validation administrative possible).',
      targetKind: 'ENTITY',
      targetEntityId: 'ent-it',
      targetEntityName: 'Cellule informatique',
      requiresValidation: true,
      isActive: true,
      createdAt: tBase,
      updatedAt: tBase,
    },
    {
      id: 'type-r6',
      code: 'R6',
      labelFr: 'Autre demande',
      descriptionFr: 'Toute autre demande académique ou administrative destinée à votre département.',
      targetKind: 'DEPARTMENT_OF_STUDENT',
      targetEntityId: null,
      targetEntityName: 'Département de l’étudiant',
      requiresValidation: false,
      isActive: true,
      createdAt: tBase,
      updatedAt: tBase,
    },
  ];

  // Default flags per user confirmation: student complement replies ON, rejection OFF
  const settings: AppSettingsDTO = {
    ENABLE_STUDENT_COMPLEMENT: true,
    ENABLE_REJECTION: false,
  };

  const typeById = new Map(requestTypes.map((t) => [t.id, t]));

  const makeReq = (params: {
    id: string;
    ref: string;
    studentId: string;
    typeId: string;
    subject: string;
    description: string;
    details: Record<string, unknown>;
    status: RequestDTO['status'];
    currentEntityId: string;
    assigneeId?: string | null;
    validationRequired?: boolean;
    validatedBy?: string | null;
    validatedAt?: string | null;
    responseText?: string | null;
    closedAt?: string | null;
    hasPendingTransfer?: boolean;
    hasOverdueVerification?: boolean;
    daysAgoCreated: number;
    daysAgoUpdated?: number;
  }): RequestDTO => {
    const student = userById.get(params.studentId)!;
    const dept = entityById.get(student.entityId!)!;
    const current = entityById.get(params.currentEntityId)!;
    const type = typeById.get(params.typeId)!;
    const assignee = params.assigneeId ? userById.get(params.assigneeId) : null;
    return {
      id: params.id,
      reference: params.ref,
      studentId: student.id,
      studentName: student.displayName,
      studentMatricule: student.matricule ?? '',
      departmentId: dept.id,
      departmentName: dept.name,
      programName: student.programName ?? '',
      typeId: type.id,
      typeCode: type.code,
      typeLabelFr: type.labelFr,
      subject: params.subject,
      description: params.description,
      details: params.details,
      status: params.status,
      previousStatus: null,
      currentEntityId: current.id,
      currentEntityName: current.name,
      currentEntityKind: current.kind,
      assigneeId: params.assigneeId ?? null,
      assigneeName: assignee?.displayName ?? null,
      validationRequired: params.validationRequired ?? type.requiresValidation,
      validatedBy: params.validatedBy ?? null,
      validatedAt: params.validatedAt ?? null,
      responseText: params.responseText ?? null,
      rejectionReason: null,
      closedAt: params.closedAt ?? null,
      hasPendingTransfer: Boolean(params.hasPendingTransfer),
      hasOverdueVerification: Boolean(params.hasOverdueVerification),
      attachmentCount: 0,
      createdAt: daysAgo(params.daysAgoCreated, 9),
      updatedAt: daysAgo(params.daysAgoUpdated ?? Math.max(0, params.daysAgoCreated - 1), 14),
    };
  };

  // 15 sample requests across all types and statuses
  const requests: RequestDTO[] = [
    makeReq({
      id: 'req-001',
      ref: 'REQ-2026-000101',
      studentId: 'usr-2025info001',
      typeId: 'type-r3',
      subject: 'Note de CC manquante en Algorithmique Avancée',
      description: 'Ma note du contrôle continu de mi-semestre n’apparaît pas sur mon relevé provisoire alors que j’ai composé le 14 novembre.',
      details: { course: 'Algorithmique Avancée (INF-302)', session: 'Semestre 1', markShown: null, markClaimed: 14.5 },
      status: 'IN_PROGRESS',
      currentEntityId: 'ent-dept-info',
      assigneeId: 'usr-info-admin',
      hasOverdueVerification: true,
      daysAgoCreated: 9,
      daysAgoUpdated: 2,
    }),
    makeReq({
      id: 'req-002',
      ref: 'REQ-2026-000102',
      studentId: 'usr-2025info002',
      typeId: 'type-r5',
      subject: 'Demande de passage en Master Génie Logiciel',
      description: 'Je souhaite demander un transfert de filière vers le Master Génie Logiciel suite à mon projet de fin de licence.',
      details: {
        currentProgram: 'Licence Informatique',
        requestedProgram: 'Master Génie Logiciel',
        reason: 'Mon stage et mes résultats en architecture logicielle confirment mon projet professionnel.',
      },
      status: 'PENDING_TRANSFER',
      currentEntityId: 'ent-it',
      assigneeId: 'usr-it-admin',
      validationRequired: true,
      hasPendingTransfer: true,
      daysAgoCreated: 7,
      daysAgoUpdated: 1,
    }),
    makeReq({
      id: 'req-003',
      ref: 'REQ-2026-000103',
      studentId: 'usr-2025info001',
      typeId: 'type-r1',
      subject: 'Certificat de scolarité pour dossier bancaire',
      description: 'Merci de bien vouloir me délivrer deux exemplaires signés pour l’année 2025-2026.',
      details: { academicYear: '2025-2026', copies: 2, purpose: 'Ouverture de compte bancaire étudiant' },
      status: 'ROUTED',
      currentEntityId: 'ent-scolarite',
      daysAgoCreated: 2,
      daysAgoUpdated: 2,
    }),
    makeReq({
      id: 'req-004',
      ref: 'REQ-2026-000104',
      studentId: 'usr-2025info003',
      typeId: 'type-r2',
      subject: 'Retrait du relevé de notes S1',
      description: 'Demande de mise à disposition de mon relevé de notes officiel du premier semestre.',
      details: { documentType: 'Relevé de notes', academicYear: '2024-2025' },
      status: 'WAITING_STUDENT',
      currentEntityId: 'ent-dept-info',
      assigneeId: 'usr-info-sub',
      daysAgoCreated: 6,
      daysAgoUpdated: 1,
    }),
    makeReq({
      id: 'req-005',
      ref: 'REQ-2026-000105',
      studentId: 'usr-2025info004',
      typeId: 'type-r4',
      subject: 'Correction d’accent sur mon nom de famille',
      description: 'Mon nom figure sans accent et avec une lettre inversée sur la plateforme étudiante.',
      details: { currentName: 'Léa Duopnt', correctName: 'Léa Dupont' },
      status: 'IN_PROGRESS',
      currentEntityId: 'ent-it',
      assigneeId: 'usr-it-sub',
      daysAgoCreated: 5,
      daysAgoUpdated: 1,
    }),
    makeReq({
      id: 'req-006',
      ref: 'REQ-2026-000106',
      studentId: 'usr-2025info001',
      typeId: 'type-r1',
      subject: 'Certificat de scolarité bourse régionale',
      description: 'Demande de certificat pour renouvellement de bourse.',
      details: { academicYear: '2025-2026', copies: 1, purpose: 'Renouvellement de bourse' },
      status: 'CLOSED',
      currentEntityId: 'ent-scolarite',
      assigneeId: 'usr-scol-sub',
      responseText: 'Votre certificat de scolarité a été signé et est disponible au guichet de la Scolarité (bureau 104).',
      closedAt: daysAgo(4, 15),
      daysAgoCreated: 12,
      daysAgoUpdated: 4,
    }),
    makeReq({
      id: 'req-007',
      ref: 'REQ-2026-000107',
      studentId: 'usr-2025math001',
      typeId: 'type-r3',
      subject: 'Erreur de saisie en Probabilités',
      description: 'La note affichée est 9/20 alors que ma copie corrigée porte la mention 13/20.',
      details: { course: 'Probabilités et Mesure (MAT-204)', session: 'Normale', markShown: 9, markClaimed: 13 },
      status: 'IN_PROGRESS',
      currentEntityId: 'ent-dept-math',
      assigneeId: 'usr-math-admin',
      daysAgoCreated: 4,
      daysAgoUpdated: 1,
    }),
    makeReq({
      id: 'req-008',
      ref: 'REQ-2026-000108',
      studentId: 'usr-2025math002',
      typeId: 'type-r5',
      subject: 'Changement vers Master Informatique Décisionnelle',
      description: 'Souhait de réorientation vers la filière analytique.',
      details: {
        currentProgram: 'Master Statistiques Appliquées',
        requestedProgram: 'Master Génie Logiciel',
        reason: 'Je souhaite renforcer mes compétences en développement logiciel et ingénierie des données.',
      },
      status: 'IN_VALIDATION',
      currentEntityId: 'ent-admin',
      assigneeId: 'usr-adm-admin',
      validationRequired: true,
      daysAgoCreated: 10,
      daysAgoUpdated: 2,
    }),
    makeReq({
      id: 'req-009',
      ref: 'REQ-2026-000109',
      studentId: 'usr-2025math003',
      typeId: 'type-r6',
      subject: 'Attestation de présence aux TD de Topologie',
      description: 'J’ai besoin d’une attestation confirmant mon assiduité aux séances de TD.',
      details: {
        customSubject: 'Attestation d’assiduité TD Topologie',
        customDescription: 'Document requis par mon employeur en alternance pour justifier ma présence en octobre et novembre.',
      },
      status: 'PROCESSED',
      currentEntityId: 'ent-dept-math',
      assigneeId: 'usr-math-sub',
      responseText: 'L’attestation signée par le responsable de parcours est prête et téléchargeable au secrétariat.',
      daysAgoCreated: 8,
      daysAgoUpdated: 1,
    }),
    makeReq({
      id: 'req-010',
      ref: 'REQ-2026-000110',
      studentId: 'usr-2025phys001',
      typeId: 'type-r2',
      subject: 'Réception de l’attestation de réussite L2',
      description: 'Demande de retrait de mon attestation de réussite de deuxième année.',
      details: { documentType: 'Attestation de réussite', academicYear: '2024-2025' },
      status: 'ROUTED',
      currentEntityId: 'ent-dept-phys',
      daysAgoCreated: 3,
      daysAgoUpdated: 3,
    }),
    makeReq({
      id: 'req-011',
      ref: 'REQ-2026-000111',
      studentId: 'usr-2025phys002',
      typeId: 'type-r1',
      subject: 'Certificat de scolarité pour visa stage',
      description: 'Certificat nécessaire pour mon départ en stage de fin d’études à l’étranger.',
      details: { academicYear: '2025-2026', copies: 3, purpose: 'Dossier visa stage international' },
      status: 'IN_PROGRESS',
      currentEntityId: 'ent-scolarite',
      assigneeId: 'usr-scol-admin',
      daysAgoCreated: 5,
      daysAgoUpdated: 0,
    }),
    makeReq({
      id: 'req-012',
      ref: 'REQ-2026-000112',
      studentId: 'usr-2025phys003',
      typeId: 'type-r3',
      subject: 'Contestation note CC Mécanique Quantique',
      description: 'Erreur présumée sur la somme des exercices de la feuille de contrôle.',
      details: { course: 'Mécanique Quantique (PHY-301)', session: 'Semestre 1', markShown: 11, markClaimed: 13.5 },
      status: 'CLOSED',
      currentEntityId: 'ent-dept-phys',
      assigneeId: 'usr-phys-admin',
      responseText: 'Après vérification avec l’enseignant responsable, la note rectifiée de 13,5/20 a été transmise à la Scolarité.',
      closedAt: daysAgo(2, 16),
      daysAgoCreated: 14,
      daysAgoUpdated: 2,
    }),
    makeReq({
      id: 'req-013',
      ref: 'REQ-2026-000113',
      studentId: 'usr-2025info002',
      typeId: 'type-r6',
      subject: 'Demande de convention de stage anticipée',
      description: 'Souhait d’obtenir la fiche d’évaluation et le modèle de convention avant le 15 janvier.',
      details: {
        customSubject: 'Convention de stage anticipée',
        customDescription: 'Stage de 12 semaines accepté au laboratoire de cybersécurité à compter de février 2026.',
      },
      status: 'ROUTED',
      currentEntityId: 'ent-dept-info',
      daysAgoCreated: 1,
      daysAgoUpdated: 1,
    }),
    makeReq({
      id: 'req-014',
      ref: 'REQ-2026-000114',
      studentId: 'usr-2025info003',
      typeId: 'type-r4',
      subject: 'Correction du prénom sur le portail ENT',
      description: 'Mon second prénom est accolé au premier dans l’annuaire.',
      details: { currentName: 'MoussaNdiaye', correctName: 'Moussa Ndiaye' },
      status: 'PROCESSED',
      currentEntityId: 'ent-it',
      assigneeId: 'usr-it-sub',
      responseText: 'La fiche étudiante a été mise à jour dans le SI et l’annuaire ENT sera synchronisé cette nuit.',
      daysAgoCreated: 11,
      daysAgoUpdated: 2,
    }),
    makeReq({
      id: 'req-015',
      ref: 'REQ-2026-000115',
      studentId: 'usr-2025math001',
      typeId: 'type-r5',
      subject: 'Demande de double cursus Maths-Info',
      description: 'Souhait de basculer vers le parcours statistique et algorithmique.',
      details: {
        currentProgram: 'Licence Mathématiques',
        requestedProgram: 'Licence Informatique',
        reason: 'Intérêt marqué pour la science des données et les méthodes numériques.',
      },
      status: 'ROUTED',
      currentEntityId: 'ent-it',
      validationRequired: true,
      daysAgoCreated: 1,
      daysAgoUpdated: 1,
    }),
  ];

  // Sample verification requests (one overdue on REQ-2026-000101, one pending, one answered)
  const verifications: VerificationRequestDTO[] = [
    {
      id: 'ver-001',
      requestId: 'req-001',
      requestReference: 'REQ-2026-000101',
      requestSubject: 'Note de CC manquante en Algorithmique Avancée',
      studentName: 'Amine Bensaid',
      studentMatricule: '2025INFO001',
      courseName: 'Algorithmique Avancée (INF-302)',
      markShown: null,
      markClaimed: 14.5,
      requestedBy: 'usr-info-admin',
      requestedByName: 'Dr. Nadia Benamar',
      departmentId: 'ent-dept-info',
      departmentName: 'Département Informatique',
      teacherId: 'usr-info-prof1',
      teacherName: 'Pr. Cheikh Diop',
      question: 'Pouvez-vous vérifier la feuille d’émargement et le bordereau de notes du CC1 (14 nov.) pour Amine Bensaid ?',
      dueDate: daysAgo(2, 17), // Overdue!
      status: 'PENDING',
      outcome: null,
      proposedMark: null,
      justification: null,
      answeredAt: null,
      isOverdue: true,
      createdAt: daysAgo(7, 11),
      updatedAt: daysAgo(7, 11),
    },
    {
      id: 'ver-002',
      requestId: 'req-007',
      requestReference: 'REQ-2026-000107',
      requestSubject: 'Erreur de saisie en Probabilités',
      studentName: 'Salma Chérif',
      studentMatricule: '2025MATH001',
      courseName: 'Probabilités et Mesure (MAT-204)',
      markShown: 9,
      markClaimed: 13,
      requestedBy: 'usr-math-admin',
      requestedByName: 'Pr. Henri Laurent',
      departmentId: 'ent-dept-math',
      departmentName: 'Département Mathématiques',
      teacherId: 'usr-math-prof1',
      teacherName: 'Dr. Olivier Kassi',
      question: 'Merci de contrôler la copie n°44 et de confirmer la note finale du contrôle continu.',
      dueDate: daysFromNow(3),
      status: 'PENDING',
      outcome: null,
      proposedMark: null,
      justification: null,
      answeredAt: null,
      isOverdue: false,
      createdAt: daysAgo(3, 14),
      updatedAt: daysAgo(3, 14),
    },
    {
      id: 'ver-003',
      requestId: 'req-012',
      requestReference: 'REQ-2026-000112',
      requestSubject: 'Contestation note CC Mécanique Quantique',
      studentName: 'Paul Ouedraogo',
      studentMatricule: '2025PHYS003',
      courseName: 'Mécanique Quantique (PHY-301)',
      markShown: 11,
      markClaimed: 13.5,
      requestedBy: 'usr-phys-admin',
      requestedByName: 'Pr. Rachid Idrissi',
      departmentId: 'ent-dept-phys',
      departmentName: 'Département Physique',
      teacherId: 'usr-phys-prof1',
      teacherName: 'Dr. Luc Fontaine',
      question: 'Vérifier le total des points de l’exercice 3 sur la copie originale.',
      dueDate: daysAgo(5, 17),
      status: 'ANSWERED',
      outcome: 'TO_CORRECT',
      proposedMark: 13.5,
      justification: 'L’exercice 3 (2,5 pts) n’avait pas été reporté dans le total sur la première page. Rectification confirmée.',
      answeredAt: daysAgo(4, 10),
      isOverdue: false,
      createdAt: daysAgo(12, 10),
      updatedAt: daysAgo(4, 10),
    },
  ];

  // Pending transfer (IT Unit -> Administration)
  const transfers: TransferDTO[] = [
    {
      id: 'trf-001',
      requestId: 'req-002',
      requestReference: 'REQ-2026-000102',
      requestSubject: 'Demande de passage en Master Génie Logiciel',
      requestTypeCode: 'R5',
      fromEntityId: 'ent-it',
      fromEntityName: 'Cellule informatique',
      fromUserId: 'usr-it-admin',
      fromUserName: 'Farid Meziane',
      toEntityId: 'ent-admin',
      toEntityName: 'Administration',
      toUserId: 'usr-adm-admin',
      toUserName: 'Isabelle Gauthier',
      reason: 'Le type R5 requiert une validation administrative avant modification définitive de l’inscription.',
      status: 'PENDING',
      resolutionReason: null,
      resolvedBy: null,
      resolvedByName: null,
      resolvedAt: null,
      createdAt: daysAgo(1, 14),
      updatedAt: daysAgo(1, 14),
    },
  ];

  // Internal comments (never visible to students)
  const comments: RequestCommentDTO[] = [
    {
      id: 'cmt-001',
      requestId: 'req-001',
      authorId: 'usr-info-admin',
      authorName: 'Dr. Nadia Benamar',
      authorRoleLabel: 'Admin · Département',
      body: 'Demande de vérification envoyée au Pr. Diop. À relancer rapidement si pas de retour.',
      createdAt: daysAgo(6, 16),
    },
    {
      id: 'cmt-002',
      requestId: 'req-002',
      authorId: 'usr-it-admin',
      authorName: 'Farid Meziane',
      authorRoleLabel: 'Admin · Cellule informatique',
      body: 'Profil étudiant vérifié dans le SI : dossier conforme, en attente de validation de la Direction administrative.',
      createdAt: daysAgo(1, 13),
    },
  ];

  // Student-visible complement messages (ENABLE_STUDENT_COMPLEMENT = true)
  const studentMessages: StudentMessageDTO[] = [
    {
      id: 'smsg-001',
      requestId: 'req-004',
      authorId: 'usr-info-sub',
      authorName: 'Marc Lefort',
      authorKind: 'SUBCONTRACTOR',
      body: 'Bonjour Moussa, merci de nous transmettre une copie de votre carte étudiante ou reçu de réinscription pour finaliser la remise du relevé.',
      direction: 'TO_STUDENT',
      createdAt: daysAgo(1, 11),
    },
  ];

  // Events
  const events: RequestEventDTO[] = [];
  for (const r of requests) {
    events.push({
      id: `evt-${r.id}-1`,
      requestId: r.id,
      actorId: r.studentId,
      actorName: r.studentName,
      actorRoleLabel: 'Étudiant',
      eventType: 'REQUEST_CREATED',
      fromStatus: null,
      toStatus: 'SUBMITTED',
      comment: `Requête ${r.typeCode} soumise par l’étudiant.`,
      payload: null,
      createdAt: r.createdAt,
    });
    events.push({
      id: `evt-${r.id}-2`,
      requestId: r.id,
      actorId: r.studentId,
      actorName: 'Système de routage',
      actorRoleLabel: 'Système',
      eventType: 'REQUEST_ROUTED',
      fromStatus: 'SUBMITTED',
      toStatus: 'ROUTED',
      comment: `Orientée automatiquement vers ${r.currentEntityName}.`,
      payload: null,
      createdAt: r.createdAt,
    });
    if (r.status !== 'ROUTED') {
      events.push({
        id: `evt-${r.id}-3`,
        requestId: r.id,
        actorId: r.assigneeId ?? 'usr-info-admin',
        actorName: r.assigneeName ?? 'Agent',
        actorRoleLabel: 'Service',
        eventType: `STATUS_${r.status}`,
        fromStatus: 'ROUTED',
        toStatus: r.status,
        comment:
          r.status === 'PENDING_TRANSFER'
            ? 'Transfert initié vers Administration.'
            : r.status === 'WAITING_STUDENT'
              ? 'Complément demandé à l’étudiant.'
              : r.status === 'CLOSED'
                ? 'Requête clôturée et réponse transmise à l’étudiant.'
                : r.status === 'PROCESSED'
                  ? 'Réponse enregistrée.'
                  : 'Prise en charge de la requête.',
        payload: null,
        createdAt: r.updatedAt,
      });
    }
  }

  // Internal messaging conversations
  const conversations: ConversationDTO[] = [
    {
      id: 'conv-001',
      subject: 'Suivi note manquante REQ-2026-000101',
      requestId: 'req-001',
      requestReference: 'REQ-2026-000101',
      createdBy: 'usr-info-admin',
      createdByName: 'Dr. Nadia Benamar',
      participants: [
        { userId: 'usr-info-admin', displayName: 'Dr. Nadia Benamar', entityName: 'Département Informatique', kind: 'ENTITY_ADMIN' },
        { userId: 'usr-info-prof1', displayName: 'Pr. Cheikh Diop', entityName: 'Département Informatique', kind: 'TEACHER' },
      ],
      lastMessage: {
        body: 'Bonjour Pr. Diop, avez-vous pu retrouver la copie du contrôle continu d’Amine Bensaid ?',
        senderName: 'Dr. Nadia Benamar',
        createdAt: daysAgo(1, 15),
      },
      unreadCount: 1,
      createdAt: daysAgo(3, 10),
      updatedAt: daysAgo(1, 15),
    },
    {
      id: 'conv-002',
      subject: 'Coordination validation changement filière R5',
      requestId: 'req-002',
      requestReference: 'REQ-2026-000102',
      createdBy: 'usr-it-admin',
      createdByName: 'Farid Meziane',
      participants: [
        { userId: 'usr-it-admin', displayName: 'Farid Meziane', entityName: 'Cellule informatique', kind: 'ENTITY_ADMIN' },
        { userId: 'usr-adm-admin', displayName: 'Isabelle Gauthier', entityName: 'Administration', kind: 'ENTITY_ADMIN' },
      ],
      lastMessage: {
        body: 'Le dossier a été transféré pour validation finale.',
        senderName: 'Farid Meziane',
        createdAt: daysAgo(1, 14),
      },
      unreadCount: 1,
      createdAt: daysAgo(2, 9),
      updatedAt: daysAgo(1, 14),
    },
  ];

  const conversationParticipants = [
    { conversationId: 'conv-001', userId: 'usr-info-admin', lastReadAt: daysAgo(1, 16) },
    { conversationId: 'conv-001', userId: 'usr-info-prof1', lastReadAt: daysAgo(3, 10) },
    { conversationId: 'conv-002', userId: 'usr-it-admin', lastReadAt: daysAgo(1, 15) },
    { conversationId: 'conv-002', userId: 'usr-adm-admin', lastReadAt: daysAgo(2, 9) },
  ];

  const messages: MessageDTO[] = [
    {
      id: 'msg-001',
      conversationId: 'conv-001',
      senderId: 'usr-info-admin',
      senderName: 'Dr. Nadia Benamar',
      senderEntityName: 'Département Informatique',
      body: 'Bonjour Pr. Diop, une demande de vérification R3 est en attente concernant INF-302.',
      createdAt: daysAgo(3, 10),
    },
    {
      id: 'msg-002',
      conversationId: 'conv-001',
      senderId: 'usr-info-admin',
      senderName: 'Dr. Nadia Benamar',
      senderEntityName: 'Département Informatique',
      body: 'Bonjour Pr. Diop, avez-vous pu retrouver la copie du contrôle continu d’Amine Bensaid ?',
      createdAt: daysAgo(1, 15),
    },
    {
      id: 'msg-003',
      conversationId: 'conv-002',
      senderId: 'usr-it-admin',
      senderName: 'Farid Meziane',
      senderEntityName: 'Cellule informatique',
      body: 'Le dossier a été transféré pour validation finale.',
      createdAt: daysAgo(1, 14),
    },
  ];

  // Sample attachment metadata (metadata only in seed; binary uploaded in live use)
  const attachments: AttachmentDTO[] = [];

  // Notifications
  const notifications: NotificationDTO[] = [
    {
      id: 'ntf-001',
      userId: 'usr-info-prof1',
      type: 'VERIFICATION_OVERDUE',
      title: 'Vérification en retard',
      body: 'La vérification de note pour REQ-2026-000101 (INF-302) a dépassé la date limite.',
      requestId: 'req-001',
      conversationId: null,
      readAt: null,
      createdAt: daysAgo(1, 8),
    },
    {
      id: 'ntf-002',
      userId: 'usr-info-admin',
      type: 'VERIFICATION_OVERDUE',
      title: 'Vérification enseignante en retard',
      body: 'Pr. Cheikh Diop n’a pas encore répondu pour REQ-2026-000101.',
      requestId: 'req-001',
      conversationId: null,
      readAt: null,
      createdAt: daysAgo(1, 8),
    },
    {
      id: 'ntf-003',
      userId: 'usr-adm-admin',
      type: 'TRANSFER_REQUESTED',
      title: 'Transfert en attente d’acceptation',
      body: 'Cellule informatique souhaite transférer REQ-2026-000102 vers Administration.',
      requestId: 'req-002',
      conversationId: null,
      readAt: null,
      createdAt: daysAgo(1, 14),
    },
    {
      id: 'ntf-004',
      userId: 'usr-2025info003',
      type: 'COMPLEMENT_REQUESTED',
      title: 'Complément d’information demandé',
      body: 'Le secrétariat demande un document complémentaire pour REQ-2026-000104.',
      requestId: 'req-004',
      conversationId: null,
      readAt: null,
      createdAt: daysAgo(1, 11),
    },
    {
      id: 'ntf-005',
      userId: 'usr-2025info001',
      type: 'REQUEST_STATUS',
      title: 'Requête clôturée',
      body: 'Votre demande de certificat REQ-2026-000106 a été traitée et clôturée.',
      requestId: 'req-006',
      conversationId: null,
      readAt: daysAgo(3, 9),
      createdAt: daysAgo(4, 15),
    },
    {
      id: 'ntf-006',
      userId: 'usr-scol-admin',
      type: 'REQUEST_ROUTED',
      title: 'Nouvelle requête reçue',
      body: 'REQ-2026-000103 (R1) a été orientée vers la Scolarité.',
      requestId: 'req-003',
      conversationId: null,
      readAt: null,
      createdAt: daysAgo(2, 9),
    },
    {
      id: 'ntf-007',
      userId: 'usr-it-admin',
      type: 'REQUEST_ROUTED',
      title: 'Nouvelle requête R5',
      body: 'REQ-2026-000115 (Changement de filière) est en attente de prise en charge.',
      requestId: 'req-015',
      conversationId: null,
      readAt: null,
      createdAt: daysAgo(1, 9),
    },
    {
      id: 'ntf-008',
      userId: 'usr-info-prof1',
      type: 'MESSAGE_RECEIVED',
      title: 'Nouveau message interne',
      body: 'Dr. Nadia Benamar vous a envoyé un message concernant REQ-2026-000101.',
      requestId: 'req-001',
      conversationId: 'conv-001',
      readAt: null,
      createdAt: daysAgo(1, 15),
    },
  ];

  return {
    entities,
    programs,
    studentRegistry,
    users,
    requestTypes,
    settings,
    requests,
    attachments,
    events,
    transfers,
    comments,
    studentMessages,
    verifications,
    conversations,
    conversationParticipants,
    messages,
    notifications,
  };
}
