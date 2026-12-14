export const HOLD_MS = 300;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const preference = 'gyaruinthemix.happy.controls';

export function loadControlMode(storage, browser = globalThis) {
  try {
    const saved = storage?.getItem(preference);
    if (saved === 'buttons' || saved === 'gestures') return saved;
  } catch {
    /* Use the device default when storage is unavailable. */
  }
  const { navigator } = browser;
  const phone =
    navigator?.userAgentData?.mobile ??
    /\bMobi/i.test(navigator?.userAgent ?? '');
  if (phone) return 'gestures';
  return browser.matchMedia?.('(pointer: coarse) and (any-hover: none)').matches
    ? 'gestures'
    : 'buttons';
}
export function saveControlMode(storage, mode) {
  try {
    storage?.setItem(preference, mode === 'gestures' ? 'gestures' : 'buttons');
  } catch {
    /* A storage restriction does not disable the controls. */
  }
}

/** Coordinates are CSS pixels; time comes from the same monotonic clock as the game. */
export function createGestureInput({ holdMs = HOLD_MS } = {}) {
  const contacts = new Map();
  let target = null;
  function shift(lane, steps) {
    target = clamp((target ?? Math.round(clamp(lane, -1, 1))) + steps, -1, 1);
  }
  return {
    begin({ id, x, y, now, width }) {
      contacts.set(id, {
        x,
        y,
        lastX: x,
        lastY: y,
        startedAt: now,
        holdAt: now,
        threshold: clamp(width * 0.12, 32, 64),
        axis: null,
        boosting: false,
        brake: false,
      });
    },
    move({ id, x, y, now, lane }) {
      const contact = contacts.get(id);
      if (!contact) return;
      const dx = x - contact.x,
        dy = y - contact.y;
      if (
        !contact.boosting &&
        Math.hypot(x - contact.lastX, y - contact.lastY) >= 8
      ) {
        contact.holdAt = now;
        contact.lastX = x;
        contact.lastY = y;
      }
      if (!contact.axis) {
        if (
          Math.abs(dx) >= contact.threshold &&
          Math.abs(dx) > Math.abs(dy) * 1.15
        )
          contact.axis = 'horizontal';
        else if (
          Math.abs(dy) >= contact.threshold &&
          Math.abs(dy) > Math.abs(dx) * 1.15
        ) {
          contact.axis = 'vertical';
          contact.brake = dy > 0;
          contact.boosting = false;
        }
      }
      if (contact.axis !== 'horizontal' || Math.abs(dx) < contact.threshold)
        return;
      const steps = Math.trunc(dx / contact.threshold);
      shift(lane, steps);
      contact.x += steps * contact.threshold;
      contact.y = y;
    },
    end(id, release) {
      const contact = contacts.get(id);
      if (contact && release && !contact.axis && !contact.boosting) {
        const dx = release.x - contact.x,
          dy = release.y - contact.y;
        if (
          release.now - contact.startedAt <= 250 &&
          Math.abs(dx) >= 16 &&
          Math.abs(dx) > Math.abs(dy) * 1.15
        )
          shift(release.lane, Math.sign(dx));
      }
      contacts.delete(id);
    },
    cancel(id) {
      if (contacts.delete(id) && contacts.size === 0) target = null;
    },
    stopSteering() {
      target = null;
    },
    sample(now, lane, velocity) {
      let boost = false,
        brake = false;
      for (const contact of contacts.values()) {
        if (contact.axis === 'vertical') {
          brake ||= contact.brake;
          continue;
        }
        if (now - contact.holdAt >= holdMs) contact.boosting = true;
        boost ||= contact.boosting;
      }
      let steer = 0;
      if (target !== null) {
        const error = target - lane;
        if (Math.abs(error) < 0.02 && Math.abs(velocity) < 0.08) target = null;
        else steer = clamp(error * 7 - velocity * 0.5, -1, 1);
      }
      return { steer, boost: boost && !brake, brake };
    },
    reset() {
      const ids = [...contacts.keys()];
      contacts.clear();
      target = null;
      return ids;
    },
  };
}

export function installGestureInput(
  canvas,
  {
    enabled,
    getLane,
    clock = () => performance.now(),
    controller = createGestureInput(),
  },
) {
  canvas.addEventListener('pointerdown', (event) => {
    if (!enabled() || event.button !== 0) return;
    event.preventDefault();
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      return;
    }
    canvas.focus({ preventScroll: true });
    controller.begin({
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      now: clock(),
      width: canvas.getBoundingClientRect().width,
    });
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!enabled()) return;
    event.preventDefault();
    controller.move({
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      now: clock(),
      lane: getLane(),
    });
  });
  canvas.addEventListener('pointerup', (event) =>
    controller.end(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
      now: clock(),
      lane: getLane(),
    }),
  );
  canvas.addEventListener('pointercancel', (event) =>
    controller.cancel(event.pointerId),
  );
  canvas.addEventListener('lostpointercapture', (event) =>
    controller.cancel(event.pointerId),
  );
  // A touch still ends on its original canvas after pause releases capture.
  // Suppress the click that would otherwise land on the newly visible menu.
  canvas.addEventListener(
    'touchend',
    (event) => {
      if (event.cancelable && !enabled()) event.preventDefault();
    },
    { passive: false },
  );
  canvas.addEventListener('contextmenu', (event) => {
    if (enabled()) event.preventDefault();
  });
  return {
    sample: (...args) => controller.sample(...args),
    stopSteering: () => controller.stopSteering(),
    reset() {
      for (const id of controller.reset()) {
        try {
          if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
        } catch {
          /* The browser may already have cancelled this contact. */
        }
      }
    },
  };
}
