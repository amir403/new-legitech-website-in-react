<?php

namespace App\Notifications;

use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Sent when an admin adds a user by invite: a link (valid for 3 days) to set their own password. */
class AdminInvited extends Notification
{
    public function __construct(public string $token, public string $invitedBy) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $url = config('app.site_url').'/reset-password?'.http_build_query(['token' => $this->token, 'email' => $notifiable->email, 'invite' => 1]);

        return (new MailMessage)
            ->subject('You have been invited to the LegiTech.io admin')
            ->greeting("Hello {$notifiable->name},")
            ->line("{$this->invitedBy} has given you access to the LegiTech.io admin.")
            ->action('Set your password', $url)
            ->line('This link works for 3 days. If you were not expecting this, you can ignore this email.');
    }
}
