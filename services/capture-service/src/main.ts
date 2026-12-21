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
    name: 'KakeiBuddy Capture Service',
    description: 'Receipt/SMS capture pipeline producing transaction drafts',
    port: env.PORT,
    docs: env.NODE_ENV !== 'production',
  },
);
