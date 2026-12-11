<?php

namespace App\Support;

use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Product photos. The browser sends a resized image as a data URL; it is checked, saved to
 * storage/app/public/products/uploads and replaced by its public URL. Plain URLs are kept.
 */
class ProductImages
{
    private const DIR = 'products/uploads';

    private const TYPES = ['image/png' => 'png', 'image/jpeg' => 'jpg', 'image/webp' => 'webp', 'image/gif' => 'gif'];

    public static function store(?string $image): ?string
    {
        $image = trim((string) $image);
        if ($image === '') {
            return null;
        }
        if (! str_starts_with($image, 'data:')) {
            // Existing URL: our own storage path or an https link.
            if (! preg_match('#^(/storage/|https://)#', $image) || strlen($image) > 500) {
                throw ValidationException::withMessages(['image' => 'Invalid image address.']);
            }

            return $image;
        }

        if (! preg_match('#^data:(image/(?:png|jpeg|webp|gif));base64,(.+)$#s', $image, $m)) {
            throw ValidationException::withMessages(['image' => 'Use a PNG, JPG, WEBP or GIF image.']);
        }
        $bytes = base64_decode($m[2], true);
        $info = $bytes ? @getimagesizefromstring($bytes) : false;
        if (! $info || ! isset(self::TYPES[$info['mime']]) || strlen($bytes) > 3 * 1024 * 1024) {
            throw ValidationException::withMessages(['image' => 'This file is not a valid image (max 3 MB).']);
        }

        $path = self::DIR.'/'.Str::uuid().'.'.self::TYPES[$info['mime']];
        Storage::disk('public')->put($path, $bytes);

        return '/storage/'.$path;
    }

    /** Delete a photo we uploaded (catalog and external images are left alone). */
    public static function forget(?string $image): void
    {
        if ($image && str_starts_with($image, '/storage/'.self::DIR.'/')) {
            Storage::disk('public')->delete(Str::after($image, '/storage/'));
        }
    }
}
