import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type GeographyDocument = HydratedDocument<Geography>;

@Schema({ timestamps: true })
export class Geography {
  @Prop({ type: Types.ObjectId, ref: 'Organization', required: true, index: true })
  organizationId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Geography', default: null, index: true })
  parentId?: Types.ObjectId | null;

  @Prop({ required: true, trim: true, index: true })
  name!: string;

  @Prop({ trim: true, index: true })
  code?: string;

  @Prop({
    type: String,
    enum: ['country', 'region', 'district', 'county', 'site', 'community', 'protected_area', 'watershed'],
    default: 'site',
    index: true,
  })
  type!: string;

  @Prop({ type: String, enum: ['active', 'inactive'], default: 'active' })
  status!: string;

  @Prop({ trim: true })
  description?: string;

  @Prop({
    type: {
      type: String,
      enum: ['Point'],
    },
    coordinates: { type: [Number] },
    _id: false,
  })
  centroid?: { type: 'Point'; coordinates?: [number, number] };

  @Prop({ type: Object, default: null })
  boundary?: Record<string, any> | null;

  @Prop({ type: Object, default: {} })
  metadata?: Record<string, any>;
}

export const GeographySchema = SchemaFactory.createForClass(Geography);
GeographySchema.index({ organizationId: 1, type: 1, parentId: 1 });
GeographySchema.index({ organizationId: 1, code: 1 });
GeographySchema.index({ organizationId: 1, centroid: '2dsphere' });
