<?php

namespace App\Notifications;

use App\Models\Order;
use App\Models\Setting;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Tells a customer that the team has added an order for them, with the link to see it and pay. */
class OrderAdded extends Notification
{
    public function __construct(public Order $order) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $o = $this->order;
        $canPay = $o->canPay();

        return (new MailMessage)
            ->subject("Your LegiTech.io order: {$o->item_name} ({$o->reference})")
            ->replyTo(Setting::enquiryEmail())
            ->greeting("Hello {$o->customer_name},")
            ->line("We have set up your order: {$o->item_name}.")
            ->line('**Total:** £'.number_format((float) $o->amount, 2))
            ->line($canPay ? 'You can see what is included and pay securely by card on your order page.' : 'You can see what is included on your order page.')
            ->action($canPay ? 'View and pay' : 'View your order', $o->trackingUrl())
            ->line('You can see all your orders at '.config('app.site_url').'/account: sign in with this email address, no password needed.')
            ->line('Keep this email: anyone with the link can see your order. If you were not expecting it, please reply and tell us.');
    }
}
