import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type FieldGeoEventDocument = HydratedDocument<FieldGeoEvent>;

@Schema({ timestamps: true })
export class FieldGeoEvent {
  @Prop({ type: Types.ObjectId, ref: 'Organization', required: true, index: true })
  organizationId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Project', default: null, index: true })
  projectId?: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'ProjectSite', default: null, index: true })
  siteId?: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'Activity', default: null, index: true })
  activityId?: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null, index: true })
  userId?: Types.ObjectId | null;

  @Prop({ trim: true, maxlength: 80 })
  clientId?: string;

  @Prop({ required: true, type: Date })
  capturedAt!: Date;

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

  @Prop({ type: [String], default: [] })
  photoUrls?: string[];

  @Prop({ trim: true })
  notes?: string;

  @Prop({ type: String, enum: ['pending', 'synced', 'rejected'], default: 'pending' })
  syncStatus!: string;
}

export const FieldGeoEventSchema = SchemaFactory.createForClass(FieldGeoEvent);
FieldGeoEventSchema.index({ organizationId: 1, capturedAt: -1 });
FieldGeoEventSchema.index({ organizationId: 1, projectId: 1, siteId: 1 });
FieldGeoEventSchema.index({ organizationId: 1, clientId: 1 }, {
  name: 'org_client_id_unique', unique: true,
  partialFilterExpression: { clientId: { $type: 'string' } },
});
