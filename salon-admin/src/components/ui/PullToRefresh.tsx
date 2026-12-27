import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowDown, Loader2 } from 'lucide-react';

interface PullToRefreshProps {
  scrollContainerRef: RefObject<HTMLElement | null>;
  children: ReactNode;
}

const MAX_PULL_PX = 84;
const TRIGGER_THRESHOLD_PX = 54;
const DAMPING = 0.46;
const MIN_REFRESH_SPIN_MS = 450;
const MAX_REFRESH_WAIT_MS = 8_000;

function hasScrolledChildBetween(
  target: EventTarget | null,
  boundary: HTMLElement | null,
): boolean {
  let node = target instanceof HTMLElement ? target : null;
  while (node && node !== boundary) {
    if (node.getAttribute('role') === 'dialog' || node.dataset.noPtr === 'true') {
      return true;
    }
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    if (
      (overflowY === 'auto' || overflowY === 'scroll') &&
      node.scrollHeight > node.clientHeight + 1 &&
      node.scrollTop > 0
    ) {
      return true;
    }
    node = node.parentElement;
  }
  return false;
}

export function PullToRefresh({
  scrollContainerRef,
  children,
}: PullToRefreshProps) {
  const queryClient = useQueryClient();
  const [pullDistance, setPullDistance] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const isRefreshingRef = useRef(false);
  const pullDistanceRef = useRef(0);
  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const activePullRef = useRef(false);
  const blockedGestureRef = useRef(false);
  const crossedThresholdRef = useRef(false);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const resetGesture = () => {
      startXRef.current = null;
      startYRef.current = null;
      activePullRef.current = false;
      blockedGestureRef.current = false;
      crossedThresholdRef.current = false;
    };

    const isAtTop = () => {
      const containerTop = container.scrollTop <= 1;
      const windowTop = (window.scrollY || document.documentElement.scrollTop || 0) <= 1;
      return containerTop && windowTop;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (isRefreshingRef.current || e.touches.length !== 1) {
        blockedGestureRef.current = true;
        return;
      }

      if (!isAtTop() || hasScrolledChildBetween(e.target, container)) {
        blockedGestureRef.current = true;
        return;
      }

      const touch = e.touches[0];
      startXRef.current = touch.clientX;
      startYRef.current = touch.clientY;
      activePullRef.current = false;
      blockedGestureRef.current = false;
      crossedThresholdRef.current = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (
        blockedGestureRef.current ||
        isRefreshingRef.current ||
        startYRef.current === null ||
        startXRef.current === null ||
        e.touches.length !== 1
      ) {
        return;
      }

      const touch = e.touches[0];
      const deltaY = touch.clientY - startYRef.current;
      const deltaX = touch.clientX - startXRef.current;

      if (!activePullRef.current) {
        // Ignore horizontal swipes (tabs, date chips, carousels) or upward scrolls
        if (Math.abs(deltaX) > 10 && Math.abs(deltaX) >= Math.abs(deltaY)) {
          blockedGestureRef.current = true;
          return;
        }
        if (deltaY <= 0) {
          blockedGestureRef.current = true;
          return;
        }
        if (deltaY < 8) return;
        if (!isAtTop()) {
          blockedGestureRef.current = true;
          return;
        }
        activePullRef.current = true;
        setIsDragging(true);
      }

      if (deltaY <= 0) {
        pullDistanceRef.current = 0;
        setPullDistance(0);
        return;
      }

      if (e.cancelable) {
        e.preventDefault();
      }

      const damped = Math.min(MAX_PULL_PX, Math.round(deltaY * DAMPING));
      pullDistanceRef.current = damped;
      setPullDistance(damped);

      if (damped >= TRIGGER_THRESHOLD_PX && !crossedThresholdRef.current) {
        crossedThresholdRef.current = true;
        try {
          navigator.vibrate?.(8);
        } catch {
          // Ignore unsupported vibration API errors
        }
      } else if (damped < TRIGGER_THRESHOLD_PX) {
        crossedThresholdRef.current = false;
      }
    };

    const triggerRefresh = async () => {
      isRefreshingRef.current = true;
      setIsRefreshing(true);
      pullDistanceRef.current = 52;
      setPullDistance(52);

      const startedAt = Date.now();
      try {
        await Promise.race([
          queryClient.refetchQueries({ type: 'active' }),
          new Promise<void>((resolve) => setTimeout(resolve, MAX_REFRESH_WAIT_MS)),
        ]);
      } finally {
        const elapsed = Date.now() - startedAt;
        if (elapsed < MIN_REFRESH_SPIN_MS) {
          await new Promise<void>((resolve) =>
            setTimeout(resolve, MIN_REFRESH_SPIN_MS - elapsed),
          );
        }
        isRefreshingRef.current = false;
        setIsRefreshing(false);
        pullDistanceRef.current = 0;
        setPullDistance(0);
      }
    };

    const onTouchEnd = () => {
      const wasPulling = activePullRef.current;
      const finalPull = pullDistanceRef.current;
      resetGesture();
      setIsDragging(false);

      if (!wasPulling || isRefreshingRef.current) return;

      if (finalPull >= TRIGGER_THRESHOLD_PX) {
        void triggerRefresh();
      } else {
        pullDistanceRef.current = 0;
        setPullDistance(0);
      }
    };

    container.addEventListener('touchstart', onTouchStart, { passive: true });
    container.addEventListener('touchmove', onTouchMove, { passive: false });
    container.addEventListener('touchend', onTouchEnd, { passive: true });
    container.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      container.removeEventListener('touchstart', onTouchStart);
      container.removeEventListener('touchmove', onTouchMove);
      container.removeEventListener('touchend', onTouchEnd);
      container.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [queryClient, scrollContainerRef]);

  const isReady = pullDistance >= TRIGGER_THRESHOLD_PX;
  const visibleHeight = isRefreshing ? 52 : pullDistance;
  const progress = Math.min(1, pullDistance / TRIGGER_THRESHOLD_PX);
  const showIndicator = visibleHeight > 6;

  return (
    <div className="relative min-h-full">
      <div
        aria-live="polite"
        style={{
          height: `${visibleHeight}px`,
          transition: isDragging
            ? 'none'
            : 'height 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="flex items-center justify-center overflow-hidden"
      >
        {showIndicator ? (
          <div
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[11.5px] font-bold shadow-sm transition-colors ${
              isRefreshing || isReady
                ? 'border-mintborder bg-tint text-brand-text'
                : 'border-hairline bg-surface text-ink-secondary'
            }`}
          >
            {isRefreshing ? (
              <>
                <Loader2 size={14} className="animate-spin text-brand" />
                <span>Refreshing...</span>
              </>
            ) : (
              <>
                <ArrowDown
                  size={14}
                  style={{
                    transform: `rotate(${isReady ? 180 : Math.round(progress * 45)}deg)`,
                    transition: 'transform 150ms ease',
                  }}
                  className={isReady ? 'text-brand' : 'text-ink-muted'}
                />
                <span>{isReady ? 'Release to refresh' : 'Pull to refresh'}</span>
              </>
            )}
          </div>
        ) : null}
      </div>

      {children}
    </div>
  );
}
