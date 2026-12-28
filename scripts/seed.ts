import 'dotenv/config';
import mongoose from 'mongoose';
import { createSeedBundle } from '../shared/seed/fixtures.ts';
import { hashPassword } from '../server/auth.ts';
import {
  AppSettingModel,
  ConversationModel,
  ConversationParticipantModel,
  EntityModel,
  MessageModel,
  NotificationModel,
  ProgramModel,
  RequestCommentModel,
  RequestEventModel,
  RequestModel,
  RequestTypeModel,
  StudentMessageModel,
  StudentRegistryModel,
  TransferModel,
  UserModel,
  VerificationModel,
} from '../server/models.ts';

async function seed() {
  const mongoUri = process.env.MONGODB_URI?.trim();
  if (!mongoUri) {
    console.error('Missing MONGODB_URI in .env. Copy .env.example to .env first.');
    process.exit(1);
  }

  const demoPassword = process.env.SEED_DEMO_PASSWORD?.trim();
  if (!demoPassword) {
    console.error(
      'Missing SEED_DEMO_PASSWORD in .env. Set a development password in your local .env before seeding.',
    );
    process.exit(1);
  }

  await mongoose.connect(mongoUri);
  console.log('Connected to MongoDB. Seeding UnivRequêtes...');

  const bundle = createSeedBundle();
  const passwordHash = await hashPassword(demoPassword);

  const upsertAll = async (
    model: mongoose.Model<any>,
    docs: Array<{ id: string } & Record<string, unknown>>,
  ) => {
    for (const d of docs) {
      const { id, ...rest } = d;
      await model.findByIdAndUpdate(id, { $setOnInsert: { _id: id, ...rest } }, { upsert: true });
    }
  };

  await upsertAll(EntityModel, bundle.entities as unknown as Array<{ id: string }>);
  await upsertAll(ProgramModel, bundle.programs as unknown as Array<{ id: string }>);
  await upsertAll(
    StudentRegistryModel,
    bundle.studentRegistry.map((r) => ({
      id: r.id,
      matricule: r.matricule,
      lastName: r.lastName,
      firstName: r.firstName,
      birthDate: r.birthDate,
      departmentId: r.departmentId,
      programId: r.programId,
      academicYear: r.academicYear,
      isActivated: r.isActivated,
    })),
  );
  await upsertAll(
    UserModel,
    bundle.users.map((u) => ({
      id: u.id,
      kind: u.kind,
      login: u.login,
      passwordHash,
      displayName: u.displayName,
      entityId: u.entityId,
      studentRegistryId: u.studentRegistryId,
      parentAdminId: u.parentAdminId,
      jobTitle: u.jobTitle,
      isActive: u.isActive,
      lastLoginAt: u.lastLoginAt ? new Date(u.lastLoginAt) : null,
    })),
  );
  await upsertAll(
    RequestTypeModel,
    bundle.requestTypes.map((t) => ({
      id: t.id,
      code: t.code,
      labelFr: t.labelFr,
      descriptionFr: t.descriptionFr,
      targetKind: t.targetKind,
      targetEntityId: t.targetEntityId,
      requiresValidation: t.requiresValidation,
      isActive: t.isActive,
    })),
  );

  await AppSettingModel.findByIdAndUpdate(
    'ENABLE_STUDENT_COMPLEMENT',
    { $setOnInsert: { _id: 'ENABLE_STUDENT_COMPLEMENT', value: bundle.settings.ENABLE_STUDENT_COMPLEMENT } },
    { upsert: true },
  );
  await AppSettingModel.findByIdAndUpdate(
    'ENABLE_REJECTION',
    { $setOnInsert: { _id: 'ENABLE_REJECTION', value: bundle.settings.ENABLE_REJECTION } },
    { upsert: true },
  );

  await upsertAll(
    RequestModel,
    bundle.requests.map((r) => ({
      id: r.id,
      reference: r.reference,
      studentId: r.studentId,
      departmentId: r.departmentId,
      typeId: r.typeId,
      subject: r.subject,
      description: r.description,
      details: r.details,
      status: r.status,
      currentEntityId: r.currentEntityId,
      assigneeId: r.assigneeId,
      validationRequired: r.validationRequired,
      validatedBy: r.validatedBy,
      validatedAt: r.validatedAt ? new Date(r.validatedAt) : null,
      responseText: r.responseText,
      rejectionReason: r.rejectionReason,
      closedAt: r.closedAt ? new Date(r.closedAt) : null,
      createdAt: new Date(r.createdAt),
      updatedAt: new Date(r.updatedAt),
    })),
  );
  await upsertAll(
    RequestEventModel,
    bundle.events.map((e) => ({
      id: e.id,
      requestId: e.requestId,
      actorId: e.actorId,
      eventType: e.eventType,
      fromStatus: e.fromStatus,
      toStatus: e.toStatus,
      comment: e.comment,
      payload: e.payload,
      createdAt: new Date(e.createdAt),
    })),
  );
  await upsertAll(
    TransferModel,
    bundle.transfers.map((t) => ({
      id: t.id,
      requestId: t.requestId,
      fromEntityId: t.fromEntityId,
      fromUserId: t.fromUserId,
      toEntityId: t.toEntityId,
      toUserId: t.toUserId,
      reason: t.reason,
      status: t.status,
    })),
  );
  await upsertAll(
    RequestCommentModel,
    bundle.comments.map((c) => ({
      id: c.id,
      requestId: c.requestId,
      authorId: c.authorId,
      body: c.body,
      createdAt: new Date(c.createdAt),
    })),
  );
  await upsertAll(
    StudentMessageModel,
    bundle.studentMessages.map((m) => ({
      id: m.id,
      requestId: m.requestId,
      authorId: m.authorId,
      body: m.body,
      direction: m.direction,
      createdAt: new Date(m.createdAt),
    })),
  );
  await upsertAll(
    VerificationModel,
    bundle.verifications.map((v) => ({
      id: v.id,
      requestId: v.requestId,
      requestedBy: v.requestedBy,
      departmentId: v.departmentId,
      teacherId: v.teacherId,
      question: v.question,
      dueDate: new Date(v.dueDate),
      status: v.status,
      outcome: v.outcome,
      proposedMark: v.proposedMark,
      justification: v.justification,
      answeredAt: v.answeredAt ? new Date(v.answeredAt) : null,
    })),
  );
  await upsertAll(
    ConversationModel,
    bundle.conversations.map((c) => ({
      id: c.id,
      subject: c.subject,
      requestId: c.requestId,
      createdBy: c.createdBy,
      createdAt: new Date(c.createdAt),
      updatedAt: new Date(c.updatedAt),
    })),
  );
  for (const p of bundle.conversationParticipants) {
    const pid = `cp-${p.conversationId}-${p.userId}`;
    await ConversationParticipantModel.findByIdAndUpdate(
      pid,
      {
        $setOnInsert: {
          _id: pid,
          conversationId: p.conversationId,
          userId: p.userId,
          lastReadAt: p.lastReadAt ? new Date(p.lastReadAt) : null,
        },
      },
      { upsert: true },
    );
  }
  await upsertAll(
    MessageModel,
    bundle.messages.map((m) => ({
      id: m.id,
      conversationId: m.conversationId,
      senderId: m.senderId,
      body: m.body,
      createdAt: new Date(m.createdAt),
    })),
  );
  await upsertAll(
    NotificationModel,
    bundle.notifications.map((n) => ({
      id: n.id,
      userId: n.userId,
      type: n.type,
      title: n.title,
      body: n.body,
      requestId: n.requestId,
      conversationId: n.conversationId,
      readAt: n.readAt ? new Date(n.readAt) : null,
      createdAt: new Date(n.createdAt),
    })),
  );

  console.log(
    `Seed complete: ${bundle.entities.length} entities, ${bundle.studentRegistry.length} registry students, ${bundle.users.length} users, ${bundle.requests.length} requests.`,
  );
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
