"use client";

import React, { useMemo } from "react";
import dayjs, { Dayjs } from "dayjs";
import { MobileTimePicker } from "@mui/x-date-pickers/MobileTimePicker";
import PickerProvider from "@/components/ui/PickerProvider";

interface TimePickerFieldProps {
  value: string;
  onChange: (timeString: string) => void;
}

export default function TimePickerField({ value, onChange }: TimePickerFieldProps) {
  const parsedValue = useMemo<Dayjs | null>(() => {
    if (!value) return null;
    const [hours, minutes] = value.split(":").map(Number);
    if (Number.isNaN(hours) || Number.isNaN(minutes)) return null;
    return dayjs().hour(hours).minute(minutes).second(0).millisecond(0);
  }, [value]);

  return (
    <PickerProvider>
      <MobileTimePicker
        label="Select time"
        value={parsedValue}
        onChange={(newTime: Dayjs | null) => {
          onChange(newTime ? newTime.format("HH:mm") : "");
        }}
        ampm={true}
        minutesStep={30}
        slotProps={{ textField: { required: true, fullWidth: true, size: "small" } }}
      />
    </PickerProvider>
  );
}
