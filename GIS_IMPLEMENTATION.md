# GIS implementation guide

The map supports project and site points, uploaded vector/raster layers, Global Forest Watch raster tiles, polygon coverage summaries, and offline GPS observations.

## Import formats

- **GeoJSON:** Feature or FeatureCollection with WGS84 coordinates; max 5 MB and 50,000 features.
- **Shapefile:** ZIP archive containing the `.shp`, `.shx`, `.dbf`, and preferably `.prj` sidecars. ZIP size is limited to 5 MB and expanded contents to 50 MB. The browser converts the archive to GeoJSON before upload.
- **GPX:** Waypoints, routes, and tracks are converted to GeoJSON.
- **GeoTIFF:** EPSG:4326 only, up to 5 MB. The browser makes a 1024-pixel-wide PNG preview with geographic bounds; this is suited to small thematic rasters, not large satellite scenes or analytical rasters.

Uploaded layers are organization-scoped and stored in MongoDB. GeoJSON vector layers can be analyzed against project-site points and approved geotagged activities. The report includes site and activity coverage, summed activity quantities and participants, indicator-level activity totals, project and administrative-area counts, site hotspot cells, and activity-density cells at approximately 1 km. Buffer distances use a local spherical projection suitable for site-level buffers; use a dedicated GIS engine for high-precision boundary or continental-scale analysis.

## Global Forest Watch

Set `GFW_API_KEY` in the API environment. Register a GFW **raster tile** dataset by its Data API slug from the Map page. The API checks the latest version and uses [GFW's raster tile cache](https://tiles.globalforestwatch.org/) with the [GFW Data API](https://data-api.globalforestwatch.org/docs). Active layers refresh every six hours; users can also refresh them manually. The key remains on the API server. Vector-only GFW assets are not supported by the Leaflet renderer.

## Offline field observations

The Field Data Collection page can save GPS, project/site reference, notes, capture time, accuracy, and one compressed photo (up to 250 KB) in the browser's IndexedDB queue. Events sync automatically after reconnecting and use a client-generated idempotency key. The API stores photo data inline with the event, so production deployments with substantial photo volume should move those bytes to object storage. The last successful map data and uploaded overlays are also cached per user, organization, and project in IndexedDB. OpenStreetMap and Global Forest Watch tiles viewed online are retained by the service worker for up to 14 days; browse the intended area and zoom levels before going offline. Unvisited tiles still require connectivity.

GIS uploads and authoritative analysis over all approved activities require connectivity. When a saved polygon layer and project sites are present in the device cache, the map can calculate site-in-boundary coverage and nearby sites offline. Offline calculations are marked as device-cache results and do not include the server-side activity/indicator overlay. The browser must have previously loaded the application and cached project reference data before staff go offline.
