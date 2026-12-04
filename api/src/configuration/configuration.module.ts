import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module';
import { OrgUnit, OrgUnitSchema, ReportingDimension, ReportingDimensionSchema, EntityDefinition, EntityDefinitionSchema, CustomRecord, CustomRecordSchema } from './configuration.schema';
import { ConfigurationController } from './configuration.controller';
import { ConfigurationService } from './configuration.service';

@Module({
  imports: [AuditModule, MongooseModule.forFeature([
    { name: OrgUnit.name, schema: OrgUnitSchema },
    { name: ReportingDimension.name, schema: ReportingDimensionSchema },
    { name: EntityDefinition.name, schema: EntityDefinitionSchema },
    { name: CustomRecord.name, schema: CustomRecordSchema },
  ])],
  controllers: [ConfigurationController],
  providers: [ConfigurationService],
  exports: [ConfigurationService],
})
export class ConfigurationModule {}
