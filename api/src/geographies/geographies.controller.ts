import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { SubscriptionGuard } from '../common/guards/subscription.guard';
import type { JwtPayload } from '../common/types/jwt-payload';
import { GeographiesService } from './geographies.service';

@ApiTags('Geographies')
@Controller('geographies')
@UseGuards(JwtAuthGuard, SubscriptionGuard)
export class GeographiesController {
  constructor(private readonly geographiesService: GeographiesService) {}

  @Get('overview')
  @ApiOperation({ summary: 'GIS portfolio overview with counts and recent sites' })
  overview(
    @CurrentUser() user: JwtPayload,
    @Query('projectId') projectId?: string,
  ) {
    return this.geographiesService.overview(user.organizationId, projectId);
  }

  @Get()
  @ApiOperation({ summary: 'List geographies for the current organization' })
  list(
    @CurrentUser() user: JwtPayload,
    @Query('projectId') projectId?: string,
    @Query('type') type?: string,
  ) {
    return this.geographiesService.list(user.organizationId, { projectId, type });
  }

  @Post()
  @ApiOperation({ summary: 'Create a new geography record' })
  create(@CurrentUser() user: JwtPayload, @Body() body: any) {
    return this.geographiesService.createGeography(user.organizationId, body);
  }

  @Get('project-sites')
  @ApiOperation({ summary: 'List project sites for map markers and field operations' })
  listProjectSites(
    @CurrentUser() user: JwtPayload,
    @Query('projectId') projectId?: string,
    @Query('status') status?: string,
  ) {
    return this.geographiesService.listProjectSites(user.organizationId, { projectId, status });
  }

  @Post('project-sites')
  @ApiOperation({ summary: 'Create a new project site linked to a project and geolocation' })
  createProjectSite(@CurrentUser() user: JwtPayload, @Body() body: any) {
    return this.geographiesService.createProjectSite(user.organizationId, body);
  }

  @Get('spatial-layers')
  @ApiOperation({ summary: 'List active spatial map layers for the current organization' })
  listSpatialLayers(@CurrentUser() user: JwtPayload) {
    return this.geographiesService.listSpatialLayers(user.organizationId);
  }

  @Get('spatial-layers/:id/analysis')
  @ApiOperation({ summary: 'Summarize project site coverage and hotspots against a polygon layer' })
  analyzeLayer(@CurrentUser() user: JwtPayload, @Param('id') id: string, @Query('bufferMeters') bufferMeters?: string, @Query('projectId') projectId?: string) {
    const meters = bufferMeters === undefined ? 5000 : Number(bufferMeters);
    return this.geographiesService.analyzeLayer(user.organizationId, id, meters, projectId);
  }

  @Post('spatial-layers')
  @ApiOperation({ summary: 'Create a new spatial layer registration' })
  createSpatialLayer(@CurrentUser() user: JwtPayload, @Body() body: any) {
    return this.geographiesService.createSpatialLayer(user.organizationId, user.sub, body);
  }

  @Post('gfw/sync')
  @ApiOperation({ summary: 'Refresh configured Global Forest Watch map layers now' })
  syncGfw(@CurrentUser() user: JwtPayload) {
    return this.geographiesService.refreshGfwLayers(user.organizationId);
  }

  @Get('field-geo-events')
  @ApiOperation({ summary: 'Retrieve recent field geo-events for audit and mobile collection workflows' })
  listFieldGeoEvents(
    @CurrentUser() user: JwtPayload,
    @Query('projectId') projectId?: string,
    @Query('siteId') siteId?: string,
  ) {
    return this.geographiesService.listFieldGeoEvents(user.organizationId, { projectId, siteId });
  }

  @Post('field-geo-events/offline-sync')
  @ApiOperation({ summary: 'Idempotently sync offline GPS and photo events from field devices' })
  syncFieldGeoEvents(@CurrentUser() user: JwtPayload, @Body() body: { events?: any[] }) {
    return this.geographiesService.syncFieldGeoEvents(user.organizationId, user.sub, body.events ?? []);
  }
}
