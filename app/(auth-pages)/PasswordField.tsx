'use client';

import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input, type InputProps } from '@/components/ui/input';
import { cn } from '@/lib/utils';

/**
 * A password input with a button to put what is typed on show. The box is
 * marked `data-password-field` so AuthMascot can tell the button from the
 * rest of the page.
 */
export function PasswordField({ className, ...props }: Omit<InputProps, 'type'>) {
  const [shown, setShown] = useState(false);
  const field = useRef<HTMLInputElement | null>(null);
  const Icon = shown ? EyeOff : Eye;

  // Sent as a password field whatever is on show, so no browser keeps it as ordinary form text.
  useEffect(() => {
    const form = field.current?.form;
    if (!form) return;
    const hide = () => setShown(false);
    form.addEventListener('submit', hide);
    return () => form.removeEventListener('submit', hide);
  }, []);

  const toggle = (button: HTMLButtonElement) => {
    setShown((was) => !was);
    // Pressed from elsewhere on the page (a password manager filled the field,
    // say), the button puts the caret in the field, at the end of what is there.
    // Not when the keyboard is on the button itself: the next Space or Enter
    // must press it again, not be typed into the field.
    const input = field.current;
    const focused = document.activeElement;
    if (input && focused !== input && focused !== button) {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
  };

  return (
    <div className="relative" data-password-field>
      <Input {...props} ref={field} type={shown ? 'text' : 'password'} className={cn('pr-11', className)} />
      <button
        type="button"
        aria-label="Show password"
        aria-pressed={shown}
        // The press must not take the caret out of the field.
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => toggle(e.currentTarget)}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
      >
        <Icon aria-hidden className="h-4 w-4" />
      </button>
    </div>
  );
}
