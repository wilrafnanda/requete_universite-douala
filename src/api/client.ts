import type {
  AppSettingsDTO,
  AttachmentDTO,
  ConversationDTO,
  EntityDTO,
  MessageDTO,
  NotificationDTO,
  PaginatedResult,
  ProgramDTO,
  RegistryImportReport,
  RequestCommentDTO,
  RequestDTO,
  RequestEventDTO,
  RequestStatus,
  RequestTypeCode,
  RequestTypeDTO,
  StatsOverviewDTO,
  StudentMessageDTO,
  StudentRegistryDTO,
  TransferDTO,
  UserDTO,
  VerificationOutcome,
  VerificationRequestDTO,
} from '../../shared/domain/index.ts';

export interface RequestListFilters {
  page?: number;
  pageSize?: number;
  status?: RequestStatus | '';
  typeCode?: RequestTypeCode | '';
  assignee?: 'me' | 'unassigned' | '';
  search?: string;
}

export interface CreateRequestInput {
  typeId: string;
  subject: string;
  description: string;
  details: Record<string, unknown>;
}

export interface CreateStaffInput {
  displayName: string;
  login: string;
  password: string;
  jobTitle?: string;
}

export interface PatchUserInput {
  isActive?: boolean;
  resetPassword?: string;
  displayName?: string;
  jobTitle?: string;
}

export interface AuthSession {
  user: UserDTO;
  accessToken: string;
}

export interface UnivApiClient {
  readonly mode: 'mock' | 'api';

  // Auth
  login(login: string, password: string): Promise<AuthSession>;
  demoLogin?(userId: string): Promise<AuthSession>;
  listDemoAccounts?(): Promise<UserDTO[]>;
  activateStudent(matricule: string, password: string, confirmPassword: string): Promise<AuthSession>;
  tryRefresh(): Promise<AuthSession | null>;
  logout(): Promise<void>;
  me(): Promise<UserDTO>;
  changePassword(currentPassword: string, newPassword: string, confirmPassword: string): Promise<void>;

  // Reference & settings
  listEntities(): Promise<EntityDTO[]>;
  listPrograms(): Promise<ProgramDTO[]>;
  listRequestTypes(): Promise<RequestTypeDTO[]>;
  updateRequestType(
    id: string,
    patch: Partial<Pick<RequestTypeDTO, 'labelFr' | 'targetKind' | 'targetEntityId' | 'requiresValidation' | 'isActive'>>,
  ): Promise<RequestTypeDTO>;
  getSettings(): Promise<AppSettingsDTO>;
  updateSettings(patch: Partial<AppSettingsDTO>): Promise<AppSettingsDTO>;

  // Requests
  createRequest(input: CreateRequestInput): Promise<RequestDTO>;
  listRequests(filters?: RequestListFilters): Promise<PaginatedResult<RequestDTO>>;
  getRequest(id: string): Promise<RequestDTO>;
  takeRequest(id: string): Promise<RequestDTO>;
  respondRequest(id: string, responseText: string, submitForValidation?: boolean): Promise<RequestDTO>;
  validateRequest(id: string, approved: boolean, comment?: string): Promise<RequestDTO>;
  rejectRequest(id: string, reason: string): Promise<RequestDTO>;
  closeRequest(id: string, responseText?: string): Promise<RequestDTO>;
  getRequestEvents(id: string): Promise<RequestEventDTO[]>;

  // Attachments
  listAttachments(requestId: string): Promise<AttachmentDTO[]>;
  uploadAttachment(requestId: string, file: File, visibility?: 'INTERNAL' | 'STUDENT'): Promise<AttachmentDTO>;
  downloadAttachment(attachment: AttachmentDTO): Promise<void>;

  // Transfers
  listTransfers(): Promise<TransferDTO[]>;
  createTransfer(requestId: string, toEntityId: string, reason: string, toUserId?: string | null): Promise<void>;
  acceptTransfer(transferId: string): Promise<void>;
  refuseTransfer(transferId: string, reason: string): Promise<void>;
  cancelTransfer(transferId: string): Promise<void>;

  // Comments & student messages
  listComments(requestId: string): Promise<RequestCommentDTO[]>;
  addComment(requestId: string, body: string): Promise<RequestCommentDTO>;
  listStudentMessages(requestId: string): Promise<StudentMessageDTO[]>;
  addStudentMessage(requestId: string, body: string, requestComplement?: boolean): Promise<StudentMessageDTO>;

  // Verifications
  listVerifications(): Promise<VerificationRequestDTO[]>;
  createVerification(requestId: string, teacherId: string, question: string, dueDate: string): Promise<void>;
  answerVerification(
    verificationId: string,
    outcome: VerificationOutcome,
    proposedMark: number | null,
    justification: string,
  ): Promise<void>;

  // Messaging
  listDirectory(): Promise<UserDTO[]>;
  listConversations(): Promise<ConversationDTO[]>;
  createConversation(input: {
    subject: string;
    participantIds: string[];
    requestId?: string | null;
    body: string;
  }): Promise<{ id: string }>;
  listMessages(conversationId: string): Promise<MessageDTO[]>;
  sendMessage(conversationId: string, body: string): Promise<MessageDTO>;
  markConversationRead(conversationId: string): Promise<void>;

  // Accounts
  listSubcontractors(entityId: string): Promise<UserDTO[]>;
  createSubcontractor(entityId: string, input: CreateStaffInput): Promise<UserDTO>;
  listTeachers(departmentId: string): Promise<UserDTO[]>;
  createTeacher(departmentId: string, input: CreateStaffInput): Promise<UserDTO>;
  patchUser(userId: string, input: PatchUserInput): Promise<UserDTO>;

  // Student Registry
  listStudentRegistry(): Promise<StudentRegistryDTO[]>;
  importStudentRegistryCsv(csv: string): Promise<RegistryImportReport>;

  // Stats & Notifications
  getStatsOverview(): Promise<StatsOverviewDTO>;
  listNotifications(): Promise<NotificationDTO[]>;
  markNotificationRead(id: string): Promise<void>;
  markAllNotificationsRead(): Promise<void>;

  // Optional mock-only helper to reset demo dataset
  resetDemoData?(): void;
}
