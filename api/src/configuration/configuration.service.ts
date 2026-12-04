import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AuditService } from '../audit/audit.service';
import { OrgUnit, ReportingDimension, EntityDefinition, CustomRecord } from './configuration.schema';
import { CustomRecordDto, DimensionDto, EntityDefinitionDto, OrgUnitDto } from './configuration.dto';

export const INDUSTRY_PACKS = [
  { key: 'public-sector', name: 'Public sector', description: 'Programs, departments, regions, procurement and public outcomes.', dimensions: [{ name: 'Funding source', key: 'funding_source' }, { name: 'Service area', key: 'service_area' }], entities: [{ name: 'Procurement', key: 'procurement', fields: [{ key: 'reference', label: 'Reference', type: 'text' }, { key: 'vendor', label: 'Vendor', type: 'text' }, { key: 'amount', label: 'Amount', type: 'number' }, { key: 'stage', label: 'Stage', type: 'select', options: ['planned', 'tender', 'awarded', 'closed'] }] }] },
  { key: 'corporate', name: 'Corporate performance', description: 'Business units, strategic initiatives and operating outcomes.', dimensions: [{ name: 'Business unit', key: 'business_unit' }, { name: 'Strategic pillar', key: 'strategic_pillar' }], entities: [{ name: 'Initiative', key: 'initiative', fields: [{ key: 'owner', label: 'Owner', type: 'text' }, { key: 'expected_benefit', label: 'Expected benefit', type: 'number' }, { key: 'risk_level', label: 'Risk level', type: 'select', options: ['low', 'medium', 'high'] }] }] },
  { key: 'development', name: 'Development programs', description: 'Donor-funded programs, partners and geographic reporting.', dimensions: [{ name: 'Donor', key: 'donor' }, { name: 'Geography', key: 'geography' }], entities: [{ name: 'Milestone evidence', key: 'milestone_evidence', fields: [{ key: 'reference', label: 'Evidence reference', type: 'text', required: true }, { key: 'verified_on', label: 'Verified on', type: 'date' }] }] },
];

@Injectable()
export class ConfigurationService {
  constructor(
    @InjectModel(OrgUnit.name) private readonly unitModel: Model<OrgUnit>,
    @InjectModel(ReportingDimension.name) private readonly dimensionModel: Model<ReportingDimension>,
    @InjectModel(EntityDefinition.name) private readonly definitionModel: Model<EntityDefinition>,
    @InjectModel(CustomRecord.name) private readonly recordModel: Model<CustomRecord>,
    private readonly audit: AuditService,
  ) {}

  private oid(id: string) { return new Types.ObjectId(id); }

  async units(orgId: string) { return this.unitModel.find({ organizationId: this.oid(orgId) }).sort({ type: 1, name: 1 }).lean(); }
  async saveUnit(orgId: string, dto: OrgUnitDto, id?: string) {
    if (dto.parentId === id) throw new BadRequestException('A unit cannot be its own parent.');
    if (dto.parentId && !await this.unitModel.exists({ _id: this.oid(dto.parentId), organizationId: this.oid(orgId) })) throw new NotFoundException('Parent unit not found.');
    const filter = id ? { _id: this.oid(id), organizationId: this.oid(orgId) } : { _id: new Types.ObjectId(), organizationId: this.oid(orgId) };
    const saved = await this.unitModel.findOneAndUpdate(filter, { ...dto, parentId: dto.parentId ? this.oid(dto.parentId) : null, organizationId: this.oid(orgId) }, { upsert: !id, new: true, runValidators: true });
    if (!saved) throw new NotFoundException('Organization unit not found.');
    await this.audit.record({ organizationId: orgId, action: id ? 'org_unit.updated' : 'org_unit.created', entityType: 'OrgUnit', entityId: saved._id.toString(), metadata: { name: saved.name, type: saved.type } });
    return saved;
  }
  async dimensions(orgId: string) { return this.dimensionModel.find({ organizationId: this.oid(orgId) }).sort({ name: 1 }).lean(); }
  async saveDimension(orgId: string, dto: DimensionDto) {
    const saved = await this.dimensionModel.findOneAndUpdate({ organizationId: this.oid(orgId), key: dto.key }, { ...dto, values: [...new Set(dto.values ?? [])], organizationId: this.oid(orgId), isActive: true }, { upsert: true, new: true, runValidators: true });
    await this.audit.record({ organizationId: orgId, action: 'reporting_dimension.saved', entityType: 'ReportingDimension', entityId: saved._id.toString(), metadata: { key: saved.key } });
    return saved;
  }
  async definitions(orgId: string) { return this.definitionModel.find({ organizationId: this.oid(orgId), isActive: true }).sort({ name: 1 }).lean(); }
  async saveDefinition(orgId: string, userId: string, dto: EntityDefinitionDto, id?: string) {
    const fieldKeys = dto.fields.map(f => f.key);
    if (new Set(fieldKeys).size !== fieldKeys.length || ['title', 'status'].some(k => fieldKeys.includes(k))) throw new BadRequestException('Field keys must be unique and cannot use reserved keys title or status.');
    const filter = id ? { _id: this.oid(id), organizationId: this.oid(orgId) } : { organizationId: this.oid(orgId), key: dto.key };
    const saved = await this.definitionModel.findOneAndUpdate(filter, { ...dto, organizationId: this.oid(orgId), isActive: true }, { upsert: !id, new: true, runValidators: true });
    if (!saved) throw new NotFoundException('Entity definition not found.');
    await this.audit.record({ organizationId: orgId, actorUserId: userId, action: id ? 'entity_definition.updated' : 'entity_definition.created', entityType: 'EntityDefinition', entityId: saved._id.toString(), metadata: { key: saved.key } });
    return saved;
  }
  async records(orgId: string, definitionId: string) {
    await this.getDefinition(orgId, definitionId);
    return this.recordModel.find({ organizationId: this.oid(orgId), definitionId: this.oid(definitionId) }).sort({ updatedAt: -1 }).lean();
  }
  async createRecord(orgId: string, userId: string, definitionId: string, dto: CustomRecordDto) {
    const definition = await this.getDefinition(orgId, definitionId);
    const allowed = new Set(definition.fields.map(f => f.key));
    for (const key of Object.keys(dto.values)) if (!allowed.has(key)) throw new BadRequestException(`Unknown custom field: ${key}`);
    for (const field of definition.fields) {
      const value = dto.values[field.key];
      if (field.required && (value === undefined || value === null || value === '')) throw new BadRequestException(`${field.label} is required.`);
      if (value === undefined || value === null || value === '') continue;
      if (field.type === 'number' && typeof value !== 'number') throw new BadRequestException(`${field.label} must be a number.`);
      if (field.type === 'boolean' && typeof value !== 'boolean') throw new BadRequestException(`${field.label} must be true or false.`);
      if (field.type === 'select' && field.options?.length && !field.options.includes(String(value))) throw new BadRequestException(`${field.label} has an invalid option.`);
      if (field.type === 'multiselect' && (!Array.isArray(value) || (field.options?.length && value.some(v => !field.options!.includes(String(v)))))) throw new BadRequestException(`${field.label} has invalid options.`);
    }
    const record = await this.recordModel.create({ organizationId: this.oid(orgId), definitionId: this.oid(definitionId), title: dto.title, values: dto.values, createdBy: this.oid(userId) });
    await this.audit.record({ organizationId: orgId, actorUserId: userId, action: 'custom_record.created', entityType: definition.key, entityId: record._id.toString() });
    return record;
  }
  async packs() { return INDUSTRY_PACKS; }
  async installPack(orgId: string, userId: string, key: string) {
    const pack = INDUSTRY_PACKS.find(p => p.key === key);
    if (!pack) throw new NotFoundException('Industry pack not found.');
    for (const d of pack.dimensions) await this.saveDimension(orgId, { ...d, values: [] });
    for (const e of pack.entities) await this.saveDefinition(orgId, userId, { ...e, fields: e.fields as any });
    await this.audit.record({ organizationId: orgId, actorUserId: userId, action: 'industry_pack.installed', entityType: 'IndustryPack', entityId: key });
    return { installed: true, pack: pack.key };
  }
  private async getDefinition(orgId: string, id: string) {
    const d = await this.definitionModel.findOne({ _id: this.oid(id), organizationId: this.oid(orgId), isActive: true }).lean();
    if (!d) throw new NotFoundException('Entity definition not found.');
    return d;
  }
}
