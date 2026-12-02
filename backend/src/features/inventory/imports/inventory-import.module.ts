import { Module } from '@nestjs/common';
import { InventoryRealtimeModule } from '../realtime/inventory-realtime.module';
import { PurchasesModule } from '../purchases/purchases.module';
import { InventoryImportResolver } from './inventory-import.resolver';
import { InventoryImportService } from './inventory-import.service';

@Module({
  imports: [PurchasesModule, InventoryRealtimeModule],
  providers: [InventoryImportResolver, InventoryImportService],
})
export class InventoryImportModule {}
