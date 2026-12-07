<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;

class ProductController extends Controller
{
    /**
     * Uploaded images are written to the "public" disk = storage/app/public/products.
     * In Docker that folder is a bind mount (DATA_DIR/uploads on the host), so the
     * files survive container restarts, redeploys and image updates.
     */
    private const IMAGE_DIR = 'products';

    public function index(): JsonResponse
    {
        return response()->json(Product::latest('id')->get());
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);

        if ($request->hasFile('image')) {
            $data['image_path'] = $request->file('image')->store(self::IMAGE_DIR, 'public');
        }

        $product = Product::create($data);
        Log::info('Product created', ['id' => $product->id, 'name' => $product->name, 'image' => $product->image_path]);

        return response()->json($product, 201);
    }

    public function show(Product $product): JsonResponse
    {
        return response()->json($product);
    }

    public function update(Request $request, Product $product): JsonResponse
    {
        $data = $this->validated($request);

        if ($request->hasFile('image')) {
            $this->deleteImage($product);
            $data['image_path'] = $request->file('image')->store(self::IMAGE_DIR, 'public');
        } elseif ($request->boolean('remove_image')) {
            $this->deleteImage($product);
            $data['image_path'] = null;
        }

        $product->update($data);
        Log::info('Product updated', ['id' => $product->id, 'changes' => array_keys($product->getChanges())]);

        return response()->json($product);
    }

    public function destroy(Product $product): JsonResponse
    {
        $this->deleteImage($product);
        $product->delete();
        Log::info('Product deleted', ['id' => $product->id, 'name' => $product->name]);

        return response()->json(null, 204);
    }

    private function deleteImage(Product $product): void
    {
        if ($product->image_path) {
            Storage::disk('public')->delete($product->image_path);
        }
    }

    private function validated(Request $request): array
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'price' => ['required', 'numeric', 'min:0', 'max:99999999.99'], // fits DECIMAL(10,2)
            'quantity' => ['required', 'integer', 'min:0'],
            'image' => ['nullable', 'image', 'mimes:jpg,jpeg,png,gif,webp', 'max:5120'], // KB
            'remove_image' => ['nullable', 'boolean'],
        ]);

        unset($data['image'], $data['remove_image']);

        return $data;
    }
}
