<?php

namespace App\Notifications;

use App\Models\Setting;
use App\Models\Order;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Collection;

/** The customer asked for their order links again. */
class OrderLinks extends Notification
{
    /** @param Collection<int, Order> $orders */
    public function __construct(public Collection $orders) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $mail = (new MailMessage)->subject('Your LegiTech.io orders')->replyTo(Setting::enquiryEmail())->line('Here are the links to your orders:');
        foreach ($this->orders as $order) {
            $mail->line("[{$order->reference} · {$order->item_name}]({$order->trackingUrl()})");
        }

        return $mail->line('If you did not ask for this email, you can ignore it.');
    }
}
