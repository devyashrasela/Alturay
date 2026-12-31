import { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from 'lucide-react';
import './CalendarDatePicker.css';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const toISO = (year, month, day) =>
  `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

const parseISO = (str) => {
  if (!str || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
  const [y, m, d] = str.split('-').map(Number);
  return { year: y, month: m - 1, day: d };
};

const formatDisplayDate = (str) => {
  const parsed = parseISO(str);
  if (!parsed) return '';
  const d = new Date(parsed.year, parsed.month, parsed.day);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

export default function CalendarDatePicker({
  id,
  value = '',
  onChange,
  min,
  max,
  placeholder = 'Select date',
  clearable = false,
  compact = false,
  error = false,
  ariaLabel,
  className = '',
}) {
  const todayStr = useMemo(() => {
    const now = new Date();
    return toISO(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const [isOpen, setIsOpen] = useState(false);
  const [view, setView] = useState(() => {
    const initial = parseISO(value) || parseISO(todayStr);
    return { year: initial.year, month: initial.month };
  });
  const [popoverStyle, setPopoverStyle] = useState(null);

  const triggerRef = useRef(null);
  const popoverRef = useRef(null);

  const openCalendar = () => {
    const base = parseISO(value) || parseISO(todayStr);
    setView({ year: base.year, month: base.month });
    setIsOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleOutside = (e) => {
      const inTrigger = triggerRef.current && triggerRef.current.contains(e.target);
      const inPopover = popoverRef.current && popoverRef.current.contains(e.target);
      if (!inTrigger && !inPopover) {
        setIsOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const updatePos = () => {
      if (!triggerRef.current) return;
      const rect = triggerRef.current.getBoundingClientRect();
      const popWidth = 284;
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUpward = spaceBelow < 320 && rect.top > spaceBelow;
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - popWidth - 8));

      setPopoverStyle({
        position: 'fixed',
        left,
        zIndex: 1200,
        ...(openUpward
          ? { bottom: window.innerHeight - rect.top + 6, top: 'auto' }
          : { top: rect.bottom + 6, bottom: 'auto' }),
      });
    };

    updatePos();
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    return () => {
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [isOpen]);

  const cells = useMemo(() => {
    const firstDayOfWeek = new Date(view.year, view.month, 1).getDay();
    const daysInMonth = new Date(view.year, view.month + 1, 0).getDate();
    const prevMonthDays = new Date(view.year, view.month, 0).getDate();

    const list = [];
    for (let i = firstDayOfWeek - 1; i >= 0; i -= 1) {
      const d = prevMonthDays - i;
      const m = view.month === 0 ? 11 : view.month - 1;
      const y = view.month === 0 ? view.year - 1 : view.year;
      list.push({ day: d, iso: toISO(y, m, d), outside: true });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      list.push({ day: d, iso: toISO(view.year, view.month, d), outside: false });
    }
    const remaining = 42 - list.length;
    for (let d = 1; d <= remaining; d += 1) {
      const m = view.month === 11 ? 0 : view.month + 1;
      const y = view.month === 11 ? view.year + 1 : view.year;
      list.push({ day: d, iso: toISO(y, m, d), outside: true });
    }
    return list;
  }, [view.year, view.month]);

  const isDisabled = (iso) => {
    if (min && iso < min) return true;
    if (max && iso > max) return true;
    return false;
  };

  const prevMonth = () => {
    setView((v) => (v.month === 0 ? { year: v.year - 1, month: 11 } : { year: v.year, month: v.month - 1 }));
  };

  const nextMonth = () => {
    setView((v) => (v.month === 11 ? { year: v.year + 1, month: 0 } : { year: v.year, month: v.month + 1 }));
  };

  const selectDate = (iso) => {
    if (isDisabled(iso)) return;
    onChange?.(iso);
    setIsOpen(false);
  };

  const display = formatDisplayDate(value);

  return (
    <div className={`cal-picker ${compact ? 'cal-picker--compact' : ''} ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        aria-label={ariaLabel || placeholder}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        className={`cal-picker__trigger ${isOpen ? 'cal-picker__trigger--open' : ''} ${
          error ? 'cal-picker__trigger--error' : ''
        }`}
        onClick={openCalendar}
      >
        {display ? (
          <span className="cal-picker__value">{display}</span>
        ) : (
          <span className="cal-picker__placeholder">{placeholder}</span>
        )}
        <span className="cal-picker__actions">
          {clearable && value && (
            <span
              role="button"
              tabIndex={0}
              aria-label="Clear date"
              className="cal-picker__clear"
              onClick={(e) => {
                e.stopPropagation();
                onChange?.('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.stopPropagation();
                  onChange?.('');
                }
              }}
            >
              <X size={13} />
            </span>
          )}
          <CalendarIcon size={15} />
        </span>
      </button>

      {isOpen && popoverStyle
        ? createPortal(
            <div
              ref={popoverRef}
              data-calendar-portal="true"
              className="cal-picker__popover"
              role="dialog"
              aria-label="Choose date"
              style={popoverStyle}
            >
              <div className="cal-picker__header">
                <button type="button" className="cal-picker__nav" onClick={prevMonth} aria-label="Previous month">
                  <ChevronLeft size={15} />
                </button>
                <span className="cal-picker__month">
                  {MONTHS[view.month]} {view.year}
                </span>
                <button type="button" className="cal-picker__nav" onClick={nextMonth} aria-label="Next month">
                  <ChevronRight size={15} />
                </button>
              </div>

              <div className="cal-picker__weekdays">
                {WEEKDAYS.map((wd) => (
                  <span key={wd} className="cal-picker__weekday">
                    {wd}
                  </span>
                ))}
              </div>

              <div className="cal-picker__grid">
                {cells.map((cell) => {
                  const selected = value === cell.iso;
                  const today = todayStr === cell.iso;
                  const disabled = isDisabled(cell.iso);
                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      disabled={disabled}
                      onClick={() => selectDate(cell.iso)}
                      className={`cal-picker__day ${cell.outside ? 'cal-picker__day--outside' : ''} ${
                        today ? 'cal-picker__day--today' : ''
                      } ${selected ? 'cal-picker__day--selected' : ''}`}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>

              <div className="cal-picker__footer">
                <button
                  type="button"
                  className="cal-picker__foot-btn"
                  disabled={isDisabled(todayStr)}
                  onClick={() => selectDate(todayStr)}
                >
                  Today
                </button>
                {clearable && (
                  <button
                    type="button"
                    className="cal-picker__foot-btn cal-picker__foot-btn--muted"
                    onClick={() => {
                      onChange?.('');
                      setIsOpen(false);
                    }}
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
