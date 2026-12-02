import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateOrderAndMessaging1711100000000
  implements MigrationInterface
{
  name = 'CreateOrderAndMessaging1711100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'catalog_orders_status_enum') THEN
          CREATE TYPE "catalog_orders_status_enum" AS ENUM ('pending_assignment', 'pending_review', 'approved', 'rejected', 'completed');
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'catalog_orders_paymentmethod_enum') THEN
          CREATE TYPE "catalog_orders_paymentmethod_enum" AS ENUM ('cash');
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'notifications_type_enum') THEN
          CREATE TYPE "notifications_type_enum" AS ENUM ('low_stock', 'out_of_stock', 'expiry_warning', 'broadcast', 'order', 'system');
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'notifications_severity_enum') THEN
          CREATE TYPE "notifications_severity_enum" AS ENUM ('info', 'warning', 'critical', 'success');
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "delivery_drivers" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "name" character varying NOT NULL,
        "phone" character varying NOT NULL,
        "email" character varying,
        "vehicleDescription" character varying,
        "isActive" boolean NOT NULL DEFAULT true,
        "notes" character varying,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_delivery_drivers_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_delivery_drivers_name" UNIQUE ("name")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "catalog_orders" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "orderNumber" character varying NOT NULL,
        "clientId" uuid NOT NULL,
        "assignedEmployeeId" uuid,
        "deliveryDriverId" uuid,
        "saleId" uuid,
        "status" "catalog_orders_status_enum" NOT NULL DEFAULT 'pending_assignment',
        "notes" character varying,
        "approvalMessage" character varying,
        "rejectionReason" character varying,
        "paymentMethod" "catalog_orders_paymentmethod_enum",
        "totalAmount" numeric(12, 2) NOT NULL DEFAULT 0,
        "assignedAt" TIMESTAMP WITH TIME ZONE,
        "reviewedAt" TIMESTAMP WITH TIME ZONE,
        "locationSharedAt" TIMESTAMP WITH TIME ZONE,
        "paidAt" TIMESTAMP WITH TIME ZONE,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_catalog_orders_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_catalog_orders_orderNumber" UNIQUE ("orderNumber"),
        CONSTRAINT "FK_catalog_orders_client" FOREIGN KEY ("clientId") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_catalog_orders_employee" FOREIGN KEY ("assignedEmployeeId") REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_catalog_orders_driver" FOREIGN KEY ("deliveryDriverId") REFERENCES "delivery_drivers"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_catalog_orders_sale" FOREIGN KEY ("saleId") REFERENCES "sales"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "catalog_order_items" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "orderId" uuid NOT NULL,
        "productId" uuid NOT NULL,
        "quantity" integer NOT NULL,
        "unitPrice" numeric(12, 2) NOT NULL,
        "lineTotal" numeric(12, 2) NOT NULL,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_catalog_order_items_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_catalog_order_items_quantity_positive" CHECK ("quantity" > 0),
        CONSTRAINT "FK_catalog_order_items_order" FOREIGN KEY ("orderId") REFERENCES "catalog_orders"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_catalog_order_items_product" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE RESTRICT
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "catalog_order_item_allocations" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "orderItemId" uuid NOT NULL,
        "batchId" uuid NOT NULL,
        "quantity" integer NOT NULL,
        "unitCost" numeric(12, 2) NOT NULL,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_catalog_order_item_allocations_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_catalog_order_item_allocations_quantity_positive" CHECK ("quantity" > 0),
        CONSTRAINT "FK_catalog_order_item_allocations_item" FOREIGN KEY ("orderItemId") REFERENCES "catalog_order_items"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_catalog_order_item_allocations_batch" FOREIGN KEY ("batchId") REFERENCES "batches"("id") ON DELETE RESTRICT
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "notifications" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "userId" uuid NOT NULL,
        "type" "notifications_type_enum" NOT NULL,
        "severity" "notifications_severity_enum" NOT NULL,
        "title" character varying NOT NULL,
        "body" character varying NOT NULL,
        "metadata" jsonb,
        "dedupeKey" character varying,
        "isRead" boolean NOT NULL DEFAULT false,
        "readAt" TIMESTAMP WITH TIME ZONE,
        "isResolved" boolean NOT NULL DEFAULT false,
        "resolvedAt" TIMESTAMP WITH TIME ZONE,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_notifications_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_notifications_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "chat_messages" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "senderId" uuid NOT NULL,
        "recipientId" uuid NOT NULL,
        "body" character varying(2000) NOT NULL,
        "readAt" TIMESTAMP WITH TIME ZONE,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_chat_messages_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_chat_messages_sender" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_chat_messages_recipient" FOREIGN KEY ("recipientId") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "broadcast_messages" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "senderId" uuid NOT NULL,
        "title" character varying(160) NOT NULL,
        "body" character varying(3000) NOT NULL,
        "audienceRoles" "users_role_enum"[] NOT NULL,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_broadcast_messages_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_broadcast_messages_sender" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_catalog_orders_client_created" ON "catalog_orders" ("clientId", "createdAt")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_catalog_orders_status_created" ON "catalog_orders" ("status", "createdAt")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_catalog_order_items_order" ON "catalog_order_items" ("orderId")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_catalog_order_allocations_order_item" ON "catalog_order_item_allocations" ("orderItemId")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_notifications_user_created" ON "notifications" ("userId", "createdAt")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_notifications_user_dedupe" ON "notifications" ("userId", "dedupeKey")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_chat_messages_sender_recipient_created" ON "chat_messages" ("senderId", "recipientId", "createdAt")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_chat_messages_recipient_read" ON "chat_messages" ("recipientId", "readAt")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_broadcast_messages_created" ON "broadcast_messages" ("createdAt")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "broadcast_messages" CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS "chat_messages" CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS "notifications" CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS "catalog_order_item_allocations" CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS "catalog_order_items" CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS "catalog_orders" CASCADE`);
    await queryRunner.query(`DROP TABLE IF EXISTS "delivery_drivers" CASCADE`);
    await queryRunner.query(`DROP TYPE IF EXISTS "notifications_severity_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "notifications_type_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "catalog_orders_paymentmethod_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "catalog_orders_status_enum"`);
  }
}
