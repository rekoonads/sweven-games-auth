import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { SubscriptionService } from './subscription.service';

/**
 * Guard to check if user has an active subscription before accessing protected resources
 * Usage: @UseGuards(SubscriptionGuard)
 */
@Injectable()
export class SubscriptionGuard implements CanActivate {
    constructor(private readonly subscriptionService: SubscriptionService) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest();

        // Extract userId from request (adjust based on your auth implementation)
        const userId = request.user?.userId || request.body?.userId || request.query?.userId;

        if (!userId) {
            throw new ForbiddenException('User ID not found in request');
        }

        // Check if user can play
        const canPlay = this.subscriptionService.canUserPlay(userId);

        if (!canPlay) {
            const subscription = this.subscriptionService.getUserActiveSubscription(userId);

            let message = 'You need an active subscription to play games.';

            if (subscription) {
                if (subscription.hoursRemaining <= 0) {
                    message = 'Your gaming hours have been exhausted. Please renew your subscription.';
                } else if (subscription.hasExpired()) {
                    message = 'Your subscription has expired. Please renew to continue playing.';
                }
            }

            throw new ForbiddenException({
                statusCode: 403,
                message,
                error: 'SUBSCRIPTION_REQUIRED',
                data: {
                    hasSubscription: !!subscription,
                    isExpired: subscription?.hasExpired() || false,
                    hoursRemaining: subscription?.hoursRemaining || 0
                }
            });
        }

        // Add subscription info to request for later use
        request.subscription = this.subscriptionService.getUserActiveSubscription(userId);

        return true;
    }
}

/**
 * Decorator to apply subscription check to specific routes
 * Usage: @RequireSubscription()
 */
export const RequireSubscription = () => {
    return (target: any, propertyKey: string, descriptor: PropertyDescriptor) => {
        // This can be enhanced to work with @UseGuards
        return descriptor;
    };
};
