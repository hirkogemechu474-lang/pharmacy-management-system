import { UseGuards } from '@nestjs/common';
import { Args, Mutation, Resolver } from '@nestjs/graphql';
import GraphQLJSON, { GraphQLJSONObject } from 'graphql-type-json';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { Roles } from '../../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { User, UserRole } from '../../users/entities/user.entity';
import { JsonObject, toValidatedDto } from '../../../common/graphql/graphql-dto.util';
import { ImportInventoryDto } from './dto/import-inventory.dto';
import { InventoryImportService } from './inventory-import.service';

@Resolver()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.EMPLOYEE)
export class InventoryImportResolver {
  constructor(private readonly inventoryImportService: InventoryImportService) {}

  @Mutation(() => GraphQLJSON, { name: 'importInventory' })
  async importInventory(
    @Args('input', { type: () => GraphQLJSONObject }) input: JsonObject,
    @CurrentUser() user: User,
  ) {
    const dto = await toValidatedDto(ImportInventoryDto, input);
    return this.inventoryImportService.import(dto, user);
  }
}
