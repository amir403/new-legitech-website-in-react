<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;

/**
 * Key/value site settings edited in Admin → Settings. FIELDS is the single list of what exists:
 * its rules validate the admin form, and only `public` fields are sent to the website.
 */
#[Fillable(['key', 'value'])]
class Setting extends Model
{
    protected $primaryKey = 'key';

    public $incrementing = false;

    protected $keyType = 'string';

    public const FIELDS = [
        'company_name' => ['label' => 'Company name', 'group' => 'General', 'public' => true, 'rules' => ['nullable', 'string', 'max:120']],
        'footer_tagline' => ['label' => 'Footer tagline', 'group' => 'General', 'public' => true, 'rules' => ['nullable', 'string', 'max:160']],
        'availability' => ['label' => 'Availability note', 'group' => 'General', 'public' => true, 'rules' => ['nullable', 'string', 'max:120']],
        'enquiry_email' => ['label' => 'Send enquiries and orders to', 'group' => 'Notifications', 'public' => false, 'rules' => ['nullable', 'email', 'max:254']],
        'contact_email' => ['label' => 'Public email address', 'group' => 'Contact', 'public' => true, 'rules' => ['nullable', 'email', 'max:254']],
        'phone' => ['label' => 'Phone number', 'group' => 'Contact', 'public' => true, 'rules' => ['nullable', 'string', 'max:40', 'regex:/^[0-9 +()-]+$/']],
        'whatsapp' => ['label' => 'WhatsApp number (with country code)', 'group' => 'Contact', 'public' => true, 'rules' => ['nullable', 'string', 'max:20', 'regex:/^\+?[0-9 ]{7,20}$/']],
        'address' => ['label' => 'Address', 'group' => 'Contact', 'public' => true, 'rules' => ['nullable', 'string', 'max:300']],
        'linkedin_url' => ['label' => 'LinkedIn', 'group' => 'Social', 'public' => true, 'rules' => ['nullable', 'url:https', 'max:300']],
        'instagram_url' => ['label' => 'Instagram', 'group' => 'Social', 'public' => true, 'rules' => ['nullable', 'url:https', 'max:300']],
        'x_url' => ['label' => 'X (Twitter)', 'group' => 'Social', 'public' => true, 'rules' => ['nullable', 'url:https', 'max:300']],
        'facebook_url' => ['label' => 'Facebook', 'group' => 'Social', 'public' => true, 'rules' => ['nullable', 'url:https', 'max:300']],
    ];

    /** @return array<string, string|null> every field, empty ones as null */
    public static function values(): array
    {
        $stored = Cache::rememberForever('settings', fn () => static::pluck('value', 'key')->all());

        return array_map(fn ($key) => $stored[$key] ?? null, array_combine(array_keys(self::FIELDS), array_keys(self::FIELDS)));
    }

    public static function publicValues(): array
    {
        return array_filter(self::values(), fn ($value, $key) => self::FIELDS[$key]['public'], ARRAY_FILTER_USE_BOTH);
    }

    /** Where enquiry and order emails go: the admin setting, else MAIL_ENQUIRIES_TO. */
    public static function enquiryEmail(): string
    {
        return self::values()['enquiry_email'] ?: config('mail.enquiries_to');
    }

    public static function store(array $values): void
    {
        foreach ($values as $key => $value) {
            static::updateOrCreate(['key' => $key], ['value' => $value === '' ? null : $value]);
        }
        Cache::forget('settings');
    }
}
