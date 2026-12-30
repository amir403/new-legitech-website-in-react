<?php

namespace App\Notifications;

use App\Models\Setting;
use App\Models\Order;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Sent once Stripe confirms a payment: a confirmation to the customer, and the order details to the team. */
class OrderPaid extends Notification
{
    public function __construct(public Order $order, public bool $forCustomer) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $o = $this->order;
        $amount = '£'.number_format((float) $o->amount, 2);

        if ($this->forCustomer) {
            return (new MailMessage)
                ->subject("Payment received: {$o->item_name} ({$o->reference})")
                ->replyTo(Setting::enquiryEmail())
                ->greeting("Thank you, {$o->customer_name}.")
                ->line("We have received your payment of {$amount} for: {$o->item_name}.")
                ->line("Your order reference is **{$o->reference}**.")
                ->line('Your order page shows what is included, where the work is and the expected delivery date. We will also email you at each step.')
                ->action('View your order', $o->trackingUrl())
                ->line('You can see all your orders at '.config('app.site_url').'/account: sign in with this email address, no password needed.')
                ->line('Keep this email: anyone with the link can see your order.');
        }

        $mail = (new MailMessage)
            ->subject("New order paid: {$o->item_name} ({$amount})")
            ->replyTo($o->customer_email, $o->customer_name)
            ->line("**Reference:** {$o->reference}")
            ->line("**Items:** {$o->item_name}")
            ->line("**Amount:** {$amount}".($o->discount_code ? " (after {$o->discount_code}: −£".number_format((float) $o->discount_amount, 2).')' : ''))
            ->line("**Name:** {$o->customer_name}")
            ->line("**Email:** {$o->customer_email}")
            ->line('**Company:** '.($o->company ?: 'Not provided'))
            ->line('**Notes:** '.($o->notes ?: 'None'));
        if ($o->delivery_method) {
            $mail->line('**Files by:** '.($o->delivery_method === 'email' ? 'email attachment' : 'download link'));
        }
        // Shop briefs, so the team can start without opening the admin.
        foreach ($o->items as $item) {
            foreach ($item->details['answers'] ?? [] as $a) {
                $mail->line("**{$item->name}, {$a['label']}:** ".($a['answer'] !== '' ? $a['answer'] : '—'));
            }
            if ($item->quantity > 1) {
                $mail->line("**{$item->name}, quantity:** {$item->quantity}");
            }
        }

        return $mail->action('Open orders in admin', config('app.site_url').'/admin/orders');
    }
}
