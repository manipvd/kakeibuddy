import 'reflect-metadata';
import { PrismaPg } from '@prisma/adapter-pg';
import { bootstrapService } from '@kbuddy/service-kit';
import { AppModule } from './app.module.js';
import { readEnv } from './env.js';

const env = readEnv();

await bootstrapService(
  AppModule.forRoot({
    env,
    databaseAdapter: new PrismaPg({ connectionString: env.DATABASE_URL }),
  }),
  {
    name: 'KakeiBuddy Organization Service',
    description: 'Organizations, workspaces, memberships and invitations',
    port: env.PORT,
    docs: env.NODE_ENV !== 'production',
  },
);
