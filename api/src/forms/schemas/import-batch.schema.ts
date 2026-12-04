import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types, SchemaTypes } from 'mongoose';

export type ImportBatchDocument = HydratedDocument<ImportBatch>;

@Schema({ timestamps: true })
export class ImportBatch {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Organization', required: true, index: true }) organizationId!: Types.ObjectId;
  @Prop({ type: SchemaTypes.ObjectId, ref: 'ExternalIntegration', index: true }) integrationId?: Types.ObjectId;
  @Prop({ required: true, trim: true, index: true }) datasetKey!: string;
  @Prop({ required: true, trim: true }) datasetName!: string;
  @Prop({ required: true, trim: true }) sourceType!: string;
  @Prop({ trim: true }) sourceName?: string;
  @Prop({ trim: true }) dataOwner?: string;
  @Prop({ trim: true }) dataSteward?: string;
  @Prop({ trim: true }) sourceReference?: string;
  @Prop({ trim: true }) worksheet?: string;
  @Prop({ trim: true }) checksum?: string;
  @Prop({ required: true, min: 1 }) version!: number;
  @Prop({ type: Object, default: {} }) fieldMappingSnapshot!: Record<string, string>;
  @Prop({ type: Object, default: {} }) integrationConfigSnapshot!: Record<string, unknown>;
  @Prop({ type: Number, default: 0 }) rowsReceived!: number;
  @Prop({ type: Number, default: 0 }) rowsImported!: number;
  @Prop({ type: Number, default: 0 }) rowsSkipped!: number;
  @Prop({ type: Number, default: 0 }) rowsWithQualityFlags!: number;
  @Prop({ type: [String], default: [] }) errors!: string[];
  @Prop({ type: String, enum: ['completed', 'completed_with_errors'], default: 'completed' }) status!: string;
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User' }) createdBy?: Types.ObjectId;
}

export const ImportBatchSchema = SchemaFactory.createForClass(ImportBatch);
ImportBatchSchema.index({ organizationId: 1, datasetKey: 1, version: -1 }, { unique: true });
ImportBatchSchema.index({ organizationId: 1, createdAt: -1 });
