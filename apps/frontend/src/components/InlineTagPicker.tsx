import { Badge, Select, UnstyledButton } from "@mantine/core";
import { useState } from "react";

export type TagOption = { value: string; label: string };
export type TagOptionGroup = { group: string; items: TagOption[] };

/**
 * Lightweight inline category tagger. Renders a plain chip at rest so lists with dozens of tasks do not
 * mount dozens of heavy Mantine Combobox/FloatingUI instances on initial tab load; mounts the searchable,
 * clearable Select only for the single row the user clicks.
 */
export function InlineTagPicker({
  value,
  displayLabel,
  placeholder,
  ariaLabel,
  getOptions,
  disabled,
  width = 200,
  onChange,
}: {
  value: string | null;
  /** Short chip text shown at rest when tagged (e.g. "RAID-01" or opportunity title). */
  displayLabel: string | null;
  placeholder: string;
  ariaLabel: string;
  /** Computed lazily only while the Select is open. */
  getOptions: () => TagOption[] | TagOptionGroup[];
  disabled?: boolean;
  width?: number;
  onChange: (nextValue: string | null) => void;
}) {
  const [editing, setEditing] = useState(false);

  if (!editing) {
    return (
      <UnstyledButton
        type="button"
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation();
          if (!disabled) setEditing(true);
        }}
        style={{ flexShrink: 0 }}
      >
        <Badge
          size="xs"
          variant={value ? "light" : "outline"}
          color={value ? "gray" : "blue"}
          style={{ cursor: disabled ? "default" : "pointer", textTransform: "none" }}
        >
          {displayLabel ? `${displayLabel} ▾` : `+ ${placeholder}`}
        </Badge>
      </UnstyledButton>
    );
  }

  const options = getOptions();

  return (
    <div onClick={(e) => e.stopPropagation()}>
      <Select
        size="xs"
        w={width}
        clearable
        searchable
        autoFocus
        defaultDropdownOpened
        placeholder={placeholder}
        aria-label={ariaLabel}
        data={options}
        value={value}
        disabled={disabled}
        onDropdownClose={() => setEditing(false)}
        onChange={(next) => {
          setEditing(false);
          if ((next || null) !== value) onChange(next || null);
        }}
      />
    </div>
  );
}
