<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Validation\Rule;

#[Fillable(['name', 'email', 'company', 'service', 'budget', 'timeline', 'idea', 'status'])]
class Enquiry extends Model
{
    public const SERVICE_UNSURE = 'More than one service / not sure yet';

    public const BUDGETS = ['Not decided yet', 'Under £5,000', '£5,000–£15,000', '£15,000–£50,000', '£50,000+'];

    public const TIMELINES = ['Flexible / exploring', 'Within 1–3 months', 'Within 3–6 months', '6+ months'];

    public const STATUSES = ['new' => 'New', 'contacted' => 'Contacted', 'closed' => 'Closed'];

    public static function submissionRules(): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:254'],
            'company' => ['nullable', 'string', 'max:160'],
            'service' => ['required', Rule::in(self::serviceOptions())],
            'budget' => ['required', Rule::in(self::BUDGETS)],
            'timeline' => ['required', Rule::in(self::TIMELINES)],
            'idea' => ['required', 'string', 'min:10', 'max:5000'],
        ];
    }

    /** Service choices = published service names plus the "not sure" option, so the form and validation never drift. */
    public static function serviceOptions(): array
    {
        return [...Service::published()->pluck('name')->all(), self::SERVICE_UNSURE];
    }
}
