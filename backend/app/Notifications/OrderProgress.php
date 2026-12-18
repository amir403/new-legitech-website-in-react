<?php

namespace App\Notifications;

use App\Models\Setting;
use App\Models\Order;
use App\Models\OrderUpdate;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Tells the customer their project moved on, or that there is news. */
class OrderProgress extends Notification
{
    public function __construct(public Order $order, public OrderUpdate $update) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $o = $this->order;
        $stage = $this->update->stage ? Order::STAGES[$this->update->stage] : null;
        $mail = (new MailMessage)
            ->subject(($stage ? "Your project is now at: {$stage}" : 'An update on your project')." ({$o->reference})")
            ->replyTo(Setting::enquiryEmail())
            ->greeting("Hello {$o->customer_name},");

        if ($stage) {
            $mail->line("Your order {$o->reference} has moved to **{$stage}**.");
        }
        if ($this->update->body) {
            $mail->line($this->update->body);
        }
        if ($o->due_date) {
            $mail->line('Expected delivery: **'.$o->due_date->format('j F Y').'**.');
        }

        return $mail->action('View your order', $o->trackingUrl())->line('Reply to this email if you have any questions.');
    }
}
