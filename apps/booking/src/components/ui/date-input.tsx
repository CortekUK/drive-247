"use client";

/**
 * The browser's own date box, with words in it while it is empty.
 *
 * An iPhone shows an empty date box as a blank box, and draws it at its own width without an icon.
 * So on phones and tablets an empty box says "Select date" and shows a calendar on the right. A
 * computer already writes its own mm/dd/yyyy there and is left alone.
 *
 * Every date box uses this: `Input` does when its type is "date"; a plain <input type="date">
 * becomes <DateInput>. The same file is in the portal and the booking site.
 */

import * as React from "react";
import { Calendar } from "lucide-react";
import "./date-input.css";

/** Classes about size and place belong to the box around the input; the look stays on the input. */
const PLACE = /^(?:[a-z0-9-]+:)?-?(?:w|min-w|max-w|flex|grow|shrink|basis|col|row|m[trblxy]?|self|justify-self|order)-\S+$|^(?:[a-z0-9-]+:)?(?:grow|shrink)$/;

export const DateInput = React.forwardRef<HTMLInputElement, Omit<React.ComponentPropsWithoutRef<"input">, "type">>(
  ({ className = "", placeholder = "Select date", onChange, ...props }, ref) => {
    const input = React.useRef<HTMLInputElement | null>(null);
    const setInput = React.useCallback(
      (el: HTMLInputElement | null) => {
        input.current = el;
        if (typeof ref === "function") ref(el);
        else if (ref) ref.current = el;
      },
      [ref],
    );

    // A form may also fill the box without telling React, so what is really in it is read after each draw.
    const [typedEmpty, setTypedEmpty] = React.useState(!props.defaultValue);
    React.useEffect(() => {
      if (input.current) setTypedEmpty(!input.current.value);
    });
    const empty = props.value === undefined ? typedEmpty : !props.value;

    const classes = className.split(/\s+/).filter(Boolean);
    const place = classes.filter((c) => PLACE.test(c)).join(" ");
    const look = classes.filter((c) => !PLACE.test(c)).join(" ");

    return (
      <span className={`date-input ${place}`} data-empty={empty || undefined}>
        <input
          {...props}
          ref={setInput}
          type="date"
          className={look}
          onChange={(e) => {
            setTypedEmpty(!e.target.value);
            onChange?.(e);
          }}
        />
        {empty && (
          <span aria-hidden className={`${look} date-input-hint`}>
            {placeholder}
          </span>
        )}
        <Calendar aria-hidden className="date-input-icon" />
      </span>
    );
  },
);
DateInput.displayName = "DateInput";
