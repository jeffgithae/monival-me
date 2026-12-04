import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin } from 'rxjs';
import shp from 'shpjs';
import { fromArrayBuffer } from 'geotiff';
import type { Feature, FeatureCollection, GeoJsonObject } from 'geojson';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { OfflineQueueService, GisCacheSnapshot } from '../../core/offline-queue.service';
import { FieldGeoEventSummary, GeoDataPoint, GeoDataReport, GisAnalysis, GisOverview, Project, ProjectSiteSummary, SpatialMapLayer } from '../../core/models';
import { LeafletMapComponent, MapPoint, MapEntityType } from '../../shared/map/leaflet-map.component';
import { ModalDirective } from '../../shared/a11y/modal.directive';

@Component({
  selector: 'app-map',
  standalone: true,
  imports: [ModalDirective, CommonModule, FormsModule, LeafletMapComponent],
  templateUrl: './map.component.html',
  styleUrl: './map.component.scss',
})
export class MapComponent implements OnInit {
  private api    = inject(ApiService);
  private router = inject(Router);
  private auth   = inject(AuthService);
  private offline = inject(OfflineQueueService);

  report     = signal<GeoDataReport | null>(null);
  gis        = signal<GisOverview | null>(null);
  sites      = signal<ProjectSiteSummary[]>([]);
  fieldEvents = signal<FieldGeoEventSummary[]>([]);
  spatialLayers = signal<SpatialMapLayer[]>([]);
  visibleLayerIds = signal<Set<string>>(new Set());
  layerError = signal('');
  importingLayer = signal(false);
  gfwDataset = signal('umd_tree_cover_loss');
  syncingGfw = signal(false);
  analysis = signal<GisAnalysis | null>(null);
  analyzingLayer = signal('');
  projects   = signal<Project[]>([]);
  loading    = signal(true);
  error      = signal('');
  projectId  = signal('');
  selected   = signal<GeoDataPoint | null>(null);

  readonly typeFilters: Array<{ id: MapEntityType; label: string; icon: string }> = [
    { id: 'activity',    label: 'Activities',    icon: '📍' },
    { id: 'beneficiary', label: 'Beneficiaries',  icon: '🧑‍🤝‍🧑' },
    { id: 'partner',     label: 'Partners',       icon: '🤝' },
    { id: 'project',     label: 'Projects',       icon: '🏗️' },
    { id: 'site',        label: 'Sites',          icon: '🛰️' },
    { id: 'field_event', label: 'Field observations', icon: '🧭' },
  ];
  activeTypes = signal<Set<MapEntityType>>(new Set(['activity', 'beneficiary', 'partner', 'project', 'site', 'field_event']));

  readonly points = computed<MapPoint[]>(() => {
    const r = this.report();
    const active = this.activeTypes();
    const sitePointList = this.sites();

    const sitePoints = sitePointList
      .filter(s => active.has('site') && s.point && Array.isArray(s.point.coordinates) && s.point.coordinates.length >= 2)
      .map(s => ({
        id: s._id,
        type: 'site' as const,
        latitude: Number(s.point!.coordinates[1]),
        longitude: Number(s.point!.coordinates[0]),
        title: s.name,
        subtitle: s.siteType ? s.siteType.replace(/_/g, ' ') : undefined,
      }));

    const fieldPoints = this.fieldEvents()
      .filter(event => active.has('field_event') && event.point && Array.isArray(event.point.coordinates) && event.point.coordinates.length === 2)
      .map(event => ({
        id: event._id, type: 'field_event' as const,
        latitude: Number(event.point!.coordinates[1]), longitude: Number(event.point!.coordinates[0]),
        title: 'Field observation',
        subtitle: [new Date(event.capturedAt).toLocaleString(), event.notes].filter(Boolean).join(' · '),
      }));

    const activityPoints = (r?.points ?? [])
      .filter(p => active.has(p.type))
      .map(p => ({
        id: p.id,
        type: p.type,
        latitude: p.latitude,
        longitude: p.longitude,
        title: p.title,
        subtitle: p.subtitle,
      }));

    return [...activityPoints, ...sitePoints, ...fieldPoints];
  });

  ngOnInit() {
    this.api.projects().subscribe({ next: ps => this.projects.set(ps), error: () => {} });
    this.load();
  }

  load() {
    this.loading.set(true);
    this.error.set('');

    if (!navigator.onLine) {
      this.loadCachedMap('Offline — showing the last map saved on this device.');
      return;
    }

    forkJoin({
      report: this.api.geoData(this.projectId() || undefined),
      gis: this.api.gisOverview(this.projectId() || undefined),
      layers: this.api.spatialLayers(),
      sites: this.api.projectSites(this.projectId() || undefined),
      fieldEvents: this.api.fieldGeoEvents(this.projectId() || undefined),
    }).subscribe({
      next: ({ report, gis, layers, sites, fieldEvents }) => {
        this.report.set(report);
        this.gis.set(gis);
        this.sites.set(sites);
        this.fieldEvents.set(fieldEvents);
        this.spatialLayers.set(layers);
        this.visibleLayerIds.set(new Set(layers.filter(l => l.geojson || l.raster || l.url).map(l => l._id)));
        this.loading.set(false);
        void this.offline.saveGisSnapshot(this.mapCacheKey(), {
          report, gis, layers, sites, fieldEvents, cachedAt: new Date().toISOString(),
        }).catch(() => {});
      },
      error: err => {
        this.loadCachedMap(err.error?.message ? `Connection failed (${err.error.message}); showing cached map data.` : 'Connection failed; showing cached map data.');
      },
    });
  }

  private mapCacheKey(): string {
    const user = this.auth.user();
    return `${user?.organizationId ?? 'unknown'}:${user?.id ?? 'unknown'}:${this.projectId() || 'all-projects'}`;
  }

  private loadCachedMap(message: string) {
    this.offline.getGisSnapshot(this.mapCacheKey()).then(snapshot => {
      if (snapshot) {
        this.report.set(snapshot.report);
        this.gis.set(snapshot.gis);
        this.sites.set(snapshot.sites);
        this.fieldEvents.set(snapshot.fieldEvents);
        this.spatialLayers.set(snapshot.layers);
        this.visibleLayerIds.set(new Set(snapshot.layers.filter(layer => layer.geojson || layer.raster || layer.url).map(layer => layer._id)));
        this.error.set(`${message} Saved ${new Date(snapshot.cachedAt).toLocaleString()}.`);
      } else {
        this.error.set('No cached map is available. Connect to load map data before going offline.');
      }
      this.loading.set(false);
    }).catch(() => {
      this.error.set('No cached map is available. Connect to load map data before going offline.');
      this.loading.set(false);
    });
  }

  visibleLayers(): SpatialMapLayer[] {
    const visible = this.visibleLayerIds();
    return this.spatialLayers().filter(layer => visible.has(layer._id) && !!(layer.geojson || layer.raster || layer.url));
  }

  toggleLayer(id: string) {
    const next = new Set(this.visibleLayerIds());
    if (next.has(id)) next.delete(id); else next.add(id);
    this.visibleLayerIds.set(next);
  }

  importGisFile(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.layerError.set('');
    const extension = file.name.toLowerCase().split('.').pop();
    if (!['geojson', 'json', 'gpx', 'zip', 'tif', 'tiff'].includes(extension ?? '')) {
      this.layerError.set('Choose GeoJSON, GPX, a zipped shapefile, or GeoTIFF.'); input.value = ''; return;
    }
    if (file.size > 5 * 1024 * 1024) {
      this.layerError.set('GIS files are limited to 5 MB.'); input.value = ''; return;
    }
    this.readSpatialFile(file, extension ?? '').then(content => {
      this.importingLayer.set(true);
      this.api.createSpatialLayer({
        name: file.name.replace(/\.(geojson|json|gpx|zip|tif|tiff)$/i, ''),
        type: content.raster ? 'raster' : 'boundary', source: `upload:${extension}`,
        metadata: { sourceFileName: file.name, sourceFormat: extension, importedAt: new Date().toISOString() },
        ...content,
      }).subscribe({
        next: layer => {
          this.spatialLayers.update(layers => [...layers, layer]);
          this.visibleLayerIds.update(ids => new Set([...ids, layer._id]));
          this.importingLayer.set(false);
          input.value = '';
        },
        error: err => {
          this.layerError.set(err.error?.message || 'GeoJSON upload failed.');
          this.importingLayer.set(false); input.value = '';
        },
      });
    }).catch(err => { this.layerError.set(err.message || 'Could not read the selected file.'); input.value = ''; });
  }

  addGfwLayer() {
    const dataset = this.gfwDataset().trim();
    if (!/^[a-z][a-z0-9_-]{2,}$/.test(dataset)) { this.layerError.set('Enter a valid GFW dataset identifier.'); return; }
    this.layerError.set(''); this.importingLayer.set(true);
    this.api.createSpatialLayer({ name: `GFW · ${dataset}`, type: 'tile', source: 'gfw', metadata: { gfwDataset: dataset } }).subscribe({
      next: layer => {
        this.spatialLayers.update(layers => [...layers, layer]);
        if (layer.url) this.visibleLayerIds.update(ids => new Set([...ids, layer._id]));
        else if (layer.metadata?.['syncError']) this.layerError.set(String(layer.metadata['syncError']));
        this.importingLayer.set(false);
      },
      error: err => { this.layerError.set(err.error?.message || 'Could not register the GFW layer.'); this.importingLayer.set(false); },
    });
  }

  refreshGfw() {
    this.syncingGfw.set(true); this.layerError.set('');
    this.api.syncGfwLayers().subscribe({
      next: response => {
        const failed = response.results.find(result => result.status === 'error');
        if (failed) this.layerError.set(failed.message || 'A GFW layer could not refresh. Check GFW_API_KEY on the server.');
        this.syncingGfw.set(false); this.load();
      },
      error: err => { this.layerError.set(err.error?.message || 'GFW layer refresh failed.'); this.syncingGfw.set(false); },
    });
  }

  analyze(layer: SpatialMapLayer) {
    this.analyzingLayer.set(layer._id); this.layerError.set('');
    if (!navigator.onLine) {
      const result = this.analyzeCachedLayer(layer);
      if (result) { this.analysis.set(result); this.analyzingLayer.set(''); }
      else { this.layerError.set('This polygon layer or its project sites are not in the offline cache. Load them while online, then try again.'); this.analyzingLayer.set(''); }
      return;
    }
    this.api.analyzeSpatialLayer(layer._id, 5000, this.projectId() || undefined).subscribe({
      next: result => { this.analysis.set(result); this.analyzingLayer.set(''); },
      error: err => { this.layerError.set(err.error?.message || 'Spatial analysis failed. Choose a polygon layer.'); this.analyzingLayer.set(''); },
    });
  }

  private analyzeCachedLayer(layer: SpatialMapLayer): GisAnalysis | null {
    const source: any = layer.geojson;
    if (!source) return null;
    const features = source.type === 'FeatureCollection' ? source.features ?? [] : [source];
    const polygons: number[][][][] = [];
    for (const feature of features) {
      const geometry = feature.type === 'Feature' ? feature.geometry : feature;
      if (geometry?.type === 'Polygon') polygons.push(geometry.coordinates);
      if (geometry?.type === 'MultiPolygon') polygons.push(...geometry.coordinates);
    }
    if (!polygons.length) return null;
    const sites = this.sites().filter(site => site.point?.coordinates?.length === 2);
    if (!sites.length) return null;
    const inside: ProjectSiteSummary[] = [], near: ProjectSiteSummary[] = [];
    for (const site of sites) {
      const p = site.point!.coordinates as [number, number];
      if (polygons.some(poly => this.cachedPointInPolygon(p, poly))) inside.push(site);
      else if (polygons.some(poly => poly.some(ring => this.cachedDistanceToRing(p, ring) <= 5000))) near.push(site);
    }
    const buckets = new Map<string, number>();
    for (const site of inside) {
      const [lon, lat] = site.point!.coordinates;
      const cell = `${(Math.round(lat * 10) / 10).toFixed(1)},${(Math.round(lon * 10) / 10).toFixed(1)}`;
      buckets.set(cell, (buckets.get(cell) ?? 0) + 1);
    }
    const projects = new Map<string, number>();
    for (const site of inside) {
      const projectId = site.projectId ?? 'unassigned';
      projects.set(projectId, (projects.get(projectId) ?? 0) + 1);
    }
    return {
      layerId: layer._id, layerName: layer.name, totalSites: sites.length, sitesInside: inside.length,
      sitesWithinBuffer: near.length, bufferMeters: 5000,
      coveragePercent: sites.length ? Math.round(inside.length / sites.length * 1000) / 10 : 0,
      byProject: [...projects].map(([projectId, count]) => ({ projectId, count })), byArea: [],
      hotspots: [...buckets].map(([cell, count]) => ({ cell, count })).sort((a, b) => b.count - a.count).slice(0, 10),
      calculatedOffline: true,
    };
  }

  private cachedPointInRing(point: [number, number], ring: number[][]): boolean {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if (((yi > point[1]) !== (yj > point[1])) && point[0] < (xj - xi) * (point[1] - yi) / ((yj - yi) || Number.EPSILON) + xi) inside = !inside;
    }
    return inside;
  }

  private cachedPointInPolygon(point: [number, number], rings: number[][][]): boolean {
    return !!rings.length && this.cachedPointInRing(point, rings[0]) && !rings.slice(1).some(ring => this.cachedPointInRing(point, ring));
  }

  private cachedDistanceToRing(point: [number, number], ring: number[][]): number {
    const lat0 = point[1] * Math.PI / 180, lon0 = point[0] * Math.PI / 180, radius = 6371008.8;
    const project = ([lon, lat]: number[]) => ({
      x: radius * (((lon * Math.PI / 180 - lon0 + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) * Math.cos(lat0),
      y: radius * (lat * Math.PI / 180 - lat0),
    });
    let min = Infinity;
    for (let i = 0; i < ring.length; i++) {
      const a = project(ring[i]), b = project(ring[(i + 1) % ring.length]);
      const dx = b.x - a.x, dy = b.y - a.y;
      const t = Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / (dx * dx + dy * dy || 1)));
      min = Math.min(min, Math.hypot(a.x + t * dx, a.y + t * dy));
    }
    return min;
  }

  private async readSpatialFile(file: File, extension: string): Promise<{ geojson?: GeoJsonObject; raster?: { imageDataUrl: string; bounds: [number, number, number, number] } }> {
    if (extension === 'zip') {
      const archive = await file.arrayBuffer();
      this.checkShapefileArchiveSize(archive);
      const converted = await shp(archive);
      const collections = Array.isArray(converted) ? converted : [converted];
      const features = collections.flatMap(collection => collection.features ?? []);
      if (!features.length) throw new Error('The shapefile archive contains no vector features.');
      return { geojson: { type: 'FeatureCollection', features } as GeoJsonObject };
    }
    if (extension === 'tif' || extension === 'tiff') return { raster: await this.decodeGeoTiff(file) };
    const text = await file.text();
    return { geojson: extension === 'gpx' ? this.gpxToGeoJson(text) : this.parseGeoJson(text) };
  }

  private checkShapefileArchiveSize(buffer: ArrayBuffer): void {
    const view = new DataView(buffer);
    const minOffset = Math.max(0, view.byteLength - 65_557);
    let end = -1;
    for (let offset = view.byteLength - 22; offset >= minOffset; offset--) {
      if (view.getUint32(offset, true) === 0x06054b50) { end = offset; break; }
    }
    if (end < 0) throw new Error('The shapefile ZIP archive is incomplete.');
    const entries = view.getUint16(end + 10, true);
    const centralOffset = view.getUint32(end + 16, true);
    if (entries > 500 || entries === 0xffff || centralOffset >= view.byteLength) throw new Error('This shapefile archive contains too many entries or uses an unsupported ZIP64 archive.');
    let offset = centralOffset, expanded = 0;
    for (let i = 0; i < entries; i++) {
      if (offset + 46 > view.byteLength || view.getUint32(offset, true) !== 0x02014b50) throw new Error('The shapefile ZIP archive is malformed.');
      const uncompressed = view.getUint32(offset + 24, true);
      const nameLength = view.getUint16(offset + 28, true), extraLength = view.getUint16(offset + 30, true), commentLength = view.getUint16(offset + 32, true);
      if (uncompressed === 0xffffffff) throw new Error('ZIP64 shapefile archives are not supported.');
      expanded += uncompressed;
      if (expanded > 50 * 1024 * 1024) throw new Error('The expanded shapefile archive must be smaller than 50 MB.');
      offset += 46 + nameLength + extraLength + commentLength;
    }
  }

  private async decodeGeoTiff(file: File): Promise<{ imageDataUrl: string; bounds: [number, number, number, number] }> {
    const tiff = await fromArrayBuffer(await file.arrayBuffer());
    const image = await tiff.getImage();
    const keys = image.getGeoKeys();
    if (keys?.GeographicTypeGeoKey !== 4326) throw new Error('Only GeoTIFF files tagged with EPSG:4326 are supported for map display.');
    const bounds = image.getBoundingBox() as [number, number, number, number];
    const [west, south, east, north] = bounds;
    if (west < -180 || east > 180 || south < -90 || north > 90 || west >= east || south >= north) {
      throw new Error('This GeoTIFF must be georeferenced in WGS84 (EPSG:4326) to display on the map.');
    }
    const scale = Math.min(1, 1024 / Math.max(image.getWidth(), image.getHeight()));
    const width = Math.max(1, Math.round(image.getWidth() * scale));
    const height = Math.max(1, Math.round(image.getHeight() * scale));
    const pixels = await image.readRasters({ interleave: true, width, height });
    const bands = image.getSamplesPerPixel();
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not create a raster preview.');
    const output = context.createImageData(width, height);
    const ranges = Array.from({ length: Math.min(3, bands) }, (_, band) => {
      let min = Infinity, max = -Infinity;
      for (let i = band; i < pixels.length; i += bands) { const value = pixels[i]; if (Number.isFinite(value)) { min = Math.min(min, value); max = Math.max(max, value); } }
      return { min, max: max > min ? max : min + 1 };
    });
    const noData = image.getGDALNoData();
    for (let p = 0; p < width * height; p++) {
      const base = p * 4;
      const channel = (band: number) => {
        const value = pixels[p * bands + Math.min(band, bands - 1)];
        const range = ranges[Math.min(band, ranges.length - 1)];
        return Math.max(0, Math.min(255, Math.round(((value - range.min) / (range.max - range.min)) * 255)));
      };
      const first = pixels[p * bands];
      output.data[base] = bands >= 3 ? channel(0) : channel(0);
      output.data[base + 1] = bands >= 3 ? channel(1) : channel(0);
      output.data[base + 2] = bands >= 3 ? channel(2) : channel(0);
      output.data[base + 3] = noData !== null && first === noData ? 0 : 255;
    }
    context.putImageData(output, 0, 0);
    const imageDataUrl = canvas.toDataURL('image/png');
    await tiff.close();
    if (imageDataUrl.length > 4 * 1024 * 1024) throw new Error('This raster is too detailed for upload. Use a smaller or compressed GeoTIFF.');
    return { imageDataUrl, bounds };
  }

  private parseGeoJson(text: string): GeoJsonObject {
    try { return JSON.parse(text) as GeoJsonObject; }
    catch { throw new Error('The selected file is not valid GeoJSON.'); }
  }

  private gpxToGeoJson(text: string): FeatureCollection {
    const xml = new DOMParser().parseFromString(text, 'application/xml');
    if (xml.querySelector('parsererror')) throw new Error('The selected GPX file is not valid XML.');
    const features: Feature[] = [];
    const coordinate = (node: Element): [number, number] => {
      const lon = node.getAttribute('lon'), lat = node.getAttribute('lat');
      const longitude = Number(lon), latitude = Number(lat);
      if (lon === null || lat === null || !Number.isFinite(longitude) || !Number.isFinite(latitude) || Math.abs(longitude) > 180 || Math.abs(latitude) > 90) throw new Error('GPX contains invalid GPS coordinates.');
      return [longitude, latitude];
    };
    const label = (node: Element, fallback: string) => node.getElementsByTagNameNS('*', 'name')[0]?.textContent?.trim() || fallback;
    for (const point of Array.from(xml.getElementsByTagNameNS('*', 'wpt'))) {
      features.push({ type: 'Feature', properties: { name: label(point, 'Waypoint') }, geometry: { type: 'Point', coordinates: coordinate(point) } });
    }
    for (const route of Array.from(xml.getElementsByTagNameNS('*', 'rte'))) {
      const coordinates = Array.from(route.getElementsByTagNameNS('*', 'rtept')).map(coordinate);
      if (coordinates.length >= 2) features.push({ type: 'Feature', properties: { name: label(route, 'Route') }, geometry: { type: 'LineString', coordinates } });
    }
    for (const track of Array.from(xml.getElementsByTagNameNS('*', 'trk'))) {
      const segments = Array.from(track.getElementsByTagNameNS('*', 'trkseg'))
        .map(segment => Array.from(segment.getElementsByTagNameNS('*', 'trkpt')).map(coordinate))
        .filter(segment => segment.length >= 2);
      if (segments.length === 1) features.push({ type: 'Feature', properties: { name: label(track, 'Track') }, geometry: { type: 'LineString', coordinates: segments[0] } });
      if (segments.length > 1) features.push({ type: 'Feature', properties: { name: label(track, 'Track') }, geometry: { type: 'MultiLineString', coordinates: segments } });
    }
    if (!features.length) throw new Error('The GPX file contains no waypoints, routes, or tracks.');
    return { type: 'FeatureCollection', features };
  }

  setProject(id: string) {
    this.projectId.set(id);
    this.load();
  }

  toggleType(type: MapEntityType) {
    const next = new Set(this.activeTypes());
    if (next.has(type)) next.delete(type); else next.add(type);
    this.activeTypes.set(next);
  }

  isActive(type: MapEntityType): boolean {
    return this.activeTypes().has(type);
  }

  getCountForType(type: MapEntityType): number {
    if (type === 'site') {
      return this.gis()?.totalProjectSites ?? this.gis()?.recentSites?.length ?? 0;
    }
    if (type === 'field_event') return this.gis()?.totalFieldGeoEvents ?? this.fieldEvents().length;

    return this.report()?.counts[type as 'activity' | 'beneficiary' | 'partner' | 'project'] ?? 0;
  }

  onMarkerClick(point: MapPoint) {
    if (point.type === 'field_event') {
      const event = this.fieldEvents().find(item => item._id === point.id);
      if (!event) return;
      this.selected.set({ id: event._id, type: 'field_event', latitude: point.latitude, longitude: point.longitude, title: 'Field observation', subtitle: [new Date(event.capturedAt).toLocaleString(), event.notes].filter(Boolean).join(' · ') });
      return;
    }
    if (point.type === 'site') {
      const site = this.sites().find(s => s._id === point.id);
      if (!site) return;
      this.selected.set({
        id: site._id,
        type: 'site',
        latitude: Number(site.point?.coordinates[1] ?? 0),
        longitude: Number(site.point?.coordinates[0] ?? 0),
        title: site.name,
        subtitle: site.siteType ? site.siteType.replace(/_/g, ' ') : 'Project site',
      });
      return;
    }
    this.selected.set(this.report()?.points.find(p => p.id === point.id) ?? null);
  }

  closeDetail() {
    this.selected.set(null);
  }

  goToEntity(point: GeoDataPoint) {
    // Only projects have a dedicated detail route in this app today.
    // Activities, partners, and anonymized beneficiary clusters have
    // nowhere to navigate to — beneficiary clusters specifically have no
    // single record to go to anyway (they represent many people, not one).
    if (point.type === 'project') this.router.navigate(['/projects', point.id]);
  }
}
