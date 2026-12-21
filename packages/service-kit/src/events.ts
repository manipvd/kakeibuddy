import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import {
  EVENTS_EXCHANGE,
  type DomainEvent,
  type EventPayloads,
  type EventType,
} from '@kbuddy/types';
import {
  connect,
  type ChannelModel,
  type ConfirmChannel,
  type RecoveringChannelModel,
} from 'amqplib';

export const EVENT_PUBLISHER_OPTIONS = Symbol('EVENT_PUBLISHER_OPTIONS');

export interface EventPublisherOptions {
  /** AMQP connection URL. When omitted, events are logged and not delivered. */
  url?: string;
  source: string;
}

/**
 * Publishes domain events to the shared topic exchange using publisher confirms.
 *
 * Delivery is best-effort: a broker outage never fails the calling request. Undelivered events
 * are logged in full at error level so they can be replayed.
 */
@Injectable()
export class EventPublisher implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('EventPublisher');
  private connection?: RecoveringChannelModel;
  private channel?: ConfirmChannel;

  constructor(@Inject(EVENT_PUBLISHER_OPTIONS) private readonly options: EventPublisherOptions) {}

  async onModuleInit() {
    if (!this.options.url) {
      this.logger.warn('No RabbitMQ URL configured; domain events will not be delivered');
      return;
    }
    this.connection = await connect(this.options.url, {
      recovery: {
        waitForConnect: false,
        setup: async (model: ChannelModel) => {
          const channel = await model.createConfirmChannel();
          channel.on('error', (err: Error) => this.logger.error({ err }, 'RabbitMQ channel error'));
          channel.on('close', () => {
            if (this.channel === channel) this.channel = undefined;
          });
          await channel.assertExchange(EVENTS_EXCHANGE, 'topic', { durable: true });
          this.channel = channel;
          this.logger.log('Connected to RabbitMQ');
        },
      },
    });
    this.connection.on('disconnect', (err) => {
      this.channel = undefined;
      this.logger.warn({ err }, 'Disconnected from RabbitMQ');
    });
    this.connection.on('connect-failed', (err) =>
      this.logger.warn({ err }, 'Could not connect to RabbitMQ; retrying'),
    );
    this.connection.on('error', (err) => this.logger.error({ err }, 'RabbitMQ connection error'));
  }

  async onModuleDestroy() {
    await this.connection?.close().catch(() => undefined);
  }

  async publish<T extends EventType>(
    type: T,
    payload: EventPayloads[T],
    correlationId?: string,
  ): Promise<boolean> {
    const event: DomainEvent<T> = {
      id: crypto.randomUUID(),
      type,
      source: this.options.source,
      occurredAt: new Date().toISOString(),
      ...(correlationId && { correlationId }),
      payload,
    };
    const channel = this.channel;
    if (!channel) {
      if (this.options.url)
        this.logger.error({ event }, `Event ${type} not delivered: broker unavailable`);
      return false;
    }
    try {
      await new Promise<void>((resolve, reject) => {
        channel.publish(
          EVENTS_EXCHANGE,
          type,
          Buffer.from(JSON.stringify(event)),
          {
            persistent: true,
            contentType: 'application/json',
            messageId: event.id,
            type,
            timestamp: Math.floor(Date.now() / 1000),
            correlationId,
          },
          (err) => (err ? reject(err) : resolve()),
        );
      });
      return true;
    } catch (err) {
      this.logger.error({ err, event }, `Event ${type} not delivered: publish failed`);
      return false;
    }
  }
}
