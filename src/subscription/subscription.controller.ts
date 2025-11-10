import { Controller, Get, Post, Put, Body, Param, Query, HttpCode, HttpStatus, BadRequestException, UnauthorizedException } from '@nestjs/common';
import { SubscriptionService } from './subscription.service';
import { CashfreeService, CashfreeWebhookPayload } from './cashfree.service';
import { PaymentStatus, SubscriptionStatus } from './subscription.entity';

// DTOs (Data Transfer Objects)
class CreateSubscriptionDto {
    userId: number;
    userName: string;
    userEmail: string;
    userPhone: string;
    planId: string;
}

class CancelSubscriptionDto {
    userId: number;
    subscriptionId: string;
    reason?: string;
}

class DeductHoursDto {
    userId: number;
    hours: number;
}

@Controller('subscription')
export class SubscriptionController {
    constructor(
        private readonly subscriptionService: SubscriptionService,
        private readonly cashfreeService: CashfreeService
    ) {}

    // ============ PLAN ENDPOINTS ============

    /**
     * GET /subscription/plans
     * Get all available subscription plans
     */
    @Get('plans')
    async getAllPlans() {
        const plans = this.subscriptionService.getAllPlans();
        return {
            success: true,
            data: plans
        };
    }

    /**
     * GET /subscription/plans/:planId
     * Get specific plan details
     */
    @Get('plans/:planId')
    async getPlan(@Param('planId') planId: string) {
        const plan = this.subscriptionService.getPlanById(planId);
        return {
            success: true,
            data: plan
        };
    }

    // ============ SUBSCRIPTION ENDPOINTS ============

    /**
     * POST /subscription/create
     * Create a new subscription and initiate payment
     */
    @Post('create')
    async createSubscription(@Body() dto: CreateSubscriptionDto) {
        try {
            // Create subscription (pending payment)
            const { subscription, orderId } = await this.subscriptionService.createSubscription(
                dto.userId,
                dto.userName,
                dto.planId
            );

            // Get plan details for amount
            const plan = this.subscriptionService.getPlanById(dto.planId);

            // Create payment transaction record
            await this.subscriptionService.createPaymentTransaction(
                dto.userId,
                subscription.subscriptionId,
                dto.planId,
                orderId,
                plan.price
            );

            // Create Cashfree payment order
            const baseUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
            const cashfreeOrder = await this.cashfreeService.createOrder({
                orderId,
                orderAmount: plan.price,
                orderCurrency: 'INR',
                customerName: dto.userName,
                customerEmail: dto.userEmail,
                customerPhone: dto.userPhone,
                returnUrl: `${baseUrl}/subscription/payment-return`,
                notifyUrl: `${process.env.BACKEND_URL || 'http://localhost:3001'}/subscription/webhook`
            });

            // Generate payment link
            const paymentLink = this.cashfreeService.getPaymentLink(cashfreeOrder.orderToken);

            return {
                success: true,
                data: {
                    subscription,
                    payment: {
                        orderId: cashfreeOrder.orderId,
                        orderToken: cashfreeOrder.orderToken,
                        paymentSessionId: cashfreeOrder.paymentSessionId,
                        paymentLink
                    }
                }
            };
        } catch (error) {
            throw new BadRequestException(error.message);
        }
    }

    /**
     * GET /subscription/user/:userId
     * Get user's active subscription
     */
    @Get('user/:userId')
    async getUserSubscription(@Param('userId') userId: string) {
        const subscription = this.subscriptionService.getUserActiveSubscription(parseInt(userId));

        return {
            success: true,
            data: subscription || {
                plan: 'No Active Plan',
                status: 'Inactive',
                nextBilling: '-',
                amount: '₹0',
                hoursRemaining: 0
            }
        };
    }

    /**
     * GET /subscription/user/:userId/history
     * Get user's subscription history
     */
    @Get('user/:userId/history')
    async getUserSubscriptionHistory(@Param('userId') userId: string) {
        const subscriptions = this.subscriptionService.getUserSubscriptions(parseInt(userId));

        return {
            success: true,
            data: subscriptions
        };
    }

    /**
     * GET /subscription/user/:userId/billing
     * Get user's billing history
     */
    @Get('user/:userId/billing')
    async getUserBillingHistory(@Param('userId') userId: string) {
        const billingHistory = this.subscriptionService.getUserBillingHistory(parseInt(userId));

        return {
            success: true,
            data: billingHistory
        };
    }

    /**
     * POST /subscription/cancel
     * Cancel user's subscription
     */
    @Post('cancel')
    async cancelSubscription(@Body() dto: CancelSubscriptionDto) {
        try {
            const subscription = await this.subscriptionService.cancelSubscription(
                dto.userId,
                dto.subscriptionId,
                dto.reason
            );

            return {
                success: true,
                message: 'Subscription cancelled successfully',
                data: subscription
            };
        } catch (error) {
            throw new BadRequestException(error.message);
        }
    }

    /**
     * GET /subscription/check-access/:userId
     * Check if user can play games (has active subscription)
     */
    @Get('check-access/:userId')
    async checkUserAccess(@Param('userId') userId: string) {
        const canPlay = this.subscriptionService.canUserPlay(parseInt(userId));
        const subscription = this.subscriptionService.getUserActiveSubscription(parseInt(userId));

        return {
            success: true,
            data: {
                canPlay,
                subscription: canPlay ? subscription : null,
                message: canPlay
                    ? 'Access granted'
                    : 'No active subscription. Please subscribe to play games.'
            }
        };
    }

    /**
     * POST /subscription/deduct-hours
     * Deduct gaming hours from user's subscription
     */
    @Post('deduct-hours')
    async deductHours(@Body() dto: DeductHoursDto) {
        try {
            const subscription = await this.subscriptionService.deductGameHours(
                dto.userId,
                dto.hours
            );

            return {
                success: true,
                message: `${dto.hours} hour(s) deducted successfully`,
                data: {
                    hoursRemaining: subscription.hoursRemaining,
                    hoursTotal: subscription.hoursTotal,
                    status: subscription.status
                }
            };
        } catch (error) {
            throw new BadRequestException(error.message);
        }
    }

    // ============ PAYMENT WEBHOOK ============

    /**
     * POST /subscription/webhook
     * Handle Cashfree payment webhook
     */
    @Post('webhook')
    @HttpCode(HttpStatus.OK)
    async handlePaymentWebhook(@Body() payload: CashfreeWebhookPayload) {
        try {
            console.log('Received webhook:', payload);

            // Verify signature
            const isValid = this.cashfreeService.verifyWebhookSignature(payload);
            if (!isValid) {
                console.error('Invalid webhook signature');
                throw new UnauthorizedException('Invalid signature');
            }

            const { orderId, txStatus, referenceId: paymentId, paymentMode } = payload;

            // Get transaction
            const transaction = this.subscriptionService.getTransactionByOrderId(orderId);
            if (!transaction) {
                console.error('Transaction not found for order:', orderId);
                return { success: false, message: 'Transaction not found' };
            }

            // Handle payment status
            if (txStatus === 'SUCCESS') {
                // Update transaction
                await this.subscriptionService.updatePaymentTransaction(
                    orderId,
                    PaymentStatus.SUCCESS,
                    paymentId
                );

                // Activate subscription
                await this.subscriptionService.activateSubscription(
                    transaction.subscriptionId,
                    paymentId
                );

                console.log(`Subscription ${transaction.subscriptionId} activated successfully`);
            } else if (txStatus === 'FAILED' || txStatus === 'CANCELLED') {
                // Update transaction as failed
                await this.subscriptionService.updatePaymentTransaction(
                    orderId,
                    PaymentStatus.FAILED,
                    paymentId,
                    payload.txMsg
                );

                console.log(`Payment failed for order ${orderId}: ${payload.txMsg}`);
            }

            return { success: true };
        } catch (error) {
            console.error('Webhook handling error:', error);
            return { success: false, message: error.message };
        }
    }

    /**
     * GET /subscription/payment-status/:orderId
     * Check payment status
     */
    @Get('payment-status/:orderId')
    async getPaymentStatus(@Param('orderId') orderId: string) {
        try {
            const transaction = this.subscriptionService.getTransactionByOrderId(orderId);

            if (!transaction) {
                throw new BadRequestException('Transaction not found');
            }

            // Also fetch from Cashfree for latest status
            const cashfreeStatus = await this.cashfreeService.getOrderStatus(orderId);

            return {
                success: true,
                data: {
                    transaction,
                    cashfreeStatus
                }
            };
        } catch (error) {
            throw new BadRequestException(error.message);
        }
    }

    // ============ ADMIN ENDPOINTS ============

    /**
     * GET /subscription/stats
     * Get subscription statistics (admin only)
     */
    @Get('stats')
    async getStats() {
        const stats = this.subscriptionService.getSubscriptionStats();

        return {
            success: true,
            data: stats
        };
    }

    /**
     * POST /subscription/cleanup
     * Manually trigger subscription expiry check (admin only)
     */
    @Post('cleanup')
    async cleanupExpiredSubscriptions() {
        await this.subscriptionService.checkAndExpireSubscriptions();

        return {
            success: true,
            message: 'Subscription cleanup completed'
        };
    }
}
