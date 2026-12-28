import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { buildEmptyImportReport, parseStudentRegistryCsv } from '../shared/domain/index.ts';
import { EntityModel, ProgramModel, StudentRegistryModel } from '../server/models.ts';

async function importRegistry() {
  const filePathArg = process.argv[2] || 'docs/sample-student-registry.csv';
  const resolved = path.resolve(process.cwd(), filePathArg);
  if (!fs.existsSync(resolved)) {
    console.error(`CSV file not found: ${resolved}`);
    process.exit(1);
  }
  const mongoUri = process.env.MONGODB_URI?.trim();
  if (!mongoUri) {
    console.error('Missing MONGODB_URI in .env.');
    process.exit(1);
  }

  const rawCsv = fs.readFileSync(resolved, 'utf8');
  const parsed = parseStudentRegistryCsv(rawCsv);
  if (parsed.headerError) {
    console.error('CSV error:', parsed.headerError);
    process.exit(1);
  }

  await mongoose.connect(mongoUri);
  const entities = await EntityModel.find({ kind: 'DEPARTMENT' }).lean();
  const deptByCode = new Map(entities.map((e) => [e.code.toUpperCase(), e]));
  const report = buildEmptyImportReport(parsed.rows.length);

  for (const row of parsed.rows) {
    if (row.error) {
      report.skipped += 1;
      report.errors.push({ row: row.rowNumber, matricule: row.matricule, message: row.error });
      continue;
    }
    const dept = deptByCode.get(row.departmentCode);
    if (!dept) {
      report.skipped += 1;
      report.errors.push({
        row: row.rowNumber,
        matricule: row.matricule,
        message: `Unknown department code: ${row.departmentCode}`,
      });
      continue;
    }
    let prog = await ProgramModel.findOne({ departmentId: dept._id, name: row.programName }).lean();
    if (!prog) {
      const created = await ProgramModel.create({
        _id: crypto.randomUUID(),
        departmentId: String(dept._id),
        name: row.programName,
      });
      prog = { _id: created._id } as typeof prog;
    }
    const existing = await StudentRegistryModel.findOne({ matricule: row.matricule }).lean();
    if (existing) {
      await StudentRegistryModel.updateOne(
        { _id: existing._id },
        {
          $set: {
            lastName: row.lastName,
            firstName: row.firstName,
            birthDate: row.birthDate,
            departmentId: String(dept._id),
            programId: String(prog!._id),
            academicYear: row.academicYear,
          },
        },
      );
      report.updated += 1;
    } else {
      await StudentRegistryModel.create({
        _id: crypto.randomUUID(),
        matricule: row.matricule,
        lastName: row.lastName,
        firstName: row.firstName,
        birthDate: row.birthDate,
        departmentId: String(dept._id),
        programId: String(prog!._id),
        academicYear: row.academicYear,
        isActivated: false,
      });
      report.imported += 1;
    }
  }

  console.log('Import report:', JSON.stringify(report, null, 2));
  await mongoose.disconnect();
}

importRegistry().catch((err) => {
  console.error('Import failed:', err);
  process.exit(1);
});
