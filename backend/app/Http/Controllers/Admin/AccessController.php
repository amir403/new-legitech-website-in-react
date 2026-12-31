<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\Role;
use App\Models\User;
use App\Notifications\AdminInvited;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class AccessController extends Controller
{
    public const MODULES = [
        'users' => 'Users', 'roles' => 'Roles & Rights', 'enquiries' => 'Enquiries',
        'orders' => 'Orders', 'subscriptions' => 'Subscriptions', 'services' => 'Services', 'insights' => 'Insights',
        'work-concepts' => 'Work concepts', 'industries' => 'Industries', 'team' => 'Team',
        'pricing-packages' => 'Packages', 'pricing-addons' => 'Add-ons', 'pricing-bundles' => 'Bundles',
        'pricing-categories' => 'Pricing categories', 'pricing-plans' => 'Monthly plans', 'shop-products' => 'Shop products', 'shop-discounts' => 'Discount codes',
        'settings' => 'Site settings', 'activity' => 'Activity log', 'media' => 'Media library',
    ];

    public function reference(string $type)
    {
        $options = match ($type) {
            'services', 'industries' => ['services' => DB::table('services')->orderBy('name')->get(['slug', 'name'])],
            'pricing-bundles' => [
                'packages' => DB::table('packages')->orderBy('name')->get(['id', 'name']),
                'addons' => DB::table('addons')->orderBy('name')->get(['id', 'name']),
            ],
            'shop-products' => ['shop_categories' => Product::CATEGORIES, 'presets' => array_map(fn ($name) => ['name' => $name, 'fields' => Product::preset($name)], array_keys(Product::BRIEF_PRESETS))],
            default => [],
        };
        if (str_starts_with($type, 'pricing-')) {
            $options['categories'] = DB::table('pricing_categories')->orderBy('sort_order')->get(['id', 'name']);
        }

        return $options;
    }

    public function users(Request $request)
    {
        return ['data' => User::with('role:id,name,permissions')->orderBy('name')->get()
            ->filter(fn (User $user) => $request->user()->canManageRole($user->role_id, $user->role))
            ->values()->map(fn (User $user) => [
                ...$user->only('id', 'name', 'email', 'role_id'), 'role_name' => $user->role?->name,
            ])];
    }

    public function saveUser(Request $request, ?User $user = null)
    {
        return DB::transaction(function () use ($request, $user) {
            Role::orderBy('id')->lockForUpdate()->get();
            $actor = User::findOrFail($request->user()->id);
            abort_unless($actor->hasModule('users', true), 403);
            $user = $user ? User::findOrFail($user->id) : null;
            abort_if($user && ($user->role_id === 0 || $actor->is($user) || ! $actor->canManageRole($user->role_id, $user->role)), 403);
            $data = $request->validate([
                'name' => ['required', 'string', 'max:255'],
                'email' => ['required', 'email', 'max:255', Rule::unique('users')->ignore($user?->id)],
                // A new user either gets a password now, or an email invite to set their own.
                'password' => [$user ? 'nullable' : 'required_unless:invite,true', 'nullable', 'string', 'min:12', 'max:72'],
                'invite' => ['sometimes', 'boolean'],
                'role_id' => ['nullable', 'integer', 'exists:roles,id'],
            ]);
            $role = isset($data['role_id']) ? Role::findOrFail($data['role_id']) : null;
            abort_unless($actor->canManageRole($role?->id, $role), 403);
            $invite = ! $user && ! empty($data['invite']) && empty($data['password']);
            if ($invite) {
                $data['password'] = Str::random(48);
            } elseif (empty($data['password'])) {
                unset($data['password']);
            }
            unset($data['invite']);
            $user ??= new User;
            $user->fill($data)->save();
            if ($invite) {
                $user->notify(new AdminInvited(Password::broker('invites')->createToken($user), $actor->name));
            }

            return ['data' => $user->only('id', 'name', 'email', 'role_id')];
        });
    }

    public function deleteUser(Request $request, User $user)
    {
        return DB::transaction(function () use ($request, $user) {
            Role::orderBy('id')->lockForUpdate()->get();
            $actor = User::findOrFail($request->user()->id);
            abort_unless($actor->hasModule('users', true), 403);
            $user = $user->fresh();
            abort_unless($user && $user->role_id !== 0 && ! $actor->is($user) && $actor->canManageRole($user->role_id, $user->role), 403);
            $user->delete();

            return response()->noContent();
        });
    }

    public function roleOptions(Request $request)
    {
        return ['data' => Role::orderBy('name')->get()
            ->filter(fn (Role $role) => $request->user()->canManageRole($role->id, $role))
            ->values()->map->only('id', 'name')];
    }

    public function roles(Request $request)
    {
        return [
            'data' => Role::orderBy('name')->get()->filter(
                fn (Role $role) => $request->user()->canManageRole($role->id, $role)
            )->values(),
            'modules' => self::MODULES,
        ];
    }

    public function saveRole(Request $request, ?Role $role = null)
    {
        return DB::transaction(function () use ($request, $role) {
            Role::orderBy('id')->lockForUpdate()->get();
            $actor = User::findOrFail($request->user()->id);
            abort_unless($actor->hasModule('roles', true), 403);
            $role = $role ? Role::findOrFail($role->id) : null;
            abort_if($role && ($actor->role_id === $role->id || ! $actor->canManageRole($role->id, $role)), 403);
            $data = $request->validate([
                'name' => ['required', 'string', 'max:255', Rule::unique('roles')->ignore($role?->id)],
                'permissions' => ['present', 'array:'.implode(',', array_keys(self::MODULES))],
                'permissions.*' => ['required', Rule::in(['view', 'manage'])],
            ]);
            $role ??= new Role;
            $role->fill($data);
            abort_unless($actor->canManageRole($role->id ?? -1, $role), 403);
            $role->save();

            return ['data' => $role];
        });
    }

    public function deleteRole(Request $request, Role $role)
    {
        return DB::transaction(function () use ($request, $role) {
            Role::orderBy('id')->lockForUpdate()->get();
            $actor = User::findOrFail($request->user()->id);
            abort_unless($actor->hasModule('roles', true), 403);
            $role = $role->fresh();
            abort_unless($role && $actor->canManageRole($role->id, $role), 403);
            abort_if(User::where('role_id', $role->id)->exists(), 409, 'Reassign users before deleting this role.');
            $role->delete();

            return response()->noContent();
        });
    }
}
