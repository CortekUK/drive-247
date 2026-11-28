import { useId, type SVGProps } from 'react';

const WALKER =
  'M13.5 5.5c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zM9.8 8.9 7 23h2.1l1.8-8 2.1 2v6h2v-7.5l-2.1-2 .6-3C14.8 12 16.8 13 19 13v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1L6 8.3V13h2V9.6l1.8-.7';

/**
 * The tours' icon: a solid map pin with a walking person cut out of it.
 * Cut out rather than painted white so it reads on light and dark buttons alike.
 */
export function TourIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  const mask = `tour-icon-${useId().replace(/:/g, '')}`;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className={className} {...props}>
      <mask id={mask}>
        <rect width="24" height="24" fill="#fff" />
        <path d={WALKER} fill="#000" transform="translate(5.4 3.1) scale(.52)" />
      </mask>
      <path fill="currentColor" mask={`url(#${mask})`} d="M12 23s8-6.9 8-13.3A8 8 0 0 0 4 9.7C4 16.1 12 23 12 23z" />
    </svg>
  );
}
