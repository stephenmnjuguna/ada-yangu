import { pool } from '../db/pool';

export interface CreateFeeStructureInput {
  schoolId: number | string;
  termId: number | string;
  gradeLevelId: number | string;
  amountMinor: number;
  actorId: number | string;
  version?: number;
  description?: string;
}

export interface FeeStructureRow {
  feeStructureId: string;
  schoolId: string;
  termId: string;
  gradeLevelId: string;
  amountMinor: number;
  version: number;
}

export async function createFeeStructure(input: CreateFeeStructureInput): Promise<FeeStructureRow> {
  if (!Number.isInteger(input.amountMinor) || input.amountMinor < 0) {
    throw new Error('createFeeStructure: amountMinor must be a non-negative integer');
  }

  const r = await pool.query(
    `INSERT INTO fee_structures
       (school_id, term_id, grade_level_id, amount_minor, version, description, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING fee_structure_id, school_id, term_id, grade_level_id, amount_minor, version`,
    [
      input.schoolId,
      input.termId,
      input.gradeLevelId,
      input.amountMinor,
      input.version ?? 1,
      input.description ?? null,
      input.actorId,
    ]
  );

  const row = r.rows[0];
  return {
    feeStructureId: String(row.fee_structure_id),
    schoolId: String(row.school_id),
    termId: String(row.term_id),
    gradeLevelId: String(row.grade_level_id),
    amountMinor: Number(row.amount_minor),
    version: Number(row.version),
  };
}