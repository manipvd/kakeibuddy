import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { today } from './budget.service.js';
import { PrismaService } from '../prisma.service.js';
import { AccessService } from './access.service.js';
import { BudgetService } from './budget.service.js';

export interface RecurringSchedulerConfig {
  intervalMinutes: number;
  nodeEnv: string;
}

export const RECURRING_SCHEDULER_CONFIG = 'RECURRING_SCHEDULER_CONFIG';

/**
 * Sweeps workspaces with due recurring rules on a clock and materializes their occurrences
 * through finance-service's internal endpoint (shared service key, no user token). Disabled
 * in tests; an initial sweep runs shortly after boot.
 */
@Injectable()
export class RecurringScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RecurringScheduler.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly budget: BudgetService,
    @Inject(RECURRING_SCHEDULER_CONFIG) private readonly config: RecurringSchedulerConfig,
  ) {}

  onModuleInit() {
    if (this.config.nodeEnv === 'test') return;
    const ms = this.config.intervalMinutes * 60_000;
    this.timer = setInterval(() => void this.sweep(), ms);
    this.timer.unref?.();
    setTimeout(() => void this.sweep(), 30_000).unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async sweep() {
    if (this.running) return;
    this.running = true;
    try {
      const rules = await this.prisma.recurringRule.findMany({
        where: { isActive: true, nextRunOn: { lte: today() } },
        select: { workspaceId: true },
        distinct: ['workspaceId'],
      });
      for (const { workspaceId } of rules) {
        try {
          const { organizationId } = await this.access.workspaceOrganization(workspaceId);
          const result = await this.budget.runRecurringService(organizationId, workspaceId);
          if (result.generated > 0) {
            this.logger.log(
              `materialized ${result.generated} recurring transaction(s) for workspace ${workspaceId}`,
            );
          }
        } catch (error) {
          this.logger.warn(
            `recurring sweep failed for workspace ${workspaceId}: ${error instanceof Error ? error.message : error}`,
          );
        }
      }
    } catch (error) {
      this.logger.warn(`recurring sweep failed: ${error instanceof Error ? error.message : error}`);
    } finally {
      this.running = false;
    }
  }
}
