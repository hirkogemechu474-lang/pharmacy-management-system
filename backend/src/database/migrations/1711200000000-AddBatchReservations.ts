import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddBatchReservations1711200000000
  implements MigrationInterface
{
  name = 'AddBatchReservations1711200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "batches"
      ADD COLUMN IF NOT EXISTS "quantityReserved" integer NOT NULL DEFAULT 0
    `);
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'CHK_batches_quantity_reserved_non_negative'
        ) THEN
          ALTER TABLE "batches"
          ADD CONSTRAINT "CHK_batches_quantity_reserved_non_negative"
          CHECK ("quantityReserved" >= 0);
        END IF;
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'CHK_batches_on_hand_ge_reserved'
        ) THEN
          ALTER TABLE "batches"
          ADD CONSTRAINT "CHK_batches_on_hand_ge_reserved"
          CHECK ("quantityOnHand" >= "quantityReserved");
        END IF;
      END
      $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "batches"
      DROP CONSTRAINT IF EXISTS "CHK_batches_on_hand_ge_reserved",
      DROP CONSTRAINT IF EXISTS "CHK_batches_quantity_reserved_non_negative",
      DROP COLUMN IF EXISTS "quantityReserved"
    `);
  }
}
