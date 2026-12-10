/**
 * Asset registry (SPEC §5.2, §7.2). Assets are server-created records with
 * typed detail tables; parties are linked via asset_parties with explicit
 * roles (owner/manager/agent/authorized advertiser) — never inferred from
 * the listing creator (§5.1.5).
 */
import { Injectable, Inject } from '@nestjs/common';
import { DB_HANDLE } from '../database/database.module.js';
import { and, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { SpaceCadetDb } from '@spacecadet/database';
import {
  accommodationDetails,
  assetParties,
  assets,
  equipmentDetails,
  landDetails,
  propertyDetails,
  vehicleDetails,
  type AssetType,
} from '@spacecadet/database';
import { errors } from '../common/errors.js';
import { AuditService } from '../audit/audit.service.js';
import type { Principal } from '../auth/auth.types.js';

export interface CreateAssetInput {
  type: AssetType;
  countryCode?: string;
  localityId?: string;
  parentAssetId?: string;
  partyRole?: 'owner' | 'manager' | 'agent' | 'authorized_advertiser';
  details?: Record<string, unknown>;
}

@Injectable()
export class AssetsService {
  constructor(
    @Inject(DB_HANDLE) private readonly db: SpaceCadetDb,
    private readonly audit: AuditService,
  ) {}

  async createAsset(principal: Principal, partyId: string, input: CreateAssetInput) {
    this.assertPartyAccess(principal, partyId);
    const assetId = randomUUID();
    await this.db.insert(assets).values({
      id: assetId,
      type: input.type,
      parentAssetId: input.parentAssetId ?? null,
      countryCode: (input.countryCode ?? 'TZ').toUpperCase(),
      localityId: input.localityId ?? null,
      primaryPartyId: partyId,
    });
    await this.db.insert(assetParties).values({
      id: randomUUID(),
      assetId,
      partyId,
      role: input.partyRole ?? 'owner',
    });
    if (input.details) {
      await this.insertDetails(assetId, input.type, input.details);
    }
    void this.audit.record({
      actorUserId: principal.userId,
      action: 'asset.created',
      resourceKind: 'asset',
      resourceId: assetId,
      after: { type: input.type, partyId },
    });
    return this.getAsset(assetId);
  }

  async listAssetsForParty(principal: Principal, partyId: string) {
    this.assertPartyAccess(principal, partyId);
    return this.db.select().from(assets).where(eq(assets.primaryPartyId, partyId));
  }

  async getAsset(assetId: string) {
    const rows = await this.db.select().from(assets).where(eq(assets.id, assetId));
    const asset = rows[0];
    if (!asset) throw errors.notFound('Asset');
    const details = await this.loadDetails(assetId, asset.type);
    return { ...asset, details };
  }

  async linkParty(
    principal: Principal,
    assetId: string,
    partyId: string,
    role: 'owner' | 'manager' | 'agent' | 'authorized_advertiser',
  ) {
    this.assertPartyAccess(principal, partyId);
    const asset = await this.getAsset(assetId);
    if (!asset) throw errors.notFound('Asset');
    const id = randomUUID();
    await this.db.insert(assetParties).values({ id, assetId, partyId, role });
    void this.audit.record({
      actorUserId: principal.userId,
      action: 'asset.party_linked',
      resourceKind: 'asset',
      resourceId: assetId,
      after: { partyId, role },
    });
    return { id, assetId, partyId, role };
  }

  private assertPartyAccess(principal: Principal, partyId: string): void {
    const ok = principal.memberships.some((m) => m.partyId === partyId && m.status === 'active');
    if (!ok) {
      throw errors.forbidden('You are not an active member of this party/organization');
    }
  }

  private async insertDetails(assetId: string, type: AssetType, details: Record<string, unknown>): Promise<void> {
    switch (type) {
      case 'property':
        await this.db.insert(propertyDetails).values({ assetId, ...(details as object) });
        break;
      case 'accommodation_unit':
        await this.db.insert(accommodationDetails).values({ assetId, ...(details as object) });
        break;
      case 'land_parcel':
        await this.db.insert(landDetails).values({ assetId, ...(details as object) });
        break;
      case 'vehicle':
        await this.db.insert(vehicleDetails).values({ assetId, ...(details as object) });
        break;
      case 'equipment':
        await this.db.insert(equipmentDetails).values({ assetId, ...(details as object) });
        break;
      default:
        break;
    }
  }

  private async loadDetails(assetId: string, type: AssetType): Promise<Record<string, unknown> | null> {
    const loaders: Record<string, () => Promise<unknown[]>> = {
      property: () => this.db.select().from(propertyDetails).where(eq(propertyDetails.assetId, assetId)),
      accommodation_unit: () =>
        this.db.select().from(accommodationDetails).where(eq(accommodationDetails.assetId, assetId)),
      land_parcel: () => this.db.select().from(landDetails).where(eq(landDetails.assetId, assetId)),
      vehicle: () => this.db.select().from(vehicleDetails).where(eq(vehicleDetails.assetId, assetId)),
      equipment: () => this.db.select().from(equipmentDetails).where(eq(equipmentDetails.assetId, assetId)),
    };
    const loader = loaders[type];
    if (!loader) return null;
    const rows = await loader();
    return (rows[0] as Record<string, unknown> | undefined) ?? null;
  }
}

