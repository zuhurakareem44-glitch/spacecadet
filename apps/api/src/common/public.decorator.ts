import { SetMetadata } from '@nestjs/common';
import { PUBLIC_ROUTE } from '../auth/auth.guard.js';

/** Marks a route as publicly accessible (visitor browsing, MKT-001). */
export const Public = () => SetMetadata(PUBLIC_ROUTE, true);
