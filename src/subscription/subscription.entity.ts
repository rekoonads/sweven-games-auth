// Subscription Plan Entity
export class SubscriptionPlan {
    planId: string;
    name: string;
    price: number;
    hours: number;
    validity: number; // in days
    timeWindow?: string;
    description: string;
    features: string[];
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;

    constructor(data: Partial<SubscriptionPlan>) {
        Object.assign(this, data);
        this.createdAt = this.createdAt || new Date();
        this.updatedAt = new Date();
    }
}

// User Subscription Entity
export class UserSubscription {
    subscriptionId: string;
    userId: number;
    userName: string;
    planId: string;
    status: SubscriptionStatus;

    // Payment details
    cashfreeOrderId?: string;
    cashfreeSubscriptionId?: string;
    paymentId?: string;

    // Subscription lifecycle
    startDate: Date;
    endDate: Date;
    hoursRemaining: number;
    hoursTotal: number;

    // Auto-renewal
    autoRenew: boolean;

    // Billing
    amountPaid: number;
    currency: string;

    // Metadata
    createdAt: Date;
    updatedAt: Date;
    cancelledAt?: Date;
    cancellationReason?: string;

    constructor(data: Partial<UserSubscription>) {
        Object.assign(this, data);
        this.createdAt = this.createdAt || new Date();
        this.updatedAt = new Date();
        this.currency = this.currency || 'INR';
        this.autoRenew = this.autoRenew ?? false;
    }

    // Check if subscription is active
    isActive(): boolean {
        const now = new Date();
        return (
            this.status === SubscriptionStatus.ACTIVE &&
            this.endDate > now &&
            this.hoursRemaining > 0
        );
    }

    // Check if subscription has expired
    hasExpired(): boolean {
        const now = new Date();
        return this.endDate <= now || this.hoursRemaining <= 0;
    }

    // Deduct usage hours
    deductHours(hours: number): void {
        this.hoursRemaining = Math.max(0, this.hoursRemaining - hours);
        this.updatedAt = new Date();

        if (this.hoursRemaining === 0) {
            this.status = SubscriptionStatus.EXPIRED;
        }
    }
}

// Payment Transaction Entity
export class PaymentTransaction {
    transactionId: string;
    userId: number;
    subscriptionId: string;
    planId: string;

    // Cashfree details
    cashfreeOrderId: string;
    cashfreePaymentId?: string;

    // Transaction details
    amount: number;
    currency: string;
    status: PaymentStatus;
    paymentMethod?: string;

    // Timestamps
    createdAt: Date;
    completedAt?: Date;
    failedAt?: Date;

    // Metadata
    metadata?: any;
    errorMessage?: string;

    constructor(data: Partial<PaymentTransaction>) {
        Object.assign(this, data);
        this.createdAt = this.createdAt || new Date();
        this.currency = this.currency || 'INR';
    }
}

// Billing History Entity
export class BillingHistory {
    billingId: string;
    userId: number;
    subscriptionId: string;
    transactionId: string;

    // Invoice details
    invoiceNumber: string;
    amount: number;
    currency: string;

    // Billing info
    billingDate: Date;
    description: string;
    status: string;

    // Download
    invoiceUrl?: string;

    constructor(data: Partial<BillingHistory>) {
        Object.assign(this, data);
        this.billingDate = this.billingDate || new Date();
        this.currency = this.currency || 'INR';
    }
}

// Enums
export enum SubscriptionStatus {
    PENDING = 'pending',           // Payment initiated but not completed
    ACTIVE = 'active',             // Subscription is active
    EXPIRED = 'expired',           // Subscription has expired (time or hours)
    CANCELLED = 'cancelled',       // User cancelled
    SUSPENDED = 'suspended',       // Admin suspended
    PAYMENT_FAILED = 'payment_failed' // Payment failed
}

export enum PaymentStatus {
    PENDING = 'pending',
    PROCESSING = 'processing',
    SUCCESS = 'success',
    FAILED = 'failed',
    REFUNDED = 'refunded'
}

// Predefined Subscription Plans
export const DEFAULT_PLANS: SubscriptionPlan[] = [
    new SubscriptionPlan({
        planId: 'starter-trial',
        name: '🧭 Starter Trial',
        price: 299,
        hours: 5,
        validity: 3,
        timeWindow: '—',
        description: 'Try SWEVEN GAMES with limited hours — ideal for new users before subscribing',
        features: [
            '5 hours of gaming',
            'Valid for 3 days',
            'Play games you own from library',
            'HD streaming quality'
        ],
        isActive: true
    }),
    new SubscriptionPlan({
        planId: 'weekend-gamer',
        name: '🌙 Weekend Gamer',
        price: 799,
        hours: 20,
        validity: 7,
        timeWindow: 'Fri–Sun, 9PM–4AM',
        description: 'Designed for weekend players and night sessions',
        features: [
            '20 hours of gaming',
            'Valid for 7 days',
            'Play games you own from library',
            'Weekend access (Fri-Sun)',
            'Night sessions (9PM-4AM)',
            'Full HD streaming'
        ],
        isActive: true
    }),
    new SubscriptionPlan({
        planId: 'starter-plan',
        name: '⚡ Starter Plan',
        price: 1499,
        hours: 100,
        validity: 28,
        timeWindow: '—',
        description: 'Perfect monthly plan for consistent gamers',
        features: [
            '100 hours of gaming',
            'Valid for 28 days',
            'Play games you own from library',
            'Anytime access',
            '4K streaming quality',
            'Priority support'
        ],
        isActive: true
    }),
    new SubscriptionPlan({
        planId: 'arena-pass',
        name: '🏆 Arena Pass',
        price: 2499,
        hours: 100,
        validity: 28,
        timeWindow: '—',
        description: 'Competitive-tier plan with extended features & active player support',
        features: [
            '100 hours of gaming',
            'Valid for 28 days',
            'Play games you own from library',
            'Competitive tier features',
            'Ray tracing support',
            '4K HDR streaming',
            'Active player support',
            'Priority queue'
        ],
        isActive: true
    }),
    new SubscriptionPlan({
        planId: 'pro-plus',
        name: '💎 Pro+ Plan',
        price: 3499,
        hours: 150,
        validity: 28,
        timeWindow: '—',
        description: 'Premium plan for streamers, heavy users & top-tier performance',
        features: [
            '150 hours of gaming',
            'Valid for 28 days',
            'Play games you own from library',
            'Top-tier performance',
            'Streaming optimization',
            '4K HDR + Ray tracing',
            'VIP support',
            'Custom gaming rigs',
            'Game saves backup'
        ],
        isActive: true
    })
];
