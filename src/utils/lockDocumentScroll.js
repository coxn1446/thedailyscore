const overflowed = (value) => value === 'auto' || value === 'scroll' || value === 'overlay';

const scrollableAxis = (node, axis) => {
  let current = node instanceof Element ? node : null;
  while (current && current !== document.body) {
    const style = window.getComputedStyle(current);
    if (axis === 'x') {
      if (overflowed(style.overflowX) && current.scrollWidth > current.clientWidth + 1) return current;
    } else if (overflowed(style.overflowY) && current.scrollHeight > current.clientHeight + 1) {
      return current;
    }
    current = current.parentElement;
  }
  return null;
};

export const lockDocumentScroll = () => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
  const media = window.matchMedia('(max-width: 1023px)');
  let lastX = 0;
  let lastY = 0;

  const onStart = (event) => {
    lastX = event.touches?.[0]?.clientX ?? 0;
    lastY = event.touches?.[0]?.clientY ?? 0;
  };

  const onMove = (event) => {
    if (!media.matches || event.touches.length !== 1) return;
    const x = event.touches[0].clientX;
    const y = event.touches[0].clientY;
    const dx = x - lastX;
    const dy = y - lastY;
    lastX = x;
    lastY = y;
    const horizontal = Math.abs(dx) > Math.abs(dy);
    if (horizontal) {
      const scroller = scrollableAxis(event.target, 'x');
      if (!scroller) {
        event.preventDefault();
        return;
      }
      const atLeft = scroller.scrollLeft <= 0;
      const atRight = scroller.scrollLeft + scroller.clientWidth >= scroller.scrollWidth - 1;
      if ((atLeft && dx > 0) || (atRight && dx < 0)) event.preventDefault();
      return;
    }
    const scroller = scrollableAxis(event.target, 'y');
    if (!scroller) {
      event.preventDefault();
      return;
    }
    const atTop = scroller.scrollTop <= 0;
    const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
    if ((atTop && dy > 0) || (atBottom && dy < 0)) event.preventDefault();
  };

  document.addEventListener('touchstart', onStart, { passive: true });
  document.addEventListener('touchmove', onMove, { passive: false });
  return () => {
    document.removeEventListener('touchstart', onStart);
    document.removeEventListener('touchmove', onMove);
  };
};
