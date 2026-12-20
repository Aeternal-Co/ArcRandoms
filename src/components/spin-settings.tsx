'use client';
import { useId } from 'react';
import { useApp } from './app-provider';
import { isSpinMotion } from '@/lib/spin-motion';
export function SpinSettings() {
  const { spinMotion, setSpinMotion, systemReducesMotion } = useApp();
  const id = useId();
  return (
    <div className="spin-settings">
      <label htmlFor={id}>Spin animations</label>
      <select
        id={id}
        value={spinMotion}
        onChange={(event) => {
          if (isSpinMotion(event.target.value)) setSpinMotion(event.target.value);
        }}
      >
        <option value="system">Use system setting</option>
        <option value="full">Full spins</option>
        <option value="skip">Skip spins</option>
      </select>
      <span role="status">
        {spinMotion === 'system' && systemReducesMotion
          ? 'Your system reduces motion, so spins are skipped. Choose Full spins, then reroll to enable them.'
          : 'Applies to the next roll.'}
      </span>
    </div>
  );
}
