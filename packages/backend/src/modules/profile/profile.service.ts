import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ChangePasswordDto } from './dto/change-password.dto';

const USER_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  avatarUrl: true,
  isActive: true,
  isSuperAdmin: true,
  createdAt: true,
  updatedAt: true,
};

@Injectable()
export class ProfileService {
  constructor(private prisma: PrismaService) {}

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        ...USER_SELECT,
        businessRoles: {
          select: {
            id: true,
            role: true,
            business: { select: { id: true, name: true } },
          },
        },
        locationRoles: {
          select: {
            id: true,
            role: true,
            location: { select: { id: true, name: true } },
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Merge explicit location roles with employee-linked locations
    const locationRoles = user.locationRoles.map((r) => ({
      id: r.id,
      locationId: r.location.id,
      locationName: r.location.name,
      role: r.role,
    }));

    // Also include locations where user is linked as employee
    const employeeAssignments = await this.prisma.employeeLocationAssignment.findMany({
      where: { employee: { userId } },
      include: { location: { select: { id: true, name: true } } },
    });

    for (const ea of employeeAssignments) {
      if (!locationRoles.some((lr) => lr.locationId === ea.location.id && lr.role === 'EMPLOYEE')) {
        locationRoles.push({
          id: ea.id,
          locationId: ea.location.id,
          locationName: ea.location.name,
          role: 'EMPLOYEE',
        });
      }
    }

    return {
      ...user,
      businessRoles: user.businessRoles.map((r) => ({
        id: r.id,
        businessId: r.business.id,
        businessName: r.business.name,
        role: r.role,
      })),
      locationRoles,
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    await this.ensureUserExists(userId);

    return this.prisma.user.update({
      where: { id: userId },
      data: dto,
      select: USER_SELECT,
    });
  }

  async uploadAvatar(userId: string, file: Express.Multer.File) {
    await this.ensureUserExists(userId);

    // Delete old avatar file if it exists
    const current = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { avatarUrl: true },
    });
    if (current?.avatarUrl) {
      const oldPath = path.join(
        process.cwd(),
        'uploads',
        path.basename(current.avatarUrl),
      );
      if (fs.existsSync(oldPath)) {
        fs.unlinkSync(oldPath);
      }
    }

    const avatarUrl = `/uploads/${file.filename}`;

    return this.prisma.user.update({
      where: { id: userId },
      data: { avatarUrl },
      select: USER_SELECT,
    });
  }

  async deleteAvatar(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { avatarUrl: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.avatarUrl) {
      const filePath = path.join(
        process.cwd(),
        'uploads',
        path.basename(user.avatarUrl),
      );
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    return this.prisma.user.update({
      where: { id: userId },
      data: { avatarUrl: null },
      select: USER_SELECT,
    });
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const valid = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!valid) {
      throw new BadRequestException('Current password is incorrect');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 10);

    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    return { message: 'Password changed successfully' };
  }

  private async ensureUserExists(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
  }
}
