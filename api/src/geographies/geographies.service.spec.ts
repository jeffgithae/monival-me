import { GeographiesService } from './geographies.service';

describe('GeographiesService', () => {
  it('aggregates the GIS overview counts and recent sites', async () => {
    const geographyModel = {
      countDocuments: jest.fn().mockResolvedValue(3),
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockReturnValue({
            lean: jest.fn().mockResolvedValue([
              { _id: 'geo-1', name: 'North District', type: 'district' },
            ]),
          }),
        }),
      }),
    };

    const projectSiteModel = {
      countDocuments: jest.fn().mockResolvedValue(5),
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockReturnValue({
            lean: jest.fn().mockResolvedValue([
              { _id: 'site-1', name: 'Health Center 1', projectId: 'proj-1', siteType: 'health_facility' },
            ]),
          }),
        }),
      }),
    };

    const spatialLayerModel = {
      countDocuments: jest.fn().mockResolvedValue(2),
    };

    const fieldGeoEventModel = {
      countDocuments: jest.fn().mockResolvedValue(9),
    };

    const service = new GeographiesService(
      geographyModel as any,
      projectSiteModel as any,
      spatialLayerModel as any,
      fieldGeoEventModel as any,
      { exists: jest.fn() } as any,
      { get: jest.fn() } as any,
    );

    const result = await service.overview('org-123');

    expect(geographyModel.countDocuments).toHaveBeenCalledWith({ organizationId: expect.any(Object) });
    expect(result.totalGeographies).toBe(3);
    expect(result.totalProjectSites).toBe(5);
    expect(result.totalSpatialLayers).toBe(2);
    expect(result.totalFieldGeoEvents).toBe(9);
    expect(result.recentSites[0].name).toBe('Health Center 1');
  });
});
