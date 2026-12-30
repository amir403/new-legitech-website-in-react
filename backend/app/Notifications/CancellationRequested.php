<?php

namespace App\Notifications;

use App\Models\Order;
use App\Models\Setting;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** A customer asked to cancel an order: tells the team, and gives the customer a dated copy of the request. */
class CancellationRequested extends Notification
{
    public function __construct(public Order $order, public bool $forCustomer) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $o = $this->order;
        $mail = (new MailMessage)->subject("Cancellation request: {$o->item_name} ({$o->reference})");
        if ($this->forCustomer) {
            return $mail->replyTo(Setting::enquiryEmail())
                ->greeting("Hello {$o->customer_name},")
                ->line("We received your request to cancel order **{$o->reference}** ({$o->item_name}) on {$o->cancel_requested_at->format('j F Y, H:i')} UTC.")
                ->line('Your reason: '.($o->cancel_reason ?: 'none given'))
                ->line('We will reply by email about your refund and what happens next.');
        }

        return $mail->replyTo($o->customer_email, $o->customer_name)
            ->line("**Customer:** {$o->customer_name} ({$o->customer_email})")
            ->line("**Amount:** £".number_format((float) $o->amount, 2))
            ->line("**Paid:** {$o->paid_at?->format('j F Y')}")
            ->line('**Stage:** '.(Order::STAGES[$o->stage] ?? $o->stage))
            ->line('**Reason:** '.($o->cancel_reason ?: 'None given'))
            ->line('Nothing has been refunded yet. Reply to the customer, and make any refund in Stripe.')
            ->action('Open orders in admin', config('app.site_url').'/admin/orders');
    }
}
