import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsMongoId, IsNotEmpty, IsObject, IsOptional, IsString, Matches, MaxLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

const KEY = /^[a-z][a-z0-9_]{1,59}$/;
export class OrgUnitDto {
  @IsString() @IsNotEmpty() @MaxLength(120) name!: string;
  @IsString() @Matches(KEY) code!: string;
  @IsOptional() @IsIn(['department', 'region', 'program', 'business_unit', 'team']) type?: string;
  @IsOptional() @IsMongoId() parentId?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
export class DimensionDto {
  @IsString() @IsNotEmpty() @MaxLength(100) name!: string;
  @IsString() @Matches(KEY) key!: string;
  @IsOptional() @IsArray() @ArrayMaxSize(300) @IsString({ each: true }) values?: string[];
}
export class FieldDefinitionDto {
  @IsString() @Matches(KEY) key!: string;
  @IsString() @IsNotEmpty() @MaxLength(100) label!: string;
  @IsIn(['text', 'number', 'date', 'boolean', 'select', 'multiselect']) type!: string;
  @IsOptional() @IsBoolean() required?: boolean;
  @IsOptional() @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) options?: string[];
}
export class EntityDefinitionDto {
  @IsString() @IsNotEmpty() @MaxLength(100) name!: string;
  @IsString() @Matches(KEY) key!: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsArray() @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => FieldDefinitionDto) fields!: FieldDefinitionDto[];
}
export class CustomRecordDto {
  @IsString() @IsNotEmpty() @MaxLength(200) title!: string;
  @IsObject() values!: Record<string, unknown>;
}
