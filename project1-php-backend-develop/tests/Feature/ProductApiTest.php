<?php

namespace Tests\Feature;

use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ProductApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_full_crud_cycle(): void
    {
        // Create
        $res = $this->postJson('/api/products', [
            'name' => 'Laptop', 'description' => 'Dev machine', 'price' => 999.99, 'quantity' => 3,
        ])->assertCreated()->assertJsonPath('name', 'Laptop');
        $id = $res->json('id');

        // Read
        $this->getJson('/api/products')->assertOk()->assertJsonCount(1);
        $this->getJson("/api/products/{$id}")->assertOk()->assertJsonPath('quantity', 3);

        // Update
        $this->putJson("/api/products/{$id}", [
            'name' => 'Laptop Pro', 'price' => 1299, 'quantity' => 5,
        ])->assertOk()->assertJsonPath('name', 'Laptop Pro');
        $this->assertDatabaseHas('products', ['id' => $id, 'name' => 'Laptop Pro']);

        // Delete
        $this->deleteJson("/api/products/{$id}")->assertNoContent();
        $this->assertDatabaseMissing('products', ['id' => $id]);
    }

    public function test_validation_errors(): void
    {
        $this->postJson('/api/products', [])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['name', 'price', 'quantity']);
    }

    public function test_price_too_large_for_column_is_a_validation_error(): void
    {
        $this->postJson('/api/products', ['name' => 'x', 'price' => 99999999999, 'quantity' => 1])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['price']);
    }

    public function test_health_endpoint_reports_db(): void
    {
        $this->getJson('/api/health')->assertOk()
            ->assertJsonPath('database', 'connected')
            ->assertJsonPath('storage', 'writable')
            ->assertJsonPath('logs', 'writable');
    }
}
