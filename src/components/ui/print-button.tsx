'use client';
import { Button, type ButtonProps } from './button';

/** Opens the print window of the browser, which can also save a PDF. */
export const PrintButton = (props: ButtonProps) => (
  <Button {...props} onClick={() => window.print()} />
);
