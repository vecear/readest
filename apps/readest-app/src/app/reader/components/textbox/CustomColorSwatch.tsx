import React, { useCallback, useEffect, useRef } from 'react';
import { FaCheck } from 'react-icons/fa';

import { useTranslation } from '@/hooks/useTranslation';

const RAINBOW = 'conic-gradient(#e11d48, #ca8a04, #16a34a, #0891b2, #2563eb, #7c3aed, #e11d48)';

interface CustomColorSwatchProps {
  /** The color in use. */
  color: string;
  /** The color in use is off the palette, so this swatch is the chosen one. */
  selected: boolean;
  size: number;
  checkSize: number;
  /** A color from the system picker. */
  onPick: (color: string) => void;
  /** Its name (translated); default "Custom Color". */
  label?: string;
}

/** A rainbow swatch that opens the system color picker; it shows a custom color once chosen. */
const CustomColorSwatch: React.FC<CustomColorSwatchProps> = ({
  color,
  selected,
  size,
  checkSize,
  onPick,
  label,
}) => {
  const _ = useTranslation();
  const name = label ?? _('Custom Color');
  // The picker's native `change` fires once a color is chosen; React's
  // onChange fires on every move through the picker, a restyle (and an undo
  // step) each.
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  const inputRef = useRef<HTMLInputElement | null>(null);
  const attach = useCallback((input: HTMLInputElement | null) => {
    const onChange = (event: Event) => pickRef.current((event.target as HTMLInputElement).value);
    if (input) input.addEventListener('change', onChange);
    inputRef.current = input;
    // React 19 calls the cleanup a ref callback returns when the input goes.
    return () => input?.removeEventListener('change', onChange);
  }, []);
  const value = selected ? color.toLowerCase() : '#000000';
  useEffect(() => {
    if (inputRef.current) inputRef.current.value = value;
  }, [value]);

  return (
    <label
      data-selected={selected}
      title={name}
      style={{ width: size, height: size, background: selected ? color : RAINBOW }}
      className='ring-base-content/30 relative flex shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full ring-1'
    >
      <input
        ref={attach}
        type='color'
        aria-label={name}
        defaultValue={value}
        className='absolute inset-0 h-full w-full cursor-pointer opacity-0'
      />
      {selected && <FaCheck size={checkSize} className='pointer-events-none text-white' />}
    </label>
  );
};

export default CustomColorSwatch;
