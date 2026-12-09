Corners are small and square-biased: the base scale runs from 0 to 12px, with semantic aliases for cards and popovers. Controls (Button, Input, Select, Toggle) share one corner scale, --radius-control-sm / -md / -lg (12, 16, 20px: about 40% of the height on every size), and one height scale, --control-h-sm / -md / -lg (32, 40, 48px), plus --control-h-xs (28px) for Select's xs, and one text scale, --control-text-xs / -sm / -md / -lg (12, 13, 14, 16px). --radius-button is an alias of --radius-control-md. Elevation is restrained — three slate-tinted shadows that separate surfaces without floating them.

## When to use

- --radius-control-*, --control-h-* and --control-text-* on every control, so a Button, an Input and a Select of one size sit level in a row.
- --radius-card on cards; --radius-input where it is still used (Select's list, DatePicker's range day).
- --shadow-1 or --shadow-2 for cards and popovers; --shadow-3 only for dialogs and other top-level surfaces.

## When not to use

- Heavy or coloured drop shadows; elevation stays subtle in this system.
