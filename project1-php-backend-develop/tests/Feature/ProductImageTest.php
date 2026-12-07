<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ProductImageTest extends TestCase
{
    use RefreshDatabase;

    // A real 1x1 PNG, so the "image" rule passes without needing the GD extension
    private function png(string $name = 'photo.png'): UploadedFile
    {
        $path = tempnam(sys_get_temp_dir(), 'img');
        file_put_contents($path, base64_decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
        ));

        return new UploadedFile($path, $name, 'image/png', null, true);
    }

    public function test_image_is_stored_replaced_and_deleted(): void
    {
        Storage::fake('public');

        // Create with image -> file written to the public disk
        $res = $this->post('/api/products', [
            'name' => 'Camera', 'price' => 100, 'quantity' => 1, 'image' => $this->png(),
        ], ['Accept' => 'application/json'])->assertCreated();

        $first = $res->json('image_path');
        Storage::disk('public')->assertExists($first);
        $this->assertSame('/storage/'.$first, $res->json('image_url'));
        $id = $res->json('id');

        // Update with new image (multipart needs POST + _method=PUT) -> old file removed
        $res = $this->post("/api/products/{$id}", [
            '_method' => 'PUT', 'name' => 'Camera', 'price' => 100, 'quantity' => 1, 'image' => $this->png('new.png'),
        ], ['Accept' => 'application/json'])->assertOk();

        $second = $res->json('image_path');
        Storage::disk('public')->assertMissing($first);
        Storage::disk('public')->assertExists($second);

        // remove_image flag -> file removed, column cleared
        $this->putJson("/api/products/{$id}", [
            'name' => 'Camera', 'price' => 100, 'quantity' => 1, 'remove_image' => true,
        ])->assertOk()->assertJsonPath('image_url', null);
        Storage::disk('public')->assertMissing($second);

        // Delete product -> its image is deleted too
        $res = $this->post('/api/products', [
            'name' => 'Lens', 'price' => 50, 'quantity' => 2, 'image' => $this->png(),
        ], ['Accept' => 'application/json']);
        $path = $res->json('image_path');
        $this->deleteJson('/api/products/'.$res->json('id'))->assertNoContent();
        Storage::disk('public')->assertMissing($path);
    }

    public function test_non_image_upload_is_rejected(): void
    {
        Storage::fake('public');

        $this->post('/api/products', [
            'name' => 'Bad', 'price' => 1, 'quantity' => 1,
            'image' => UploadedFile::fake()->create('notes.txt', 5, 'text/plain'),
        ], ['Accept' => 'application/json'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['image']);
    }
}
