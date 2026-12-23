import { Controller, Get } from '@nestjs/common';

// GET /api/health -> {"ok":true}: a quick "is the API alive?" check (Railway will use it too)
@Controller('health')
export class HealthController {
  @Get()
  check() {
    return { ok: true };
  }
}