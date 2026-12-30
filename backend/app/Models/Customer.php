<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Foundation\Auth\User as Authenticatable;

/** Someone who bought from us, signed in with an emailed code (no password). Orders belong to them by email address. */
#[Fillable(['email', 'name', 'company'])]
class Customer extends Authenticatable {}
