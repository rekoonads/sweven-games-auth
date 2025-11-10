import { Module } from '@nestjs/common';
import { SubscriptionController } from './subscription.controller';
import { SubscriptionService } from './subscription.service';
import { CashfreeService } from './cashfree.service';
import { SubscriptionScheduler } from './subscription.scheduler';

@Module({
    controllers: [SubscriptionController],
    providers: [SubscriptionService, CashfreeService, SubscriptionScheduler],
    exports: [SubscriptionService, CashfreeService, SubscriptionScheduler]
})
export class SubscriptionModule {}
