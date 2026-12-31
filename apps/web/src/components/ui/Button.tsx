import Link from 'next/link';
import type { ComponentPropsWithoutRef } from 'react';

// One Button for the whole site, styled by .at-btn in globals.css (Airtable's "black theme" button).
// With href it renders a Next <Link> (navigation); without href it renders a real <button> (an action).
type Common = {
  variant?: 'primary' | 'secondary' | 'inverse'; // primary = black fill, secondary = outline, inverse = white fill (on colour)
  nav?: boolean; // the slightly shorter top-menu version ("Sign up for free")
  className?: string;
};
type ButtonAsLink = Common & { href: string } & Omit<ComponentPropsWithoutRef<typeof Link>, 'className' | 'href'>;
type ButtonAsButton = Common & { href?: undefined } & Omit<ComponentPropsWithoutRef<'button'>, 'className'>;
export type ButtonProps = ButtonAsLink | ButtonAsButton;

export function Button(props: ButtonProps) {
  const { variant = 'primary', nav = false, className } = props;
  const classes = ['at-btn', `at-btn--${variant}`, nav && 'at-btn--nav', className].filter(Boolean).join(' ');

  // Checking href tells TypeScript which of the two prop types we have (a "discriminated union")
  if (props.href !== undefined) {
    const { variant: _v, nav: _n, className: _c, ...linkProps } = props; // drop our own props, keep Link's
    return <Link {...linkProps} className={classes} />;
  }
  const { variant: _v, nav: _n, className: _c, type = 'button', ...buttonProps } = props;
  return <button type={type} {...buttonProps} className={classes} />;
}