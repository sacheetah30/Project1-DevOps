import { useEffect, useState } from 'react';
import { api } from './api';

const EMPTY = { name: '', description: '', price: '', quantity: '', image: null, remove_image: false };

export default function App() {
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [currentImage, setCurrentImage] = useState(null);
  const [fileKey, setFileKey] = useState(0); // resets the file input

  const load = async () => {
    setLoading(true);
    try {
      setProducts(await api.list());
    } catch (e) {
      setMessage(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    api.health().then(setHealth).catch(() => setHealth({ database: 'unreachable' }));
  }, []);

  const onChange = (e) => {
    const { name, type, value, checked, files } = e.target;
    if (type === 'file') setForm({ ...form, image: files[0] || null });
    else if (type === 'checkbox') setForm({ ...form, [name]: checked });
    else setForm({ ...form, [name]: value });
  };

  const reset = () => {
    setForm(EMPTY);
    setEditingId(null);
    setErrors({});
    setCurrentImage(null);
    setFileKey((k) => k + 1);
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    try {
      if (editingId) {
        await api.update(editingId, form);
        setMessage('Product updated');
      } else {
        await api.create(form);
        setMessage('Product created');
      }
      reset();
      load();
    } catch (err) {
      setErrors(err.errors);
      setMessage(err.message);
    }
  };

  const onEdit = (p) => {
    setEditingId(p.id);
    setForm({ ...EMPTY, name: p.name, description: p.description || '', price: p.price, quantity: p.quantity });
    setCurrentImage(p.image_url);
    setFileKey((k) => k + 1);
    setErrors({});
  };

  const onDelete = async (id) => {
    if (!confirm('Delete this product?')) return;
    try {
      await api.remove(id);
      setMessage('Product deleted');
      load();
    } catch (err) {
      setMessage(err.message);
    }
  };

  const dbOk = health?.database === 'connected';

  return (
    <div className="container">
      <header>
        <h1>Product Manager</h1>
        <span className={`badge ${dbOk ? 'ok' : 'bad'}`}>
          DB: {health ? health.database : 'checking...'}
          {health?.storage ? ` · storage: ${health.storage}` : ''}
          {health?.env ? ` · env: ${health.env}` : ''}
        </span>
      </header>

      {message && (
        <div className="message" onClick={() => setMessage('')}>
          {message}
        </div>
      )}

      <form onSubmit={onSubmit} className="card">
        <h2>{editingId ? `Edit product #${editingId}` : 'Add product'}</h2>
        <div className="grid">
          <label>
            Name
            <input name="name" value={form.name} onChange={onChange} />
            {errors.name && <small>{errors.name[0]}</small>}
          </label>
          <label>
            Price
            <input name="price" type="number" step="0.01" value={form.price} onChange={onChange} />
            {errors.price && <small>{errors.price[0]}</small>}
          </label>
          <label>
            Quantity
            <input name="quantity" type="number" value={form.quantity} onChange={onChange} />
            {errors.quantity && <small>{errors.quantity[0]}</small>}
          </label>
          <label className="full">
            Description
            <textarea name="description" rows="2" value={form.description} onChange={onChange} />
          </label>
          <label className="full">
            Image (jpg, png, gif, webp · max 5 MB)
            <input key={fileKey} name="image" type="file" accept="image/*" onChange={onChange} />
            {errors.image && <small>{errors.image[0]}</small>}
          </label>
          {editingId && currentImage && (
            <div className="full current-image">
              <img src={currentImage} alt="current" />
              <label className="inline">
                <input type="checkbox" name="remove_image" checked={form.remove_image} onChange={onChange} />
                Remove current image
              </label>
            </div>
          )}
        </div>
        <div className="actions">
          <button type="submit">{editingId ? 'Update' : 'Create'}</button>
          {editingId && (
            <button type="button" className="secondary" onClick={reset}>
              Cancel
            </button>
          )}
        </div>
      </form>

      <div className="card">
        <h2>Products ({products.length})</h2>
        {loading ? (
          <p>Loading...</p>
        ) : products.length === 0 ? (
          <p>No products yet. Add one above.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Image</th>
                  <th>Name</th>
                  <th>Description</th>
                  <th>Price</th>
                  <th>Qty</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id}>
                    <td>{p.id}</td>
                    <td>{p.image_url ? <img className="thumb" src={p.image_url} alt={p.name} /> : '—'}</td>
                    <td>{p.name}</td>
                    <td>{p.description}</td>
                    <td>{p.price}</td>
                    <td>{p.quantity}</td>
                    <td className="row-actions">
                      <button className="secondary" onClick={() => onEdit(p)}>Edit</button>
                      <button className="danger" onClick={() => onDelete(p.id)}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
