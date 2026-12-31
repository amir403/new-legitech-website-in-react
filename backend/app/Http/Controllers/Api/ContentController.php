<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Industry;
use App\Models\Insight;
use App\Models\Service;
use App\Models\Setting;
use App\Models\TeamMember;
use App\Models\WorkConcept;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Collection;

/** Read-only public content for the React site. Only published rows are ever returned. */
class ContentController extends Controller
{
    private const SERVICE_CARD = ['slug', 'icon', 'name', 'summary', 'sort_order'];

    private const INSIGHT_CARD = ['slug', 'category', 'read_minutes', 'title', 'intro', 'teaser_art', 'cover_image', 'published_at'];

    public function services(): JsonResponse
    {
        return $this->data(Service::published()->get(self::SERVICE_CARD)->map($this->numbered(...)));
    }

    public function service(string $slug, bool $preview = false): JsonResponse
    {
        // The admin's draft preview passes $preview, so an unpublished service shows too.
        $service = ($preview ? Service::query() : Service::published())->where('slug', $slug)->firstOrFail();
        $related = Service::published()->whereIn('slug', $service->related_slugs)->get(['slug', 'name', 'summary', 'sort_order'])->map($this->numbered(...));

        return $this->data([
            ...$this->numbered($service->makeHidden(['id', 'related_slugs', 'is_published', 'created_at', 'updated_at'])),
            'related' => $related,
        ]);
    }

    public function insights(): JsonResponse
    {
        return $this->data(Insight::published()->get(self::INSIGHT_CARD));
    }

    public function insight(string $slug, bool $preview = false): JsonResponse
    {
        return $this->data(($preview ? Insight::query() : Insight::published())->where('slug', $slug)->firstOrFail(
            [...self::INSIGHT_CARD, 'sections', 'seo_title', 'seo_description'],
        ));
    }

    public function workConcepts(): JsonResponse
    {
        return $this->data(WorkConcept::published()->get(['slug', 'name', 'tags', 'title', 'summary', 'opportunity', 'includes']));
    }

    public function industries(): JsonResponse
    {
        $services = Service::published()->pluck('name', 'slug');

        return $this->data(Industry::published()->get(['slug', 'name', 'summary', 'service_slug'])
            // A hidden service has no page, so the sector must not link to it.
            ->map(fn (Industry $i) => [...$i->toArray(), 'service_slug' => isset($services[$i->service_slug]) ? $i->service_slug : null, 'service_name' => $services[$i->service_slug] ?? null]));
    }

    /** Only the public fields; the enquiry email and other private settings stay on the server. */
    public function settings(): JsonResponse
    {
        return $this->data(Setting::publicValues());
    }

    public function team(): JsonResponse
    {
        return $this->data(TeamMember::published()->get(['slug', 'name', 'role', 'bio', 'photo_url', 'linkedin_url']));
    }

    /** "01".."08" labels shown on cards come from sort_order, so reordering in the admin renumbers them. */
    private function numbered(Service $service): array
    {
        return [...$service->makeHidden('sort_order')->toArray(), 'number' => str_pad((string) $service->sort_order, 2, '0', STR_PAD_LEFT)];
    }

    private function data(array|Collection|Model $data): JsonResponse
    {
        return response()->json(['data' => $data]);
    }
}
