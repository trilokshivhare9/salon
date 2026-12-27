import { Injectable, NotFoundException, BadRequestException, ConflictException, Inject, Optional, forwardRef } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { CreateServiceDto, UpdateServiceDto } from './dto/create-service.dto';
import { BulkImportItemDto } from './ai-scanner/dto/bulk-import-services.dto';
import { ServiceStatus, SalonStatus, StylistStatus, AppointmentStatus, ConversationState } from '@prisma/client';
import { AppointmentsService } from '../appointments/appointments.service';
import { WhatsAppService } from '../../channels/whatsapp/whatsapp.service';
import { normalizeMasterCategoryIcon } from '../../../common/constants/default-salon-categories';

@Injectable()
export class ServicesService {
  constructor(
    private prisma: PrismaService,
    private appointmentsService: AppointmentsService,
    @Inject(forwardRef(() => WhatsAppService))
    @Optional()
    private whatsAppService?: WhatsAppService,
  ) {}

  private async syncSalonActiveStatus(salonId: string): Promise<SalonStatus | undefined> {
    try {
      const currentSalon = await this.prisma.salon.findUnique({
        where: { id: salonId },
        select: { status: true },
      });
      if (!currentSalon || currentSalon.status === SalonStatus.DEACTIVATED) {
        this.whatsAppService?.invalidateSalonCatalog(salonId);
        return currentSalon?.status;
      }

      const [activeStylistCount, activeServiceCount] = await Promise.all([
        this.prisma.stylist.count({ where: { salonId, status: StylistStatus.ACTIVE } }),
        this.prisma.service.count({ where: { salonId, status: ServiceStatus.ACTIVE } }),
      ]);

      const meetsRequirements = activeStylistCount >= 1 && activeServiceCount >= 1;
      const nextStatus = meetsRequirements ? SalonStatus.ACTIVE : SalonStatus.INACTIVE;
      await this.prisma.salon.update({
        where: { id: salonId },
        data: { status: nextStatus },
      });
      this.whatsAppService?.invalidateSalonCatalog(salonId);
      return nextStatus;
    } catch (_) {
      return undefined;
    }
  }

  async getSalonServices(salonId: string) {
    return this.prisma.service.findMany({
      where: { salonId },
      include: {
        serviceCategory: true,
        stylists: {
          include: {
            stylist: true,
          },
        },
        _count: {
          select: { stylists: true },
        },
      },
      orderBy: [
        { serviceCategory: { sortOrder: 'asc' } },
        { createdAt: 'desc' },
      ],
    });
  }

  // ---------------------------------------------------------------------------
  // SERVICE CATEGORY MANAGEMENT
  // ---------------------------------------------------------------------------
  async getServiceCategories(salonId: string) {
    return this.prisma.serviceCategory.findMany({
      where: { salonId },
      include: {
        _count: { select: { services: true } },
      },
      orderBy: { sortOrder: 'asc' },
    });
  }

  private async unhideMasterCategoryIfPresent(salonId: string, masterCategoryId: string): Promise<void> {
    if (!this.prisma.salon?.findUnique || !this.prisma.salon?.update) return;
    const salon = await this.prisma.salon.findUnique({
      where: { id: salonId },
      select: { hiddenMasterCategoryIds: true },
    });
    const hidden = salon?.hiddenMasterCategoryIds || [];
    if (hidden.includes(masterCategoryId)) {
      await this.prisma.salon
        .update({
          where: { id: salonId },
          data: {
            hiddenMasterCategoryIds: hidden.filter((id) => id !== masterCategoryId),
          },
        })
        .catch(() => {});
    }
  }

  private async resolveMatchingMasterCategory(name: string) {
    if (!this.prisma.masterCategory?.findFirst) return null;
    return this.prisma.masterCategory.findFirst({
      where: { name: { equals: name.trim(), mode: 'insensitive' } },
      select: { id: true, name: true, icon: true, sortOrder: true },
    });
  }

  async createServiceCategory(salonId: string, name: string, icon?: string, sortOrder?: number) {
    if (!name || typeof name !== 'string') {
      throw new BadRequestException('Category name is required');
    }
    const trimmedName = name.trim();
    if (!trimmedName) throw new BadRequestException('Category name cannot be empty');
    if (trimmedName.length > 255) {
      throw new BadRequestException('Category name cannot exceed 255 characters');
    }

    const existing = await this.prisma.serviceCategory.findFirst({
      where: { salonId, name: { equals: trimmedName, mode: 'insensitive' } },
    });
    if (existing) {
      throw new BadRequestException(`Category "${trimmedName}" already exists in this salon.`);
    }

    const matchedMaster = await this.resolveMatchingMasterCategory(trimmedName);
    if (matchedMaster) {
      await this.unhideMasterCategoryIfPresent(salonId, matchedMaster.id);
    }

    const resolvedIcon = normalizeMasterCategoryIcon(
      icon ?? matchedMaster?.icon,
      trimmedName,
    );

    const created = await this.prisma.serviceCategory.create({
      data: {
        salonId,
        masterCategoryId: matchedMaster?.id ?? null,
        name: trimmedName,
        icon: resolvedIcon,
        sortOrder: sortOrder ?? matchedMaster?.sortOrder ?? 0,
        isCustomized: matchedMaster
          ? trimmedName.toLowerCase() !== matchedMaster.name.trim().toLowerCase() ||
            resolvedIcon !== normalizeMasterCategoryIcon(matchedMaster.icon, matchedMaster.name)
          : false,
      },
    });
    this.whatsAppService?.invalidateSalonCatalog(salonId);
    this.appointmentsService.emitSalonEvent(salonId, 'SERVICE_UPDATED', {
      action: 'CATEGORY_CREATE',
      categoryId: created.id,
    });
    return created;
  }

  async updateServiceCategory(salonId: string, categoryId: string, name?: string, icon?: string, sortOrder?: number) {
    const existing = await this.prisma.serviceCategory.findFirst({
      where: { id: categoryId, salonId },
    });
    if (!existing) throw new NotFoundException('Service category not found');

    const data: any = {};
    if (name !== undefined) {
      const trimmed = name.trim();
      if (!trimmed) throw new BadRequestException('Category name cannot be empty');
      const duplicate = await this.prisma.serviceCategory.findFirst({
        where: {
          salonId,
          id: { not: categoryId },
          name: { equals: trimmed, mode: 'insensitive' },
        },
        select: { id: true, name: true },
      });
      if (duplicate) {
        throw new ConflictException(`Category "${duplicate.name}" already exists in this salon.`);
      }
      data.name = trimmed;
    }
    if (icon !== undefined) {
      data.icon = normalizeMasterCategoryIcon(icon, data.name ?? existing.name);
    }
    if (sortOrder !== undefined) data.sortOrder = sortOrder;

    // Protect inherited master categories from being overwritten by future master updates once edited
    if (existing.masterCategoryId && (data.name !== undefined || data.icon !== undefined)) {
      data.isCustomized = true;
    }

    const updated = await this.prisma.serviceCategory.update({
      where: { id: categoryId },
      data,
    });

    if (data.name) {
      await this.prisma.service.updateMany({
        where: { categoryId, salonId },
        data: { category: data.name },
      });
    }

    this.whatsAppService?.invalidateSalonCatalog(salonId);
    this.appointmentsService.emitSalonEvent(salonId, 'SERVICE_UPDATED', {
      action: 'CATEGORY_UPDATE',
      categoryId: updated.id,
    });
    return updated;
  }

  async deleteServiceCategory(salonId: string, categoryId: string) {
    const existing = await this.prisma.serviceCategory.findFirst({
      where: { id: categoryId, salonId },
    });
    if (!existing) throw new NotFoundException('Service category not found');

    // Record deleted inherited master category ID so future syncs respect the owner's removal
    let deleted: any;
    if (
      existing.masterCategoryId &&
      typeof this.prisma.$transaction === 'function' &&
      this.prisma.salon?.findUnique
    ) {
      deleted = await this.prisma.$transaction(async (tx) => {
        const salon = await tx.salon.findUnique({
          where: { id: salonId },
          select: { hiddenMasterCategoryIds: true },
        });
        const hidden = salon?.hiddenMasterCategoryIds || [];
        if (!hidden.includes(existing.masterCategoryId!)) {
          await tx.salon.update({
            where: { id: salonId },
            data: {
              hiddenMasterCategoryIds: [...hidden, existing.masterCategoryId!],
            },
          });
        }
        return tx.serviceCategory.delete({
          where: { id: categoryId },
        });
      });
    } else {
      // onDelete: SetNull on Prisma will unbind services safely
      deleted = await this.prisma.serviceCategory.delete({
        where: { id: categoryId },
      });
    }
    this.whatsAppService?.invalidateSalonCatalog(salonId);
    this.appointmentsService.emitSalonEvent(salonId, 'SERVICE_UPDATED', {
      action: 'CATEGORY_DELETE',
      categoryId,
    });
    return deleted;
  }

  async getServiceById(salonId: string, serviceId: string) {
    const service = await this.prisma.service.findFirst({
      where: { id: serviceId, salonId },
      include: {
        serviceCategory: true,
        stylists: {
          include: {
            stylist: true,
          },
        },
        _count: {
          select: { stylists: true },
        },
      },
    });

    if (!service) {
      throw new NotFoundException('Service not found.');
    }

    return service;
  }

  async createService(salonId: string, dto: CreateServiceDto) {
    if (!dto.name || dto.name.trim().length === 0) {
      throw new BadRequestException('Service name cannot be empty or blank.');
    }
    const trimmedServiceName = dto.name.trim();
    const duplicateService = await this.prisma.service.findFirst({
      where: {
        salonId,
        name: { equals: trimmedServiceName, mode: 'insensitive' },
      },
      select: { id: true, name: true },
    });
    if (
      duplicateService &&
      (duplicateService.name || '').trim().toLowerCase() ===
        trimmedServiceName.toLowerCase()
    ) {
      throw new ConflictException(
        `A service named "${duplicateService.name}" already exists in your menu.`,
      );
    }
    if (dto.price !== undefined && (dto.price < 1 || !Number.isFinite(dto.price))) {
      throw new BadRequestException('Service price must be at least ₹1. Free or ₹0 services are not allowed.');
    }
    if (dto.price !== undefined && dto.price > 500000) {
      throw new BadRequestException('Service price cannot exceed ₹5,00,000.');
    }
    if (dto.durationMinutes !== undefined && (dto.durationMinutes < 30 || dto.durationMinutes % 15 !== 0)) {
      throw new BadRequestException('Service duration must be at least 30 minutes and a multiple of 15.');
    }

    // Determine target stylists to link
    let targetStylistIds: string[] = [];

    if (dto.stylistIds !== undefined) {
      if (dto.stylistIds.length > 0) {
        const matchingStylists = await this.prisma.stylist.findMany({
          where: {
            id: { in: dto.stylistIds },
            salonId,
            status: StylistStatus.ACTIVE,
          },
          select: { id: true },
        });

        if (matchingStylists.length !== dto.stylistIds.length) {
          throw new BadRequestException(
            'One or more selected stylists do not exist, are inactive, or do not belong to this salon.',
          );
        }
        targetStylistIds = matchingStylists.map((s) => s.id);
      }
    } else {
      const activeStylists = await this.prisma.stylist.findMany({
        where: { salonId, status: StylistStatus.ACTIVE },
        select: { id: true },
      });
      targetStylistIds = activeStylists.map((s) => s.id);
    }

    // Validate or auto-resolve categoryId / category name strictly
    let resolvedCategoryId: string | null = null;
    let finalCategoryName = dto.category?.trim();

    if (dto.categoryId) {
      const cat = await this.prisma.serviceCategory.findFirst({
        where: { id: dto.categoryId, salonId },
      });
      if (!cat) throw new BadRequestException('Selected Service Category does not exist in this salon.');
      resolvedCategoryId = cat.id;
      finalCategoryName = cat.name;
    } else if (finalCategoryName) {
      let cat = await this.prisma.serviceCategory.findFirst({
        where: { salonId, name: { equals: finalCategoryName, mode: 'insensitive' } },
      });
      if (!cat) {
        const matchedMaster = await this.resolveMatchingMasterCategory(finalCategoryName);
        if (matchedMaster) {
          await this.unhideMasterCategoryIfPresent(salonId, matchedMaster.id);
        }
        const resolvedIcon = normalizeMasterCategoryIcon(
          dto.categoryIcon ?? matchedMaster?.icon,
          finalCategoryName,
        );
        cat = await this.prisma.serviceCategory.create({
          data: {
            salonId,
            masterCategoryId: matchedMaster?.id ?? null,
            name: matchedMaster?.name ?? finalCategoryName,
            icon: resolvedIcon,
            sortOrder: matchedMaster?.sortOrder ?? 0,
            isCustomized: Boolean(
              matchedMaster &&
                dto.categoryIcon &&
                resolvedIcon !== normalizeMasterCategoryIcon(matchedMaster.icon, matchedMaster.name),
            ),
          },
        });
      }
      resolvedCategoryId = cat.id;
      finalCategoryName = cat.name;
    } else {
      throw new BadRequestException('Service Category is required. Please select or specify a category.');
    }

    const service = await this.prisma.$transaction(async (tx) => {
      const created = await tx.service.create({
        data: {
          salonId,
          name: dto.name.trim(),
          description: dto.description?.trim(),
          price: dto.price,
          durationMinutes: dto.durationMinutes,
          category: finalCategoryName,
          categoryId: resolvedCategoryId,
          targetGender: dto.targetGender || 'UNISEX',
          status: ServiceStatus.ACTIVE,
        },
      });

      if (targetStylistIds.length > 0) {
        await tx.stylistService.createMany({
          data: targetStylistIds.map((stylistId) => ({
            salonId,
            stylistId,
            serviceId: created.id,
          })),
          skipDuplicates: true,
        });
      }

      return tx.service.findUnique({
        where: { id: created.id },
        include: {
          serviceCategory: true,
          stylists: {
            include: { stylist: true },
          },
          _count: {
            select: { stylists: true },
          },
        },
      });
    });

    const salonStatus = await this.syncSalonActiveStatus(salonId);
    this.appointmentsService.emitSalonEvent(salonId, 'SERVICE_UPDATED', {
      serviceId: service!.id,
      action: 'CREATE',
      salonStatus,
    });
    return {
      ...service,
      salonStatus,
    };
  }

  /**
   * High-performance batched bulk creation of services.
   * - Pre-fetches active stylists once (1 query)
   * - Resolves/creates categories in batch with an in-memory map (1-2 queries)
   * - Performs atomic bulk insert in a single transaction (1 transaction)
   * - Emits a single consolidated BULK_IMPORT real-time event
   */
  async bulkCreateServices(salonId: string, items: BulkImportItemDto[]) {
    if (!items || !Array.isArray(items) || items.length === 0) {
      throw new BadRequestException('No services provided for bulk import.');
    }

    // Step 1: Pre-fetch active salon stylists once
    const activeStylists = await this.prisma.stylist.findMany({
      where: { salonId, status: StylistStatus.ACTIVE },
      select: { id: true },
    });
    const stylistIds = activeStylists.map((s) => s.id);

    // Step 2: Deduplicate unique category names and resolve/create in batch
    const uniqueCategoryNames = Array.from(
      new Set(
        items
          .map((item) => (item.category?.trim() || 'General'))
          .filter((cat) => cat.length > 0),
      ),
    );

    // Fetch existing categories matching any of these names
    const existingCats = await this.prisma.serviceCategory.findMany({
      where: {
        salonId,
        name: { in: uniqueCategoryNames, mode: 'insensitive' },
      },
    });

    const categoryMap = new Map<string, { id: string; name: string }>();
    for (const cat of existingCats) {
      categoryMap.set(cat.name.toUpperCase(), { id: cat.id, name: cat.name });
    }

    // Identify categories that need to be created
    for (const catName of uniqueCategoryNames) {
      if (!categoryMap.has(catName.toUpperCase())) {
        const createdCat = await this.prisma.serviceCategory.create({
          data: {
            salonId,
            name: catName,
            icon: 'scissors',
            sortOrder: 0,
          },
        });
        categoryMap.set(catName.toUpperCase(), { id: createdCat.id, name: createdCat.name });
      }
    }

    // Step 3: Atomic database transaction to insert all services & assignments
    const importedServices = await this.prisma.$transaction(async (tx) => {
      const createdList = [];

      for (const item of items) {
        const catKey = (item.category?.trim() || 'General').toUpperCase();
        const resolvedCategory = categoryMap.get(catKey);

        const validDuration = Math.max(30, Math.round((item.durationMinutes || 30) / 15) * 15);
        const validPrice = Math.max(1, Math.min(500000, Number(item.price) || 1));

        const createdService = await tx.service.create({
          data: {
            salonId,
            name: item.name.trim(),
            description: item.description?.trim(),
            price: validPrice,
            durationMinutes: validDuration,
            category: resolvedCategory ? resolvedCategory.name : 'General',
            categoryId: resolvedCategory ? resolvedCategory.id : null,
            targetGender: item.targetGender || 'UNISEX',
            status: ServiceStatus.ACTIVE,
          },
        });

        createdList.push(createdService);
      }

      // Step 3b: Bulk create stylist assignments in a single query
      if (stylistIds.length > 0 && createdList.length > 0) {
        const allAssignments = createdList.flatMap((svc) =>
          stylistIds.map((stId) => ({
            salonId,
            stylistId: stId,
            serviceId: svc.id,
          })),
        );

        await tx.stylistService.createMany({
          data: allAssignments,
          skipDuplicates: true,
        });
      }

      return createdList;
    });

    // Step 4: Synchronously sync salon active status so store activation is atomic
    const salonStatus = await this.syncSalonActiveStatus(salonId);

    // Step 5: Emit a SINGLE consolidated real-time event
    this.appointmentsService.emitSalonEvent(salonId, 'SERVICE_UPDATED', {
      action: 'BULK_IMPORT',
      count: importedServices.length,
      categoryCount: uniqueCategoryNames.length,
      salonStatus,
    });

    return {
      importedCount: importedServices.length,
      services: importedServices,
      salonStatus,
    };
  }

  async updateService(salonId: string, serviceId: string, dto: UpdateServiceDto) {
    await this.getServiceById(salonId, serviceId);

    if (dto.name !== undefined) {
      const trimmedName = dto.name.trim();
      if (trimmedName.length === 0) {
        throw new BadRequestException('Service name cannot be empty or blank.');
      }
      const duplicateService = await this.prisma.service.findFirst({
        where: {
          salonId,
          id: { not: serviceId },
          name: { equals: trimmedName, mode: 'insensitive' },
        },
        select: { id: true, name: true },
      });
      if (
        duplicateService &&
        duplicateService.id !== serviceId &&
        (duplicateService.name || '').trim().toLowerCase() ===
          trimmedName.toLowerCase()
      ) {
        throw new ConflictException(
          `Another service named "${duplicateService.name}" already exists in your menu.`,
        );
      }
      dto.name = trimmedName;
    }
    const cleanDescription =
      dto.description !== undefined ? dto.description.trim() || null : undefined;
    if (dto.description !== undefined) {
      dto.description = cleanDescription ?? '';
    }
    if (dto.category !== undefined) {
      dto.category = dto.category?.trim();
    }
    if (dto.price !== undefined && (dto.price < 1 || !Number.isFinite(dto.price))) {
      throw new BadRequestException('Service price must be at least ₹1. Free or ₹0 services are not allowed.');
    }
    if (dto.price !== undefined && dto.price > 500000) {
      throw new BadRequestException('Service price cannot exceed ₹5,00,000.');
    }
    if (dto.durationMinutes !== undefined && (dto.durationMinutes < 30 || dto.durationMinutes % 15 !== 0)) {
      throw new BadRequestException('Service duration must be at least 30 minutes and a multiple of 15.');
    }

    let resolvedCategoryId: string | undefined = dto.categoryId;
    let finalCategoryName = dto.category?.trim();

    if (dto.categoryId) {
      const cat = await this.prisma.serviceCategory.findFirst({
        where: { id: dto.categoryId, salonId },
      });
      if (!cat) throw new BadRequestException('Selected Service Category does not exist in this salon.');
      resolvedCategoryId = cat.id;
      finalCategoryName = cat.name;
    } else if (finalCategoryName) {
      let cat = await this.prisma.serviceCategory.findFirst({
        where: { salonId, name: { equals: finalCategoryName, mode: 'insensitive' } },
      });
      if (!cat) {
        const matchedMaster = await this.resolveMatchingMasterCategory(finalCategoryName);
        if (matchedMaster) {
          await this.unhideMasterCategoryIfPresent(salonId, matchedMaster.id);
        }
        const resolvedIcon = normalizeMasterCategoryIcon(
          dto.categoryIcon ?? matchedMaster?.icon,
          finalCategoryName,
        );
        cat = await this.prisma.serviceCategory.create({
          data: {
            salonId,
            masterCategoryId: matchedMaster?.id ?? null,
            name: matchedMaster?.name ?? finalCategoryName,
            icon: resolvedIcon,
            sortOrder: matchedMaster?.sortOrder ?? 0,
            isCustomized: Boolean(
              matchedMaster &&
                dto.categoryIcon &&
                resolvedIcon !== normalizeMasterCategoryIcon(matchedMaster.icon, matchedMaster.name),
            ),
          },
        });
      }
      resolvedCategoryId = cat.id;
      finalCategoryName = cat.name;
    }

    const { stylistIds, categoryIcon: _categoryIcon, ...serviceData } = dto;

    // Validate stylistIds if provided
    if (stylistIds !== undefined && stylistIds.length > 0) {
      const matchingStylists = await this.prisma.stylist.findMany({
        where: {
          id: { in: stylistIds },
          salonId,
          status: StylistStatus.ACTIVE,
        },
        select: { id: true },
      });

      if (matchingStylists.length !== stylistIds.length) {
        throw new BadRequestException(
          'One or more selected stylists do not exist, are inactive, or do not belong to this salon.',
        );
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.service.update({
        where: { id: serviceId },
        data: {
          ...serviceData,
          ...(cleanDescription !== undefined ? { description: cleanDescription } : {}),
          ...(finalCategoryName !== undefined ? { category: finalCategoryName } : {}),
          ...(resolvedCategoryId !== undefined ? { categoryId: resolvedCategoryId } : {}),
        },
      });

      // If stylistIds was provided, update stylist_services mapping
      if (stylistIds !== undefined) {
        await tx.stylistService.deleteMany({
          where: { salonId, serviceId },
        });

        if (stylistIds.length > 0) {
          await tx.stylistService.createMany({
            data: stylistIds.map((stylistId) => ({
              salonId,
              stylistId,
              serviceId,
            })),
            skipDuplicates: true,
          });
        }
      }

      return tx.service.findUnique({
        where: { id: serviceId },
        include: {
          serviceCategory: true,
          stylists: {
            include: { stylist: true },
          },
          _count: {
            select: { stylists: true },
          },
        },
      });
    });

    const salonStatus = await this.syncSalonActiveStatus(salonId);
    this.appointmentsService.emitSalonEvent(salonId, 'SERVICE_UPDATED', {
      serviceId,
      action: 'UPDATE',
      salonStatus,
    });
    return {
      ...updated,
      salonStatus,
    };
  }

  async toggleServiceStatus(salonId: string, serviceId: string) {
    const service = await this.getServiceById(salonId, serviceId);
    const newStatus = service.status === ServiceStatus.ACTIVE ? ServiceStatus.INACTIVE : ServiceStatus.ACTIVE;

    const updated = await this.prisma.service.update({
      where: { id: serviceId },
      data: { status: newStatus },
      include: {
        stylists: {
          include: { stylist: true },
        },
        _count: {
          select: { stylists: true },
        },
      },
    });

    const salonStatus = await this.syncSalonActiveStatus(salonId);
    this.appointmentsService.emitSalonEvent(salonId, 'SERVICE_UPDATED', {
      serviceId,
      action: 'TOGGLE',
      salonStatus,
    });
    return {
      ...updated,
      salonStatus,
    };
  }

  async deleteService(salonId: string, serviceId: string) {
    await this.getServiceById(salonId, serviceId);

    // Guard: Prevent deletion if there are ACTIVE / UPCOMING / IN-PROGRESS appointments (including add-ons)
    const activeAppointmentsCount = await this.prisma.appointment.count({
      where: {
        salonId,
        OR: [
          { serviceId },
          { services: { some: { serviceId } } },
        ],
        status: {
          in: [
            AppointmentStatus.PENDING_ACCEPTANCE,
            AppointmentStatus.BOOKED,
            AppointmentStatus.CONFIRMED,
            AppointmentStatus.ON_THE_WAY,
            AppointmentStatus.CHECKED_IN,
            AppointmentStatus.SEATED_IN_CHAIR,
            AppointmentStatus.PENDING_RESCHEDULE,
          ],
        },
      },
    });

    if (activeAppointmentsCount > 0) {
      throw new BadRequestException(
        `Cannot delete service: There are ${activeAppointmentsCount} active appointment(s) currently booked or in service. Please complete or cancel these active appointments before deleting the service.`,
      );
    }

    const result = await this.prisma.$transaction(async (tx) => {
      // 1. Reset active conversations referencing this deleted service
      await tx.conversation.updateMany({
        where: { salonId, selectedServiceId: serviceId },
        data: {
          state: ConversationState.START,
          selectedServiceId: null,
          selectedStaffId: null,
          selectedDate: null,
          selectedStartTime: null,
          selectedCategoryId: null,
          tempBookingGender: null,
          pendingAddonServiceId: null,
        },
      });

      // 2. Disassociate cancelled/historical appointment service references (preserving immutable snapshots)
      await tx.appointment.updateMany({
        where: { salonId, serviceId },
        data: { serviceId: null },
      });

      await tx.appointmentService.updateMany({
        where: { salonId, serviceId },
        data: { serviceId: null },
      });

      // 3. Delete the service record (Prisma cascades stylist_services)
      const deleted = await tx.service.delete({
        where: { id: serviceId },
      });

      // 4. Sync salon active status (never auto-reactivate Super-Admin DEACTIVATED salons)
      const currentSalon =
        typeof tx.salon?.findUnique === 'function'
          ? await tx.salon.findUnique({
              where: { id: salonId },
              select: { status: true },
            })
          : null;
      let nextSalonStatus: SalonStatus | undefined = currentSalon?.status;
      if (!currentSalon || currentSalon.status !== SalonStatus.DEACTIVATED) {
        const activeStylistCount = await tx.stylist.count({
          where: { salonId, status: StylistStatus.ACTIVE },
        });
        const activeServiceCount = await tx.service.count({
          where: { salonId, status: ServiceStatus.ACTIVE },
        });
        const meetsRequirements = activeStylistCount >= 1 && activeServiceCount >= 1;
        nextSalonStatus = meetsRequirements ? SalonStatus.ACTIVE : SalonStatus.INACTIVE;
        await tx.salon.update({
          where: { id: salonId },
          data: { status: nextSalonStatus },
        });
      }

      return { deleted, salonStatus: nextSalonStatus };
    });

    this.whatsAppService?.invalidateSalonCatalog(salonId);
    this.appointmentsService.emitSalonEvent(salonId, 'SERVICE_UPDATED', {
      serviceId,
      action: 'DELETE',
      salonStatus: result.salonStatus,
    });
    return {
      ...result.deleted,
      salonStatus: result.salonStatus,
    };
  }
}

