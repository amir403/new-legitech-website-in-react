<?php

namespace App\Notifications;

use App\Models\Enquiry;
use App\Models\Setting;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** The customer's copy: confirms we received their enquiry. */
class EnquiryReceived extends Notification
{
    public function __construct(public Enquiry $enquiry) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $e = $this->enquiry;

        return (new MailMessage)
            ->subject('We received your enquiry')
            // Sent from no-reply, so replies go to the team.
            ->replyTo(Setting::enquiryEmail())
            ->greeting("Thank you, {$e->name}.")
            ->line("We have received your enquiry about **{$e->service}** and will reply within one working day.")
            ->line('**Your project idea:**')
            ->line($e->idea)
            ->line('If you want to add anything, just reply to this email.');
    }
}
