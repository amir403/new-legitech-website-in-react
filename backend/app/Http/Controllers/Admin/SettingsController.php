<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Setting;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SettingsController extends Controller
{
    public function show(): JsonResponse
    {
        $fields = collect(Setting::FIELDS)->map(fn ($field, $key) => ['key' => $key, ...collect($field)->only('label', 'group', 'public')->all()])->values();

        return response()->json(['data' => ['values' => Setting::values(), 'fields' => $fields]]);
    }

    public function update(Request $request): JsonResponse
    {
        Setting::store($request->validate(array_map(fn ($field) => $field['rules'], Setting::FIELDS)));

        return $this->show();
    }
}
