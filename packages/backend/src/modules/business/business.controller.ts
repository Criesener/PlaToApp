import { Controller, Get, Post, Patch, Delete, Param, Body, UseGuards } from '@nestjs/common';
import { BusinessService } from './business.service';
import { CreateBusinessDto } from './dto/create-business.dto';
import { UpdateBusinessDto } from './dto/update-business.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@Controller('businesses')
@UseGuards(JwtAuthGuard, RolesGuard)
export class BusinessController {
  constructor(private businessService: BusinessService) {}

  @Get()
  findAll(@CurrentUser() user: any) {
    if (user.isSuperAdmin) {
      return this.businessService.findAll();
    }
    return this.businessService.findByUser(user.id);
  }

  @Get(':businessId')
  @Roles(
    { role: 'SUPER_ADMIN' },
    { role: 'BUSINESS_ADMIN', context: 'business', paramKey: 'businessId' },
  )
  findOne(@Param('businessId') businessId: string) {
    return this.businessService.findOne(businessId);
  }

  @Post()
  @Roles({ role: 'SUPER_ADMIN' })
  create(@Body() dto: CreateBusinessDto) {
    return this.businessService.create(dto);
  }

  @Patch(':businessId')
  @Roles(
    { role: 'SUPER_ADMIN' },
    { role: 'BUSINESS_ADMIN', context: 'business', paramKey: 'businessId' },
  )
  update(@Param('businessId') businessId: string, @Body() dto: UpdateBusinessDto) {
    return this.businessService.update(businessId, dto);
  }

  @Delete(':businessId')
  @Roles({ role: 'SUPER_ADMIN' })
  remove(@Param('businessId') businessId: string) {
    return this.businessService.remove(businessId);
  }

  @Get(':businessId/admins')
  @Roles(
    { role: 'SUPER_ADMIN' },
    { role: 'BUSINESS_ADMIN', context: 'business', paramKey: 'businessId' },
  )
  getAdmins(@Param('businessId') businessId: string) {
    return this.businessService.getAdmins(businessId);
  }

  @Post(':businessId/admins/:userId')
  @Roles({ role: 'SUPER_ADMIN' })
  assignAdmin(
    @Param('businessId') businessId: string,
    @Param('userId') userId: string,
  ) {
    return this.businessService.assignAdmin(businessId, userId);
  }

  @Delete(':businessId/admins/:userId')
  @Roles({ role: 'SUPER_ADMIN' })
  removeAdmin(
    @Param('businessId') businessId: string,
    @Param('userId') userId: string,
  ) {
    return this.businessService.removeAdmin(businessId, userId);
  }
}
