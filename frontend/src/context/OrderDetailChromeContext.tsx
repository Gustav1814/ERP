import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

type OrderDetailChromeContextValue = {
  chrome: ReactNode | null;
  setChrome: (node: ReactNode | null) => void;
};

const OrderDetailChromeContext = createContext<OrderDetailChromeContextValue | null>(null);

export function OrderDetailChromeProvider({ children }: { children: ReactNode }) {
  const [chrome, setChrome] = useState<ReactNode | null>(null);
  const value = useMemo(() => ({ chrome, setChrome }), [chrome]);

  return (
    <OrderDetailChromeContext.Provider value={value}>
      {children}
    </OrderDetailChromeContext.Provider>
  );
}

const noopChrome: OrderDetailChromeContextValue = {
  chrome: null,
  setChrome: () => {},
};

export function useOrderDetailChrome() {
  return useContext(OrderDetailChromeContext) ?? noopChrome;
}
