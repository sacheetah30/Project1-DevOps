import { useEffect, useRef, useState } from 'react';
import { IconClose, IconImage } from './Icons';

const EMPTY = { name: '', description: '', price: '', quantity: '', image: null, remove_image: false };

// Slide-in editor used for both "Add product" and "Edit product".
export default function ProductDrawer({ product, onClose, onSave }) {
  const editing = Boolean(product?.id);
  const [form, setForm] = useState(() =>
    editing
      ? { ...EMPTY, name: product.name, description: product.description || '', price: product.price, quantity: product.quantity }
      : EMPTY,
  );
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const firstField = useRef(null);
  const fileInput = useRef(null);

  useEffect(() => {
    firstField.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Object URL for the chosen file; revoked when it changes.
  useEffect(() => {
    if (!form.image) return setPreview(null);
    const url = URL.createObjectURL(form.image);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [form.image]);

  const set = (name, value) => setForm((f) => ({ ...f, [name]: value }));

  const onChange = (e) => {
    const { name, type, value, checked } = e.target;
    set(name, type === 'checkbox' ? checked : value);
  };

  const pickFile = (file) => {
    if (file && file.type.startsWith('image/')) {
      set('image', file);
      set('remove_image', false);
    }
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    setSaving(true);
    try {
      await onSave(form);
    } catch (err) {
      setErrors(err.errors || {});
    } finally {
      setSaving(false);
    }
  };

  const shownImage = preview || (!form.remove_image && product?.image_url) || null;
  const err = (k) => errors[k] && <small className="field-error">{errors[k][0]}</small>;

  return (
    <div className="drawer-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
        <header className="drawer-head">
          <h2 id="drawer-title">{editing ? `Edit ${product.name}` : 'Add a product'}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <IconClose />
          </button>
        </header>

        <form onSubmit={onSubmit} className="drawer-body">
          <div
            className={`dropzone${dragOver ? ' over' : ''}${shownImage ? ' has-image' : ''}`}
            onClick={() => fileInput.current?.click()}
            onDragOver={(e) => (e.preventDefault(), setDragOver(true))}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              pickFile(e.dataTransfer.files[0]);
            }}
          >
            {shownImage ? (
              <img src={shownImage} alt="" />
            ) : (
              <div className="dropzone-hint">
                <IconImage width={28} height={28} />
                <span>Drop a photo here or click to choose one</span>
                <small>JPG, PNG, GIF or WebP, up to 5 MB</small>
              </div>
            )}
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => pickFile(e.target.files[0])}
            />
          </div>
          {err('image')}
          {(form.image || (editing && product.image_url && !form.remove_image)) && (
            <button
              type="button"
              className="link-btn"
              onClick={() => (form.image ? set('image', null) : set('remove_image', true))}
            >
              Remove photo
            </button>
          )}

          <label>
            Name
            <input ref={firstField} name="name" value={form.name} onChange={onChange} required />
            {err('name')}
          </label>
          <div className="two-col">
            <label>
              Price
              <input name="price" type="number" step="0.01" min="0" value={form.price} onChange={onChange} required />
              {err('price')}
            </label>
            <label>
              Quantity
              <div className="stepper">
                <button type="button" onClick={() => set('quantity', Math.max(0, (Number(form.quantity) || 0) - 1))} aria-label="One less">−</button>
                <input name="quantity" type="number" min="0" value={form.quantity} onChange={onChange} required />
                <button type="button" onClick={() => set('quantity', (Number(form.quantity) || 0) + 1)} aria-label="One more">+</button>
              </div>
              {err('quantity')}
            </label>
          </div>
          <label>
            Description
            <textarea name="description" rows="3" value={form.description} onChange={onChange} />
            {err('description')}
          </label>

          <footer className="drawer-foot">
            <button type="button" className="ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="primary" disabled={saving}>
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Add product'}
            </button>
          </footer>
        </form>
      </aside>
    </div>
  );
}
