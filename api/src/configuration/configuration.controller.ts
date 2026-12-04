import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { OrgRole } from '../common/constants/roles';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { SubscriptionGuard } from '../common/guards/subscription.guard';
import type { JwtPayload } from '../common/types/jwt-payload';
import { ConfigurationService } from './configuration.service';
import { CustomRecordDto, DimensionDto, EntityDefinitionDto, OrgUnitDto } from './configuration.dto';

@Controller('configuration')
@UseGuards(JwtAuthGuard, SubscriptionGuard)
export class ConfigurationController {
  constructor(private readonly service: ConfigurationService) {}

  @Get('organization-units') units(@CurrentUser() u: JwtPayload) { return this.service.units(u.organizationId); }
  @Post('organization-units') @UseGuards(RolesGuard) @Roles(OrgRole.OWNER, OrgRole.ADMIN)
  createUnit(@CurrentUser() u: JwtPayload, @Body() dto: OrgUnitDto) { return this.service.saveUnit(u.organizationId, dto); }
  @Patch('organization-units/:id') @UseGuards(RolesGuard) @Roles(OrgRole.OWNER, OrgRole.ADMIN)
  updateUnit(@CurrentUser() u: JwtPayload, @Param('id') id: string, @Body() dto: OrgUnitDto) { return this.service.saveUnit(u.organizationId, dto, id); }

  @Get('dimensions') dimensions(@CurrentUser() u: JwtPayload) { return this.service.dimensions(u.organizationId); }
  @Post('dimensions') @UseGuards(RolesGuard) @Roles(OrgRole.OWNER, OrgRole.ADMIN)
  saveDimension(@CurrentUser() u: JwtPayload, @Body() dto: DimensionDto) { return this.service.saveDimension(u.organizationId, dto); }

  @Get('entities') entities(@CurrentUser() u: JwtPayload) { return this.service.definitions(u.organizationId); }
  @Post('entities') @UseGuards(RolesGuard) @Roles(OrgRole.OWNER, OrgRole.ADMIN)
  createEntity(@CurrentUser() u: JwtPayload, @Body() dto: EntityDefinitionDto) { return this.service.saveDefinition(u.organizationId, u.sub, dto); }
  @Patch('entities/:id') @UseGuards(RolesGuard) @Roles(OrgRole.OWNER, OrgRole.ADMIN)
  updateEntity(@CurrentUser() u: JwtPayload, @Param('id') id: string, @Body() dto: EntityDefinitionDto) { return this.service.saveDefinition(u.organizationId, u.sub, dto, id); }
  @Get('entities/:id/records') records(@CurrentUser() u: JwtPayload, @Param('id') id: string) { return this.service.records(u.organizationId, id); }
  @Post('entities/:id/records') createRecord(@CurrentUser() u: JwtPayload, @Param('id') id: string, @Body() dto: CustomRecordDto) { return this.service.createRecord(u.organizationId, u.sub, id, dto); }

  @Get('industry-packs') packs() { return this.service.packs(); }
  @Post('industry-packs/:key/install') @UseGuards(RolesGuard) @Roles(OrgRole.OWNER, OrgRole.ADMIN)
  installPack(@CurrentUser() u: JwtPayload, @Param('key') key: string) { return this.service.installPack(u.organizationId, u.sub, key); }
}
