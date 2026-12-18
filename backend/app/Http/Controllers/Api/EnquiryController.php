<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Enquiry;
use App\Models\Setting;
use App\Notifications\EnquiryReceived;
use App\Notifications\NewEnquiry;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Notification;
use Throwable;

class EnquiryController extends Controller
{
    public function options(): JsonResponse
    {
        return response()->json(['data' => [
            'services' => Enquiry::serviceOptions(),
            'budgets' => Enquiry::BUDGETS,
            'timelines' => Enquiry::TIMELINES,
        ]]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([...Enquiry::submissionRules(),
            // Honeypot: hidden in the form, so only bots fill it in.
            'website' => ['prohibited'],
        ]);

        $enquiry = Enquiry::create($data);

        // The enquiry is already saved and visible in /admin, so a mail outage must not fail the request.
        try {
            Notification::route('mail', Setting::enquiryEmail())->notify(new NewEnquiry($enquiry));
        } catch (Throwable $e) {
            report($e);
        }
        try {
            Notification::route('mail', [$enquiry->email => $enquiry->name])->notify(new EnquiryReceived($enquiry));
        } catch (Throwable $e) {
            report($e);
        }

        return response()->json(['message' => 'Thanks, your enquiry has been sent.'], 201);
    }
}
