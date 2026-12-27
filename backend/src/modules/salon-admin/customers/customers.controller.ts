import {
  Controller,
  Get,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AdminRole } from '@prisma/client';
import { CustomersService } from './customers.service';
import {
  GetCustomerDetailQueryDto,
  GetCustomersQueryDto,
  UpdateCustomerNotesDto,
  UpdateCustomerStrikesDto,
} from './dto/customers.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { CurrentSalonId } from '../../../common/decorators/tenant.decorator';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(AdminRole.SALON_OWNER, AdminRole.SUPER_ADMIN)
@Controller('customers')
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Get()
  async getCustomers(
    @CurrentSalonId() salonId: string,
    @Query() query: GetCustomersQueryDto,
  ) {
    return this.customersService.getCustomers(salonId, query);
  }

  @Get(':id')
  async getCustomerById(
    @CurrentSalonId() salonId: string,
    @Param('id') customerId: string,
    @Query() query: GetCustomerDetailQueryDto,
  ) {
    return this.customersService.getCustomerById(salonId, customerId, query);
  }

  @Patch(':id/notes')
  async updateCustomerNotes(
    @CurrentSalonId() salonId: string,
    @Param('id') customerId: string,
    @Body() body: UpdateCustomerNotesDto,
  ) {
    return this.customersService.updateCustomerNotes(
      salonId,
      customerId,
      body.notes,
    );
  }

  @Patch(':id/unblock')
  async unblockCustomer(
    @CurrentSalonId() salonId: string,
    @Param('id') customerId: string,
  ) {
    return this.customersService.unblockCustomer(salonId, customerId);
  }

  @Patch(':id/strikes')
  async updateCustomerStrikes(
    @CurrentSalonId() salonId: string,
    @Param('id') customerId: string,
    @Body() body: UpdateCustomerStrikesDto,
  ) {
    return this.customersService.updateCustomerStrikes(
      salonId,
      customerId,
      body.yearlyNoShowCount,
      body.isBookingBlocked,
    );
  }
}
