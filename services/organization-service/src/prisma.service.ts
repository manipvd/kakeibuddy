import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from './generated/prisma/client.js';

export type PrismaAdapter = NonNullable<ConstructorParameters<typeof PrismaClient>[0]['adapter']>;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(adapter: PrismaAdapter) {
    super({ adapter });
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
