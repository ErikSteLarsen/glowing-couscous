'use client';

import { Fragment, useEffect, useState, type ReactNode } from 'react';

/**
 * Mounts the development device simulator (see docs/SIMULATORS.md) when asked for with `?sim=1`.
 * The import sits inside a `NODE_ENV` check, so production bundles contain no simulator code.
 * After the simulator installs Web Bluetooth the page is remounted once, so every Bluetooth
 * check that ran before it sees the simulated browser.
 */
export function DevSimGate({ children }: { children: ReactNode }) {
  const [epoch, setEpoch] = useState(0);
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') {
      void import('@/lib/dev-sim/install').then(({ installDevSim }) => installDevSim()).then(({ fresh }) => {
        if (fresh) setEpoch(1);
      });
    }
  }, []);
  return <Fragment key={epoch}>{children}</Fragment>;
}
