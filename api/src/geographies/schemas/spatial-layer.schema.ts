import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type SpatialLayerDocument = HydratedDocument<SpatialLayer>;

@Schema({ timestamps: true })
export class SpatialLayer {
  @Prop({ type: Types.ObjectId, ref: 'Organization', required: true, index: true })
  organizationId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  createdBy!: Types.ObjectId;

  @Prop({ required: true, trim: true, index: true })
  name!: string;

  @Prop({ type: String, enum: ['basemap', 'boundary', 'polygon', 'route', 'heatmap', 'raster', 'tile'], default: 'boundary' })
  type!: string;

  @Prop({ trim: true })
  source?: string;

  @Prop({ trim: true })
  url?: string;

  @Prop({ type: Object, default: {} })
  style?: Record<string, any>;

  @Prop({ type: Boolean, default: true })
  isActive!: boolean;

  @Prop({ type: Object, default: {} })
  metadata?: Record<string, any>;

  // GeoJSON is stored in WGS84 so the map can render uploaded vector layers
  // without requiring a separate GIS server. Keep uploads size-limited at the
  // service boundary; large rasters need external tile hosting.
  @Prop({ type: Object, default: null })
  geojson?: Record<string, any> | null;

  @Prop({ type: Object, default: null })
  raster?: { imageDataUrl: string; bounds: [number, number, number, number] } | null;
}

export const SpatialLayerSchema = SchemaFactory.createForClass(SpatialLayer);
SpatialLayerSchema.index({ organizationId: 1, name: 1 });
SpatialLayerSchema.index({ organizationId: 1, isActive: 1 });
