<?php

namespace App\Http\Middleware;

use App\Models\ActivityLog;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Records every successful change (POST/PUT/PATCH/DELETE) made through the admin API. */
class LogAdminActivity
{
    private const ACTIONS = ['POST' => 'created', 'PUT' => 'updated', 'PATCH' => 'updated', 'DELETE' => 'deleted'];

    private const SECRET = ['password', 'password_confirmation', 'current_password', 'code', 'token'];

    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        if (! $request->isMethodSafe() && $response->getStatusCode() < 400 && $request->user()) {
            // "api/admin/pricing/packages/4/price" → area "pricing/packages/price", subject "#4".
            $parts = array_slice(explode('/', $request->path()), 2);
            $ids = array_values(array_filter($parts, 'ctype_digit'));
            $area = implode('/', array_diff($parts, $ids)) ?: 'admin';
            $fields = array_values(array_diff(array_keys($request->except(self::SECRET)), ['_token']));
            if (array_intersect(self::SECRET, array_keys($request->all()))) {
                $fields[] = 'password';
            }
            ActivityLog::record($request->user()->id, self::ACTIONS[$request->method()] ?? strtolower($request->method()), $area, $ids ? '#'.implode('/#', $ids) : null, $fields);
        }

        return $response;
    }
}
