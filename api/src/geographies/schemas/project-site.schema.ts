import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type ProjectSiteDocument = HydratedDocument<ProjectSite>;

@Schema({ timestamps: true })
export class ProjectSite {
  @Prop({ type: Types.ObjectId, ref: 'Organization', required: true, index: true })
  organizationId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Project', required: true, index: true })
  projectId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Geography', default: null, index: true })
  siteId?: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'Partner', default: null, index: true })
  partnerId?: Types.ObjectId | null;

  @Prop({ required: true, trim: true, index: true })
  name!: string;

  @Prop({
    type: String,
    enum: ['community', 'health_facility', 'school', 'warehouse', 'office', 'farm', 'protected_area'],
    default: 'community',
  })
  siteType!: string;

  @Prop({ type: String, enum: ['planned', 'active', 'inactive'], default: 'active' })
  status!: string;

  @Prop({
    type: {
      type: String,
      enum: ['Point'],
    },
    coordinates: { type: [Number] },
    _id: false,
  })
  point?: { type: 'Point'; coordinates?: [number, number] };

  @Prop({ type: Number, min: 0, default: 0 })
  accuracyMeters?: number;

  @Prop({ type: [Types.ObjectId], ref: 'User', default: [] })
  assignedUsers?: Types.ObjectId[];

  @Prop({ type: Date, default: null })
  lastVisitAt?: Date | null;

  @Prop({ trim: true })
  notes?: string;
}

export const ProjectSiteSchema = SchemaFactory.createForClass(ProjectSite);
ProjectSiteSchema.index({ organizationId: 1, projectId: 1 });
ProjectSiteSchema.index({ organizationId: 1, siteId: 1 });
ProjectSiteSchema.index({ organizationId: 1, point: '2dsphere' });
