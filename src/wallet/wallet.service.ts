import { Injectable, UnprocessableEntityException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { CreditDto, PurchaseDto } from '../dto/economy.dto';

@Injectable()
export class WalletService {
  constructor(private readonly prisma: PrismaService) {}

  async processCredit(playerId: string, body: CreditDto, idempotencyKey: string) {
    const existingReq = await this.prisma.idempotencyRecord.findUnique({ where: { key: idempotencyKey } });
    if (existingReq && existingReq.status === 'COMPLETED') return existingReq.responseBody;

    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.wallet.upsert({
          where: { playerId },
          update: {},
          create: { playerId, balance: 0 },
        });

        const lockedWallets = await tx.$queryRaw<any[]>`SELECT balance FROM wallets WHERE playerId = ${playerId} FOR UPDATE`;
        const newBalance = lockedWallets[0].balance + body.amount;

        await tx.$executeRaw`UPDATE wallets SET balance = ${newBalance}, updatedAt = NOW() WHERE playerId = ${playerId}`;

        const responsePayload = { success: true, data: { balance: newBalance } };

        await tx.idempotencyRecord.create({
          data: { key: idempotencyKey, status: 'COMPLETED', responseBody: responsePayload as any },
        });

        return responsePayload;
      });
    } catch (error: any) { // TYPE ERROR FIXED HERE
      if (error.code === 'P2002') {
        const saved = await this.prisma.idempotencyRecord.findUnique({ where: { key: idempotencyKey } });
        if (saved) return saved.responseBody;
      }
      throw error;
    }
  }

  async processPurchase(playerId: string, body: PurchaseDto, idempotencyKey: string) {
    const existingReq = await this.prisma.idempotencyRecord.findUnique({ where: { key: idempotencyKey } });
    if (existingReq && existingReq.status === 'COMPLETED') return existingReq.responseBody;

    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.wallet.upsert({
          where: { playerId },
          update: {},
          create: { playerId, balance: 0 },
        });

        const lockedWallets = await tx.$queryRaw<any[]>`SELECT balance FROM wallets WHERE playerId = ${playerId} FOR UPDATE`;
        const currentBalance = lockedWallets[0].balance;

        if (currentBalance < body.price) {
          throw new UnprocessableEntityException({
            success: false,
            error: 'INSUFFICIENT_FUNDS',
            message: 'Player does not have enough balance to complete this purchase.',
          });
        }

        const newBalance = currentBalance - body.price;

        await tx.$executeRaw`UPDATE wallets SET balance = ${newBalance}, updatedAt = NOW() WHERE playerId = ${playerId}`;
        await tx.inventoryItem.create({ data: { playerId, itemId: body.itemId } });

        const responsePayload = { success: true, data: { balance: newBalance, itemId: body.itemId } };

        await tx.idempotencyRecord.create({
          data: { key: idempotencyKey, status: 'COMPLETED', responseBody: responsePayload as any },
        });

        return responsePayload;
      });
    } catch (error: any) { // TYPE ERROR FIXED HERE
      if (error.code === 'P2002') {
        const saved = await this.prisma.idempotencyRecord.findUnique({ where: { key: idempotencyKey } });
        if (saved) return saved.responseBody;
      }
      throw error;
    }
  }

  async processRewardClaim(rewardId: string, playerId: string, idempotencyKey: string) {
    const existingReq = await this.prisma.idempotencyRecord.findUnique({ where: { key: idempotencyKey } });
    if (existingReq && existingReq.status === 'COMPLETED') return existingReq.responseBody;

    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.claimedReward.create({ data: { playerId, rewardId } });

        const responsePayload = { success: true, data: { rewardId } };

        await tx.idempotencyRecord.create({
          data: { key: idempotencyKey, status: 'COMPLETED', responseBody: responsePayload as any },
        });

        return responsePayload;
      });
    } catch (error: any) { // TYPE ERROR FIXED HERE
      if (error.code === 'P2002') {
        const saved = await this.prisma.idempotencyRecord.findUnique({ where: { key: idempotencyKey } });
        if (saved) return saved.responseBody;

        throw new ConflictException({
          success: false,
          error: 'ALREADY_CLAIMED',
          message: 'This reward has already been claimed by the player.',
        });
      }
      throw error;
    }
  }

  async getWalletState(playerId: string) {
    const wallet = await this.prisma.wallet.findUnique({ where: { playerId }, include: { inventory: true } });
    const claimed = await this.prisma.claimedReward.findMany({ where: { playerId } });

    return {
      balance: wallet ? wallet.balance : 0,
      inventory: wallet ? wallet.inventory.map((item) => item.itemId) : [],
      claimedRewards: claimed.map((reward) => reward.rewardId),
    };
  }
}