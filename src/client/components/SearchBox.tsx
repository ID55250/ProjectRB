import { useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icon.tsx';

/**
 * Accessible combobox with keyboard navigation (↑ ↓ Enter Esc).
 * The search itself is a pure function supplied by the caller.
 */
export function SearchBox<T extends { id: string }>({
  search,
  render,
  onSelect,
  placeholder,
  disabled,
  autoFocus,
  limit = 7,
  testId,
}: {
  search: (q: string, limit: number) => T[];
  render: (item: T) => ReactNode;
  onSelect: (item: T) => void;
  placeholder: string;
  disabled?: boolean;
  autoFocus?: boolean;
  limit?: number;
  testId?: string;
}) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const results = useMemo(() => (q.trim() ? search(q, limit) : []), [q, search, limit]);
  const show = open && results.length > 0;

  const choose = (item: T) => {
    onSelect(item);
    setQ('');
    setActive(0);
    setOpen(false);
    inputRef.current?.focus();
  };

  return (
    <div className={`search${disabled ? ' disabled' : ''}`}>
      <div className="search-field">
        <Icon name="search" size={18} className="search-icon" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={show}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={show ? `${listId}-${active}` : undefined}
          placeholder={placeholder}
          value={q}
          disabled={disabled}
          autoFocus={autoFocus}
          autoComplete="off"
          spellCheck={false}
          data-testid={testId}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 120)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setOpen(true);
              setActive((a) => Math.min(results.length - 1, a + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === 'Enter') {
              if (show && results[active]) {
                e.preventDefault();
                choose(results[active]);
              }
            } else if (e.key === 'Escape') {
              setOpen(false);
            }
          }}
        />
        {q && (
          <button type="button" className="search-clear" aria-label="Clear" onMouseDown={(e) => e.preventDefault()} onClick={() => setQ('')}>
            <Icon name="x" size={16} />
          </button>
        )}
      </div>
      {show && (
        <ul className="search-list" id={listId} role="listbox">
          {results.map((item, i) => (
            <li
              key={item.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? 'active' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(item)}
            >
              {render(item)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
