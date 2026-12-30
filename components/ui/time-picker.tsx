"use client";

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const hours = Array.from({ length: 24 }, (_, hour) =>
  String(hour).padStart(2, "0")
);
const minutes = Array.from({ length: 60 }, (_, minute) =>
  String(minute).padStart(2, "0")
);

type TimePickerProps = {
  id: string;
  value: string;
  onChange: (value: string) => void;
};

export function TimePicker({ id, value, onChange }: TimePickerProps) {
  const [hour, minute] = value.split(":");

  return (
    <div className="grid grid-cols-2 gap-2">
      <Select
        value={hour || undefined}
        onValueChange={(nextHour) => onChange(`${nextHour}:${minute || "00"}`)}
      >
        <SelectTrigger id={`${id}-hour`} aria-label="Hour" className="w-full">
          <SelectValue placeholder="Hour" />
        </SelectTrigger>
        <SelectContent position="popper">
          <SelectGroup>
            <SelectLabel>Hour</SelectLabel>
            {hours.map((option) => (
              <SelectItem key={option} value={option}>
                {option}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      <Select
        value={minute || undefined}
        disabled={!hour}
        onValueChange={(nextMinute) => onChange(`${hour}:${nextMinute}`)}
      >
        <SelectTrigger
          id={`${id}-minute`}
          aria-label="Minute"
          className="w-full"
        >
          <SelectValue placeholder="Minute" />
        </SelectTrigger>
        <SelectContent position="popper">
          <SelectGroup>
            <SelectLabel>Minute</SelectLabel>
            {minutes.map((option) => (
              <SelectItem key={option} value={option}>
                {option}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  );
}
