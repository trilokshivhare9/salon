import { BadRequestException, Injectable, NotFoundException, Inject, forwardRef, Optional } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { WhatsAppService } from '../../channels/whatsapp/whatsapp.service';
import { sanitizeGoogleReviewUrl } from '../../../common/utils/location.utility';
import { UpdatePersonalProfileDto } from './dto/update-personal-profile.dto';
import { PersonalProfileResponse } from './dto/personal-profile-response.dto';

@Injectable()
export class PersonalProfileService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => WhatsAppService))
    @Optional()
    private readonly whatsAppService?: WhatsAppService,
  ) {}

  private async buildProfileResponse(admin: any, salon: any): Promise<PersonalProfileResponse> {
    const waInfo = this.whatsAppService
      ? await this.whatsAppService.buildSalonWhatsAppBookingUrl(salon)
      : {
          mode: salon?.whatsappAccount?.mode || 'SHARED',
          displayPhoneNumber: salon?.whatsappAccount?.displayPhoneNumber || null,
          whatsappBookingUrl: null,
        };

    return {
      owner: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        phone: admin.phone,
        role: admin.role,
        status: admin.status,
        createdAt: admin.createdAt,
      },
      salon: {
        id: salon.id,
        name: salon.name,
        slug: salon.slug,
        salonCode: salon.salonCode || null,
        whatsappMode: waInfo.mode,
        whatsappBookingUrl: waInfo.whatsappBookingUrl,
        whatsappDisplayPhoneNumber: waInfo.displayPhoneNumber,
        phone: salon.phone,
        email: salon.email,
        address: salon.address,
        city: salon.city,
        state: salon.state,
        country: salon.country,
        latitude: salon.latitude,
        longitude: salon.longitude,
        googleMapsUrl: salon.googleMapsUrl,
        googleReviewUrl: salon.googleReviewUrl || null,
        locationType: salon.locationType,
        status: salon.status,
        createdAt: salon.createdAt,
        updatedAt: salon.updatedAt,
      },
    };
  }

  /**
   * Retrieves unified personal profile information (Salon details + Owner credentials)
   */
  async getPersonalProfile(salonId: string, adminId: string): Promise<PersonalProfileResponse> {
    const [salon, admin] = await Promise.all([
      this.prisma.salon.findUnique({
        where: { id: salonId },
        include: { whatsappAccount: true },
      }),
      this.prisma.admin.findUnique({
        where: { id: adminId },
      }),
    ]);

    if (!salon) {
      throw new NotFoundException('Salon not found.');
    }

    if (!admin) {
      throw new NotFoundException('Admin user not found.');
    }

    return this.buildProfileResponse(admin, salon);
  }

  /**
   * Updates unified personal profile (Salon details & Owner credentials in an atomic transaction)
   */
  async updatePersonalProfile(
    salonId: string,
    adminId: string,
    dto: UpdatePersonalProfileDto,
  ): Promise<PersonalProfileResponse> {
    // 1. Resolve owner properties
    const ownerName = dto.owner?.name !== undefined ? dto.owner.name : dto.ownerName;
    const ownerEmail = dto.owner?.email !== undefined ? dto.owner.email : dto.ownerEmail;

    // 2. Resolve salon properties
    const salonName = dto.salon?.name !== undefined ? dto.salon.name : dto.salonName;
    const city = dto.salon?.city !== undefined ? dto.salon.city : dto.city;
    const state = dto.salon?.state !== undefined ? dto.salon.state : dto.state;
    const rawAddress = dto.salon?.address !== undefined ? dto.salon.address : dto.address;
    const pincode = dto.salon?.pincode !== undefined ? dto.salon.pincode : dto.pincode;
    let address = rawAddress;
    if (address && pincode && pincode.trim() && !address.includes(pincode.trim())) {
      address = `${address.trim()} - ${pincode.trim()}`;
    }
    const latitude = dto.salon?.latitude !== undefined ? dto.salon.latitude : dto.latitude;
    const longitude = dto.salon?.longitude !== undefined ? dto.salon.longitude : dto.longitude;
    const googleMapsUrl = dto.salon?.googleMapsUrl !== undefined ? dto.salon.googleMapsUrl : dto.googleMapsUrl;
    const googleReviewUrl = dto.salon?.googleReviewUrl !== undefined ? dto.salon.googleReviewUrl : dto.googleReviewUrl;
    const locationType = dto.salon?.locationType !== undefined ? dto.salon.locationType : dto.locationType;

    // 3. Immutable Verified Login Email Guard
    const existingAdmin = await this.prisma.admin.findUnique({
      where: { id: adminId },
      select: { id: true, email: true },
    });
    if (!existingAdmin) {
      throw new NotFoundException('Admin user not found.');
    }

    if (
      ownerEmail !== undefined &&
      ownerEmail.trim() &&
      ownerEmail.trim().toLowerCase() !== existingAdmin.email.toLowerCase()
    ) {
      throw new BadRequestException(
        'Verified login email is locked and cannot be changed from store settings.',
      );
    }

    // 4. Atomic transaction update (verified login email preserved)
    const [updatedAdmin, updatedSalon] = await this.prisma.$transaction(async (tx) => {
      const adminUpdateData: any = {};
      if (ownerName !== undefined && ownerName.trim()) {
        adminUpdateData.name = ownerName.trim();
      }

      const adminUpdate = Object.keys(adminUpdateData).length > 0
        ? await tx.admin.update({
          where: { id: adminId },
          data: adminUpdateData,
        })
        : await tx.admin.findUnique({ where: { id: adminId } });

      const salonUpdateData: any = {};
      if (salonName !== undefined && salonName.trim()) {
        salonUpdateData.name = salonName.trim();
      }
      if (city !== undefined) salonUpdateData.city = city.trim();
      if (state !== undefined) salonUpdateData.state = state.trim();
      if (address !== undefined) salonUpdateData.address = address.trim();
      if (typeof latitude === 'number' && !isNaN(latitude)) {
        salonUpdateData.latitude = latitude;
      }
      if (typeof longitude === 'number' && !isNaN(longitude)) {
        salonUpdateData.longitude = longitude;
      }
      if (googleMapsUrl !== undefined) {
        const cleanMap = googleMapsUrl.trim();
        if (cleanMap && !/^https?:\/\//i.test(cleanMap)) {
          throw new BadRequestException('Google Maps link must start with http:// or https://.');
        }
        salonUpdateData.googleMapsUrl = cleanMap || null;
      }
      if (googleReviewUrl !== undefined) {
        salonUpdateData.googleReviewUrl = sanitizeGoogleReviewUrl(googleReviewUrl);
      }
      if (locationType !== undefined) salonUpdateData.locationType = locationType.trim();

      const salonUpdate = Object.keys(salonUpdateData).length > 0
        ? await tx.salon.update({
          where: { id: salonId },
          data: salonUpdateData,
          include: { whatsappAccount: true },
        })
        : await tx.salon.findUnique({
          where: { id: salonId },
          include: { whatsappAccount: true },
        });

      return [adminUpdate, salonUpdate];
    });

    if (!updatedSalon) {
      throw new NotFoundException('Salon not found.');
    }
    if (!updatedAdmin) {
      throw new NotFoundException('Admin user not found.');
    }

    if (typeof (this.whatsAppService as any)?.invalidateSalonCatalog === 'function') {
      this.whatsAppService.invalidateSalonCatalog(salonId);
    }

    return this.buildProfileResponse(updatedAdmin, updatedSalon);
  }
}
