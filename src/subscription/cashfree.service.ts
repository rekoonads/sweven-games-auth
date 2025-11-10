import { Injectable, BadRequestException } from '@nestjs/common';
import * as crypto from 'crypto';

export interface CashfreeOrderRequest {
    orderId: string;
    orderAmount: number;
    orderCurrency: string;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    returnUrl: string;
    notifyUrl: string;
}

export interface CashfreeOrderResponse {
    orderId: string;
    orderToken: string;
    paymentSessionId: string;
}

export interface CashfreeWebhookPayload {
    orderId: string;
    orderAmount: string;
    txStatus: string;
    txMsg: string;
    txTime: string;
    referenceId: string;
    paymentMode: string;
    signature: string;
}

@Injectable()
export class CashfreeService {
    private readonly appId: string;
    private readonly secretKey: string;
    private readonly baseUrl: string;
    private readonly isProduction: boolean;

    constructor() {
        // TODO: Move these to environment variables
        this.appId = process.env.CASHFREE_APP_ID || 'YOUR_CASHFREE_APP_ID';
        this.secretKey = process.env.CASHFREE_SECRET_KEY || 'YOUR_CASHFREE_SECRET_KEY';
        this.isProduction = process.env.NODE_ENV === 'production';

        // Cashfree API endpoints
        this.baseUrl = this.isProduction
            ? 'https://api.cashfree.com/pg'  // Production
            : 'https://sandbox.cashfree.com/pg'; // Sandbox/Test
    }

    /**
     * Create a payment order with Cashfree
     */
    async createOrder(orderRequest: CashfreeOrderRequest): Promise<CashfreeOrderResponse> {
        try {
            const headers = {
                'Content-Type': 'application/json',
                'x-client-id': this.appId,
                'x-client-secret': this.secretKey,
                'x-api-version': '2023-08-01'
            };

            const orderPayload = {
                order_id: orderRequest.orderId,
                order_amount: orderRequest.orderAmount,
                order_currency: orderRequest.orderCurrency,
                customer_details: {
                    customer_id: orderRequest.customerEmail,
                    customer_name: orderRequest.customerName,
                    customer_email: orderRequest.customerEmail,
                    customer_phone: orderRequest.customerPhone
                },
                order_meta: {
                    return_url: orderRequest.returnUrl,
                    notify_url: orderRequest.notifyUrl
                }
            };

            const response = await fetch(`${this.baseUrl}/orders`, {
                method: 'POST',
                headers,
                body: JSON.stringify(orderPayload)
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new BadRequestException(
                    `Cashfree order creation failed: ${errorData.message || 'Unknown error'}`
                );
            }

            const data = await response.json();

            return {
                orderId: data.order_id,
                orderToken: data.order_token,
                paymentSessionId: data.payment_session_id
            };
        } catch (error) {
            console.error('Cashfree order creation error:', error);
            throw new BadRequestException('Failed to create payment order');
        }
    }

    /**
     * Verify payment signature from webhook
     */
    verifyWebhookSignature(payload: CashfreeWebhookPayload): boolean {
        try {
            const { signature, ...data } = payload;

            // Sort keys and create signature string
            const sortedKeys = Object.keys(data).sort();
            const signatureData = sortedKeys
                .map(key => `${key}=${data[key]}`)
                .join('&');

            // Generate HMAC SHA256 signature
            const expectedSignature = crypto
                .createHmac('sha256', this.secretKey)
                .update(signatureData)
                .digest('base64');

            return signature === expectedSignature;
        } catch (error) {
            console.error('Signature verification error:', error);
            return false;
        }
    }

    /**
     * Get order status from Cashfree
     */
    async getOrderStatus(orderId: string): Promise<any> {
        try {
            const headers = {
                'Content-Type': 'application/json',
                'x-client-id': this.appId,
                'x-client-secret': this.secretKey,
                'x-api-version': '2023-08-01'
            };

            const response = await fetch(`${this.baseUrl}/orders/${orderId}`, {
                method: 'GET',
                headers
            });

            if (!response.ok) {
                throw new BadRequestException('Failed to fetch order status');
            }

            return await response.json();
        } catch (error) {
            console.error('Get order status error:', error);
            throw error;
        }
    }

    /**
     * Get payment details
     */
    async getPaymentDetails(orderId: string): Promise<any> {
        try {
            const headers = {
                'Content-Type': 'application/json',
                'x-client-id': this.appId,
                'x-client-secret': this.secretKey,
                'x-api-version': '2023-08-01'
            };

            const response = await fetch(`${this.baseUrl}/orders/${orderId}/payments`, {
                method: 'GET',
                headers
            });

            if (!response.ok) {
                throw new BadRequestException('Failed to fetch payment details');
            }

            return await response.json();
        } catch (error) {
            console.error('Get payment details error:', error);
            throw error;
        }
    }

    /**
     * Initiate refund
     */
    async initiateRefund(orderId: string, refundAmount: number, refundId: string): Promise<any> {
        try {
            const headers = {
                'Content-Type': 'application/json',
                'x-client-id': this.appId,
                'x-client-secret': this.secretKey,
                'x-api-version': '2023-08-01'
            };

            const refundPayload = {
                refund_id: refundId,
                refund_amount: refundAmount,
                refund_note: 'Subscription cancellation refund'
            };

            const response = await fetch(`${this.baseUrl}/orders/${orderId}/refunds`, {
                method: 'POST',
                headers,
                body: JSON.stringify(refundPayload)
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new BadRequestException(
                    `Refund initiation failed: ${errorData.message || 'Unknown error'}`
                );
            }

            return await response.json();
        } catch (error) {
            console.error('Refund initiation error:', error);
            throw error;
        }
    }

    /**
     * Generate payment link for frontend
     */
    getPaymentLink(orderToken: string): string {
        const checkoutUrl = this.isProduction
            ? 'https://payments.cashfree.com/pay'
            : 'https://sandbox.cashfree.com/pay';

        return `${checkoutUrl}/${orderToken}`;
    }
}
