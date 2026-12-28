import crypto from 'crypto';
import mongoose, { Schema } from 'mongoose';

const uuid = () => crypto.randomUUID();

const baseOptions = {
  timestamps: true as const,
  versionKey: false as const,
  toJSON: {
    virtuals: true,
    transform: (_doc: unknown, ret: Record<string, unknown>) => {
      ret.id = ret._id;
      delete ret._id;
      return ret;
    },
  },
};

// 1. Entities (Departments, Scolarité, IT Unit, Administration)
const entitySchema = new Schema(
  {
    _id: { type: String, default: uuid },
    kind: {
      type: String,
      enum: ['DEPARTMENT', 'SCOLARITE', 'IT_UNIT', 'ADMINISTRATION'],
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    isActive: { type: Boolean, default: true, index: true },
  },
  { ...baseOptions, collection: 'entities' },
);

// 2. Programs (Filières)
const programSchema = new Schema(
  {
    _id: { type: String, default: uuid },
    name: { type: String, required: true, trim: true },
    departmentId: { type: String, required: true, ref: 'Entity', index: true },
  },
  { ...baseOptions, collection: 'programs' },
);
programSchema.index({ departmentId: 1, name: 1 }, { unique: true });

// 3. Student Registry (source of truth for account activation — RG11)
const studentRegistrySchema = new Schema(
  {
    _id: { type: String, default: uuid },
    matricule: { type: String, required: true, unique: true, uppercase: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    firstName: { type: String, required: true, trim: true },
    birthDate: { type: String, default: null },
    departmentId: { type: String, required: true, ref: 'Entity', index: true },
    programId: { type: String, required: true, ref: 'Program', index: true },
    academicYear: { type: String, required: true, trim: true },
    isActivated: { type: Boolean, default: false, index: true },
  },
  { ...baseOptions, collection: 'student_registry' },
);

// 4. Users
const userSchema = new Schema(
  {
    _id: { type: String, default: uuid },
    kind: {
      type: String,
      enum: ['STUDENT', 'ENTITY_ADMIN', 'SUBCONTRACTOR', 'TEACHER'],
      required: true,
      index: true,
    },
    login: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    displayName: { type: String, required: true, trim: true },
    entityId: { type: String, default: null, ref: 'Entity', index: true },
    studentRegistryId: { type: String, default: null, ref: 'StudentRegistry' },
    parentAdminId: { type: String, default: null, ref: 'User' },
    jobTitle: { type: String, default: null },
    isActive: { type: Boolean, default: true, index: true },
    lastLoginAt: { type: Date, default: null },
  },
  { ...baseOptions, collection: 'users' },
);
userSchema.index(
  { studentRegistryId: 1 },
  { unique: true, partialFilterExpression: { studentRegistryId: { $type: 'string' } } },
);

// 5. Request Types (Data-driven routing & validation flags)
const requestTypeSchema = new Schema(
  {
    _id: { type: String, default: uuid },
    code: {
      type: String,
      enum: ['R1', 'R2', 'R3', 'R4', 'R5', 'R6'],
      required: true,
      unique: true,
    },
    labelFr: { type: String, required: true, trim: true },
    descriptionFr: { type: String, required: true, trim: true },
    targetKind: {
      type: String,
      enum: ['DEPARTMENT_OF_STUDENT', 'ENTITY'],
      required: true,
    },
    targetEntityId: { type: String, default: null, ref: 'Entity' },
    requiresValidation: { type: Boolean, default: false },
    detailsSchemaJson: { type: Schema.Types.Mixed, default: {} },
    isActive: { type: Boolean, default: true },
  },
  { ...baseOptions, collection: 'request_types' },
);

// 6. Requests
const requestSchema = new Schema(
  {
    _id: { type: String, default: uuid },
    reference: { type: String, required: true, unique: true, trim: true },
    studentId: { type: String, required: true, ref: 'User', index: true },
    departmentId: { type: String, required: true, ref: 'Entity', index: true },
    typeId: { type: String, required: true, ref: 'RequestType', index: true },
    subject: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    details: { type: Schema.Types.Mixed, default: {} },
    status: {
      type: String,
      enum: [
        'SUBMITTED',
        'ROUTED',
        'IN_PROGRESS',
        'PENDING_TRANSFER',
        'IN_VALIDATION',
        'WAITING_STUDENT',
        'PROCESSED',
        'CLOSED',
        'REJECTED',
      ],
      required: true,
      index: true,
    },
    previousStatus: { type: String, default: null },
    currentEntityId: { type: String, required: true, ref: 'Entity', index: true },
    assigneeId: { type: String, default: null, ref: 'User', index: true },
    validationRequired: { type: Boolean, default: false },
    validatedBy: { type: String, default: null, ref: 'User' },
    validatedAt: { type: Date, default: null },
    responseText: { type: String, default: null },
    rejectionReason: { type: String, default: null },
    closedAt: { type: Date, default: null },
  },
  { ...baseOptions, collection: 'requests' },
);
requestSchema.index({ currentEntityId: 1, status: 1, createdAt: -1 });
requestSchema.index({ studentId: 1, createdAt: -1 });

// 7. Request Attachments
const attachmentSchema = new Schema(
  {
    _id: { type: String, default: uuid },
    requestId: { type: String, required: true, ref: 'Request', index: true },
    uploadedBy: { type: String, required: true, ref: 'User', index: true },
    originalName: { type: String, required: true },
    storedPath: { type: String, required: true },
    storageDriver: { type: String, enum: ['local', 'gridfs'], default: 'local' },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    visibility: { type: String, enum: ['INTERNAL', 'STUDENT'], default: 'STUDENT' },
  },
  { ...baseOptions, collection: 'request_attachments' },
);

// 8. Request Events (Immutable audit trail)
const requestEventSchema = new Schema(
  {
    _id: { type: String, default: uuid },
    requestId: { type: String, required: true, ref: 'Request', index: true },
    actorId: { type: String, required: true, ref: 'User' },
    eventType: { type: String, required: true },
    fromStatus: { type: String, default: null },
    toStatus: { type: String, default: null },
    comment: { type: String, default: null },
    payload: { type: Schema.Types.Mixed, default: null },
  },
  { ...baseOptions, collection: 'request_events' },
);
requestEventSchema.index({ requestId: 1, createdAt: 1 });

// 9. Transfers
const transferSchema = new Schema(
  {
    _id: { type: String, default: uuid },
    requestId: { type: String, required: true, ref: 'Request', index: true },
    fromEntityId: { type: String, required: true, ref: 'Entity' },
    fromUserId: { type: String, required: true, ref: 'User' },
    toEntityId: { type: String, required: true, ref: 'Entity', index: true },
    toUserId: { type: String, default: null, ref: 'User', index: true },
    reason: { type: String, required: true },
    status: {
      type: String,
      enum: ['PENDING', 'ACCEPTED', 'REFUSED', 'CANCELLED'],
      default: 'PENDING',
      index: true,
    },
    resolutionReason: { type: String, default: null },
    resolvedBy: { type: String, default: null, ref: 'User' },
    resolvedAt: { type: Date, default: null },
  },
  { ...baseOptions, collection: 'request_transfers' },
);

// 10. Internal Comments
const requestCommentSchema = new Schema(
  {
    _id: { type: String, default: uuid },
    requestId: { type: String, required: true, ref: 'Request', index: true },
    authorId: { type: String, required: true, ref: 'User' },
    body: { type: String, required: true },
  },
  { ...baseOptions, collection: 'request_comments' },
);

// 11. Student Messages (Complement replies thread)
const studentMessageSchema = new Schema(
  {
    _id: { type: String, default: uuid },
    requestId: { type: String, required: true, ref: 'Request', index: true },
    authorId: { type: String, required: true, ref: 'User' },
    body: { type: String, required: true },
    direction: { type: String, enum: ['TO_STUDENT', 'FROM_STUDENT'], required: true },
  },
  { ...baseOptions, collection: 'student_messages' },
);

// 12. Verification Requests (Teacher checks, mainly R3)
const verificationSchema = new Schema(
  {
    _id: { type: String, default: uuid },
    requestId: { type: String, required: true, ref: 'Request', index: true },
    requestedBy: { type: String, required: true, ref: 'User' },
    departmentId: { type: String, required: true, ref: 'Entity', index: true },
    teacherId: { type: String, required: true, ref: 'User', index: true },
    question: { type: String, required: true },
    dueDate: { type: Date, required: true, index: true },
    status: {
      type: String,
      enum: ['PENDING', 'ANSWERED', 'CANCELLED'],
      default: 'PENDING',
      index: true,
    },
    outcome: { type: String, enum: ['CONFIRMED', 'TO_CORRECT', null], default: null },
    proposedMark: { type: Number, default: null },
    justification: { type: String, default: null },
    answeredAt: { type: Date, default: null },
    overdueNotifiedAt: { type: Date, default: null },
  },
  { ...baseOptions, collection: 'verification_requests' },
);

// 13. General Internal Messaging
const conversationSchema = new Schema(
  {
    _id: { type: String, default: uuid },
    subject: { type: String, required: true, trim: true },
    requestId: { type: String, default: null, ref: 'Request', index: true },
    createdBy: { type: String, required: true, ref: 'User' },
  },
  { ...baseOptions, collection: 'conversations' },
);

const conversationParticipantSchema = new Schema(
  {
    _id: { type: String, default: uuid },
    conversationId: { type: String, required: true, ref: 'Conversation', index: true },
    userId: { type: String, required: true, ref: 'User', index: true },
    lastReadAt: { type: Date, default: null },
  },
  { ...baseOptions, collection: 'conversation_participants' },
);
conversationParticipantSchema.index({ conversationId: 1, userId: 1 }, { unique: true });

const messageSchema = new Schema(
  {
    _id: { type: String, default: uuid },
    conversationId: { type: String, required: true, ref: 'Conversation', index: true },
    senderId: { type: String, required: true, ref: 'User' },
    body: { type: String, required: true },
  },
  { ...baseOptions, collection: 'messages' },
);
messageSchema.index({ conversationId: 1, createdAt: 1 });

// 14. In-App Notifications
const notificationSchema = new Schema(
  {
    _id: { type: String, default: uuid },
    userId: { type: String, required: true, ref: 'User', index: true },
    type: { type: String, required: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    requestId: { type: String, default: null, ref: 'Request' },
    conversationId: { type: String, default: null, ref: 'Conversation' },
    readAt: { type: Date, default: null, index: true },
  },
  { ...baseOptions, collection: 'notifications' },
);
notificationSchema.index({ userId: 1, readAt: 1, createdAt: -1 });

// 15. App Settings (Feature flags & counters)
const appSettingSchema = new Schema(
  {
    _id: { type: String }, // Setting key, e.g. ENABLE_REJECTION
    value: { type: Schema.Types.Mixed, required: true },
  },
  { ...baseOptions, collection: 'app_settings' },
);

// 16. Revoked/Active Refresh Tokens (Server-side session rotation)
const refreshTokenSchema = new Schema(
  {
    _id: { type: String, default: uuid },
    userId: { type: String, required: true, ref: 'User', index: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true, index: true },
    revokedAt: { type: Date, default: null },
  },
  { ...baseOptions, collection: 'refresh_tokens' },
);

export const EntityModel = mongoose.models.Entity || mongoose.model('Entity', entitySchema);
export const ProgramModel = mongoose.models.Program || mongoose.model('Program', programSchema);
export const StudentRegistryModel =
  mongoose.models.StudentRegistry || mongoose.model('StudentRegistry', studentRegistrySchema);
export const UserModel = mongoose.models.User || mongoose.model('User', userSchema);
export const RequestTypeModel =
  mongoose.models.RequestType || mongoose.model('RequestType', requestTypeSchema);
export const RequestModel = mongoose.models.Request || mongoose.model('Request', requestSchema);
export const AttachmentModel =
  mongoose.models.Attachment || mongoose.model('Attachment', attachmentSchema);
export const RequestEventModel =
  mongoose.models.RequestEvent || mongoose.model('RequestEvent', requestEventSchema);
export const TransferModel =
  mongoose.models.Transfer || mongoose.model('Transfer', transferSchema);
export const RequestCommentModel =
  mongoose.models.RequestComment || mongoose.model('RequestComment', requestCommentSchema);
export const StudentMessageModel =
  mongoose.models.StudentMessage || mongoose.model('StudentMessage', studentMessageSchema);
export const VerificationModel =
  mongoose.models.Verification || mongoose.model('Verification', verificationSchema);
export const ConversationModel =
  mongoose.models.Conversation || mongoose.model('Conversation', conversationSchema);
export const ConversationParticipantModel =
  mongoose.models.ConversationParticipant ||
  mongoose.model('ConversationParticipant', conversationParticipantSchema);
export const MessageModel = mongoose.models.Message || mongoose.model('Message', messageSchema);
export const NotificationModel =
  mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
export const AppSettingModel =
  mongoose.models.AppSetting || mongoose.model('AppSetting', appSettingSchema);
export const RefreshTokenModel =
  mongoose.models.RefreshToken || mongoose.model('RefreshToken', refreshTokenSchema);
