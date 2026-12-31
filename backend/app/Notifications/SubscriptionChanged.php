<?php

namespace App\Notifications;

use App\Models\Setting;
use App\Models\Subscription;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** A monthly plan started, is ending, was kept after all, ended, or its payment failed: for the team and for the customer. */
class SubscriptionChanged extends Notification
{
    public function __construct(public Subscription $subscription, public string $change, public bool $forCustomer) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $s = $this->subscription;
        $price = '£'.number_format((float) $s->amount, 2).' a month';
        $until = $s->cancel_at?->format('j F Y');
        $account = config('app.site_url').'/account';

        if (! $this->forCustomer) {
            $title = ['started' => 'New monthly plan', 'cancelling' => 'Monthly plan cancelled', 'resumed' => 'Monthly plan kept after all', 'ended' => 'Monthly plan ended', 'payment_failed' => 'Monthly payment failed'][$this->change];

            return (new MailMessage)->subject("{$title}: {$s->plan_name} ({$s->reference})")
                ->replyTo($s->customer_email, $s->customer_name)
                ->line("**Customer:** {$s->customer_name} ({$s->customer_email})")
                ->line('**Company:** '.($s->company ?: '–'))
                ->line("**Plan:** {$s->plan_name}, {$price}")
                ->lineIf($this->change === 'cancelling', "They keep the plan until {$until}. No more payments are taken.")
                ->lineIf($this->change === 'payment_failed', 'Stripe tries the card again by itself, and the customer was asked to update it.')
                ->action('Open subscriptions in admin', config('app.site_url').'/admin/subscriptions');
        }

        $mail = (new MailMessage)->replyTo(Setting::enquiryEmail())->greeting("Hello {$s->customer_name},");

        return match ($this->change) {
            'started' => $mail->subject("Your {$s->plan_name} plan has started ({$s->reference})")
                ->line("Thank you. Your **{$s->plan_name}** plan has started at {$price}. It renews every month until you cancel.")
                ->line('In your account you can see your invoices, change your card or cancel. Sign in with this email address; we send you a code, so there is no password.')
                ->action('Open my account', $account),
            'cancelling' => $mail->subject("Your {$s->plan_name} plan is cancelled ({$s->reference})")
                ->line("Your **{$s->plan_name}** plan is cancelled. It stays active until {$until} and no more payments are taken.")
                ->line('Changed your mind? You can keep the plan from your account until that date.')
                ->action('Open my account', $account),
            'resumed' => $mail->subject("Your {$s->plan_name} plan continues ({$s->reference})")
                ->line("Your **{$s->plan_name}** plan is no longer cancelled. It continues at {$price}.")
                ->action('Open my account', $account),
            'ended' => $mail->subject("Your {$s->plan_name} plan has ended ({$s->reference})")
                ->line("Your **{$s->plan_name}** plan has ended and no more payments are taken. Your invoices stay in your account.")
                ->action('Open my account', $account),
            'payment_failed' => $mail->subject("We could not take your payment for {$s->plan_name} ({$s->reference})")
                ->line("The payment of {$price} for your **{$s->plan_name}** plan did not go through.")
                ->line('Please check or change your card in your account. We will try the payment again automatically.')
                ->action('Update my card', $account),
        };
    }
}
