import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Geography, GeographySchema } from './schemas/geography.schema';
import { ProjectSite, ProjectSiteSchema } from './schemas/project-site.schema';
import { SpatialLayer, SpatialLayerSchema } from './schemas/spatial-layer.schema';
import { FieldGeoEvent, FieldGeoEventSchema } from './schemas/field-geo-event.schema';
import { Project, ProjectSchema } from '../projects/schemas/project.schema';
import { Activity, ActivitySchema } from '../activities/schemas/activity.schema';
import { GeographiesController } from './geographies.controller';
import { GeographiesService } from './geographies.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Geography.name, schema: GeographySchema },
      { name: ProjectSite.name, schema: ProjectSiteSchema },
      { name: SpatialLayer.name, schema: SpatialLayerSchema },
      { name: FieldGeoEvent.name, schema: FieldGeoEventSchema },
      { name: Project.name, schema: ProjectSchema },
      { name: Activity.name, schema: ActivitySchema },
    ]),
  ],
  controllers: [GeographiesController],
  providers: [GeographiesService],
  exports: [GeographiesService],
})
export class GeographiesModule {}
