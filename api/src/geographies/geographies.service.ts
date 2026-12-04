import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import axios from 'axios';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Geography } from './schemas/geography.schema';
import { ProjectSite } from './schemas/project-site.schema';
import { SpatialLayer } from './schemas/spatial-layer.schema';
import { FieldGeoEvent } from './schemas/field-geo-event.schema';
import { Project } from '../projects/schemas/project.schema';
import { Activity } from '../activities/schemas/activity.schema';

@Injectable()
export class GeographiesService {
  private readonly logger = new Logger(GeographiesService.name);
  constructor(
    @InjectModel(Geography.name) private readonly geographyModel: Model<Geography>,
    @InjectModel(ProjectSite.name) private readonly projectSiteModel: Model<ProjectSite>,
    @InjectModel(SpatialLayer.name) private readonly spatialLayerModel: Model<SpatialLayer>,
    @InjectModel(FieldGeoEvent.name) private readonly fieldGeoEventModel: Model<FieldGeoEvent>,
    @InjectModel(Project.name) private readonly projectModel: Model<Project>,
    @InjectModel(Activity.name) private readonly activityModel: Model<Activity>,
    private readonly config: ConfigService,
  ) {}

  async overview(organizationId: string, projectId?: string) {
    const orgId = new Types.ObjectId(organizationId);
    const projectFilter = projectId ? { projectId: new Types.ObjectId(projectId) } : {};

    const [
      totalGeographies,
      totalProjectSites,
      totalSpatialLayers,
      totalFieldGeoEvents,
      recentGeographies,
      recentSites,
    ] = await Promise.all([
      this.geographyModel.countDocuments({ organizationId: orgId }),
      this.projectSiteModel.countDocuments({ organizationId: orgId, ...projectFilter }),
      this.spatialLayerModel.countDocuments({ organizationId: orgId }),
      this.fieldGeoEventModel.countDocuments({ organizationId: orgId, ...projectFilter }),
      this.geographyModel
        .find({ organizationId: orgId })
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
      this.projectSiteModel
        .find({ organizationId: orgId, ...projectFilter })
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
    ]);

    const mappedSites = recentSites.map((site) => ({
      _id: site._id.toString(),
      name: site.name,
      siteType: site.siteType,
      status: site.status,
      projectId: site.projectId?.toString?.() ?? site.projectId,
      point: this.toPointPayload(site.point),
    }));

    return {
      organizationId,
      totalGeographies,
      totalProjectSites,
      totalSpatialLayers,
      totalFieldGeoEvents,
      geographies: recentGeographies,
      recentSites: mappedSites,
      sites: mappedSites,
    };
  }

  list(
    organizationId: string,
    filters: { projectId?: string; type?: string } = {},
  ) {
    const orgId = new Types.ObjectId(organizationId);
    const query: Record<string, unknown> = { organizationId: orgId };
    if (filters.projectId) query['projectId'] = new Types.ObjectId(filters.projectId);
    if (filters.type) query.type = filters.type;

    return this.geographyModel.find(query).sort({ name: 1 }).lean();
  }

  async createGeography(organizationId: string, body: any) {
    const orgId = new Types.ObjectId(organizationId);
    const parentId = body.parentId ? this.objectId(body.parentId, 'parentId') : undefined;
    if (parentId && !await this.geographyModel.exists({ _id: parentId, organizationId: orgId })) throw new BadRequestException('Parent geography was not found in this organization');
    const payload: any = {
      organizationId: orgId,
      name: body.name,
      code: body.code,
      type: body.type ?? 'site',
      status: body.status ?? 'active',
      description: body.description,
      parentId,
      centroid: this.toGeoPoint(body.centroid ?? body.point),
      boundary: body.boundary,
      metadata: body.metadata ?? {},
    };

    const geography = await this.geographyModel.create(payload);
    return geography && typeof (geography as any).toObject === 'function' ? (geography as any).toObject() : geography;
  }

  listProjectSites(
    organizationId: string,
    filters: { projectId?: string; status?: string } = {},
  ) {
    const orgId = new Types.ObjectId(organizationId);
    const query: Record<string, unknown> = { organizationId: orgId };
    if (filters.projectId) query.projectId = new Types.ObjectId(filters.projectId);
    if (filters.status) query.status = filters.status;

    return this.projectSiteModel
      .find(query)
      .sort({ name: 1 })
      .lean()
      .then((sites) =>
        sites.map((site) => ({
          ...site,
          _id: site._id.toString(),
          projectId: site.projectId?.toString?.() ?? site.projectId,
          siteId: site.siteId?.toString?.() ?? site.siteId,
          partnerId: site.partnerId?.toString?.() ?? site.partnerId,
          point: this.toPointPayload(site.point),
        })),
      );
  }

  async createProjectSite(organizationId: string, body: any) {
    const orgId = new Types.ObjectId(organizationId);
    const projectId = this.objectId(body.projectId, 'projectId');
    if (!await this.projectModel.exists({ _id: projectId, organizationId: orgId })) {
      throw new BadRequestException('Project was not found in this organization');
    }
    const siteId = body.siteId ? this.objectId(body.siteId, 'siteId') : undefined;
    if (siteId && !await this.geographyModel.exists({ _id: siteId, organizationId: orgId })) throw new BadRequestException('Geography was not found in this organization');
    const payload: any = {
      organizationId: orgId,
      projectId,
      siteId,
      partnerId: body.partnerId ? new Types.ObjectId(body.partnerId) : undefined,
      name: body.name,
      siteType: body.siteType ?? 'community',
      status: body.status ?? 'active',
      point: this.toGeoPoint(body.point ?? body.coordinates ?? body.location),
      accuracyMeters: body.accuracyMeters ?? 0,
      assignedUsers: Array.isArray(body.assignedUsers) ? body.assignedUsers.map((id: string) => new Types.ObjectId(id)) : [],
      lastVisitAt: body.lastVisitAt ? new Date(body.lastVisitAt) : undefined,
      notes: body.notes,
    };

    const site = await this.projectSiteModel.create(payload);
    return site && typeof (site as any).toObject === 'function' ? (site as any).toObject() : site;
  }

  listSpatialLayers(organizationId: string) {
    return this.spatialLayerModel
      .find({ organizationId: new Types.ObjectId(organizationId), isActive: true })
      .sort({ name: 1 })
      .lean();
  }

  async createSpatialLayer(organizationId: string, userId: string, body: any) {
    const geojson = body.geojson;
    const raster = body.raster;
    if (geojson && raster) throw new BadRequestException('A layer can contain vector data or a raster, not both');
    if (geojson !== undefined && geojson !== null) this.validateGeoJson(geojson);
    if (raster !== undefined && raster !== null) this.validateRaster(raster);
    if (body.url && (!/^https:\/\//i.test(body.url) || body.url.length > 2048)) throw new BadRequestException('Layer URLs must use HTTPS and be at most 2048 characters');
    const metadata = body.metadata ?? {};
    if (body.source === 'gfw' && !/^[a-z][a-z0-9_-]{2,}$/.test(String(metadata.gfwDataset ?? ''))) {
      throw new BadRequestException('A valid GFW dataset identifier is required');
    }
    const layer = await this.spatialLayerModel.create({
      organizationId: new Types.ObjectId(organizationId),
      createdBy: new Types.ObjectId(userId),
      name: body.name,
      type: body.type ?? 'boundary',
      source: body.source,
      url: body.url,
      style: body.style ?? {},
      isActive: body.isActive ?? true,
      metadata,
      geojson: geojson ?? null,
      raster: raster ?? null,
    });
    if (body.source === 'gfw') {
      try { await this.refreshGfwLayer(layer.toObject()); }
      catch (error) {
        await this.spatialLayerModel.updateOne({ _id: layer._id }, {
          $set: { 'metadata.syncStatus': 'error', 'metadata.syncError': (error as Error).message, 'metadata.lastSyncAttemptAt': new Date() },
        });
      }
    }
    return this.spatialLayerModel.findById(layer._id).lean();
  }

  @Cron(CronExpression.EVERY_6_HOURS)
  async refreshGfwLayersOnSchedule(): Promise<void> {
    if (!this.config.get<string>('GFW_API_KEY')) return;
    const layers = await this.spatialLayerModel.find({ source: 'gfw', isActive: true }).lean();
    for (const layer of layers) {
      try { await this.refreshGfwLayer(layer); }
      catch (error) {
        await this.markGfwSyncError(layer._id, error as Error);
        this.logger.warn(`GFW layer refresh failed for ${layer.name}: ${(error as Error).message}`);
      }
    }
  }

  async refreshGfwLayers(organizationId: string) {
    const layers = await this.spatialLayerModel.find({ organizationId: new Types.ObjectId(organizationId), source: 'gfw', isActive: true }).lean();
    const results = await Promise.all(layers.map(async layer => {
      try { await this.refreshGfwLayer(layer); return { id: layer._id.toString(), status: 'updated' }; }
      catch (error) {
        await this.markGfwSyncError(layer._id, error as Error);
        return { id: layer._id.toString(), status: 'error', message: (error as Error).message };
      }
    }));
    return { results };
  }

  private markGfwSyncError(layerId: Types.ObjectId, error: Error) {
    return this.spatialLayerModel.updateOne({ _id: layerId }, {
      $set: { 'metadata.syncStatus': 'error', 'metadata.syncError': error.message.slice(0, 500), 'metadata.lastSyncAttemptAt': new Date() },
    });
  }

  private async refreshGfwLayer(layer: any): Promise<void> {
    const apiKey = this.config.get<string>('GFW_API_KEY');
    if (!apiKey) throw new Error('GFW_API_KEY is not configured on the server');
    const dataset = String(layer.metadata?.gfwDataset ?? '');
    if (!/^[a-z][a-z0-9_-]{2,}$/.test(dataset)) throw new Error('GFW dataset identifier is invalid');
    const base = 'https://data-api.globalforestwatch.org';
    const headers = { 'x-api-key': apiKey, Accept: 'application/json' };
    const get = async (path: string) => (await axios.get(`${base}${path}`, { headers, timeout: 20_000, maxContentLength: 2 * 1024 * 1024, maxRedirects: 4 })).data;
    const versionResponse = await get(`/dataset/${encodeURIComponent(dataset)}/latest`);
    const versionData = versionResponse?.data ?? versionResponse;
    const version = String(versionData?.version ?? versionData?.id ?? 'latest');
    let asset = Array.isArray(versionData?.assets) ? versionData.assets.find((candidate: any) => Array.isArray(candidate) ? candidate.length >= 3 : candidate?.id || candidate?.asset_id) : undefined;
    if (!asset) {
      const assetsResponse = await get(`/dataset/${encodeURIComponent(dataset)}/${encodeURIComponent(version)}/assets?page[size]=20`);
      const assetsData = assetsResponse?.data ?? assetsResponse;
      const assets = Array.isArray(assetsData) ? assetsData : (assetsData?.data ?? assetsData?.items ?? []);
      asset = assets.find((candidate: any) => candidate?.id || candidate?.asset_id || (Array.isArray(candidate) && candidate.length >= 3));
    }
    const assetType = String(Array.isArray(asset) ? asset[0] : asset?.asset_type ?? asset?.type ?? '').toLowerCase();
    if (assetType && !assetType.includes('raster tile cache')) throw new Error('Choose a GFW dataset published as a raster tile cache; this map renderer does not support vector tile assets');
    if (!asset) throw new Error('GFW dataset version has no published assets');
    const assetId = Array.isArray(asset) ? asset[2] : asset.id ?? asset.asset_id;
    // GFW's tile cache exposes latest-version raster tiles directly. Its
    // tiles_info endpoint describes source coverage files, not XYZ map tiles.
    const tileUrl = `https://tiles.globalforestwatch.org/${encodeURIComponent(dataset)}/${encodeURIComponent(version)}/dynamic/{z}/{x}/{y}.png`;
    const previousVersion = layer.metadata?.latestVersion;
    const versionHistory = Array.isArray(layer.metadata?.versionHistory) ? [...layer.metadata.versionHistory] : [];
    if (previousVersion !== version) versionHistory.push({ version, recordedAt: new Date().toISOString() });
    await this.spatialLayerModel.updateOne({ _id: layer._id }, {
      $set: {
        url: tileUrl,
        'metadata.latestVersion': version,
        'metadata.versionHistory': versionHistory.slice(-50),
        'metadata.assetId': String(assetId),
        'metadata.lastSyncedAt': new Date(),
        'metadata.syncStatus': 'ok',
        'metadata.syncError': null,
      },
    });
  }

  async analyzeLayer(organizationId: string, layerId: string, bufferMeters = 5000, projectId?: string) {
    if (!Number.isFinite(bufferMeters) || bufferMeters < 0 || bufferMeters > 100_000) {
      throw new BadRequestException('bufferMeters must be between 0 and 100000');
    }
    const spatialLayerId = this.objectId(layerId, 'layerId');
    const layer = await this.spatialLayerModel.findOne({ _id: spatialLayerId, organizationId: new Types.ObjectId(organizationId) }).lean();
    if (!layer?.geojson) throw new BadRequestException('Spatial analysis requires a vector GeoJSON layer');
    const features = (layer.geojson as any).type === 'FeatureCollection' ? (layer.geojson as any).features : [layer.geojson];
    const polygons: number[][][][] = [];
    for (const feature of features) {
      const geometry = feature?.type === 'Feature' ? feature.geometry : null;
      if (geometry?.type === 'Polygon') polygons.push(geometry.coordinates);
      if (geometry?.type === 'MultiPolygon') polygons.push(...geometry.coordinates);
    }
    if (!polygons.length) throw new BadRequestException('Layer has no polygon features to analyze');
    const siteQuery: Record<string, unknown> = { organizationId: new Types.ObjectId(organizationId), point: { $exists: true } };
    if (projectId) {
      const projectObjectId = this.objectId(projectId, 'projectId');
      if (!await this.projectModel.exists({ _id: projectObjectId, organizationId: new Types.ObjectId(organizationId) })) throw new BadRequestException('Project was not found in this organization');
      siteQuery.projectId = projectObjectId;
    }
    const sites = await this.projectSiteModel.find(siteQuery)
      .select('name projectId siteId point').populate({ path: 'siteId', select: 'name type parentId', populate: { path: 'parentId', select: 'name type parentId', populate: { path: 'parentId', select: 'name type' } } }).lean();
    const activityQuery: Record<string, unknown> = {
      organizationId: new Types.ObjectId(organizationId), status: 'approved', geoPoint: { $exists: true },
    };
    if (projectId) activityQuery.projectId = new Types.ObjectId(projectId);
    const activities = await this.activityModel.find(activityQuery)
      .select('title projectId indicatorId geoPoint quantity participants participantsMale participantsFemale participantsOther activityDate')
      .populate({ path: 'indicatorId', select: 'code title unit' }).lean();
    const inside: any[] = [], near: any[] = [];
    for (const site of sites) {
      const point = site.point?.coordinates;
      if (!Array.isArray(point) || point.length !== 2) continue;
      if (polygons.some(polygon => this.pointInPolygon(point, polygon))) inside.push(site);
      else if (bufferMeters > 0 && polygons.some(polygon => polygon.some(ring => this.distanceToRingMeters(point, ring) <= bufferMeters))) near.push(site);
    }
    const buckets = new Map<string, number>();
    for (const site of inside) {
      const [lon, lat] = site.point.coordinates;
      const key = `${(Math.round(lat * 10) / 10).toFixed(1)},${(Math.round(lon * 10) / 10).toFixed(1)}`;
      buckets.set(key, (buckets.get(key) ?? 0) + 1);
    }
    const hotspots = [...buckets].map(([cell, count]) => ({ cell, count })).sort((a, b) => b.count - a.count).slice(0, 10);
    const activityTotals = { geotagged: 0, inside: 0, outside: 0, quantityInside: 0, participantsInside: 0 };
    const indicatorActivityTotals = new Map<string, { code?: string; title: string; unit?: string; activities: number; quantity: number; participants: number }>();
    const activityHotspotBuckets = new Map<string, { latitude: number; longitude: number; count: number; quantity: number }>();
    for (const activity of activities as any[]) {
      const point = activity.geoPoint;
      if (!Number.isFinite(point?.latitude) || !Number.isFinite(point?.longitude)) continue;
      activityTotals.geotagged++;
      const coordinates = [point.longitude, point.latitude];
      const inArea = polygons.some(polygon => this.pointInPolygon(coordinates, polygon));
      if (inArea) {
        activityTotals.inside++;
        activityTotals.quantityInside += Number(activity.quantity ?? 0);
        activityTotals.participantsInside += Number(activity.participants ?? 0);
        const indicatorId = activity.indicatorId?._id?.toString?.() ?? String(activity.indicatorId ?? 'unlinked');
        const summary = indicatorActivityTotals.get(indicatorId) ?? {
          code: activity.indicatorId?.code, title: activity.indicatorId?.title ?? 'Unlinked activities',
          unit: activity.indicatorId?.unit, activities: 0, quantity: 0, participants: 0,
        };
        summary.activities++;
        summary.quantity += Number(activity.quantity ?? 0);
        summary.participants += Number(activity.participants ?? 0);
        indicatorActivityTotals.set(indicatorId, summary);

        const latStep = 1000 / 110574;
        const lonStep = 1000 / Math.max(1000, 111320 * Math.cos(point.latitude * Math.PI / 180));
        const latIndex = Math.floor(point.latitude / latStep), lonIndex = Math.floor(point.longitude / lonStep);
        const key = `${latIndex}:${lonIndex}`;
        const cell = activityHotspotBuckets.get(key) ?? {
          latitude: (latIndex + 0.5) * latStep,
          longitude: (lonIndex + 0.5) * lonStep,
          count: 0, quantity: 0,
        };
        cell.count++;
        cell.quantity += Number(activity.quantity ?? 0);
        activityHotspotBuckets.set(key, cell);
      } else activityTotals.outside++;
    }
    const activityHotspots = [...activityHotspotBuckets.values()].sort((a, b) => b.count - a.count).slice(0, 10);
    return {
      layerId, layerName: layer.name, totalSites: sites.length, sitesInside: inside.length,
      sitesWithinBuffer: near.length, bufferMeters,
      coveragePercent: sites.length ? Math.round((inside.length / sites.length) * 1000) / 10 : 0,
      byProject: Object.entries(inside.reduce((acc: Record<string, number>, site: any) => {
        const id = String(site.projectId); acc[id] = (acc[id] ?? 0) + 1; return acc;
      }, {})).map(([projectId, count]) => ({ projectId, count })),
      byArea: Object.entries(inside.reduce((acc: Record<string, number>, site: any) => {
        const geography = site.siteId;
        const parent = geography?.parentId;
        const grandparent = parent?.parentId;
        const area = grandparent?.name ?? parent?.name ?? geography?.name ?? 'Unassigned area';
        acc[area] = (acc[area] ?? 0) + 1; return acc;
      }, {} as Record<string, number>)).map(([area, count]) => ({ area, count: Number(count) })).sort((a, b) => b.count - a.count),
      hotspots,
      activityTotals,
      byIndicator: [...indicatorActivityTotals.values()].sort((a, b) => b.quantity - a.quantity),
      activityHotspots,
    };
  }

  private pointInRing(point: number[], ring: number[][]): boolean {
    const [x, y] = point; let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      const intersect = ((yi > y) !== (yj > y)) && x < ((xj - xi) * (y - yi)) / ((yj - yi) || Number.EPSILON) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  private pointInPolygon(point: number[], rings: number[][][]): boolean {
    return !!rings.length && this.pointInRing(point, rings[0]) && !rings.slice(1).some(hole => this.pointInRing(point, hole));
  }

  private distanceToRingMeters(point: number[], ring: number[][]): number {
    const radiusMeters = 6_371_008.8;
    const originLat = point[1] * Math.PI / 180;
    const originLon = point[0] * Math.PI / 180;
    const project = (coord: number[]) => {
      const lat = coord[1] * Math.PI / 180;
      const lon = coord[0] * Math.PI / 180;
      let deltaLon = lon - originLon;
      if (deltaLon > Math.PI) deltaLon -= 2 * Math.PI;
      if (deltaLon < -Math.PI) deltaLon += 2 * Math.PI;
      return { x: radiusMeters * deltaLon * Math.cos(originLat), y: radiusMeters * (lat - originLat) };
    };
    let min = Infinity;
    for (let i = 0; i < ring.length; i++) {
      const a = project(ring[i]), b = project(ring[(i + 1) % ring.length]);
      const dx = b.x - a.x, dy = b.y - a.y;
      const t = Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / (dx * dx + dy * dy || 1)));
      min = Math.min(min, Math.hypot(a.x + t * dx, a.y + t * dy));
    }
    return min;
  }

  async syncFieldGeoEvents(organizationId: string, userId: string, events: any[]) {
    if (!Array.isArray(events) || events.length > 50) throw new BadRequestException('Sync at most 50 field events per batch');
    const orgId = new Types.ObjectId(organizationId);
    const results = [];
    for (const event of events) {
      const clientId = String(event?.clientId ?? '');
      try {
        if (!/^[\w-]{8,80}$/.test(clientId)) throw new Error('A valid clientId is required');
        const projectId = this.objectId(event.projectId, 'projectId');
        if (!await this.projectModel.exists({ _id: projectId, organizationId: orgId })) throw new Error('Project does not belong to this organization');
        const capturedAt = new Date(event.capturedAt ?? event.queuedAt);
        if (!Number.isFinite(capturedAt.getTime())) throw new Error('capturedAt must be a valid date');
        const point = this.toGeoPoint(event.point);
        if (!point || !Number.isFinite(point.coordinates[0]) || !Number.isFinite(point.coordinates[1]) || Math.abs(point.coordinates[0]) > 180 || Math.abs(point.coordinates[1]) > 90) {
          throw new Error('A valid WGS84 GPS point is required');
        }
        const siteId = event.siteId ? this.objectId(event.siteId, 'siteId') : undefined;
        if (siteId && !await this.projectSiteModel.exists({ _id: siteId, organizationId: orgId, projectId })) throw new Error('Selected site does not belong to this project');
        const photoUrls = Array.isArray(event.photoUrls) ? event.photoUrls : [];
        if (photoUrls.length > 1 || photoUrls.some((photo: unknown) => typeof photo !== 'string' || !/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(photo) || Buffer.byteLength(photo, 'utf8') > 360_000)) {
          throw new Error('Attach at most one compressed JPEG or PNG photo under 256 KB');
        }
        const alreadySynced = await this.fieldGeoEventModel.exists({ organizationId: orgId, clientId });
        if (alreadySynced) { results.push({ clientId, status: 'skipped' }); continue; }
        await this.fieldGeoEventModel.create({
          organizationId: orgId, projectId, siteId, userId: new Types.ObjectId(userId), clientId,
          capturedAt, point, accuracyMeters: Math.max(0, Number(event.accuracyMeters) || 0),
          photoUrls, notes: typeof event.notes === 'string' ? event.notes.slice(0, 2000) : undefined, syncStatus: 'synced',
        });
        results.push({ clientId, status: 'synced' });
      } catch (error: any) {
        if (error?.code === 11000) results.push({ clientId, status: 'skipped' });
        else results.push({ clientId: clientId || 'unknown', status: 'error', message: error.message || 'Field event sync failed' });
      }
    }
    return { results };
  }

  private objectId(value: unknown, field: string): Types.ObjectId {
    if (typeof value !== 'string' || !Types.ObjectId.isValid(value)) throw new BadRequestException(`${field} must be a valid ID`);
    return new Types.ObjectId(value);
  }

  private validateRaster(value: any): void {
    if (typeof value?.imageDataUrl !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(value.imageDataUrl)) {
      throw new BadRequestException('Raster preview must be a PNG data URL');
    }
    if (Buffer.byteLength(value.imageDataUrl, 'utf8') > 5 * 1024 * 1024 || !Array.isArray(value.bounds) || value.bounds.length !== 4) {
      throw new BadRequestException('Raster preview is too large or has invalid bounds');
    }
    const [west, south, east, north] = value.bounds.map(Number);
    if (![west, south, east, north].every(Number.isFinite) || west < -180 || east > 180 || south < -90 || north > 90 || west >= east || south >= north) {
      throw new BadRequestException('Raster bounds must be a valid WGS84 extent');
    }
  }

  private validateGeoJson(value: unknown): void {
    let size: number;
    try { size = Buffer.byteLength(JSON.stringify(value), 'utf8'); }
    catch { throw new BadRequestException('GeoJSON must be valid JSON'); }
    if (size > 5 * 1024 * 1024) throw new BadRequestException('GeoJSON layers are limited to 5 MB');
    if (!value || typeof value !== 'object') throw new BadRequestException('A GeoJSON object is required');
    const root = value as Record<string, any>;
    const features = root.type === 'FeatureCollection' ? root.features : root.type === 'Feature' ? [root] : null;
    if (!Array.isArray(features) || features.length === 0) {
      throw new BadRequestException('Upload a GeoJSON Feature or non-empty FeatureCollection');
    }
    if (features.length > 50_000) throw new BadRequestException('A vector layer may contain at most 50000 features');
    const validTypes = new Set(['Point', 'MultiPoint', 'LineString', 'MultiLineString', 'Polygon', 'MultiPolygon']);
    const validPosition = (position: unknown): position is number[] => Array.isArray(position)
      && position.length >= 2 && position.every(Number.isFinite)
      && Math.abs(position[0]) <= 180 && Math.abs(position[1]) <= 90;
    const validLine = (line: unknown): boolean => Array.isArray(line) && line.length >= 2 && line.every(validPosition);
    const validRing = (ring: unknown): boolean => Array.isArray(ring) && ring.length >= 4 && ring.every(validPosition)
      && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1];
    for (const feature of features) {
      const geometry = feature?.type === 'Feature' ? feature.geometry : null;
      const coordinates = geometry?.coordinates;
      const validGeometry = geometry && validTypes.has(geometry.type) && (
        (geometry.type === 'Point' && validPosition(coordinates))
        || (geometry.type === 'MultiPoint' && Array.isArray(coordinates) && coordinates.length > 0 && coordinates.every(validPosition))
        || (geometry.type === 'LineString' && validLine(coordinates))
        || (geometry.type === 'MultiLineString' && Array.isArray(coordinates) && coordinates.length > 0 && coordinates.every(validLine))
        || (geometry.type === 'Polygon' && Array.isArray(coordinates) && coordinates.length > 0 && coordinates.every(validRing))
        || (geometry.type === 'MultiPolygon' && Array.isArray(coordinates) && coordinates.length > 0 && coordinates.every((polygon: unknown) => Array.isArray(polygon) && polygon.length > 0 && polygon.every(validRing)))
      );
      if (!validGeometry) {
        throw new BadRequestException('GeoJSON contains an unsupported or invalid geometry; coordinates must use WGS84 longitude/latitude');
      }
    }
  }

  listFieldGeoEvents(
    organizationId: string,
    filters: { projectId?: string; siteId?: string } = {},
  ) {
    const orgId = new Types.ObjectId(organizationId);
    const query: Record<string, unknown> = { organizationId: orgId };
    if (filters.projectId) query.projectId = new Types.ObjectId(filters.projectId);
    if (filters.siteId) query.siteId = new Types.ObjectId(filters.siteId);

    return this.fieldGeoEventModel
      .find(query)
      .select('-photoUrls')
      .sort({ capturedAt: -1 })
      .limit(50)
      .lean();
  }

  private toGeoPoint(value: unknown) {
    if (!value) return undefined;

    if (Array.isArray(value) && value.length === 2) {
      const coordinates = [Number(value[0]), Number(value[1])] as [number, number];
      if (!this.validCoordinates(coordinates)) throw new BadRequestException('Coordinates must be valid WGS84 longitude and latitude');
      return { type: 'Point' as const, coordinates };
    }

    if (typeof value === 'object' && value !== null) {
      const maybe = value as Record<string, unknown>;
      if (Array.isArray(maybe.coordinates) && maybe.coordinates.length === 2) {
        const coordinates = [Number(maybe.coordinates[0]), Number(maybe.coordinates[1])] as [number, number];
        if (!this.validCoordinates(coordinates)) throw new BadRequestException('Coordinates must be valid WGS84 longitude and latitude');
        return { type: 'Point' as const, coordinates };
      }
      if (typeof maybe.longitude === 'number' && typeof maybe.latitude === 'number') {
        const coordinates = [maybe.longitude, maybe.latitude] as [number, number];
        if (!this.validCoordinates(coordinates)) throw new BadRequestException('Coordinates must be valid WGS84 longitude and latitude');
        return { type: 'Point' as const, coordinates };
      }
    }

    return undefined;
  }

  private toPointPayload(point: any) {
    if (!point || !Array.isArray(point.coordinates) || point.coordinates.length < 2) return undefined;
    const [longitude, latitude] = point.coordinates.map(Number);
    if (!this.validCoordinates([longitude, latitude])) return undefined;
    return {
      type: point.type ?? 'Point',
      coordinates: [longitude, latitude],
    };
  }

  private validCoordinates(coordinates: [number, number]): boolean {
    return Number.isFinite(coordinates[0]) && Number.isFinite(coordinates[1]) && Math.abs(coordinates[0]) <= 180 && Math.abs(coordinates[1]) <= 90;
  }
}
