<?php

use App\Models\User;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Validator;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('admin:create {email} {name}', function (string $email, string $name) {
    $password = $this->secret('Password (min 12 characters)');
    $validator = Validator::make(['email' => $email, 'password' => $password], [
        'email' => ['required', 'email', 'unique:users,email'],
        'password' => ['required', 'string', 'min:12'],
    ]);
    if ($validator->fails()) {
        $this->error($validator->errors()->first());

        return 1;
    }
    User::create(['name' => $name, 'email' => $email, 'password' => $password, 'role_id' => 0]);
    $this->info("Admin {$email} created. Sign in at /login.");
})->purpose('Create an admin login for the React admin panel');

Artisan::command('admin:reset-2fa {email}', function (string $email) {
    $user = User::where('email', $email)->first();
    if (! $user) {
        $this->error("No admin with the email {$email}.");

        return 1;
    }
    $user->forceFill(['two_factor_secret' => null, 'two_factor_confirmed_at' => null])->save();
    $this->info("Two-factor sign-in is now off for {$email}. They can turn it on again under Profile.");
})->purpose('Turn off two-factor sign-in for an admin who has lost their phone');
