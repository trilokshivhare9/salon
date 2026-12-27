import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  CURRENT_DEFAULT_CATEGORIES_VERSION,
  DEFAULT_SALON_CATEGORIES,
  seedDefaultSalonCategories,
  syncDefaultCategoriesAcrossAllSalons,
} from '../../../../src/common/constants/default-salon-categories';
import { ServicesService } from '../../../../src/modules/salon-admin/services/services.service';
import { MasterCategoriesService } from '../../../../src/modules/super-admin/master-categories/master-categories.service';

describe('MasterCategory -> Salon ServiceCategory Sync Architecture', () => {
  it('seeds all 14 clean emoji defaults into master_categories and copies lineage on new salon creation', async () => {
    const masterRows = DEFAULT_SALON_CATEGORIES.map((c, idx) => ({
      id: `mc-${idx + 1}`,
      name: c.name,
      icon: c.icon,
      sortOrder: c.sortOrder,
    }));

    const tx = {
      masterCategory: {
        findMany: jest.fn().mockResolvedValue(masterRows),
      },
      serviceCategory: {
        createMany: jest.fn().mockResolvedValue({ count: 14 }),
      },
      salon: {
        update: jest.fn().mockResolvedValue({}),
      },
    };

    await seedDefaultSalonCategories(tx as any, 'salon-new-1');

    expect(tx.serviceCategory.createMany).toHaveBeenCalledTimes(1);
    const callArg = tx.serviceCategory.createMany.mock.calls[0][0];
    expect(callArg.data).toHaveLength(14);
    expect(callArg.data[0]).toEqual(
      expect.objectContaining({
        salonId: 'salon-new-1',
        masterCategoryId: 'mc-1',
        name: 'Haircut & Styling',
        icon: '💇',
        isCustomized: false,
      }),
    );
    expect(callArg.data.map((d: any) => d.name)).toContain('Nail Art & Extensions');
    expect(tx.salon.update).toHaveBeenCalledWith({
      where: { id: 'salon-new-1' },
      data: { defaultCategoriesVersion: CURRENT_DEFAULT_CATEGORIES_VERSION },
    });
  });

  it('backfills existing salons safely without duplicating populated or alias categories', async () => {
    const masterRows = DEFAULT_SALON_CATEGORIES.map((c, idx) => ({
      id: `mc-${idx + 1}`,
      name: c.name,
      icon: c.icon,
      sortOrder: c.sortOrder,
    }));

    const serviceCategoryUpdate = jest.fn().mockResolvedValue({});
    const serviceCategoryCreateMany = jest.fn().mockResolvedValue({ count: 11 });
    const salonUpdate = jest.fn().mockResolvedValue({});

    const prisma = {
      masterCategory: {
        findMany: jest.fn().mockResolvedValue(masterRows),
        createMany: jest.fn().mockResolvedValue({ count: 0 }),
        update: jest.fn().mockResolvedValue({}),
      },
      salon: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'salon-existing', hiddenMasterCategoryIds: ['mc-14'] }, // Packages hidden by owner
        ]),
        update: salonUpdate,
      },
      serviceCategory: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'sc-1', name: 'Haircut & Styling', icon: 'scissors', masterCategoryId: null, _count: { services: 2 } },
          { id: 'sc-2', name: 'Hair Treatments', icon: 'sparkles', masterCategoryId: null, _count: { services: 0 } },
          { id: 'sc-3', name: 'Facial & Skin', icon: 'droplets', masterCategoryId: null, _count: { services: 3 } },
        ]),
        update: serviceCategoryUpdate,
        createMany: serviceCategoryCreateMany,
      },
    };

    await syncDefaultCategoriesAcrossAllSalons(prisma);

    // sc-1 ("Haircut & Styling", 2 services): linked to mc-1 + fixed 'scissors' -> '💇'
    expect(serviceCategoryUpdate).toHaveBeenCalledWith({
      where: { id: 'sc-1' },
      data: { masterCategoryId: 'mc-1', icon: '💇' },
    });

    // sc-2 ("Hair Treatments", 0 services): upgraded cleanly to 'Hair Spa & Massage'
    expect(serviceCategoryUpdate).toHaveBeenCalledWith({
      where: { id: 'sc-2' },
      data: {
        masterCategoryId: 'mc-3',
        name: 'Hair Spa & Massage',
        icon: '💆',
        sortOrder: 3,
        isCustomized: false,
      },
    });

    // sc-3 ("Facial & Skin", 3 services): preserved owner name, marked isCustomized=true, fixed 'droplets' -> '🧴'
    expect(serviceCategoryUpdate).toHaveBeenCalledWith({
      where: { id: 'sc-3' },
      data: { masterCategoryId: 'mc-6', icon: '🧴', isCustomized: true },
    });

    // Remaining missing master categories exclude linked (mc-1, mc-3, mc-6) AND hidden (mc-14) => 10 created
    const createdBatch = serviceCategoryCreateMany.mock.calls[0][0].data;
    expect(createdBatch).toHaveLength(10);
    expect(createdBatch.map((r: any) => r.masterCategoryId)).not.toContain('mc-14');
    expect(createdBatch.map((r: any) => r.masterCategoryId)).not.toContain('mc-6');
    expect(salonUpdate).toHaveBeenCalledWith({
      where: { id: 'salon-existing' },
      data: { defaultCategoriesVersion: CURRENT_DEFAULT_CATEGORIES_VERSION },
    });
  });

  it('marks customized on salon edit and records hiddenMasterCategoryIds on delete', async () => {
    const scUpdate = jest.fn().mockResolvedValue({ id: 'sc-1', name: "L'Oreal Color", icon: '🎨' });
    const scDelete = jest.fn().mockResolvedValue({ id: 'sc-2' });
    const salonUpdate = jest.fn().mockResolvedValue({});

    const prisma: any = {
      serviceCategory: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce({ id: 'sc-1', salonId: 's-1', masterCategoryId: 'mc-4', name: 'Hair Color' })
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({ id: 'sc-2', salonId: 's-1', masterCategoryId: 'mc-12', name: 'Bridal & Party Makeup' }),
        update: scUpdate,
        delete: scDelete,
      },
      service: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      salon: {
        findUnique: jest.fn().mockResolvedValue({ hiddenMasterCategoryIds: [] }),
        update: salonUpdate,
      },
      $transaction: async (fn: any) => fn(prisma),
    };

    const service = new ServicesService(prisma, { emitSalonEvent: jest.fn() } as any);
    await service.updateServiceCategory('s-1', 'sc-1', "L'Oreal Color");
    expect(scUpdate).toHaveBeenCalledWith({
      where: { id: 'sc-1' },
      data: { name: "L'Oreal Color", isCustomized: true },
    });

    await service.deleteServiceCategory('s-1', 'sc-2');
    expect(salonUpdate).toHaveBeenCalledWith({
      where: { id: 's-1' },
      data: { hiddenMasterCategoryIds: ['mc-12'] },
    });
    expect(scDelete).toHaveBeenCalledWith({ where: { id: 'sc-2' } });
  });

  it('rejects duplicate rename on updateServiceCategory', async () => {
    const prisma: any = {
      serviceCategory: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce({ id: 'sc-1', salonId: 's-1', name: 'Hair Color' })
          .mockResolvedValueOnce({ id: 'sc-2', name: 'Haircut & Styling' }),
      },
    };
    const service = new ServicesService(prisma, { emitSalonEvent: jest.fn() } as any);
    await expect(
      service.updateServiceCategory('s-1', 'sc-1', 'haircut & styling'),
    ).rejects.toThrow(ConflictException);
  });

  it('propagates live Super Admin create & update only to uncustomized non-hidden salon rows', async () => {
    const scCreateMany = jest.fn().mockResolvedValue({ count: 1 });
    const scUpdate = jest.fn().mockResolvedValue({});
    const svcUpdateMany = jest.fn().mockResolvedValue({ count: 1 });

    const prisma: any = {
      masterCategory: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({
          id: 'mc-new',
          name: 'Mehendi & Henna',
          icon: '🌿',
          sortOrder: 15,
        }),
        findUnique: jest.fn().mockResolvedValue({
          id: 'mc-4',
          name: 'Hair Color',
          icon: '🎨',
          sortOrder: 4,
        }),
        update: jest.fn().mockResolvedValue({
          id: 'mc-4',
          name: 'Hair Coloring & Gloss',
          icon: '🎨',
          sortOrder: 4,
        }),
      },
      salon: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'salon-1', hiddenMasterCategoryIds: [] },
          { id: 'salon-2', hiddenMasterCategoryIds: ['mc-new'] },
        ]),
      },
      serviceCategory: {
        findFirst: jest.fn().mockResolvedValue(null),
        createMany: scCreateMany,
        findMany: jest.fn().mockResolvedValue([
          { id: 'sc-uncust', salonId: 'salon-1', name: 'Hair Color' },
        ]),
        update: scUpdate,
      },
      service: { updateMany: svcUpdateMany },
    };

    const emitSalonEvent = jest.fn();
    const invalidateSalonCatalog = jest.fn();
    const masterSvc = new MasterCategoriesService(
      prisma,
      { emitSalonEvent } as any,
      { invalidateSalonCatalog } as any,
    );

    const created = await masterSvc.createMasterCategory({
      name: 'Mehendi & Henna',
      icon: '🌿',
      sortOrder: 15,
    });
    expect(created.id).toBe('mc-new');
    expect(scCreateMany).toHaveBeenCalledWith({
      data: [
        {
          salonId: 'salon-1',
          masterCategoryId: 'mc-new',
          name: 'Mehendi & Henna',
          icon: '🌿',
          sortOrder: 15,
          isCustomized: false,
        },
      ],
      skipDuplicates: true,
    });
    expect(invalidateSalonCatalog).toHaveBeenCalledWith('salon-1');
    expect(emitSalonEvent).toHaveBeenCalledWith('salon-1', 'SERVICE_UPDATED', expect.any(Object));

    await masterSvc.updateMasterCategory('mc-4', { name: 'Hair Coloring & Gloss' });
    expect(scUpdate).toHaveBeenCalledWith({
      where: { id: 'sc-uncust' },
      data: { name: 'Hair Coloring & Gloss' },
    });
    expect(svcUpdateMany).toHaveBeenCalledWith({
      where: { salonId: 'salon-1', categoryId: 'sc-uncust' },
      data: { category: 'Hair Coloring & Gloss' },
    });

    await expect(
      masterSvc.updateMasterCategory('mc-4', { name: '   ' }),
    ).rejects.toThrow(BadRequestException);
  });
});
