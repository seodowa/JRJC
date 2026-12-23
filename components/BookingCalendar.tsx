// components/BookingCalendar.tsx
"use client";

import React, { useCallback, useEffect, useMemo } from 'react';
import dayjs, { Dayjs } from 'dayjs';
import { MobileDatePicker } from '@mui/x-date-pickers/MobileDatePicker';
import PickerProvider from '@/components/ui/PickerProvider';
import { useBookedDates } from '@/hooks/useBookedDates';

interface BookingCalendarProps {
  selectedCar: number | null;
  startDate: string;
  endDate: string;
  onStartDateChange: (date: string) => void;
  onEndDateChange: (date: string) => void;
  onRangeError?: (error: string | null) => void;
  minDate?: Dayjs;
  excludeBookingId?: string;
  readOnlyStartDate?: boolean;
}

const BookingCalendar: React.FC<BookingCalendarProps> = ({
  selectedCar,
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
  onRangeError,
  minDate,
  excludeBookingId,
  readOnlyStartDate = false,
}) => {
  const { bookedDates, loading } = useBookedDates(selectedCar);
  const defaultMinDate = useMemo(() => dayjs(), []);

  const bookedRanges = useMemo(() => {
    const filtered = excludeBookingId
      ? bookedDates.filter((b) => b.Booking_ID !== excludeBookingId)
      : bookedDates;
    return filtered.map((booked) => ({
      start: dayjs(booked.Booking_Start_Date_Time).format('YYYY-MM-DD'),
      end: dayjs(booked.Booking_End_Date_Time).format('YYYY-MM-DD'),
    }));
  }, [bookedDates, excludeBookingId]);

  const isRangeValid = useCallback(
    (start: string, end: string) => {
      if (!start || !end || !selectedCar) return true;

      const rangeStart = dayjs(start);
      const rangeEnd = dayjs(end);

      for (let date = rangeStart; date.isBefore(rangeEnd) || date.isSame(rangeEnd); date = date.add(1, 'day')) {
        const dateStr = date.format('YYYY-MM-DD');
        const isBooked = bookedRanges.some(
          (range) => dateStr >= range.start && dateStr <= range.end
        );
        if (isBooked) {
          return false;
        }
      }
      return true;
    },
    [bookedRanges, selectedCar]
  );

  const shouldDisableDate = useCallback(
    (date: Dayjs) => {
      if (!selectedCar) return false;
      const dateStr = date.format('YYYY-MM-DD');
      return bookedRanges.some(
        (range) => dateStr >= range.start && dateStr <= range.end
      );
    },
    [bookedRanges, selectedCar]
  );

  useEffect(() => {
    if (startDate && endDate) {
      if (!isRangeValid(startDate, endDate)) {
        onRangeError?.('Selected range conflicts with an existing booking.');
      } else {
        onRangeError?.(null);
      }
    } else {
      onRangeError?.(null);
    }
  }, [startDate, endDate, isRangeValid, onRangeError]);

  const handleStartDateChange = (newValue: Dayjs | null) => {
    const newStartDate = newValue ? newValue.format('YYYY-MM-DD') : '';
    onStartDateChange(newStartDate);
    if (endDate && !isRangeValid(newStartDate, endDate)) {
      onEndDateChange('');
    }
  };

  const handleEndDateChange = (newValue: Dayjs | null) => {
    const newEndDate = newValue ? newValue.format('YYYY-MM-DD') : '';
    onEndDateChange(newEndDate);
  };

  if (loading) return <div className="text-sm text-gray-500">Checking availability...</div>;

  return (
    <PickerProvider>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-1">
          <label className="field-label">Start date <span className="text-red-500">*</span></label>
          <MobileDatePicker
            value={startDate ? dayjs(startDate) : null}
            onChange={handleStartDateChange}
            shouldDisableDate={shouldDisableDate}
            minDate={minDate || defaultMinDate}
            disabled={readOnlyStartDate}
            slotProps={{
              textField: {
                required: true,
                fullWidth: true,
                size: "small",
                className: readOnlyStartDate ? "bg-gray-100" : "",
              },
            }}
          />
        </div>

        <div className="space-y-1">
          <label className="field-label">End date <span className="text-red-500">*</span></label>
          <MobileDatePicker
            value={endDate ? dayjs(endDate) : null}
            onChange={handleEndDateChange}
            shouldDisableDate={shouldDisableDate}
            minDate={startDate ? dayjs(startDate) : defaultMinDate}
            slotProps={{
              textField: {
                required: true,
                fullWidth: true,
                size: "small",
              },
            }}
          />
        </div>
      </div>
    </PickerProvider>
  );
};

export default BookingCalendar;
