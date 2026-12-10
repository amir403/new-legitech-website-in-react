<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\User;
use App\Support\Totp;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Password;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Session login for the React admin, served from the same origin as the API. */
class AuthController extends Controller
{
    public function me(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json(['data' => $user ? [
            ...$user->only('id', 'name', 'email', 'role_id'),
            'permissions' => (object) ($user->role?->permissions ?? []),
            'two_factor' => $user->two_factor_confirmed_at !== null,
        ] : null]);
    }

    public function profile(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users')->ignore($user->id)],
            'current_password' => ['required', 'current_password'],
        ]);
        $user->update(['name' => $data['name'], 'email' => $data['email']]);

        return $this->me($request);
    }

    public function password(Request $request): JsonResponse
    {
        $data = $request->validate([
            'current_password' => ['required', 'current_password'],
            'password' => ['required', 'string', 'min:12', 'max:72', 'confirmed'],
        ]);

        $request->user()->forceFill(['password' => $data['password'], 'remember_token' => null])->save();
        $request->session()->regenerate(true);

        return response()->json(null, 204);
    }

    /**
     * Step 1. With two-factor on, the password alone does not sign in: the user id waits in the
     * session (for 5 minutes) until loginCode() gets a valid authenticator code.
     */
    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate(['email' => ['required', 'email'], 'password' => ['required', 'string']]);

        $user = Auth::getProvider()->retrieveByCredentials(['email' => $credentials['email']]);
        if (! $user || ! Auth::getProvider()->validateCredentials($user, $credentials)) {
            throw ValidationException::withMessages(['email' => 'These details do not match an admin account.']);
        }
        if ($user->two_factor_confirmed_at) {
            $request->session()->put('login.pending', ['id' => $user->id, 'remember' => $request->boolean('remember'), 'until' => now()->addMinutes(5)->timestamp]);

            return response()->json(['data' => null, 'two_factor' => true]);
        }

        return $this->signIn($request, $user, $request->boolean('remember'));
    }

    /** Step 2 of a two-factor login. */
    public function loginCode(Request $request): JsonResponse
    {
        $data = $request->validate(['code' => ['required', 'string', 'max:10']]);
        $pending = $request->session()->get('login.pending');
        $user = $pending && $pending['until'] >= now()->timestamp ? User::find($pending['id']) : null;
        if (! $user) {
            $request->session()->forget('login.pending');
            throw ValidationException::withMessages(['code' => 'Your sign-in has expired. Please enter your email and password again.']);
        }
        if (! $user->two_factor_secret || ! Totp::verify($user->two_factor_secret, $data['code'])) {
            throw ValidationException::withMessages(['code' => 'That code is not right. Check the time on your phone and try again.']);
        }
        $request->session()->forget('login.pending');

        return $this->signIn($request, $user, $pending['remember']);
    }

    private function signIn(Request $request, User $user, bool $remember): JsonResponse
    {
        Auth::login($user, $remember);
        $request->session()->regenerate();
        ActivityLog::record($user->id, 'signed in', 'session');

        return $this->me($request);
    }

    public function logout(Request $request): JsonResponse
    {
        if ($request->user()) {
            ActivityLog::record($request->user()->id, 'signed out', 'session');
        }
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json(null, 204);
    }

    /** Always answers the same way, so the form cannot be used to find out which emails have accounts. */
    public function forgotPassword(Request $request): JsonResponse
    {
        $request->validate(['email' => ['required', 'email']]);
        Password::sendResetLink($request->only('email'));

        return response()->json(['message' => 'If that email has an admin account, a reset link is on its way.']);
    }

    /** Sets a new password from an emailed link: a password reset, or (invite=1) a new user's invite. */
    public function resetPassword(Request $request): JsonResponse
    {
        $data = $request->validate([
            'token' => ['required', 'string'],
            'email' => ['required', 'email'],
            'password' => ['required', 'string', 'min:12', 'max:72', 'confirmed'],
            'invite' => ['sometimes', 'boolean'],
        ]);

        $status = Password::broker(! empty($data['invite']) ? 'invites' : 'users')->reset(
            ['email' => $data['email'], 'password' => $data['password'], 'password_confirmation' => $request->input('password_confirmation'), 'token' => $data['token']],
            function (User $user, string $password) {
                $user->forceFill(['password' => $password, 'remember_token' => null])->save();
                event(new PasswordReset($user));
                ActivityLog::record($user->id, 'updated', 'password reset');
            },
        );

        if ($status !== Password::PASSWORD_RESET) {
            throw ValidationException::withMessages(['email' => 'This link is invalid or has expired. Ask for a new one.']);
        }

        return response()->json(['message' => 'Your password has been set. You can sign in now.']);
    }

    /** Starts two-factor setup: a new secret the user adds to their authenticator app. Not active until confirmed. */
    public function twoFactorSetup(Request $request): JsonResponse
    {
        $request->validate(['current_password' => ['required', 'current_password']]);
        $secret = Totp::secret();
        $request->user()->forceFill(['two_factor_secret' => $secret, 'two_factor_confirmed_at' => null])->save();

        return response()->json(['data' => ['secret' => $secret, 'uri' => Totp::uri($secret, $request->user()->email)]]);
    }

    public function twoFactorConfirm(Request $request): JsonResponse
    {
        $data = $request->validate(['code' => ['required', 'string', 'max:10']]);
        $user = $request->user();
        if (! $user->two_factor_secret || ! Totp::verify($user->two_factor_secret, $data['code'])) {
            throw ValidationException::withMessages(['code' => 'That code is not right. Check the time on your phone and try again.']);
        }
        $user->forceFill(['two_factor_confirmed_at' => now()])->save();

        return $this->me($request);
    }

    public function twoFactorDisable(Request $request): JsonResponse
    {
        $request->validate(['current_password' => ['required', 'current_password']]);
        $request->user()->forceFill(['two_factor_secret' => null, 'two_factor_confirmed_at' => null])->save();

        return $this->me($request);
    }
}
