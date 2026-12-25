import type { FormEvent } from "react";

/**
 * For a form that's on the page from the start and handled in the browser.
 * If someone presses the button before the page is ready, React keeps what they
 * typed and sends it once it is. With onSubmit alone, the browser would reload
 * the page with everything they typed in its address.
 */
export const handledForm = (send: (data: FormData) => void) => ({
  action: send,
  onSubmit: (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    send(new FormData(event.currentTarget));
  },
});

/** Reads a form's fields as trimmed text. */
export const textFrom = (data: FormData) => (key: string) => String(data.get(key) ?? "").trim();
