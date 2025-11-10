import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import {
    SubscriptionPlan,
    UserSubscription,
    PaymentTransaction,
    BillingHistory,
    SubscriptionStatus,
    PaymentStatus,
    DEFAULT_PLANS
} from './subscription.entity';

@Injectable()
export class SubscriptionService {
    private plans: Map<string, SubscriptionPlan>;
    private userSubscriptions: Map<string, UserSubscription>; // key: subscriptionId
    private userActiveSubscriptions: Map<number, string>; // key: userId, value: subscriptionId
    private transactions: Map<string, PaymentTransaction>;
    private billingHistory: Map<string, BillingHistory[]>; // key: userId

    constructor() {
        this.plans = new Map();
        this.userSubscriptions = new Map();
        this.userActiveSubscriptions = new Map();
        this.transactions = new Map();
        this.billingHistory = new Map();

        // Initialize default plans
        DEFAULT_PLANS.forEach(plan => {
            this.plans.set(plan.planId, plan);
        });
    }

    // ============ PLAN MANAGEMENT ============

    getAllPlans(): SubscriptionPlan[] {
        return Array.from(this.plans.values()).filter(plan => plan.isActive);
    }

    getPlanById(planId: string): SubscriptionPlan {
        const plan = this.plans.get(planId);
        if (!plan) {
            throw new NotFoundException(`Plan ${planId} not found`);
        }
        return plan;
    }

    // ============ SUBSCRIPTION MANAGEMENT ============

    /**
     * Create a new subscription (pending payment)
     */
    async createSubscription(
        userId: number,
        userName: string,
        planId: string
    ): Promise<{ subscription: UserSubscription; orderId: string }> {
        // Check if user already has an active subscription
        const existingSubId = this.userActiveSubscriptions.get(userId);
        if (existingSubId) {
            const existingSub = this.userSubscriptions.get(existingSubId);
            if (existingSub && existingSub.isActive()) {
                throw new BadRequestException('User already has an active subscription');
            }
        }

        const plan = this.getPlanById(planId);

        // Generate IDs
        const subscriptionId = `sub_${Date.now()}_${userId}`;
        const orderId = `order_${Date.now()}_${userId}`;

        // Calculate dates
        const startDate = new Date();
        const endDate = new Date(startDate);
        endDate.setDate(endDate.getDate() + plan.validity);

        // Create subscription
        const subscription = new UserSubscription({
            subscriptionId,
            userId,
            userName,
            planId,
            status: SubscriptionStatus.PENDING,
            cashfreeOrderId: orderId,
            startDate,
            endDate,
            hoursRemaining: plan.hours,
            hoursTotal: plan.hours,
            autoRenew: false,
            amountPaid: plan.price,
            currency: 'INR'
        });

        this.userSubscriptions.set(subscriptionId, subscription);

        return { subscription, orderId };
    }

    /**
     * Activate subscription after successful payment
     */
    async activateSubscription(
        subscriptionId: string,
        paymentId: string,
        cashfreeSubscriptionId?: string
    ): Promise<UserSubscription> {
        const subscription = this.userSubscriptions.get(subscriptionId);
        if (!subscription) {
            throw new NotFoundException('Subscription not found');
        }

        subscription.status = SubscriptionStatus.ACTIVE;
        subscription.paymentId = paymentId;
        subscription.cashfreeSubscriptionId = cashfreeSubscriptionId;
        subscription.updatedAt = new Date();

        // Set as user's active subscription
        this.userActiveSubscriptions.set(subscription.userId, subscriptionId);

        // Create billing record
        await this.createBillingRecord(subscription, paymentId);

        return subscription;
    }

    /**
     * Get user's active subscription
     */
    getUserActiveSubscription(userId: number): UserSubscription | null {
        const subscriptionId = this.userActiveSubscriptions.get(userId);
        if (!subscriptionId) {
            return null;
        }

        const subscription = this.userSubscriptions.get(subscriptionId);
        if (!subscription) {
            return null;
        }

        // Auto-check expiry
        if (subscription.hasExpired() && subscription.status === SubscriptionStatus.ACTIVE) {
            subscription.status = SubscriptionStatus.EXPIRED;
            subscription.updatedAt = new Date();
            this.userActiveSubscriptions.delete(userId);
        }

        return subscription.isActive() ? subscription : null;
    }

    /**
     * Get all user subscriptions (history)
     */
    getUserSubscriptions(userId: number): UserSubscription[] {
        return Array.from(this.userSubscriptions.values())
            .filter(sub => sub.userId === userId)
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    }

    /**
     * Cancel subscription
     */
    async cancelSubscription(
        userId: number,
        subscriptionId: string,
        reason?: string
    ): Promise<UserSubscription> {
        const subscription = this.userSubscriptions.get(subscriptionId);

        if (!subscription) {
            throw new NotFoundException('Subscription not found');
        }

        if (subscription.userId !== userId) {
            throw new BadRequestException('Unauthorized to cancel this subscription');
        }

        subscription.status = SubscriptionStatus.CANCELLED;
        subscription.cancelledAt = new Date();
        subscription.cancellationReason = reason;
        subscription.autoRenew = false;
        subscription.updatedAt = new Date();

        // Remove from active subscriptions
        this.userActiveSubscriptions.delete(userId);

        return subscription;
    }

    /**
     * Deduct gaming hours from subscription
     */
    async deductGameHours(userId: number, hours: number): Promise<UserSubscription> {
        const subscription = this.getUserActiveSubscription(userId);

        if (!subscription) {
            throw new NotFoundException('No active subscription found');
        }

        if (subscription.hoursRemaining < hours) {
            throw new BadRequestException('Insufficient hours remaining');
        }

        subscription.deductHours(hours);

        // If hours depleted, remove from active subscriptions
        if (subscription.hoursRemaining === 0) {
            this.userActiveSubscriptions.delete(userId);
        }

        return subscription;
    }

    /**
     * Check if user can play games
     */
    canUserPlay(userId: number): boolean {
        const subscription = this.getUserActiveSubscription(userId);
        return subscription !== null && subscription.isActive();
    }

    // ============ PAYMENT MANAGEMENT ============

    /**
     * Create payment transaction
     */
    async createPaymentTransaction(
        userId: number,
        subscriptionId: string,
        planId: string,
        cashfreeOrderId: string,
        amount: number
    ): Promise<PaymentTransaction> {
        const transactionId = `txn_${Date.now()}_${userId}`;

        const transaction = new PaymentTransaction({
            transactionId,
            userId,
            subscriptionId,
            planId,
            cashfreeOrderId,
            amount,
            currency: 'INR',
            status: PaymentStatus.PENDING
        });

        this.transactions.set(transactionId, transaction);
        return transaction;
    }

    /**
     * Update payment transaction status
     */
    async updatePaymentTransaction(
        cashfreeOrderId: string,
        status: PaymentStatus,
        cashfreePaymentId?: string,
        errorMessage?: string
    ): Promise<PaymentTransaction> {
        // Find transaction by cashfree order ID
        const transaction = Array.from(this.transactions.values())
            .find(txn => txn.cashfreeOrderId === cashfreeOrderId);

        if (!transaction) {
            throw new NotFoundException('Transaction not found');
        }

        transaction.status = status;
        transaction.cashfreePaymentId = cashfreePaymentId;
        transaction.errorMessage = errorMessage;

        if (status === PaymentStatus.SUCCESS) {
            transaction.completedAt = new Date();
        } else if (status === PaymentStatus.FAILED) {
            transaction.failedAt = new Date();
        }

        return transaction;
    }

    /**
     * Get transaction by order ID
     */
    getTransactionByOrderId(cashfreeOrderId: string): PaymentTransaction | null {
        return Array.from(this.transactions.values())
            .find(txn => txn.cashfreeOrderId === cashfreeOrderId) || null;
    }

    // ============ BILLING MANAGEMENT ============

    /**
     * Create billing record
     */
    private async createBillingRecord(
        subscription: UserSubscription,
        transactionId: string
    ): Promise<BillingHistory> {
        const plan = this.getPlanById(subscription.planId);
        const billingId = `bill_${Date.now()}_${subscription.userId}`;
        const invoiceNumber = `INV-${Date.now()}`;

        const billing = new BillingHistory({
            billingId,
            userId: subscription.userId,
            subscriptionId: subscription.subscriptionId,
            transactionId,
            invoiceNumber,
            amount: subscription.amountPaid,
            currency: subscription.currency,
            billingDate: new Date(),
            description: `${plan.name} - Subscription`,
            status: 'Paid'
        });

        // Add to billing history
        const userBillings = this.billingHistory.get(subscription.userId.toString()) || [];
        userBillings.push(billing);
        this.billingHistory.set(subscription.userId.toString(), userBillings);

        return billing;
    }

    /**
     * Get user billing history
     */
    getUserBillingHistory(userId: number): BillingHistory[] {
        return this.billingHistory.get(userId.toString()) || [];
    }

    // ============ SUBSCRIPTION CHECKS & CLEANUP ============

    /**
     * Check and expire old subscriptions (run periodically)
     */
    async checkAndExpireSubscriptions(): Promise<void> {
        const now = new Date();

        for (const [subId, subscription] of this.userSubscriptions.entries()) {
            if (subscription.status === SubscriptionStatus.ACTIVE) {
                if (subscription.hasExpired()) {
                    subscription.status = SubscriptionStatus.EXPIRED;
                    subscription.updatedAt = now;
                    this.userActiveSubscriptions.delete(subscription.userId);
                }
            }
        }
    }

    /**
     * Get subscription statistics
     */
    getSubscriptionStats() {
        const allSubs = Array.from(this.userSubscriptions.values());

        return {
            total: allSubs.length,
            active: allSubs.filter(s => s.status === SubscriptionStatus.ACTIVE).length,
            expired: allSubs.filter(s => s.status === SubscriptionStatus.EXPIRED).length,
            cancelled: allSubs.filter(s => s.status === SubscriptionStatus.CANCELLED).length,
            pending: allSubs.filter(s => s.status === SubscriptionStatus.PENDING).length
        };
    }
}
