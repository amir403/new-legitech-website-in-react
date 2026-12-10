<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

class RequireModule
{
    public function handle(Request $request, Closure $next, ?string $module = null)
    {
        abort_unless($request->user()?->hasModule($module ?? $request->route('type'), ! $request->isMethodSafe()), 403);

        return $next($request);
    }
}
