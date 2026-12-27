import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Inject,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { CreateMasterCategoryDto, UpdateMasterCategoryDto } from './dto/master-category.dto';
import { normalizeMasterCategoryIcon } from '../../../common/constants/default-salon-categories';
import { AppointmentsService } from '../../salon-admin/appointments/appointments.service';
import { WhatsAppService } from '../../channels/whatsapp/whatsapp.service';

@Injectable()
export class MasterCategoriesService {
  constructor(
    private prisma: PrismaService,
    @Inject(forwardRef(() => AppointmentsService))
    @Optional()
    private appointmentsService?: AppointmentsService,
    @Inject(forwardRef(() => WhatsAppService))
    @Optional()
    private whatsAppService?: WhatsAppService,
  ) {}

  async getAllMasterCategories() {
    return this.prisma.masterCategory.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  /**
   * Creates a MasterCategory and propagates it cleanly to all existing salons
   * (linking any pre-existing matching name without creating duplicates).
   */
  async createMasterCategory(dto: CreateMasterCategoryDto) {
    const trimmedName = dto.name.trim();
    const existing = await this.prisma.masterCategory.findFirst({
      where: { name: { equals: trimmedName, mode: 'insensitive' } },
    });
    if (existing) {
      throw new BadRequestException(`Master category "${trimmedName}" already exists.`);
    }

    const cleanIcon = normalizeMasterCategoryIcon(dto.icon, trimmedName);
    const created = await this.prisma.masterCategory.create({
      data: {
        name: trimmedName,
        icon: cleanIcon,
        sortOrder: dto.sortOrder || 0,
      },
    });

    await this.propagateNewMasterCategory(created);
    return created;
  }

  /**
   * Updates a MasterCategory and propagates changes only to salon categories
   * linked to it that have NOT been customized by the salon owner.
   */
  async updateMasterCategory(id: string, dto: UpdateMasterCategoryDto) {
    const existing = await this.prisma.masterCategory.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Master category not found.');
    }

    const data: any = {};
    if (dto.name !== undefined) {
      const trimmed = dto.name.trim();
      if (!trimmed) throw new BadRequestException('Master category name cannot be empty.');

      const duplicate = await this.prisma.masterCategory.findFirst({
        where: {
          id: { not: id },
          name: { equals: trimmed, mode: 'insensitive' },
        },
      });
      if (duplicate) {
        throw new BadRequestException(`Master category "${trimmed}" already exists.`);
      }
      data.name = trimmed;
    }
    if (dto.icon !== undefined) {
      data.icon = normalizeMasterCategoryIcon(dto.icon, data.name ?? existing.name);
    }
    if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder;

    const updated = await this.prisma.masterCategory.update({
      where: { id },
      data,
    });

    await this.propagateUpdatedMasterCategory(updated, data);
    return updated;
  }

  async deleteMasterCategory(id: string) {
    const existing = await this.prisma.masterCategory.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Master category not found.');
    }

    return this.prisma.masterCategory.delete({
      where: { id },
    });
  }

  private async propagateNewMasterCategory(master: {
    id: string;
    name: string;
    icon: string | null;
    sortOrder: number;
  }): Promise<void> {
    if (!this.prisma.salon?.findMany || !this.prisma.serviceCategory?.findMany) {
      return;
    }

    const salons: Array<{ id: string; hiddenMasterCategoryIds?: string[] }> =
      await this.prisma.salon.findMany({
        select: { id: true, hiddenMasterCategoryIds: true },
      });

    const toCreate: Array<{
      salonId: string;
      masterCategoryId: string;
      name: string;
      icon: string;
      sortOrder: number;
      isCustomized: boolean;
    }> = [];
    const affectedSalonIds = new Set<string>();

    for (const salon of salons) {
      if ((salon.hiddenMasterCategoryIds || []).includes(master.id)) {
        continue;
      }

      const existingSameName = await this.prisma.serviceCategory.findFirst({
        where: {
          salonId: salon.id,
          name: { equals: master.name, mode: 'insensitive' },
        },
        select: { id: true, masterCategoryId: true },
      });

      if (existingSameName) {
        if (!existingSameName.masterCategoryId) {
          await this.prisma.serviceCategory
            .update({
              where: { id: existingSameName.id },
              data: { masterCategoryId: master.id },
            })
            .catch(() => {});
          affectedSalonIds.add(salon.id);
        }
        continue;
      }

      toCreate.push({
        salonId: salon.id,
        masterCategoryId: master.id,
        name: master.name,
        icon: normalizeMasterCategoryIcon(master.icon, master.name),
        sortOrder: master.sortOrder,
        isCustomized: false,
      });
      affectedSalonIds.add(salon.id);
    }

    if (toCreate.length > 0 && this.prisma.serviceCategory.createMany) {
      await this.prisma.serviceCategory.createMany({
        data: toCreate,
        skipDuplicates: true,
      });
    }

    this.notifySalons(Array.from(affectedSalonIds), 'CATEGORY_CREATE', master.id);
  }

  private async propagateUpdatedMasterCategory(
    updated: { id: string; name: string; icon: string | null; sortOrder: number },
    changedFields: Record<string, any>,
  ): Promise<void> {
    if (!this.prisma.serviceCategory?.findMany) return;

    const linkedRows: Array<{ id: string; salonId: string; name: string }> =
      await this.prisma.serviceCategory.findMany({
        where: { masterCategoryId: updated.id, isCustomized: false },
        select: { id: true, salonId: true, name: true },
      });

    const affectedSalonIds = new Set<string>();
    for (const row of linkedRows) {
      const updatePayload: Record<string, any> = {};
      if (changedFields.icon !== undefined) {
        updatePayload.icon = normalizeMasterCategoryIcon(updated.icon, updated.name);
      }
      if (changedFields.sortOrder !== undefined) {
        updatePayload.sortOrder = updated.sortOrder;
      }
      if (changedFields.name !== undefined) {
        const collision = await this.prisma.serviceCategory.findFirst({
          where: {
            salonId: row.salonId,
            id: { not: row.id },
            name: { equals: updated.name, mode: 'insensitive' },
          },
          select: { id: true },
        });
        if (!collision) {
          updatePayload.name = updated.name;
        }
      }

      if (Object.keys(updatePayload).length === 0) continue;

      await this.prisma.serviceCategory
        .update({ where: { id: row.id }, data: updatePayload })
        .catch(() => {});

      if (updatePayload.name && this.prisma.service?.updateMany) {
        await this.prisma.service
          .updateMany({
            where: { salonId: row.salonId, categoryId: row.id },
            data: { category: updatePayload.name },
          })
          .catch(() => {});
      }

      affectedSalonIds.add(row.salonId);
    }

    this.notifySalons(Array.from(affectedSalonIds), 'CATEGORY_UPDATE', updated.id);
  }

  private notifySalons(
    salonIds: string[],
    action: 'CATEGORY_CREATE' | 'CATEGORY_UPDATE',
    masterCategoryId: string,
  ): void {
    for (const salonId of salonIds) {
      this.whatsAppService?.invalidateSalonCatalog(salonId);
      this.appointmentsService?.emitSalonEvent(salonId, 'SERVICE_UPDATED', {
        action,
        masterCategoryId,
      });
    }
  }
}
