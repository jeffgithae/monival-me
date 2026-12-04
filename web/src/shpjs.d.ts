declare module 'shpjs' {
  const shp: (source: ArrayBuffer | Uint8Array) => Promise<import('geojson').FeatureCollection | import('geojson').FeatureCollection[]>;
  export default shp;
}
