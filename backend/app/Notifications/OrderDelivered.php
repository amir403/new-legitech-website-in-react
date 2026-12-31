<?php

namespace App\Notifications;

use App\Models\Order;
use App\Models\Setting;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** The finished files: attached when the customer chose email (and they fit), otherwise a link to the order page. */
class OrderDelivered extends Notification
{
    /** Mail servers often refuse messages much over 20 MB, so bigger sets go by link only. */
    public const MAX_ATTACH_BYTES = 20 * 1024 * 1024;

    public function __construct(public Order $order) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function attaches(): bool
    {
        $files = $this->order->files->where('kind', 'delivery');

        return $this->order->delivery_method === 'email' && $files->sum('size') <= self::MAX_ATTACH_BYTES;
    }

    public function toMail(object $notifiable): MailMessage
    {
        $o = $this->order;
        $mail = (new MailMessage)
            ->subject("Your files are ready ({$o->reference})")
            ->replyTo(Setting::enquiryEmail())
            ->greeting("Hello {$o->customer_name},")
            ->line("Your finished files for {$o->item_name} are ready.");

        if ($this->attaches()) {
            $mail->line('They are attached to this email. You can also view and download them on your order page.');
            foreach ($o->files->where('kind', 'delivery') as $file) {
                $mail->attachFromStorageDisk('local', $file->path, $file->original_name);
            }
        } else {
            $mail->line($o->delivery_method === 'email'
                ? 'The files are too large to attach, so they are waiting for you on your order page.'
                : 'View and download them on your order page.');
        }

        foreach ($o->files->where('kind', 'delivery')->whereNotNull('note') as $file) {
            $mail->line("{$file->original_name}: {$file->note}");
        }

        return $mail->action('View your files', $o->trackingUrl())
            ->line('Need a change? Reply to this email.')
            ->line('Keep this email: anyone with the link can see your order.');
    }
}
