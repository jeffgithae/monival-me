import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MulterModule } from '@nestjs/platform-express';
import { FormsController } from './forms.controller';
import { FormsService } from './forms.service';
import { FormTemplate, FormTemplateSchema } from './schemas/form-template.schema';
import { FormResponse, FormResponseSchema } from './schemas/form-response.schema';
import { Project, ProjectSchema } from '../projects/schemas/project.schema';
import { Indicator, IndicatorSchema } from '../indicators/schemas/indicator.schema';
import { Activity, ActivitySchema } from '../activities/schemas/activity.schema';
import { IntegrationsController, IntegrationWebhookController } from './integrations.controller';
import { IntegrationsService } from './integrations.service';
import { ExternalIntegration, ExternalIntegrationSchema } from './schemas/external-integration.schema';
import { AuditModule } from '../audit/audit.module';
import { DocumentsModule } from '../documents/documents.module';
import { ImportBatch, ImportBatchSchema } from './schemas/import-batch.schema';

import { WorkflowsModule } from '../workflows/workflows.module';
@Module({
  imports: [
    WorkflowsModule,
    AuditModule,
    DocumentsModule,
    MulterModule.register({ limits: { fileSize: 10 * 1024 * 1024 } }), // 10 MB
    MongooseModule.forFeature([
      { name: FormTemplate.name, schema: FormTemplateSchema },
      { name: FormResponse.name, schema: FormResponseSchema },
      { name: ImportBatch.name, schema: ImportBatchSchema },
      { name: ExternalIntegration.name, schema: ExternalIntegrationSchema },
      { name: Project.name, schema: ProjectSchema },
      { name: Indicator.name, schema: IndicatorSchema },
      { name: Activity.name, schema: ActivitySchema },
    ]),
  ],
  controllers: [FormsController, IntegrationsController, IntegrationWebhookController],
  providers: [FormsService, IntegrationsService],
  exports: [IntegrationsService, FormsService],
})
export class FormsModule {}
