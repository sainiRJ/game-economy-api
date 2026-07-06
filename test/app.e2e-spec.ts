import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from './../src/app.module';
import { PrismaService } from '../src/prisma.service';

describe('Economy Service E2E Tests', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
      }),
    );
    await app.init();

    prisma = app.get<PrismaService>(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await prisma.claimedReward.deleteMany();
    await prisma.inventoryItem.deleteMany();
    await prisma.idempotencyRecord.deleteMany();
    await prisma.wallet.deleteMany();
  });

  it('1. Concurrency (Race Condition): Should prevent double-spending', async () => {
    const playerId = 'player_race_1';

    await request(app.getHttpServer())
      .post(`/v1/wallets/${playerId}/credit`)
      .set('idempotency-key', 'credit-key-1')
      .send({ amount: 100, reason: 'INITIAL_FUNDING' })
      .expect(200);

    const purchaseRequests = Array.from({ length: 5 }).map((_, index) =>
      request(app.getHttpServer())
        .post(`/v1/wallets/${playerId}/purchase`)
        .set('idempotency-key', `purchase-key-${index}`)
        .send({ itemId: 'magic_sword', price: 100 })
    );

    const responses = await Promise.all(purchaseRequests);

    const successful = responses.filter((r) => r.status === 200);
    const failed = responses.filter((r) => r.status === 422);

    expect(successful.length).toBe(1);
    expect(failed.length).toBe(4);

    const walletState = await request(app.getHttpServer()).get(`/v1/wallets/${playerId}`);
    expect(walletState.body.balance).toBe(0);
    expect(walletState.body.inventory.length).toBe(1);
  });

  it('2. Idempotency (Duplicate Requests): Should process exactly once', async () => {
    const playerId = 'player_duplicate_1';
    const idempotencyKey = 'duplicate-test-key-123';

    const duplicateRequests = Array.from({ length: 3 }).map(() =>
      request(app.getHttpServer())
        .post(`/v1/wallets/${playerId}/credit`)
        .set('idempotency-key', idempotencyKey)
        .send({ amount: 50, reason: 'REWARD' })
    );

    const responses = await Promise.all(duplicateRequests);

    responses.forEach((res) => {
      expect(res.status).toBe(200);
      expect(res.body.data.balance).toBe(50);
    });

    const walletState = await request(app.getHttpServer()).get(`/v1/wallets/${playerId}`);
    expect(walletState.body.balance).toBe(50);
  });
});