import React from 'react';
import { RiCloseLine } from 'react-icons/ri';

import { useTranslation } from '@/hooks/useTranslation';

interface AnnotationDeleteButtonProps {
  /** Where the button's center sits, from its parent's top and right edges (CSS px). */
  top: number;
  right: number;
  onDelete: () => void;
}

/**
 * The small round × on a selected text box or stroke: a 20 px badge in a
 * 24 px target, 40 px for a finger.
 */
const AnnotationDeleteButton: React.FC<AnnotationDeleteButtonProps> = ({
  top,
  right,
  onDelete,
}) => {
  const _ = useTranslation();
  return (
    <button
      type='button'
      aria-label={_('Delete')}
      title={_('Delete')}
      className='absolute flex h-6 w-6 translate-x-1/2 -translate-y-1/2 items-center justify-center p-0 pointer-coarse:h-10 pointer-coarse:w-10'
      style={{ top, right }}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        onDelete();
      }}
    >
      <span
        className='bg-base-100 border-base-content/40 text-base-content flex h-5 w-5 items-center justify-center rounded-full border'
        style={{ fontSize: 12 }}
      >
        <RiCloseLine />
      </span>
    </button>
  );
};

export default AnnotationDeleteButton;
