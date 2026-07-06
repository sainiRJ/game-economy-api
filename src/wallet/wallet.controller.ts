import { Controller, Post, Get, Body, Param, Headers, BadRequestException, HttpCode } from '@nestjs/common';
import { WalletService } from './wallet.service';
import { CreditDto, PurchaseDto, ClaimRewardDto } from '../dto/economy.dto';

@Controller('v1')
export class WalletController {
  constructor(private readonly walletService: WalletService) {}

  @Post('wallets/:playerId/credit')
  @HttpCode(200)
  async creditWallet(
    @Param('playerId') playerId: string,
    @Body() body: CreditDto,
    @Headers('idempotency-key') idempotencyKey: string,
  ) {
    if (!idempotencyKey) throw new BadRequestException('Idempotency-Key header is missing');
    return this.walletService.processCredit(playerId, body, idempotencyKey);
  }

  @Post('wallets/:playerId/purchase')
  @HttpCode(200)
  async purchaseItem(
    @Param('playerId') playerId: string,
    @Body() body: PurchaseDto,
    @Headers('idempotency-key') idempotencyKey: string,
  ) {
    if (!idempotencyKey) throw new BadRequestException('Idempotency-Key header is missing');
    return this.walletService.processPurchase(playerId, body, idempotencyKey);
  }

  @Post('rewards/:rewardId/claim')
  @HttpCode(200)
  async claimReward(
    @Param('rewardId') rewardId: string,
    @Body() body: ClaimRewardDto,
    @Headers('idempotency-key') idempotencyKey: string,
  ) {
    if (!idempotencyKey) throw new BadRequestException('Idempotency-Key header is missing');
    return this.walletService.processRewardClaim(rewardId, body.playerId, idempotencyKey);
  }

  @Get('wallets/:playerId')
  async getWallet(@Param('playerId') playerId: string) {
    return this.walletService.getWalletState(playerId);
  }
}