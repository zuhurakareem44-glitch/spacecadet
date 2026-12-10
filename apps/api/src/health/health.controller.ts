import { Controller, Get } from '@nestjs/common';
import { Public } from '../common/public.decorator.js';

@Controller('health')
export class HealthController {
  @Get()
  @Public()
  check() {
    return {
      status: 'ok',
      service: 'spacecadet-api',
      version: '0.1.0',
      timestamp: new Date().toISOString(),
    };
  }
}
