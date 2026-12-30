<?php

namespace App\Notifications;

use App\Models\Setting;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** The one-time code a customer signs in with. */
class AccountCode extends Notification
{
    public function __construct(public string $code) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject("{$this->code} is your LegiTech.io sign-in code")
            ->replyTo(Setting::enquiryEmail())
            ->line('Enter this code on the sign-in page to see your orders:')
            ->line("**{$this->code}**")
            ->line('It works for 10 minutes, in the browser where you asked for it. Never share it: our team will not ask you for it.')
            ->line('If you did not ask for this email, you can ignore it.');
    }
}
