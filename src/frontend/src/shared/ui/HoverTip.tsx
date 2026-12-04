import { type CSSProperties, type ReactElement, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { type HoverTipContent } from './hoverTip.ts';

/** The tooltip's distance from the pointer. */
const OFFSET_PX = 12;

interface Shown {
  content: HoverTipContent;
  x: number;
  y: number;
}

function contentOf(element: Element): HoverTipContent | null {
  const name = element.getAttribute('data-tip');
  if (name === null) {
    return null;
  }
  return {
    name,
    figure: element.getAttribute('data-tip-figure') ?? undefined,
    detail: element.getAttribute('data-tip-detail') ?? undefined,
    list: element.getAttribute('data-tip-list')?.split('\n'),
    color: element.getAttribute('data-tip-color') ?? undefined,
  };
}

function tipped(target: EventTarget | null): Element | null {
  return target instanceof Element ? target.closest('[data-tip]') : null;
}

/** The tooltip's place: beside the point, on the side towards the middle of the window, so it stays inside it. */
function placeAt(x: number, y: number, color: string | undefined): CSSProperties {
  const across =
    x > window.innerWidth / 2
      ? { right: `${String(window.innerWidth - x + OFFSET_PX)}px` }
      : { left: `${String(x + OFFSET_PX)}px` };
  const down =
    y > window.innerHeight / 2
      ? { bottom: `${String(window.innerHeight - y + OFFSET_PX)}px` }
      : { top: `${String(y + OFFSET_PX)}px` };
  const tint: Record<string, string> = color === undefined ? {} : { '--chart-color': color };
  return { ...across, ...down, ...tint };
}

/** The shell's tooltip layer: mounted once, it follows the pointer and the focus onto whatever carries `data-tip`. */
export function HoverTipLayer(): ReactElement | null {
  const [shown, setShown] = useState<Shown | null>(null);
  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') {
        return;
      }
      const element = tipped(event.target);
      const content = element === null ? null : contentOf(element);
      setShown((current) =>
        content === null
          ? current === null
            ? current
            : null
          : { content, x: event.clientX, y: event.clientY },
      );
    };
    const onFocus = (event: FocusEvent) => {
      const element = tipped(event.target);
      const content = element === null ? null : contentOf(element);
      if (element === null || content === null) {
        setShown(null);
        return;
      }
      const frame = element.getBoundingClientRect();
      setShown({ content, x: frame.left + frame.width / 2, y: frame.bottom });
    };
    const hide = () => {
      setShown(null);
    };
    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('focusin', onFocus);
    document.addEventListener('focusout', hide);
    document.addEventListener('scroll', hide, { capture: true, passive: true });
    document.documentElement.addEventListener('pointerleave', hide);
    return () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('focusout', hide);
      document.removeEventListener('scroll', hide, { capture: true });
      document.documentElement.removeEventListener('pointerleave', hide);
    };
  }, []);
  if (shown === null) {
    return null;
  }
  const { content } = shown;
  return createPortal(
    <p className="chart-tip" aria-hidden="true" style={placeAt(shown.x, shown.y, content.color)}>
      <span className="chart-tip__name">
        {content.color !== undefined && <span className="distribution__key" />}
        {content.name}
      </span>
      {content.figure !== undefined && (
        <span className="chart-tip__figure" dir="auto">
          {content.figure}
        </span>
      )}
      {content.list !== undefined && (
        <span className="chart-tip__list" dir="auto">
          {content.list.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </span>
      )}
      {content.detail !== undefined && <span className="chart-tip__detail">{content.detail}</span>}
    </p>,
    document.body,
  );
}
