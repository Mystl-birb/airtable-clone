import { Controller, Get } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

// GET /api/health -> {"ok":true,"users":0}: the API is up AND can reach the database
@Controller('health')
export class HealthController {
  constructor(private prisma: PrismaService) {} // Nest passes the shared client in (dependency injection)

  @Get()
  async check() {
    const users = await this.prisma.user.count(); // a real query: fails if the database is unreachable
    return { ok: true, users };
  }
}