import { Controller } from '@nestjs/common';
import { TsRestHandler, tsRestHandler } from '@ts-rest/nest';
import { contract } from '@airtable/contract';
import { PrismaService } from '../prisma/prisma.service';

// GET /api/health, as described in the contract. The path now comes from the contract, not from @Get()
@Controller()
export class HealthController {
  constructor(private prisma: PrismaService) {}

  @TsRestHandler(contract.health.check)
  check() {
    return tsRestHandler(contract.health.check, async () => {
      const users = await this.prisma.user.count();
      return { status: 200, body: { ok: true, users } }; // must match the contract's 200 shape, or tsc fails
    });
  }
}