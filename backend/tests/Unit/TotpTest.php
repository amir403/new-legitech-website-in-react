<?php

namespace Tests\Unit;

use App\Support\Totp;
use PHPUnit\Framework\TestCase;

class TotpTest extends TestCase
{
    public function test_matches_the_rfc_6238_reference_values(): void
    {
        // RFC 6238 appendix B, SHA-1 key "12345678901234567890" (base32 below); the RFC shows 8 digits, apps use the last 6.
        $secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
        $this->assertSame('287082', Totp::code($secret, 59));
        $this->assertSame('081804', Totp::code($secret, 1111111109));
        $this->assertSame('050471', Totp::code($secret, 1111111111));
    }

    public function test_verify_accepts_the_current_code_and_rejects_others(): void
    {
        $secret = Totp::secret();
        $this->assertSame(32, strlen($secret));
        $this->assertTrue(Totp::verify($secret, Totp::code($secret)));
        $this->assertFalse(Totp::verify($secret, 'abc123'));
        $this->assertFalse(Totp::verify($secret, str_pad((string) ((int) Totp::code($secret) + 1) % 1_000_000, 6, '0', STR_PAD_LEFT)));
    }
}
