import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '../../../shared/ui/Icon';

interface DatePickerProps {
  selectedDate: string;
  onDateChange: (date: string) => void;
}

function dateFromISO(value: string) {
  if (!value) return new Date();
  const [year, month, day] = value.split('-');
  return new Date(Number(year), Number(month) - 1, Number(day));
}

function dateToISO(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDate(value: string, options: Intl.DateTimeFormatOptions) {
  return value ? new Date(`${value}T12:00:00`).toLocaleDateString(undefined, options) : '';
}

export function DatePicker({ selectedDate, onDateChange }: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(() => dateFromISO(selectedDate));
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [popoverPosition, setPopoverPosition] = useState<{ left: number; top: number } | null>(
    null,
  );
  const today = dateToISO(new Date());
  const monthStart = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1);
  const monthLength = new Date(
    visibleMonth.getFullYear(),
    visibleMonth.getMonth() + 1,
    0,
  ).getDate();
  const firstDayOffset = (monthStart.getDay() + 6) % 7;
  const calendarCellCount = Math.ceil((firstDayOffset + monthLength) / 7) * 7;
  const days = Array.from({ length: calendarCellCount }, (_, index) => {
    const date = new Date(
      visibleMonth.getFullYear(),
      visibleMonth.getMonth(),
      index - firstDayOffset + 1,
    );
    return { date, value: dateToISO(date) };
  });
  const formattedDate = selectedDate
    ? formatDate(selectedDate, { month: 'short', day: 'numeric', year: 'numeric' })
    : 'Choose date';
  const compactDate = selectedDate
    ? `${selectedDate.slice(5, 7)}/${selectedDate.slice(8, 10)}/${selectedDate.slice(2, 4)}`
    : 'Date';

  useLayoutEffect(() => {
    if (!open) return;

    function updatePosition() {
      const anchor = buttonRef.current?.getBoundingClientRect();
      if (!anchor) return;
      const width = Math.min(304, window.innerWidth - 24);
      const left = Math.max(12, Math.min(anchor.left, window.innerWidth - width - 12));
      const estimatedHeight = 380;
      const top =
        anchor.bottom + estimatedHeight + 8 > window.innerHeight && anchor.top > estimatedHeight + 8
          ? anchor.top - estimatedHeight - 8
          : anchor.bottom + 8;
      setPopoverPosition({ left, top });
    }

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (!(event.target instanceof Node)) return;
      if (!containerRef.current?.contains(event.target)) setOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  function chooseDate(value: string) {
    onDateChange(value);
    setVisibleMonth(dateFromISO(value));
    setOpen(false);
  }

  function shiftMonth(amount: number) {
    setVisibleMonth((month) => new Date(month.getFullYear(), month.getMonth() + amount, 1));
  }

  return (
    <div className="date-picker" ref={containerRef}>
      <button
        ref={buttonRef}
        type="button"
        className={`pill-button pill-button--quiet pill-button--small date-picker-button ${selectedDate ? 'active' : ''}`}
        aria-label={`Choose date${selectedDate ? `, currently ${formattedDate}` : ''}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          if (!open) setVisibleMonth(dateFromISO(selectedDate));
          setOpen((value) => !value);
        }}
      >
        <span className="date-picker-date-full">{formattedDate}</span>
        <span className="date-picker-date-compact">{compactDate}</span>
      </button>
      {open && (
        <div
          className="date-picker-popover"
          role="dialog"
          aria-label="Choose publication date"
          style={{
            left: popoverPosition?.left ?? 12,
            top: popoverPosition?.top ?? 0,
            visibility: popoverPosition ? 'visible' : 'hidden',
          }}
        >
          <div className="calendar-heading">
            <button
              type="button"
              className="calendar-month-button"
              aria-label="Previous month"
              onClick={() => shiftMonth(-1)}
            >
              <Icon name="arrow-left" />
            </button>
            <strong>
              {visibleMonth.toLocaleDateString(undefined, {
                month: 'long',
                year: 'numeric',
              })}
            </strong>
            <button
              type="button"
              className="calendar-month-button"
              aria-label="Next month"
              onClick={() => shiftMonth(1)}
            >
              <Icon name="arrow-right" />
            </button>
          </div>
          <div className="calendar-grid" role="group" aria-label="Calendar dates">
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, index) => (
              <span className="calendar-weekday" key={`${day}-${index}`}>
                {day}
              </span>
            ))}
            {days.map(({ date, value }) => (
              <button
                type="button"
                key={value}
                className={[
                  'calendar-day',
                  date.getMonth() !== visibleMonth.getMonth() ? 'is-outside-month' : '',
                  value === selectedDate ? 'is-selected' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-label={date.toLocaleDateString(undefined, {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })}
                aria-pressed={value === selectedDate}
                aria-current={value === today ? 'date' : undefined}
                onClick={() => chooseDate(value)}
              >
                {date.getDate()}
              </button>
            ))}
          </div>
          <div className="calendar-footer">
            <span>
              {selectedDate
                ? formatDate(selectedDate, { month: 'short', day: 'numeric', year: 'numeric' })
                : 'No date selected'}
            </span>
            <button type="button" onClick={() => chooseDate(today)}>
              Today
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
