import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

@Schema({ timestamps: true })
export class OrgUnit {
  @Prop({ type: SchemaTypes.ObjectId, required: true, index: true }) organizationId!: Types.ObjectId;
  @Prop({ required: true, trim: true, maxlength: 120 }) name!: string;
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 80 }) code!: string;
  @Prop({ required: true, enum: ['department', 'region', 'program', 'business_unit', 'team'], default: 'department' }) type!: string;
  @Prop({ type: SchemaTypes.ObjectId, ref: 'OrgUnit', default: null }) parentId?: Types.ObjectId;
  @Prop({ default: true }) isActive!: boolean;
}
export type OrgUnitDocument = HydratedDocument<OrgUnit>;
export const OrgUnitSchema = SchemaFactory.createForClass(OrgUnit);
OrgUnitSchema.index({ organizationId: 1, code: 1 }, { unique: true });
OrgUnitSchema.index({ organizationId: 1, parentId: 1 });

@Schema({ timestamps: true })
export class ReportingDimension {
  @Prop({ type: SchemaTypes.ObjectId, required: true, index: true }) organizationId!: Types.ObjectId;
  @Prop({ required: true, trim: true, maxlength: 100 }) name!: string;
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 60 }) key!: string;
  @Prop({ type: [String], default: [] }) values!: string[];
  @Prop({ default: true }) isActive!: boolean;
}
export type ReportingDimensionDocument = HydratedDocument<ReportingDimension>;
export const ReportingDimensionSchema = SchemaFactory.createForClass(ReportingDimension);
ReportingDimensionSchema.index({ organizationId: 1, key: 1 }, { unique: true });

@Schema({ timestamps: true })
export class EntityDefinition {
  @Prop({ type: SchemaTypes.ObjectId, required: true, index: true }) organizationId!: Types.ObjectId;
  @Prop({ required: true, trim: true, maxlength: 100 }) name!: string;
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 60 }) key!: string;
  @Prop({ trim: true, maxlength: 500 }) description?: string;
  @Prop({ type: [SchemaTypes.Mixed], default: [] }) fields!: Array<{ key: string; label: string; type: string; required?: boolean; options?: string[] }>;
  @Prop({ default: true }) isActive!: boolean;
}
export type EntityDefinitionDocument = HydratedDocument<EntityDefinition>;
export const EntityDefinitionSchema = SchemaFactory.createForClass(EntityDefinition);
EntityDefinitionSchema.index({ organizationId: 1, key: 1 }, { unique: true });

@Schema({ timestamps: true })
export class CustomRecord {
  @Prop({ type: SchemaTypes.ObjectId, required: true, index: true }) organizationId!: Types.ObjectId;
  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'EntityDefinition', index: true }) definitionId!: Types.ObjectId;
  @Prop({ required: true, trim: true, maxlength: 200 }) title!: string;
  @Prop({ type: SchemaTypes.Mixed, default: {} }) values!: Record<string, unknown>;
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true }) createdBy!: Types.ObjectId;
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User' }) updatedBy?: Types.ObjectId;
  @Prop({ type: String, default: 'draft', enum: ['draft', 'submitted', 'approved', 'rejected'] }) status!: string;
}
export type CustomRecordDocument = HydratedDocument<CustomRecord>;
export const CustomRecordSchema = SchemaFactory.createForClass(CustomRecord);
CustomRecordSchema.index({ organizationId: 1, definitionId: 1, createdAt: -1 });
