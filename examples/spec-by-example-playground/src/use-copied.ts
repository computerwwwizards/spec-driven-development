import { useState } from 'react';

const enum CopiedFeedback {
  Milliseconds = 1500,
}

/** Copies text and says so for a moment; a failed copy says nothing, as the button is a shortcut. */
export function useCopied(): { copied: boolean; copy: (text: string) => void } {
  const [copied, setCopied] = useState(false);

  const copy = (text: string) => {
    const copying = navigator.clipboard.writeText(text);
    copying.then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), CopiedFeedback.Milliseconds);
      },
      () => undefined,
    );
  };

  return { copied, copy };
}
